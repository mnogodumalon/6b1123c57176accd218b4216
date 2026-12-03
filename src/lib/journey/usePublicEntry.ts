/**
 * usePublicEntry — the WORKINGS of „a visitor makes one entry“, without a single pixel
 * (public-page-design, shape `entry`).
 *
 * What the page sends is the plan's, never a surface's decision: the visitor's typed fields
 * from the form; the reference to the record the page SHOWS (`shownRef` — the linked event's
 * one active question) from the record shown or picked here; the reference to the linked
 * record (`linkRef`) from the link unless the door presets it; the submission's key (one per
 * send, renewed by `another()`); the device code. The shown record is the subject list
 * narrowed IN CODE to the linked record and the plan's filter, and it is read FRESH before
 * every send — a record that is no longer active is never sent for.
 *
 *   const entry = usePublicEntry({ port, spec: ENTRIES['<slug>'], linkedId, draftKey: '<slug>' });
 *
 * `ENTRIES` (`@/config/entries`) is generated from plan + structure (`orchestrator/entries.py`).
 *   switch (entry.status) { case 'form': …; case 'done': …; case 'empty': …; … }
 *
 * What this device sent stays across a reload (as `useOptionVote` does): kept per page and
 * linked record, with the record the entry answered — a reload shows the sent state with the
 * device code and „another“; once the page shows ANOTHER record (the active question moved on)
 * the form is open again for it. `another()` forgets it.
 *
 * Steps (`steps`, the design's, checked against the page before the code): each step's check is
 * the fields of THAT step (and, on the first, the pick of the record the entry answers) — never
 * a field another step shows. The send checks the steps in order and goes to the first that is
 * not complete, so an error is always next to its input.
 *
 * Several records in one send (stage 2, `spec.parent` / `spec.children`): the record the main one
 * references is created FIRST (the contact before the request), then the main record with the link,
 * then each of the 1..n children with a link to it (the positions of the order). The plan runner keeps
 * the steps that succeeded: a failure midway shows which part is saved, and „Erneut senden“ sends only
 * the rest — never a second contact. The public door cannot delete, so a send abandoned midway leaves
 * the parts that succeeded; the page says so.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { tx } from '@/i18n';
import { rangeIsFree } from '@/components/blocks/AvailabilityRangePicker';
import { clearJourneyDraft } from './draft';
import { isFreed, occupancyFor, periodIsFree, takenIdsFrom, type OccupancyRange } from './occupancy';
import { evalComputed, type Computed } from '@/config/form-enhancements/types';
import { useOccupancy } from './useOccupancy';
import { fieldLookup, fieldRef, fieldText } from './fields';
import { newRecordKey, rememberSubmission } from './ownSubmissions';
import { isIncompleteList, type JourneyPort, type JourneyRecord, type ReadPort } from './port';
import { entityLabel, isEmptyValue, labelOf, type EntityKey } from './rules';
import { useJourneySubmit, type JourneySubmit, type PlanStep } from './useJourneySubmit';
import { useLiveList } from './useLiveList';
import { useStepForm, type StepForm, type SummaryItem } from './useStepForm';
import { latestOwnRecord, ownRecordIds, rememberOwnRecord, useVisitorKey } from './visitorKey';

/** One entry page's pattern, generated from plan + structure (`@/config/entries`). */
export interface EntrySpec {
  /** the entity one send creates */
  entity: string;
  /** the visitor's typed fields, in the plan's order, with the page's required flag; `when`: the field is
   *  asked (and sent) only while its condition holds (gap b, F5 — `EntryWhen`) */
  /** K2: `pick` = a plain choice among the records of a list the page reads (drawn by the record's name);
   *  `dependsOn` = only the records that belong to another choice (`via` their reference; `on` = 'subject' for
   *  the record the entry is about, else the other choice's field) */
  fields: Array<{ key: string; required: boolean; when?: EntryWhen; pick?: { entity: string; title: string | null; dependsOn?: { via: string; on: string } } }>;
  /** → the record the link names; `preset`: the record's door fills it in (never sent) */
  linkRef: { field: string; preset: boolean } | null;
  /** → the record the page shows (the subject) */
  shownRef: string | null;
  /** the records the page shows: of the linked record (`parentRef`), holding the plan's filter */
  subject: {
    entity: string;
    parentRef: string | null;
    mode: 'all' | 'any';
    conditions: Array<{ field: string; value: string | boolean }>;
    /** 1 = the page shows the first one; otherwise several are offered for a pick */
    maxRecords: number | null;
    title: string | null;
    body: string[];
    scopedByDoor: boolean;
  } | null;
  /** the submission's secret key field (EF-50) */
  keyField: string | null;
  /** fields the device fills (its code) */
  deviceFields: string[];
  /** the entries so far: the listed columns and how they are narrowed */
  entries: { columns: string[]; by: 'shown' | 'link' | 'none'; ref: string | null } | null;
  /** entity → fields the code reads (the declaration's projection carries them) */
  reads: Record<string, string[]>;
  /** fields the SERVER sets (a stamp tool, a grant preset) — never asked, never sent */
  systemFields?: Array<{ key: string; source: string }>;
  /** the one field whose value is several records of a list the page shows (checkboxes) */
  multiRef?: { key: string; entity: string; title: string | null } | null;
  /** stage 2: the record created FIRST, which the main record references through `ref` */
  parent?: EntryPart | null;
  /** stage 2: the kind created 1..n times, each referencing the main record through `ref` */
  children?: EntryPart | null;
  /** stage 3: a BOOKING — the period the visitor books (the plan's no_overlap rule) and the resource it
   *  occupies (the shown or picked record); `listed` = the page's own list is that occupancy */
  booking?: { from: string; to: string; resource: string | null; statusField: string | null; freeKeys: string[]; listed?: boolean; unit?: 'time' } | null;
  /** gap a: a SLOT — the shown record is taken once an entry points at it through `field` (the plan's
   *  unique rule on that reference): taken ones are not offered, the send reads them fresh */
  slot?: { field: string; statusField?: string; freeKeys?: string[] } | null;
  /** gap c: values the page SHOWS before the send (a tool sets them after) — the runtime's spec tree over
   *  the visitor's fields and the shown record's columns (`applookup(<shownRef>, <column>)`) */
  previews?: Array<{ field: string; tree: unknown }>;
  /** gap d: the shown record's places — `stock` its number column, `quantity` what one entry takes (null =
   *  one), `waitlist` the value an entry gets when it no longer fits (null = a full record is not offered) */
  capacity?: { stock: string; quantity: string | null; waitlist: { field: string; value: unknown; always?: boolean } | null; mode?: 'count' | 'stock'; free?: { statusField: string; freeKeys: string[] };
    /** S2-3: the places are taken by the CHILDREN (one each) — counted through their reference `per` */
    of?: { entity: string; per: string } } | null;
  /** `picked:own_earlier`, narrow: an optional reference the page sets to the newest record this device
   *  created that the page's list still shows — never asked, nothing sent for a first-time visitor */
  ownRef?: { field: string; entity: string } | null;
  /** S2-3: a UNIT each child takes once per shown record (the seat: row + number) — `keys` on the child,
   *  `per` its reference to the shown record; taken ones are shown, refused and read again before the send */
  units?: { of: string; per: string; keys: string[]; statusField: string | null; freeKeys: string[] } | null;
  /** S2-3: the listed children as a count source (what the declaration reads — reference, status, keys) */
  countSource?: { entity: string; per: string; reads: string[]; readsAlso: string[] } | null;
  /** gap g: another list the plan's occupancy rule is about — shown as busy periods with their count, never who */
  overview?: { entity: string; from: string; to: string; statusField: string | null; freeKeys: string[] } | null;
}

