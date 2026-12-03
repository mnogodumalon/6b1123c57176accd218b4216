/**
 * useCounters — the DISPLAY COUNTER of a planned public page (`orchestrator/counters.py`): per record the page
 * shows, how many records of a count source point at it — and, with a capacity, how many are still free.
 *
 * The page's counters are data (`PAGES[slug].counters`, kind `count`); a count source is read WHOLE through
 * the page's door (the public door has no aggregate — the page counts the records it reads, page after
 * page) and carries only its reference, status and keys, never who. A record in a freeing status counts
 * nothing. When a source cannot be read whole, nothing is counted from half a list: `uncertain`.
 * Not in the journey barrel: only generated pages use it.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fieldRef } from './fields';
import { isFreed } from './occupancy';
import type { PageSpec } from './pageSpec';
import { isIncompleteList, type JourneyRecord, type ReadPort } from './port';
import type { EntityKey } from './rules';

/** One counter as data — the same keys the generator writes. */
export interface CounterSpec {
  kind: 'count';
  of: string;
  per: string;
  target: string;
  capacity: string | null;
  statusField: string | null;
  freeKeys: string[];
  quantity: string | null;
}

export interface CounterValue {
  /** the counted entity */
  of: string;
  taken: number;
  /** capacity − taken, never below 0; null without a capacity */
  free: number | null;
}

export interface Counters {
  /** the counters of one shown record (of its entity), in the plan's order */
  of: (record: JourneyRecord, entity: string) => CounterValue[];
  loading: boolean;
  /** a count source could not be read whole — nothing may be claimed */
  uncertain: boolean;
  reload: () => void;
}

/** A public page reads at most this often by itself (the door's rate limit). */
const REFRESH_MS = 30_000;

export function countersOf(ps: PageSpec | undefined): CounterSpec[] {
  return ((ps?.counters ?? []) as unknown as CounterSpec[]).filter(c => c.kind === 'count');
}

export function useCounters(port: ReadPort | null | undefined, ps: PageSpec | undefined): Counters {
  const specs = useMemo(() => countersOf(ps), [ps]);
  const [rows, setRows] = useState<Record<string, JourneyRecord[]>>({});
  const [loading, setLoading] = useState(specs.length > 0);
  const [uncertain, setUncertain] = useState(false);
  const alive = useRef(true);
  const load = useCallback(async () => {
    if (!port || specs.length === 0) { setLoading(false); return; }
    try {
      const entities = [...new Set(specs.map(c => c.of))];
      const lists = await Promise.all(entities.map(e => port.list(e as EntityKey)));
      if (!alive.current) return;
      setRows(Object.fromEntries(entities.map((e, n) => [e, lists[n]])));
      setUncertain(false);
    } catch (err) {
      if (!alive.current) return;
      if (isIncompleteList(err)) setUncertain(true);      // a network hiccup keeps the last count
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [port, specs]);
  useEffect(() => {
    alive.current = true;
    void load();
    const timer = specs.length > 0 ? window.setInterval(() => { if (!document.hidden) void load(); }, REFRESH_MS) : 0;
    return () => { alive.current = false; if (timer) window.clearInterval(timer); };
  }, [load, specs.length]);

  const of = useCallback((record: JourneyRecord, entity: string): CounterValue[] => specs.filter(c => c.target === entity).map(c => {
    let taken = 0;
    for (const r of rows[c.of] ?? []) {
      if (fieldRef(r, c.per) !== record.id) continue;
      if (isFreed(r, c)) continue;
      taken += c.quantity ? Number((r.fields as Record<string, unknown>)[c.quantity]) || 0 : 1;
    }
    const raw = c.capacity ? (record.fields as Record<string, unknown>)[c.capacity] : null;
    const cap = raw === null || raw === undefined || raw === '' ? NaN : Number(raw);
    return { of: c.of, taken, free: Number.isFinite(cap) ? Math.max(0, cap - taken) : null };
  }), [specs, rows]);

  return { of, loading, uncertain, reload: () => { void load(); } };
}
