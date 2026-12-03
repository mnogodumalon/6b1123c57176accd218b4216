/**
 * pageSpec — the ONE model of a planned public page (`orchestrator/pagespec.py`), as the bundle reads it.
 *
 * A page is its parts, each in the PLURAL: the lists it reads with their ROLE, the records one send makes,
 * what the visitor picks, what the page counts, what it shows before the send, and small add-on blocks.
 * Today's three combinations (list · vote · entry) read their part through a VIEW — `entryView`,
 * `listView` — the same pure function the generator has in Python; a hook never reads the parts raw.
 * Not in the journey barrel: only generated pages use it.
 */
import type { EntrySpec } from './usePublicEntry';
import type { ListSpec } from './usePublicList';

type Part<R extends string> = { role: R; entity: string } & Record<string, unknown>;
export type PageSource = Part<'directory' | 'subject' | 'entries' | 'choices' | 'overview' | 'options' | 'parent' | 'answers' | 'count' | 'display'>;
export type PageCreate = Part<'main' | 'parent' | 'children' | 'answer' | 'voter'>;
export type PageSelection = { kind: 'one' | 'several' | 'per_option'; field: string; source: string | null } & Record<string, unknown>;
export type PageCounter = { kind: 'slot' | 'capacity' | 'booking' | 'tally' | 'count' | 'unit' } & Record<string, unknown>;
/** A small closed add-on block (a calendar file, a link from a field, a case number) — none exists yet. */
export type PageExtra = { type: string } & Record<string, unknown>;

export interface PageSpec {
  slug: string;
  shape: 'list' | 'vote' | 'entry';
  frame: { link: { name: string; entity: string; labelField: string | null } | null };
  sources: PageSource[];
  creates: PageCreate[];
  selections: PageSelection[];
  counters: PageCounter[];
  previews: Array<{ field: string; tree: unknown }>;
  extras: PageExtra[];
  /** entity → the fields the page reads in code (the declaration's projection carries them) */
  reads: Record<string, string[]>;
}

function without<T extends Record<string, unknown>>(part: T | undefined, ...keys: string[]): Record<string, unknown> | null {
  if (!part) return null;
  return Object.fromEntries(Object.entries(part).filter(([k]) => !keys.includes(k)));
}

/** The list spec of a list page (`usePublicList`), null for another shape. */
export function listView(ps: PageSpec | undefined): ListSpec | null {
  if (!ps || ps.shape !== 'list') return null;
  return without(ps.sources.find(s => s.role === 'directory'), 'role') as unknown as ListSpec;
}

/** The entry spec of an entry page (`usePublicEntry`), null for another shape. */
export function entryView(ps: PageSpec | undefined): EntrySpec | null {
  if (!ps || ps.shape !== 'entry') return null;
  const main = ps.creates.find(c => c.role === 'main');
  if (!main) return null;
  const source = (role: PageSource['role'], ...drop: string[]) => without(ps.sources.find(s => s.role === role), 'role', ...drop);
  const counter = (kind: PageCounter['kind']) => without(ps.counters.find(c => c.kind === kind), 'kind');
  return {
    entity: main.entity, fields: main.fields, linkRef: main.linkRef, shownRef: main.shownRef,
    subject: source('subject'), keyField: main.keyField, deviceFields: main.deviceFields,
    entries: source('entries', 'entity'), reads: ps.reads, systemFields: main.systemFields,
    multiRef: source('choices'),
    parent: without(ps.creates.find(c => c.role === 'parent'), 'role'),
    children: without(ps.creates.find(c => c.role === 'children'), 'role'),
    booking: counter('booking'), slot: counter('slot'), previews: ps.previews,
    overview: source('overview'), capacity: counter('capacity'),
    ...('ownRef' in main ? { ownRef: main.ownRef } : {}),
    ...(ps.sources.some(s => s.role === 'count') ? { countSource: source('count') } : {}),
    ...(ps.counters.some(c => c.kind === 'unit') ? { units: counter('unit') } : {}),
  } as unknown as EntrySpec;
}