/** gap b + F5/F6: a field's condition — a field of the same record (`of` absent) or of the record the page
 *  shows (`of: 'subject'`); `op` in (option keys) · filled · empty · lt/lte/gt/gte (one number or ISO date) */
type EntryWhen = { field: string; values: string[]; op?: 'in' | 'filled' | 'empty' | 'lt' | 'lte' | 'gt' | 'gte'; of?: 'subject' };

/** A value as a condition compares it — a lookup's key, a list of keys, a yes/no as „true“/„false“. */
function condValue(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(condValue);
  if (v && typeof v === 'object' && 'key' in (v as object)) return String((v as { key: unknown }).key);
  return typeof v === 'boolean' ? String(v) : v;
}

/** Does the condition hold for this value? */
function whenHolds(w: EntryWhen, raw: unknown): boolean {
  const v = condValue(raw);
  const empty = v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);
  const op = w.op ?? 'in';
  if (op === 'filled') return !empty;
  if (op === 'empty') return empty;
  if (empty) return false;
  if (op === 'in') return (Array.isArray(v) ? v : [v]).some(x => w.values.includes(String(x)));
  const bound = w.values[0] ?? '';
  const a = Number(String(v).replace(',', '.')), b = Number(bound.replace(',', '.'));
  const cmp = Number.isFinite(a) && Number.isFinite(b) ? a - b : String(v).localeCompare(bound);
  return op === 'lt' ? cmp < 0 : op === 'lte' ? cmp <= 0 : op === 'gt' ? cmp > 0 : cmp >= 0;
}

/** Is `key` asked? Its condition holds — and, for a chain, the field it hangs on is asked too. */
function whenShown(whenOf: (key: string) => EntryWhen | undefined, key: string, vals: Record<string, unknown>,
  subject: Record<string, unknown> | null, depth = 0): boolean {
  const w = whenOf(key);
  if (!w || depth > 8) return true;
  if (w.of === 'subject') return whenHolds(w, subject?.[w.field]);
  return whenHolds(w, vals[w.field]) && whenShown(whenOf, w.field, vals, subject, depth + 1);
}

/** A second kind of record in the same send (not exported: the lanes' index stays one read). */
interface EntryPart {
  entity: string;
  /** the link to/from the main record; null = K3: created in the same send without a link to it */
  ref: string | null;
  /** K3: the children's link to the record created BEFORE the main one */
  parentRef?: string;
  /** S2-3: the children's reference to the record the page shows — set by the page, never asked */
  subjectRef?: string;
  fields: Array<{ key: string; required: boolean; when?: EntryWhen; pick?: { entity: string; title: string | null } }>;
  systemFields: Array<{ key: string; source: string }>;
  deviceFields: string[];
  keyField: string | null;
}

/** F16: a part's pick of a list the page shows — the choice control's binding and its options. */
type EntryPick = { id: string; value: string | null; onChange: (id: string | null) => void; invalid: boolean; options: Array<{ key: string; label: string }>; required?: boolean;
  /** what to say instead of / under the options: still loading · choose the other first · nothing belongs to it */
  note?: string };

/** K2: the records behind the main record's plain choices — one read per target list, through the page's door. */
function usePickRecords(port: ReadPort | null, entities: string[]): Record<string, JourneyRecord[]> {
  const [records, setRecords] = useState<Record<string, JourneyRecord[]>>({});
  const key = [...new Set(entities)].sort().join(',');
  useEffect(() => {
    const wanted = key ? key.split(',') : [];
    if (!port || wanted.length === 0) return;
    let live = true;
    void Promise.all(wanted.map(async e => {
      try { return [e, await port.list(e as EntityKey)] as const; } catch { return [e, [] as JourneyRecord[]] as const; }
    })).then(pairs => { if (live) setRecords(Object.fromEntries(pairs)); });
    return () => { live = false; };
  }, [port, key]);
  return records;
}

/** F17: a preview tree with every `sum(…)` folded into the number it adds up to. */
function foldSums(t: unknown, add: (inner: unknown) => number): unknown {
  if (!t || typeof t !== 'object') return t;
  const n = t as Record<string, unknown>;
  if (n.kind === 'sum') return { kind: 'literal', value: add(n.of) };
  return 'op' in n ? { ...n, left: foldSums(n.left, add), right: foldSums(n.right, add) } : n;
}

/** The children's list editor — the shape `ListEntries` takes. */
interface EntryChildren {
  form: StepForm;
  fields: string[];
  pickOf: (key: string) => EntryPick | null;
  entries: { id: string; rows: SummaryItem[] }[];
  count: number;
  label: string;
  add(): boolean;
  remove(id: string): void;
  edit(id: string): void;
  /** S2-3: the units of the shown record that are taken already (seats), as the visitor reads them */
  taken?: string[];
}

export interface UsePublicEntryOptions {
  /** The page's door (`usePublicPage(slug).port`). */
  port: JourneyPort | null | undefined;
  /** The page's pattern: `ENTRIES['<slug>']`. */
  spec: EntrySpec;
  /** The record the page's link names, null for a page without one. */
  linkedId?: string | null;
  /** Keeps a half-sent submission across a reload (the plan runner's draft). */
  draftKey: string;
  /** The form in steps: the visitor fields per step (the design's); absent or [] = one form. */
  steps?: string[][];
  /** A last step „Alles richtig?“ before the send (the design's `review`). */
  review?: boolean;
}

/** The form in steps — the step shown, the way between them, the check of one step. */
export interface EntryWizard {
  /** the visitor fields per step, every field in exactly one */
  steps: string[][];
  /** 1-based */
  step: number;
  go: (step: number) => void;
  /** the current step's check (for StepNav's onNext): true = complete, a sentence = what is missing, false = a field is marked */
  check: () => boolean | string;
  /** the draft key the send keeps the entry under — the shell must keep its steps under the same one */
  draftKey: string;
  /** a last step „Alles richtig?“ follows the input steps; its confirm sends */
  review: boolean;
  /** what each input step asks: the record created first, the main record, the children */
  kinds: Array<'parent' | 'main' | 'children'>;
  /** the step that holds the pick of the record the entry answers (the first main step) */
  pickStep: number;
}

