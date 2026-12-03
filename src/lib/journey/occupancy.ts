/**
 * Occupancy — the ONE derivation of "which nights are taken", driven by the
 * agent's decision in `src/config/journey.ts` (`OCCUPANCY`).
 *
 *   const blocked = occupancyFor('buchungen', buchungen, { resource: zimmerId });
 *   <AvailabilityRangePicker {...f.range('anreise', 'abreise', { blocked })} />
 *
 * Both doors call this: the internal flow with the records from
 * useDashboardData, the public form with the records its grant lists. The
 * RULE (which two fields form the stay, which field names the booked
 * resource — an applookup or a single lookup —, which status keys mean the booking occupies nothing) is decided
 * once by the build agent — nothing here guesses from field names. Rules:
 *
 *   1. only records of the selected resource count (a room, a vehicle) —
 *      pass the picked id; without one, or for an entity whose rule names no
 *      resource, every record counts
 *   2. records in a "free" status never block
 *   3. the departure day is exclusive (AvailabilityRangePicker's convention)
 *
 * No rule for the entity → no occupancy (empty), and callers show no
 * availability claim. A flow that filtered by hand and a public form that
 * blocked every record once showed DIFFERENT calendars for the same rooms.
 */
import { OCCUPANCY, TAKEN_BY, type OccupancyRule, type TakenRule } from '@/config/journey';
import type { EntityKey } from './rules';

export type { OccupancyRule, TakenRule };

/** Who takes a record of this entity (a booking takes a slot), or undefined. */
export function takenRuleOf(entity: EntityKey | string): TakenRule | undefined {
  return (TAKEN_BY as Record<string, TakenRule | undefined>)[entity];
}

export interface OccupancyRange {
  start: string;
  end?: string | null;
}

export interface OccupancyOptions {
  /** The picked resource: a record id (room, vehicle) or a lookup key (place number) — when the rule names a resource. */
  resource?: string | null;
  /** Count cancelled/free records as occupied too (default false). */
  includeFree?: boolean;
  /** Keep the MOMENTS (`YYYY-MM-DDTHH:MM`, local time as the platform stores it — never converted) instead of
   *  days: a period by the hour (`periodIsFree`). */
  times?: boolean;
}

type RecordLike = { fields: Record<string, unknown> };

/** The agent's occupancy rule for an entity, or undefined = no availability semantics. */
export function occupancyRuleOf(entity: EntityKey | string): OccupancyRule | undefined {
  return (OCCUPANCY as Record<string, OccupancyRule | undefined>)[entity];
}

function keyOf(v: unknown): string | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v === 'object' && 'key' in (v as object)) return String((v as { key: unknown }).key);
  return String(v);
}

/** F1/F2: the ONE reading of „this record takes nothing“ — its status is one the plan says frees (a
 *  cancelled booking, a cancelled registration, a cancelled stay). Occupancy, slots and places use it. */
export function isFreed(r: { fields: Record<string, unknown> }, rule: { statusField?: string | null; freeKeys?: readonly string[] | null }): boolean {
  if (!rule.statusField || !rule.freeKeys || rule.freeKeys.length === 0) return false;
  const k = keyOf(r.fields[rule.statusField]);
  return Boolean(k && rule.freeKeys.includes(k));
}

/** A stored reference (REST URL, grant ref, bare id) points at `id`? */
function refMatches(value: unknown, id: string): boolean {
  if (value === undefined || value === null || value === '') return false;
  if (Array.isArray(value)) return value.some(v => refMatches(v, id));
  const s = keyOf(value) ?? '';
  return s === id || s.endsWith(`/${id}`);
}

export function occupancyFor(
  entity: EntityKey | string,
  records: readonly RecordLike[],
  opts: OccupancyOptions = {},
): OccupancyRange[] {
  const rule = occupancyRuleOf(entity);
  if (!rule) return [];
  const resourceId = opts.resource ? String(opts.resource) : null;
  return records
    .filter(r => {
      if (rule.resource && resourceId && !refMatches(r.fields[rule.resource], resourceId)) return false;
      return opts.includeFree || !isFreed(r, rule);
    })
    .map(r => ({
      start: String(r.fields[rule.from] ?? '').slice(0, opts.times ? 16 : 10),
      end: r.fields[rule.to] ? String(r.fields[rule.to]).slice(0, opts.times ? 16 : 10) : null,
    }))
    .filter(b => b.start);
}

/** A period by the hour [from, to) — is it free of every taken one? Moments are local ISO strings without a
 *  zone, as the platform stores them (`2026-12-03T18:00:00` → `2026-12-03T18:00`), compared as text: no
 *  conversion in the browser. The end is exclusive (18–20 and 20–22 do not overlap); it must lie after the
 *  start; a period over midnight is one period. */
export function periodIsFree(from: string | null | undefined, to: string | null | undefined, taken: readonly OccupancyRange[]): boolean {
  const a = String(from ?? '').slice(0, 16), b = String(to ?? '').slice(0, 16);
  if (!a || !b || !(a < b)) return false;
  return !taken.some(t => t.start.slice(0, 16) < b && a < String(t.end ?? t.start).slice(0, 16));
}


/** The ids of the records the taking records point at (REST URL, grant ref or bare id). */
export function takenIdsFrom(rule: TakenRule, records: { fields: Record<string, unknown> }[]): Set<string> {
  const out = new Set<string>();
  const add = (v: unknown): void => {
    if (Array.isArray(v)) { v.forEach(add); return; }
    const s = keyOf(v);
    if (!s) return;
    const id = s.replace(/\/+$/, '').split('/').pop();
    if (id) out.add(id);
  };
  for (const r of records) if (!isFreed(r, rule)) add(r.fields[rule.field]);
  return out;
}
