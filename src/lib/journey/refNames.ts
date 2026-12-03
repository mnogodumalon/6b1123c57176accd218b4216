/**
 * useRefNames — the NAMES behind reference columns a designed page shows (a display list, a directory):
 * column → record id → the target's naming field. Read from lists the page reads anyway (the plan's `refs`
 * name only those — no reading is added for a name); a name that cannot be read stays empty, never an id.
 * Not in the journey barrel: only generated blocks use it.
 */
import { useEffect, useState } from 'react';
import { fieldText } from './fields';
import type { ReadPort } from './port';
import type { EntityKey } from './rules';

export type RefColumns = Record<string, { entity: string; title: string }>;

export function useRefNames(port: ReadPort | null, refs: RefColumns | undefined): Record<string, Record<string, string>> {
  const [names, setNames] = useState<Record<string, Record<string, string>>>({});
  const key = JSON.stringify(refs ?? {});
  useEffect(() => {
    const wanted = Object.entries(JSON.parse(key) as RefColumns);
    if (!port || wanted.length === 0) return;
    let live = true;
    void Promise.all(wanted.map(async ([col, ref]) => {
      try {
        const rows = await port.list(ref.entity as EntityKey, { fields: [ref.title] });
        return [col, Object.fromEntries(rows.map(r => [r.id, fieldText(r, ref.title)]))] as const;
      } catch {
        return [col, {}] as const;
      }
    })).then(pairs => { if (live) setNames(Object.fromEntries(pairs)); });
    return () => { live = false; };
  }, [port, key]);
  return names;
}