export interface PublicEntryView {
  /** loading · error (the shown records could not be read) · empty (nothing to answer) · form · done (this device sent — for the record shown) */
  status: 'loading' | 'error' | 'empty' | 'form' | 'done';
  uncertain: string | null;
  reload: () => void;
  spec: EntrySpec;
  /** the records the visitor may answer about (after narrowing); one = it is shown, several = pick one */
  subjects: JourneyRecord[];
  /** the shown or picked record, null while several wait for a pick (or without a subject) */
  subject: JourneyRecord | null;
  /** several candidates: the visitor picks one before sending */
  needsPick: boolean;
  picked: string | null;
  pick: (id: string) => void;
  // ── the visitor's input ──
  form: StepForm;
  /** gap d: the free places of a shown record (null = no limit), and whether a full one takes waiting entries */
  capacity: { free: (r: JourneyRecord) => number | null; waitlist: boolean; stock: boolean } | null;
  /** gap g: busy periods of the occupancy the page shows (how many, never who), null without one */
  overview: Array<{ from: string; to: string; count: number }> | null;
  /** gap c: the values shown before the send, null while they cannot be computed yet */
  previews: Array<{ field: string; value: number | null }>;
  /** the typed fields, in the plan's order */
  fields: string[];
  /** a send was tried: what is missing may be marked */
  tried: boolean;
  send: (e?: FormEvent) => Promise<void>;
  submit: JourneySubmit;
  // ── after sending ──
  /** the typed answers as sent (kept across a reload) */
  sent: SummaryItem[];
  /** the sent entry is on the waiting list (what the record really carries) — never a promised place */
  waiting: boolean;
  /** the device code the entry carries (a page shows it so the visitor finds it again), null without one */
  code: string | null;
  another: () => void;
  /** the entries so far (the plan's list of the created entity), newest first; [] when the page lists none */
  entries: JourneyRecord[];
  /** the form in steps, null for one form */
  wizard: EntryWizard | null;
  /** the records the visitor may tick for the page's several-records field, with their names */
  choices: { key: string; items: Array<{ id: string; label: string }> } | null;
  /** K2: a main-record field that is a plain choice among a list's records (null for any other field) */
  pickOf: (key: string) => EntryPick | null;
  /** stage 2: the form of the record created first */
  parent: { form: StepForm; fields: string[]; label: string; pickOf: (key: string) => EntryPick | null } | null;
  /** stage 2: the children's list editor */
  children: EntryChildren | null;
  /** a send failed after some parts were saved: what is saved (the retry sends only the rest) */
  partial: string[];
  /** „at least one entry“ — said when a one-card send found the children's list empty */
  childError: string | null;
  /** stage 3: the booking's period — taken periods of the chosen resource, and which resources are taken
   *  in the period chosen so far */
  booking: { from: string; to: string; blocked: OccupancyRange[]; taken: (resourceId: string) => boolean;
    /** `time`: a period by the hour — two date-time inputs, no night calendar; `busy` = the chosen
     *  resource's taken periods on the chosen day, in order */
    unit: 'night' | 'time'; busy: OccupancyRange[] } | null;
}

function holds(rec: JourneyRecord, spec: NonNullable<EntrySpec['subject']>, linkedId: string | null | undefined): boolean {
  if (spec.parentRef && linkedId && fieldRef(rec, spec.parentRef) !== linkedId) return false;
  if (spec.conditions.length === 0) return true;
  const ok = spec.conditions.map(c => {
    const v = (rec.fields as Record<string, unknown>)[c.field];
    if (typeof c.value === 'boolean') return (v === true || v === 'true' || v === 1) === c.value;
    return fieldLookup(rec, c.field)?.key === c.value;
  });
  return spec.mode === 'any' ? ok.some(Boolean) : ok.every(Boolean);
}

/** What this device sent on a page (per page slug + linked record), kept in its storage. */
interface EntrySent {
  /** the record the entry answered (the shown subject), null on a page without one */
  subject: string | null;
  /** the typed answers as sent */
  sent: SummaryItem[];
  at: string;
  /** the entry carries the waiting-list value — the sent state says so and promises no place */
  waiting?: boolean;
}

function readSent(storeKey: string): EntrySent | null {
  try {
    const raw = window.localStorage.getItem(storeKey);
    const v = raw ? (JSON.parse(raw) as Partial<EntrySent>) : null;
    if (!v || typeof v !== 'object' || !Array.isArray(v.sent)) return null;
    return { subject: typeof v.subject === 'string' ? v.subject : null, sent: v.sent as SummaryItem[], at: String(v.at ?? ''), ...(v.waiting === true ? { waiting: true } : {}) };
  } catch {
    return null;
  }
}

function writeSent(storeKey: string, value: EntrySent | null): void {
  try {
    if (value) window.localStorage.setItem(storeKey, JSON.stringify(value));
    else window.localStorage.removeItem(storeKey);
  } catch { /* private mode: the page still works, the sent state lasts until a reload */ }
}

function newestFirst(a: JourneyRecord, b: JourneyRecord): number {
  return (b.createdAt ?? '').localeCompare(a.createdAt ?? '') || b.id.localeCompare(a.id);
}

const NO_STEPS: string[][] = [];
const NO_KEYS: string[] = [];
const NO_TAKEN: Set<string> = new Set();
// before the page's door exists: nothing to read
const NO_PORT = { list: async () => [], count: async () => null, get: async () => null } as unknown as ReadPort;

interface ChildItem { id: string; values: Record<string, unknown>; rows: SummaryItem[] }

/** F3: the sentence of a counting page that could not read its list whole — it never counts from half a list */
const UNCERTAIN_TEXT = 'Diese Seite kann gerade nicht sicher prüfen, ob noch etwas frei ist. Bitte versuche es später noch einmal.';

/** F3: a send's check that hits a list the door cannot hand out whole refuses with that sentence — never
 *  the offline way (reading again gives the same half list) */
function refuseIncomplete(check: () => Promise<string | null>): () => Promise<string | null> {
  return async () => {
    try {
      return await check();
    } catch (e) {
      if (isIncompleteList(e)) return tx(UNCERTAIN_TEXT);
      throw e;
    }
  };
}

