/**
 * The order of a DISPLAY LIST block (K1) — the door does not sort (live): by the block's date field,
 * earliest first, else by the time the records were made; a record without the value goes last, equal
 * keys keep the door's order. Not in the journey barrel: only the generated block uses it.
 */
import type { JourneyRecord } from './port';

function dateOf(r: JourneyRecord, key: string): string {
  const v = (r.fields as Record<string, unknown>)[key];
  return typeof v === 'string' ? v : '';
}

/** The records in the block's order: by its date field (earliest first), else by the time they were made. */
export function displayOrder(records: JourneyRecord[], sort: string | null): JourneyRecord[] {
  const at = (r: JourneyRecord): string => (sort ? dateOf(r, sort) : r.createdAt ?? '');
  return records.map((r, n) => ({ r, n, k: at(r) }))
    // a record without the date goes last; equal keys keep the door's order
    .sort((a, b) => (a.k === b.k ? a.n - b.n : !a.k ? 1 : !b.k ? -1 : a.k < b.k ? -1 : 1))
    .map(x => x.r);
}
