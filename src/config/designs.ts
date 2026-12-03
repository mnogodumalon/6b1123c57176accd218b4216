/**
 * designs — how each planned public page LOOKS, as data (public-page-design).
 *
 * Decided by the plan's design call from the owner's words and drawn by a renderer per shape
 * (`@/components/public/DesignedVote`, `@/components/public/DesignedEntry`); the page's workings are its generated hook
 * (`@/lib/journey/pages/<Page>`). A new look is new data here — no page code changes.
 */
export interface VoteDesign {
  /** a plain title block, or an invitation: a tinted band, the occasion first */
  head: 'plain' | 'invitation';
  /** a short line above the heading */
  eyebrow: string;
  /** the sentence under the heading ('' = the page's own description) */
  lead: string;
  /** fields of the link record shown in the head, in order */
  facts: string[];
  /** the sentence above the options */
  question: string;
  /** everybody's answers side by side · one large card per option · a dense list with a bar */
  options: 'matrix' | 'cards' | 'list';
  /** how the others show on an option */
  people: 'names' | 'count' | 'hidden';
  /** the visitor's name before the options or after them */
  names: 'first' | 'last';
  /** choice key → the page's own word for it */
  choiceLabels: Record<string, string>;
  send: string;
  thanks: string;
  another: string;
  /** the closed page: the result as the page, or the table with a note */
  closed: 'result' | 'table';
  closedTitle: string;
  closedNote: string;
}

/** slug → the design of a VOTING page. Empty when the plan has no such page. */
export const DESIGNS: Record<string, VoteDesign> = {};

/** How a page where a visitor makes ONE entry looks (shape `entry`). Decided by the plan's
 *  design call; what the page does not have (a fact, a field, a list, a code) is taken out. */
export interface EntryDesign {
  /** a plain title block, or an invitation: a tinted band, the occasion first */
  head: 'plain' | 'invitation';
  /** a short line above the heading */
  eyebrow: string;
  /** the sentence under the heading ('' = the page's own description) */
  lead: string;
  /** fields of the link record shown in the head, in order */
  facts: string[];
  /** the record the visitor answers about: its title large as the page's question · a card above the form */
  subject: 'statement' | 'card';
  /** the sentence above the form */
  question: string;
  /** every visitor field, in the page's order (the design orders, it never drops one) */
  fields: string[];
  /** field → the page's label / placeholder for it ('' or absent = the structure's label, none) */
  labels: Record<string, string>;
  placeholders: Record<string, string>;
  /** '' = the renderer's own words */
  send: string;
  thanks: string;
  another: string;
  /** the device code after sending: shown (the visitor finds the entry again) or not */
  code: 'show' | 'hide';
  /** the entries so far: the list · their number · nothing */
  entries: 'list' | 'count' | 'hidden';
  /** the form in steps (each with its heading and fields, every visitor field in exactly one); [] = one card */
  steps: Array<{ title: string; fields: string[] }>;
  /** a last step „Alles richtig?“ before the send */
  review: boolean;
}

/** slug → the design of an ENTRY page. Empty when the plan has no such page. */
export const ENTRY_DESIGNS: Record<string, EntryDesign> = {};

/** How a page visitors only READ looks (shape `list`: a directory, a map, the dates). Decided by the plan's
 *  design call, held against the page's columns before the code (`page_hooks.list_design`). */
export interface ListDesign {
  head: 'plain' | 'invitation';
  eyebrow: string;
  lead: string;
  /** cards · a dense list · a map (only a page that lists a place) */
  view: 'cards' | 'list' | 'map';
  /** the field that names a record */
  title: string;
  /** further listed fields, in order */
  details: string[];
  /** listed choice fields a visitor narrows by */
  filters: string[];
  /** a search box over the listed text fields */
  search: boolean;
  /** the sentence when nothing is to show ('' = the renderer's own) */
  empty: string;
}

/** slug → the design of a LIST page. Empty when the plan has no such page. */
export const LIST_DESIGNS: Record<string, ListDesign> = {};

/**
 * A page's design as an ORDERED BLOCK LIST (S1c of the building-block design). Today every page has one
 * block — its shape's design from the maps above (the data); the list is derived from them. `custom` is the
 * reserved place for a section an agent writes behind a fixed contract — nothing draws it yet.
 */
export type DesignBlock =
  | { type: 'vote'; design: VoteDesign }
  | { type: 'entry'; design: EntryDesign }
  | { type: 'list'; design: ListDesign }
  | { type: 'display'; entity: string; design: DisplayDesign }
  | { type: 'custom'; component: string };

/** How a DISPLAY LIST looks (K1: a list the visitor reads next to the page's main part). */
export interface DisplayDesign {
  /** the block's heading (the list's name) */
  heading: string;
  /** a dense list · cards */
  view: 'list' | 'cards';
  /** the field that names a record */
  title: string;
  /** the further columns the plan names, in the plan's order */
  details: string[];
  /** the date field the records are ordered by (the door does not sort), null = the time they were made */
  sort: string | null;
  /** the sentence when nothing is to show ('' = the block's own) */
  empty: string;
  /** reference columns shown by NAME: column → the listed entity and its naming field (a list the page reads anyway) */
  refs?: Record<string, { entity: string; title: string }>;
  /** on a page opened for ONE record of its link: the list's reference to that record — only its rows are shown */
  per?: string;
}

/** slug → the page's display lists, in the plan's order. Empty when no page has one. */
export const DISPLAYS: Record<string, Array<{ entity: string; design: DisplayDesign }>> = {};

/** slug → the page's blocks, in drawing order. */
const MAIN_BLOCKS: Record<string, DesignBlock[]> = {
  ...Object.fromEntries(Object.entries(DESIGNS).map(([slug, design]) => [slug, [{ type: 'vote' as const, design }]])),
  ...Object.fromEntries(Object.entries(ENTRY_DESIGNS).map(([slug, design]) => [slug, [{ type: 'entry' as const, design }]])),
  ...Object.fromEntries(Object.entries(LIST_DESIGNS).map(([slug, design]) => [slug, [{ type: 'list' as const, design }]])),
};
export const PAGE_BLOCKS: Record<string, DesignBlock[]> = Object.fromEntries(Object.entries(MAIN_BLOCKS).map(([slug, blocks]) => [
  slug, [...blocks, ...(DISPLAYS[slug] ?? []).map(d => ({ type: 'display' as const, entity: d.entity, design: d.design }))],
]));