export function usePublicEntry({ port, spec, linkedId, draftKey, steps: stepsIn = NO_STEPS, review = false }: UsePublicEntryOptions): PublicEntryView {
  const E = spec.entity as EntityKey;
  const S = spec.subject;
  const visitor = useVisitorKey();
  const subjectList = useLiveList(port, (S?.entity ?? spec.entity) as EntityKey, { enabled: Boolean(S) });
  const entryList = useLiveList(port, E, { enabled: Boolean(spec.entries) });
  const M = spec.multiRef ?? null;
  const multiList = useLiveList(port, (M?.entity ?? spec.entity) as EntityKey, { enabled: Boolean(M) });
  const choices = useMemo(() => (M ? {
    key: M.key,
    items: multiList.records.map(r => ({ id: r.id, label: (M.title ? fieldText(r, M.title) : '') || '—' })),
  } : null), [M, multiList.records]);

  // what this device sent here — the sent state holds while the page shows the record it answered
  const storeKey = `klar:entry:${draftKey}:${linkedId ?? ''}`;
  const [memory, setMemory] = useState<EntrySent | null>(() => readSent(storeKey));
  useEffect(() => { setMemory(readSent(storeKey)); }, [storeKey]);

  // gap a: a slot page reads which records are taken (only the reference of the entries, never who took them)
  const SL = spec.slot ?? null;
  const takenList = useLiveList(port, E, { enabled: Boolean(SL) });
  const taken = useMemo(
    () => (SL ? takenIdsFrom({ entity: E, field: SL.field, statusField: SL.statusField, freeKeys: SL.freeKeys }, takenList.records) : NO_TAKEN),
    [SL, E, takenList.records],
  );

  // gap d: the places the entries take, per shown record (never who took them; a waiting entry takes none)
  const CAP = spec.capacity ?? null;
  // gap e: a stock a tool counts down IS what is left — nothing to count from the entries
  const COUNTED = Boolean(CAP) && CAP?.mode !== 'stock';
  // S2-3: the places may be taken by the CHILDREN (a seat each) — then their list is counted, by their reference
  const CAP_E = (CAP?.of?.entity ?? E) as EntityKey;
  const CAP_REF = CAP?.of?.per ?? spec.shownRef;
  const capList = useLiveList(port, CAP_E, { enabled: COUNTED });
  // this device's own earlier record (`ownRef`): read the list only when the device remembers one
  const OWN = spec.ownRef ?? null;
  const ownList = useLiveList(port, (OWN?.entity ?? E) as EntityKey, { enabled: Boolean(OWN) && ownRecordIds(OWN?.entity ?? '').length > 0 });
  const ownEarlier = OWN ? latestOwnRecord(OWN.entity, ownList.records) : null;
  const ownRefNow = useRef<string | null>(ownEarlier);
  ownRefNow.current = ownEarlier;
  // S2-3: units taken once per shown record (seats) — read off the children, shared with the count when it is theirs
  const U = spec.units ?? null;
  const U_SHARED = Boolean(U) && COUNTED && CAP_E === U?.of;
  const unitList = useLiveList(port, (U?.of ?? E) as EntityKey, { enabled: Boolean(U) && !U_SHARED });
  const unitRows = U_SHARED ? capList.records : unitList.records;
  const unitKey = useCallback((values: Record<string, unknown>): string => (U ? U.keys.map(k => {
    const v = values[k];
    const raw = v && typeof v === 'object' && 'key' in (v as object) ? (v as { key: unknown }).key : v;
    return String(raw ?? '').trim().toLowerCase();
  }).join('\u0001') : ''), [U]);
  const unitText = useCallback((values: Record<string, unknown>): string => (U ? U.keys.map(k => {
    const v = values[k];
    const raw = v && typeof v === 'object' && 'label' in (v as object) ? (v as { label: unknown }).label : v;
    return `${labelOf(U.of as EntityKey, k)} ${String(raw ?? '').trim()}`;
  }).join(', ') : ''), [U]);
  const takenUnits = useCallback((rows: JourneyRecord[], id: string): Map<string, string> => {
    const out = new Map<string, string>();
    if (!U) return out;
    for (const r of rows) {
      if (fieldRef(r, U.per) !== id) continue;
      if (U.statusField && isFreed(r, { statusField: U.statusField, freeKeys: U.freeKeys })) continue;
      out.set(unitKey(r.fields as Record<string, unknown>), unitText(r.fields as Record<string, unknown>));
    }
    return out;
  }, [U, unitKey, unitText]);
  const usedOf = useCallback((rows: JourneyRecord[], id: string): number => {
    if (!CAP || !CAP_REF) return 0;
    let used = 0;
    for (const r of rows) {
      if (fieldRef(r, CAP_REF) !== id) continue;
      const f = r.fields as Record<string, unknown>;
      if (CAP.waitlist && f[CAP.waitlist.field] === CAP.waitlist.value) continue;
      // F2: a cancelled entry takes no place — the slot's reading (`isFreed`)
      if (CAP.free && isFreed(r, CAP.free)) continue;
      used += CAP.quantity ? Number(f[CAP.quantity]) || 0 : 1;
    }
    return used;
  }, [CAP, CAP_REF]);
  // free places of a shown record — null when it names no capacity (no limit)
  const freeOf = useCallback((rec: JourneyRecord, rows: JourneyRecord[] = capList.records): number | null => {
    if (!CAP) return null;
    const raw = (rec.fields as Record<string, unknown>)[CAP.stock];
    const total = typeof raw === 'number' ? raw : Number(raw);
    if (raw === null || raw === undefined || raw === '' || !Number.isFinite(total)) return null;
    return Math.max(0, COUNTED ? total - usedOf(rows, rec.id) : total);
  }, [CAP, COUNTED, capList.records, usedOf]);

  // the records this page may be about: the linked record's, holding the plan's filter — and on a slot
  // page not taken (the one this device took stays, so its sent state still shows it)
  const mine = memory?.subject ?? null;
  const subjects = useMemo(() => {
    if (!S) return [];
    const rows = subjectList.records.filter(r => holds(r, S, linkedId) && (!taken.has(r.id) || r.id === mine)
      // gap d: a full record is not offered — unless a waiting list takes the entry
      && (!CAP || CAP.waitlist || r.id === mine || freeOf(r) !== 0));
    return S.maxRecords === 1 ? rows.slice(0, 1) : rows;
  }, [subjectList.records, S, linkedId, taken, mine, CAP, freeOf]);
  const [picked, setPicked] = useState<string | null>(null);
  const needsPick = subjects.length > 1;
  const remembered = memory !== null && (!S || (memory.subject !== null && subjects.some(r => r.id === memory.subject)));
  const subject = !S ? null
    : remembered ? subjects.find(r => r.id === memory?.subject) ?? null
      : needsPick ? subjects.find(r => r.id === picked) ?? null : subjects[0] ?? null;
  const subjectRef = useRef<JourneyRecord | null>(subject);
  subjectRef.current = subject;
  // stage 3: the taken periods of the chosen resource (the whole entity without a resource)
  const B = spec.booking ?? null;
  const occ = useOccupancy((port ?? NO_PORT) as ReadPort, E, { resource: B?.resource ? subject?.id ?? null : null });

  // ── the visitor's input ──────────────────────────────────────────────────────
  // gap b: a conditional field is asked, checked and sent only while its condition holds — `cond` mirrors
  // the condition fields' values (one render behind the choice, before any click can send)
  const [cond, setCond] = useState<Record<string, unknown>>({});
  const subjectFields = (subject?.fields ?? null) as Record<string, unknown> | null;
  const shownIn = useCallback((key: string, vals: Record<string, unknown>): boolean =>
    whenShown(k => spec.fields.find(f => f.key === k)?.when, key, vals, subjectFields), [spec.fields, subjectFields]);
  const fields = useMemo(() => spec.fields.map(f => f.key).filter(k => shownIn(k, cond)), [spec.fields, shownIn, cond]);
  const required = useMemo(() => Object.fromEntries(spec.fields.map(f => [f.key, f.required && shownIn(f.key, cond)])), [spec.fields, shownIn, cond]);
  // the input steps: the design's, or — for a review or a second record without steps — all fields on one step
  const stepped = stepsIn.length > 1 || review;
  const steps = useMemo(() => (stepsIn.length > 1 ? stepsIn : stepped ? [spec.fields.map(f => f.key)] : NO_STEPS), [stepsIn, stepped, spec.fields]);
  // field → its step: the form's error summary and „Ändern“ read it, the shell's draft keeps it
  const stepOf = useMemo(
    () => (stepped ? Object.fromEntries(steps.flatMap((keys, i) => keys.map(k => [k, i + 1]))) : undefined),
    [steps, stepped],
  );
  const form = useStepForm(E, { fields, required, autoComplete: true, ...(stepOf ? { steps: stepOf } : {}) });
  const condNow = useMemo(() => {
    const out: Record<string, unknown> = {};
    for (const f of spec.fields) {
      if (!f.when || f.when.of === 'subject') continue;
      out[f.when.field] = condValue(form.values[f.when.field]) ?? '';
    }
    return out;
  }, [spec.fields, form.values]);
  const condSig = JSON.stringify(condNow);
  useEffect(() => { setCond(prev => (JSON.stringify(prev) === condSig ? prev : condNow)); },
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [condSig]);
  // stage 2: the record created first, and the children's editor
  const P = spec.parent ?? null;
  const C = spec.children ?? null;
  // F6: the parent's and the children's own conditions — on their own values, one render behind like `cond`
  const [pCond, setPCond] = useState<Record<string, unknown>>({});
  const [cCond, setCCond] = useState<Record<string, unknown>>({});
  const partShown = (part: EntryPart | null, vals: Record<string, unknown>) => (key: string): boolean =>
    !part || whenShown(k => part.fields.find(f => f.key === k)?.when, key, vals, null);
  const pKeys = useMemo(() => (P ? P.fields.map(f => f.key).filter(partShown(P, pCond)) : NO_KEYS), [P, pCond]);
  const cKeys = useMemo(() => (C ? C.fields.map(f => f.key).filter(partShown(C, cCond)) : NO_KEYS), [C, cCond]);
  const parentForm = useStepForm((P?.entity ?? spec.entity) as EntityKey, {
    fields: pKeys, required: Object.fromEntries((P?.fields ?? []).filter(f => pKeys.includes(f.key)).map(f => [f.key, f.required])), autoComplete: true });
  const childForm = useStepForm((C?.entity ?? spec.entity) as EntityKey, {
    fields: cKeys, required: Object.fromEntries((C?.fields ?? []).filter(f => cKeys.includes(f.key)).map(f => [f.key, f.required])) });
  const partCond = (part: EntryPart | null, values: Record<string, unknown>): string =>
    JSON.stringify(Object.fromEntries((part?.fields ?? []).filter(f => f.when).map(f => [f.when!.field, condValue(values[f.when!.field]) ?? ''])));
  // F16: a part's pick of a list the page shows (the article of a position) — one list per part, its records
  // the choice, the picked record's name kept with the value (the review never shows an id)
  const pPickList = useLiveList(port, (P?.fields.find(f => f.pick)?.pick?.entity ?? spec.entity) as EntityKey, { enabled: Boolean(P?.fields.some(f => f.pick)) });
  const cPickList = useLiveList(port, (C?.fields.find(f => f.pick)?.pick?.entity ?? spec.entity) as EntityKey, { enabled: Boolean(C?.fields.some(f => f.pick)) });
  const pickOf = (part: EntryPart | null, of: StepForm, records: JourneyRecord[]) => (key: string): EntryPick | null => {
    const pk = part?.fields.find(f => f.key === key)?.pick;
    if (!pk) return null;
    const options = records.map(r => ({ key: r.id, label: (pk.title ? fieldText(r, pk.title) : '') || '—' }));
    const rec = of.record(key);
    return { ...rec, options, onChange: id => { rec.onChange(id); if (id) of.set(key, id, options.find(o => o.key === id)?.label); } };
  };
  // K2: the main record's plain choices, by the name of the record (the review never shows an id)
  const pickRecords = usePickRecords(port ?? null, spec.fields.flatMap(f => (f.pick ? [f.pick.entity] : [])));
  // a choice that belongs to another: the other's record (the shown record, or another choice's value) and its name
  const parentOf = (on: string): { id: string; name: string } | null => {
    if (on === 'subject') return subject ? { id: subject.id, name: (S?.title ? fieldText(subject, S.title) : '') || entityLabel(S?.entity as EntityKey) } : null;
    const id = form.values[on as keyof typeof form.values];
    if (typeof id !== 'string' || !id) return null;
    const pk = spec.fields.find(x => x.key === on)?.pick;
    const rec = pk ? (pickRecords[pk.entity] ?? []).find(r => r.id === id) : undefined;
    return { id, name: (rec && pk?.title ? fieldText(rec, pk.title) : '') || form.titleOf(on) };
  };
  const parentLabel = (on: string): string => (on === 'subject' ? entityLabel(S?.entity as EntityKey) : form.titleOf(on));
  // the other choice changed: a dependent choice that no longer belongs to it is emptied (never a pair that does not exist)
  const depSig = spec.fields.filter(f => f.pick?.dependsOn).map(f => `${f.key}:${parentOf(f.pick!.dependsOn!.on)?.id ?? ''}:${String(form.values[f.key as keyof typeof form.values] ?? '')}`).join('|');
  useEffect(() => {
    for (const f of spec.fields) {
      const dep = f.pick?.dependsOn;
      const chosen = form.values[f.key as keyof typeof form.values];
      const rows = f.pick ? pickRecords[f.pick.entity] : undefined;
      if (!dep || typeof chosen !== 'string' || !chosen || !rows) continue;
      const rec = rows.find(r => r.id === chosen);
      if (!rec || fieldRef(rec, dep.via) !== (parentOf(dep.on)?.id ?? null)) (form.set as unknown as (k: string, v: unknown) => void)(f.key, null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [depSig, pickRecords]);
  const mainPickOf = (key: string): EntryPick | null => {
    const f = spec.fields.find(x => x.key === key);
    if (!f?.pick) return null;
    const pk = f.pick;
    const loaded = pickRecords[pk.entity];
    const dep = pk.dependsOn ?? null;
    const parent = dep ? parentOf(dep.on) : null;
    const rows = (loaded ?? []).filter(r => !dep || (parent !== null && fieldRef(r, dep.via) === parent.id));
    const options = rows.map(r => ({ key: r.id, label: (pk.title ? fieldText(r, pk.title) : '') || '—' }));
    const rec = form.record(key);
    const note = !loaded ? tx('Wird geladen …')
      : dep && !parent ? tx('Bitte zuerst „{label}“ wählen.').replace('{label}', parentLabel(dep.on))
        : dep && parent && options.length === 0 ? tx('Für „{name}“ gibt es hier nichts zur Auswahl.').replace('{name}', parent.name)
          : undefined;
    return { ...rec, options, required: f.required, ...(note ? { note } : {}), onChange: id => { rec.onChange(id); if (id) (form.set as unknown as (k: string, v: unknown, label?: string) => void)(key, id, options.find(o => o.key === id)?.label); } };
  };
  const pSig = partCond(P, parentForm.values as Record<string, unknown>);
  const cSig = partCond(C, childForm.values as Record<string, unknown>);
  useEffect(() => { setPCond(prev => (JSON.stringify(prev) === pSig ? prev : JSON.parse(pSig))); }, [pSig]);
  useEffect(() => { setCCond(prev => (JSON.stringify(prev) === cSig ? prev : JSON.parse(cSig))); }, [cSig]);
  const [items, setItems] = useState<ChildItem[]>([]);
  const itemsRef = useRef<ChildItem[]>(items);
  itemsRef.current = items;
  const [sendSoon, setSendSoon] = useState(false);
  const childFilled = () => cKeys.some(k => !isEmptyValue(childForm.values[k]));
  const addChild = (): boolean => {
    if (!C) return false;
    if (!childForm.validate(cKeys)) { setChildError(null); return false; }
    // snapshot BEFORE the updater (EF-41): the editor is reset right after
    const item: ChildItem = { id: newRecordKey(), values: childForm.payload(), rows: childForm.summary() };
    const shownNow = subjectRef.current;
    if (U) {
      // S2-3: a unit is taken once — not twice in this list, not one somebody else holds
      const key = unitKey(item.values as Record<string, unknown>);
      const said = unitText(item.values as Record<string, unknown>);
      if (itemsRef.current.some(it => unitKey(it.values as Record<string, unknown>) === key)) {
        setChildError(tx('„{unit}“ steht schon in deiner Liste.').replace('{unit}', said));
        return false;
      }
      if (shownNow && takenUnits(unitRows, shownNow.id).has(key)) {
        setChildError(tx('„{unit}“ ist schon vergeben. Bitte wähle etwas anderes.').replace('{unit}', said));
        return false;
      }
    }
    if (CAP?.of && shownNow) {
      // S2-3: each entry takes a place — no more entries than places left
      const free = freeOf(shownNow);
      if (free !== null && itemsRef.current.length + 1 > free) {
        setChildError(free === 0 ? tx('Ausgebucht — es ist kein Platz mehr frei.') : tx('Es sind nur noch {n} Plätze frei.').replace('{n}', String(free)));
        return false;
      }
    }
    itemsRef.current = [...itemsRef.current, item];
    setItems(itemsRef.current);
    childForm.reset();
    return true;
  };
  const childLabel = C ? entityLabel(C.entity as EntityKey) : '';
  const childrenMissing = tx('Bitte mindestens einen Eintrag „{label}“ hinzufügen.').replace('{label}', childLabel);
  /** the children's part of a check: a filled editor counts as one more entry, at least one entry */
  const checkChildren = (): boolean | string => {
    if (!C) return true;
    if (childFilled() && !addChild()) return false;
    return itemsRef.current.length > 0 ? true : childrenMissing;
  };
  const extrasOf = (x: EntryPart): Record<string, unknown> => ({
    ...(x.keyField ? { [x.keyField]: keyRef.current } : {}),
    ...Object.fromEntries(x.deviceFields.map(k => [k, visitor])),
  });
  const [step, setStep] = useState(1);
  const keyRef = useRef<string>(newRecordKey());
  const waitRef = useRef(false);

  const plan: PlanStep[] = useMemo(() => [
    // the record the main one references comes FIRST (its id is linked into the main record)
    ...(P ? [{ key: 'parent', entity: P.entity as EntityKey, form: parentForm, values: () => extrasOf(P) } as PlanStep] : []),
    {
      key: 'entry',
      entity: E,
      form,
      primary: true,
      values: () => ({
        ...(spec.shownRef && subjectRef.current ? { [spec.shownRef]: subjectRef.current.id } : {}),
        ...(spec.linkRef && !spec.linkRef.preset && linkedId ? { [spec.linkRef.field]: linkedId } : {}),
        ...(spec.keyField ? { [spec.keyField]: keyRef.current } : {}),
        ...Object.fromEntries(spec.deviceFields.map(k => [k, visitor])),
        ...(OWN && ownRefNow.current ? { [OWN.field]: ownRefNow.current } : {}),
        // gap d: an entry that no longer fits goes onto the waiting list (decided at the send's fresh count)
        ...(waitRef.current && spec.capacity?.waitlist ? { [spec.capacity.waitlist.field]: spec.capacity.waitlist.value } : {}),
      }),
      ...(P?.ref ? { link: { [P.ref]: 'parent' } } : {}),
    },
    // the children after the main record, each with its link — keyed by entry, so a retry skips the done ones
    ...(C ? items.map(it => ({
      key: `child-${it.id}`, entity: C.entity as EntityKey,
      values: () => ({ ...it.values, ...extrasOf(C),
        // S2-3: the children's own reference to the shown record — the page's, never asked
        ...(C.subjectRef && subjectRef.current ? { [C.subjectRef]: subjectRef.current.id } : {}) }),
      link: { ...(C.ref ? { [C.ref]: 'entry' } : {}), ...(C.parentRef ? { [C.parentRef]: 'parent' } : {}) },
      review: () => it.rows,
    } as PlanStep)) : []),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [E, spec, linkedId, visitor, items]);

  const submit = useJourneySubmit(port as JourneyPort, plan, {
    draftKey,
    // read fresh at every send and resend: the shown record must still be the linked record's
    // and still hold the filter — never send for a record that changed meanwhile. A failed
    // read throws: offline is the layer's way (saved, sent when back online)
    check: refuseIncomplete(async () => {
      const shown = subjectRef.current;
      if (port && B) {
        // the period must still be free when it is sent — read the taken periods again, never the page's copy
        const values = form.payload() as Record<string, unknown>;
        const from = String(values[B.from] ?? ''), to = String(values[B.to] ?? '');
        const rows = await port.list(E, { fields: [B.from, B.to, B.resource, B.statusField].filter((f): f is string => Boolean(f)) });
        const taken = occupancyFor(E, rows, { resource: B.resource ? shown?.id ?? null : null, times: B.unit === 'time' });
        if (B.unit === 'time' && from && to && !(from.slice(0, 16) < to.slice(0, 16))) {
          return tx('Das Ende muss nach dem Beginn liegen.');
        }
        if (from && to && !(B.unit === 'time' ? periodIsFree(from, to, taken) : rangeIsFree(from, to, taken))) {
          void occ.reload();
          return tx('Dieser Zeitraum ist inzwischen belegt. Bitte wähle einen anderen.');
        }
      }
      if (port && SL && shown) {
        // the slot must still be free when it is sent — read who points at it again, never the page's copy
        const rows = await port.list(E, { fields: [SL.field, SL.statusField].filter((f): f is string => Boolean(f)) });
        if (takenIdsFrom({ entity: E, field: SL.field, statusField: SL.statusField, freeKeys: SL.freeKeys }, rows).has(shown.id)) {
          void takenList.reload();
          return tx('Dieser Termin ist inzwischen vergeben. Bitte wähle einen anderen.');
        }
      }
      let freshKids: JourneyRecord[] | null = null;
      if (port && CAP && shown && spec.shownRef) {
        // the places must still be there when it is sent — count the entries again (gap e: read the stock
        // again), never the page's copy
        const rows = COUNTED ? await port.list(CAP_E, { fields: [CAP_REF, CAP.quantity, CAP.waitlist?.field, CAP.free?.statusField, ...(U_SHARED && U ? U.keys : [])].filter((f): f is string => Boolean(f)) }) : [];
        freshKids = U_SHARED ? rows : null;
        const fresh = COUNTED || !S ? shown : (await port.get(S.entity as EntityKey, shown.id)) ?? shown;
        const free = freeOf(fresh, rows);
        const want = CAP.of ? itemsRef.current.length : CAP.quantity ? Number((form.payload() as Record<string, unknown>)[CAP.quantity]) || 0 : 1;
        waitRef.current = false;
        if (free !== null && want > free) {
          void capList.reload();
          if (!COUNTED) void subjectList.reload();
          if (CAP.waitlist) waitRef.current = true;
          else if (free === 0) return COUNTED ? tx('Inzwischen ausgebucht. Bitte wähle etwas anderes.') : tx('Inzwischen ausverkauft. Bitte wähle etwas anderes.');
          else return (COUNTED ? tx('Es sind nur noch {n} Plätze frei.') : tx('Es sind nur noch {n} vorrätig.')).replace('{n}', String(free));
        }
      }
      if (port && U && shown) {
        // S2-3: every unit of this send must still be free — read the taken ones again, never the page's copy
        const rows = freshKids ?? await port.list(U.of as EntityKey, { fields: [U.per, ...U.keys, U.statusField].filter((f): f is string => Boolean(f)) });
        const gone = takenUnits(rows, shown.id);
        const hit = itemsRef.current.find(it => gone.has(unitKey(it.values as Record<string, unknown>)));
        if (hit) {
          void (U_SHARED ? capList.reload() : unitList.reload());
          return tx('„{unit}“ ist inzwischen vergeben. Bitte wähle etwas anderes.').replace('{unit}', unitText(hit.values as Record<string, unknown>));
        }
      }
      for (const f of spec.fields) {
        // a dependent choice must still belong to the other choice when it is sent — read it again, never the page's copy
        const dep = f.pick?.dependsOn;
        const chosen = (form.payload() as Record<string, unknown>)[f.key];
        if (!port || !dep || !f.pick || typeof chosen !== 'string' || !chosen) continue;
        const want = dep.on === 'subject' ? shown?.id ?? null : (form.payload() as Record<string, unknown>)[dep.on] ?? null;
        const rows = await port.list(f.pick.entity as EntityKey, { fields: [dep.via] });
        const rec = rows.find(r => r.id === chosen);
        if (!rec || fieldRef(rec, dep.via) !== want) {
          (form.set as unknown as (k: string, v: unknown) => void)(f.key, null);
          return tx('„{label}“ passt nicht mehr zur übrigen Auswahl. Bitte wähle neu.').replace('{label}', form.titleOf(f.key));
        }
      }
      if (!port || !S || !shown) return null;
      const now = await port.get(S.entity as EntityKey, shown.id);
      if (now && holds(now, S, linkedId)) return null;
      void subjectList.reload();
      return tx('Das ist inzwischen nicht mehr aktiv. Die Seite wurde aktualisiert.');
    }),
  });

  const [tried, setTried] = useState(false);
  const handled = useRef<unknown>(null);
  useEffect(() => {
    const result = submit.result;
    if (!result || handled.current === result) return;
    handled.current = result;
    const ids = Object.values(result.records).map(r => r.id).filter(Boolean);
    // each record under its OWN entity (until 0.0.625 every id of a send was kept under the main record's
    // entity — the contact's id as an „own request“). An older device's memory still holds such ids;
    // `latestOwnRecord` only ever takes an id the read list shows, so they are never used.
    const entityOf = Object.fromEntries(plan.map(st => [st.key, st.entity]));
    for (const [key, rec] of Object.entries(result.records)) if (rec.id) rememberOwnRecord(String(entityOf[key] ?? E), rec.id);
    if (spec.keyField) rememberSubmission(E, ids, keyRef.current, { linkedId: linkedId ?? null });
    const next: EntrySent = { subject: subjectRef.current?.id ?? null,
      sent: [...(P ? parentForm.summary() : []), ...form.summary(), ...itemsRef.current.flatMap(it => it.rows)],
      at: new Date().toISOString(),
      ...(CAP?.waitlist && (waitRef.current || CAP.waitlist.always) ? { waiting: true } : {}) };
    writeSent(storeKey, next);
    setMemory(next);
    setTried(false);
    if (spec.entries) void entryList.reload();
    if (SL) void takenList.reload();
    if (CAP) void (COUNTED ? capList.reload() : subjectList.reload());
    if (U && !U_SHARED) void unitList.reload();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submit.result]);

  const pickMissing = tx('Bitte wähle zuerst aus, worauf sich dein Eintrag bezieht.');
  // the input steps of the wizard: the record created first, the main record's steps, the children
  const kinds = useMemo<Array<'parent' | 'main' | 'children'>>(
    () => [...(P ? ['parent' as const] : []), ...steps.map(() => 'main' as const), ...(C ? ['children' as const] : [])],
    [P, C, steps]);
  const wizardSteps = useMemo(() => [...(P ? [pKeys] : []), ...steps, ...(C ? [cKeys] : [])], [P, C, steps, pKeys, cKeys]);
  const pickStep = P ? 2 : 1;
  // one step's check: its own fields, the pick on the first main step, the children's list on theirs
  const checkStep = (n: number): boolean | string => {
    const kind = kinds[n - 1];
    if (kind === 'parent') return parentForm.validate(pKeys);
    if (kind === 'children') return checkChildren();
    const ok = form.validate((wizardSteps[n - 1] ?? []).filter(k => fields.includes(k)));
    if (!ok) return false;
    if (n === pickStep && S && !subjectRef.current) { setTried(true); return pickMissing; }
    return true;
  };

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (submit.submitting || remembered) return;
    setTried(true);
    const before = itemsRef.current.length;
    if (stepped) {
      // every step in order — the first incomplete one is shown, its error next to its input
      for (let n = 1; n <= wizardSteps.length; n++) {
        if (checkStep(n) !== true) { setStep(n); return; }
      }
    } else {
      const okParent = P ? parentForm.validate(pKeys) : true;
      const ok = form.validate();
      const kids = checkChildren();
      // a refusal of the editor (a taken unit, no place left) keeps its own sentence
      if (typeof kids === 'string') setChildError(kids);
      if (!okParent || !ok || kids !== true || (S && !subjectRef.current)) return;
    }
    setChildError(null);
    // a child taken from the editor just now is in the plan only after the next render
    if (itemsRef.current.length !== before) { setSendSoon(true); return; }
    await submit.run();
  };
  const [childError, setChildError] = useState<string | null>(null);
  useEffect(() => {
    if (!sendSoon) return;
    setSendSoon(false);
    void submit.run();
  }, [sendSoon, submit]);

  const another = useCallback(() => {
    submit.reset();
    form.reset();
    parentForm.reset();
    childForm.reset();
    itemsRef.current = [];
    setItems([]);
    keyRef.current = newRecordKey();
    handled.current = null;
    // a fresh entry: the steps' draft of the last one is never restored into it
    clearJourneyDraft(draftKey);
    writeSent(storeKey, null);
    setMemory(null);
    setTried(false);
    setStep(1);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submit, form, storeKey, draftKey]);

  const entries = useMemo(() => {
    const by = spec.entries;
    if (!by) return [];
    const want = by.by === 'shown' ? subject?.id ?? null : by.by === 'link' ? linkedId ?? null : null;
    const rows = by.ref && by.by !== 'none' ? entryList.records.filter(r => want !== null && fieldRef(r, by.ref as string) === want) : entryList.records;
    return [...rows].sort(newestFirst);
  }, [entryList.records, spec.entries, subject, linkedId]);

  // gap g: the busy periods of the occupancy list — grouped by period, counted, never named
  const OV = spec.overview ?? null;
  const ovList = useLiveList(port, (OV?.entity ?? spec.entity) as EntityKey, { enabled: Boolean(OV) });
  const overview = useMemo(() => {
    if (!OV) return null;
    const counts = new Map<string, number>();
    for (const r of ovList.records) {
      const f = r.fields as Record<string, unknown>;
      const st = OV.statusField ? String(fieldLookup(r, OV.statusField)?.key ?? f[OV.statusField] ?? '') : '';
      if (st && OV.freeKeys.includes(st)) continue;
      const a = String(f[OV.from] ?? '').slice(0, 10);
      const b = String(f[OV.to] ?? '').slice(0, 10);
      if (!a || !b) continue;
      counts.set(`${a}|${b}`, (counts.get(`${a}|${b}`) ?? 0) + 1);
    }
    return [...counts.entries()].map(([k, count]) => { const [from, to] = k.split('|'); return { from, to, count }; })
      .sort((x, y) => x.from.localeCompare(y.from));
  }, [OV, ovList.records]);

  // gap c: the expected values — the visitor's fields and the shown record, evaluated like a dialog's computed field
  const previews = useMemo(() => (spec.previews ?? []).map(p => {
    const shown = subject && spec.shownRef ? { [spec.shownRef]: `record/${subject.id}` } : {};
    const lists = subject && spec.shownRef ? { [spec.shownRef]: [{ record_id: subject.id, fields: subject.fields }] } : {};
    // F17: a sum over the positions — every entry taken plus the editor when it is filled (it counts as one more)
    const rows = [...items.map(it => it.values), ...(C && cKeys.some(k => !isEmptyValue(childForm.values[k])) ? [childForm.values as Record<string, unknown>] : [])];
    const pickKey = C?.fields.find(f => f.pick)?.key;
    const kidLists = pickKey ? { [pickKey]: cPickList.records.map(r => ({ record_id: r.id, fields: r.fields })) } : {};
    const tree = foldSums(p.tree, inner => rows.reduce((sum, vals) => {
      const refs = pickKey && vals[pickKey] ? { [pickKey]: `record/${String(vals[pickKey])}` } : {};
      return sum + (evalComputed(inner as Computed, { ...vals, ...refs }, { lookupLists: kidLists }) ?? 0);
    }, 0));
    return { field: p.field, value: evalComputed(tree as Computed, { ...form.values, ...shown }, { lookupLists: lists }) };
  }), [spec.previews, spec.shownRef, subject, form.values, items, C, cKeys, childForm.values, cPickList.records]);

  const status: PublicEntryView['status'] =
    !port ? 'loading'
      : S && subjectList.loading && !subjectList.loaded ? 'loading'
        // a slot page never offers a record before it knows which are taken
        : SL && takenList.loading && !takenList.loaded ? 'loading'
        : COUNTED && capList.loading && !capList.loaded ? 'loading'
        : U && !U_SHARED && unitList.loading && !unitList.loaded ? 'loading'
        : S && subjectList.error && !subjectList.loaded ? 'error'
          : remembered ? 'done'
            : S && subjects.length === 0 ? 'empty' : 'form';

  // F3 (`uncertain` of the view): a counting list (taken slots, places, occupancy) could not be read whole —
  // the sentence to show instead of the form; null while the page can count
  const uncertain = (SL && isIncompleteList(takenList.error)) || (COUNTED && isIncompleteList(capList.error)) || (Boolean(U) && !U_SHARED && isIncompleteList(unitList.error))
    || (B && occ.incomplete) ? tx(UNCERTAIN_TEXT) : null;

  return {
    status,
    uncertain,
    reload: () => { void subjectList.reload(); void entryList.reload(); },
    spec, subjects, subject, needsPick, picked, pick: setPicked,
    form, fields, tried, send, submit, previews, overview, pickOf: mainPickOf,
    capacity: CAP ? { free: (r: JourneyRecord) => freeOf(r), waitlist: Boolean(CAP.waitlist), stock: !COUNTED } : null,
    sent: remembered && memory ? memory.sent : [], waiting: Boolean(remembered && memory?.waiting), code: spec.deviceFields.length ? visitor : null, another,
    entries,
    wizard: stepped ? { steps: wizardSteps, step, go: setStep, check: () => checkStep(step), draftKey, review, kinds, pickStep } : null,
    choices,
    parent: P ? { form: parentForm, fields: pKeys, label: entityLabel(P.entity as EntityKey), pickOf: pickOf(P, parentForm, pPickList.records) } : null,
    children: C ? {
      form: childForm, fields: cKeys, pickOf: pickOf(C, childForm, cPickList.records), entries: items.map(it => ({ id: it.id, rows: it.rows })), count: items.length, label: childLabel,
      ...(U && subject ? { taken: [...takenUnits(unitRows, subject.id).values()].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })) } : {}),
      add: () => { const ok = addChild(); if (ok) setChildError(null); return ok; },
      remove: id => { itemsRef.current = itemsRef.current.filter(it => it.id !== id); setItems(itemsRef.current); },
      edit: id => {
        const it = itemsRef.current.find(x => x.id === id);
        if (!it) return;
        itemsRef.current = itemsRef.current.filter(x => x.id !== id);
        setItems(itemsRef.current);
        childForm.reset(it.values as never);
      },
    } : null,
    partial: submit.error && submit.doneCount > 0
      ? plan.slice(0, submit.doneCount).map(st => (st.entity ? entityLabel(st.entity) : st.key))
      : [],
    childError,
    booking: B ? {
      from: B.from, to: B.to, blocked: occ.blocked, unit: B.unit === 'time' ? 'time' : 'night',
      taken: (resourceId: string) => {
        const f = form.values[B.from], t = form.values[B.to];
        if (!f || !t) return false;
        if (B.unit === 'time') {
          const a = String(f).slice(0, 16), b = String(t).slice(0, 16);
          return a < b && !periodIsFree(a, b, occupancyFor(E, occ.records, { resource: B.resource ? resourceId : null, times: true }));
        }
        return !occ.isFree(String(f), String(t), resourceId);
      },
      // a period by the hour: what is taken on the chosen day, for the chosen resource
      busy: B.unit === 'time' && form.values[B.from]
        ? occupancyFor(E, occ.records, { resource: B.resource ? subject?.id ?? null : null, times: true })
          .filter(p => p.start.slice(0, 10) <= String(form.values[B.from]).slice(0, 10) && String(form.values[B.from]).slice(0, 10) <= String(p.end ?? p.start).slice(0, 10))
          .sort((x, y) => x.start.localeCompare(y.start))
        : [],
    } : null,
  };
}
