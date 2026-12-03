/**
 * useFuerSchichtAnmeldenFlow — the plumbing of the flow « Für Schicht anmelden », generated from the plan.
 *
 * Writes `anmeldungen`: asks `schicht`, `fruehere_anmeldung`, `vorname`, `nachname`, `handy`, `email`, `parkplatz_benoetigt`.
 * The hook OWNS: the form(s) with exactly these fields and the plan's required
 * ingredients, one record search per picked field (columns and filter from
 * the plan), and the submit plan with its fixed and derived values. A page
 * that only calls `flow.submit.run()` cannot write a field the plan does not
 * know — there is no way to spell it.
 *
 * YOU decide what a person notices, through the options:
 *   steps     which wizard step asks which field (default: one step per pick,
 *             then one for the typed fields, then "Prüfen" = step 4)
 *   items     how a search hit is displayed per pick (title, subtitle, status …)
 *   initial   prefills for typed fields
 *   messages  the sentence for an empty required field, per field
 *
 *   const flow = useFuerSchichtAnmeldenFlow({
 *     steps: { schicht: 1, fruehere_anmeldung: 2, vorname: 3, nachname: 3, handy: 3, email: 3, parkplatz_benoetigt: 3 },
 *     items: { schicht: r => ({ id: r.id, title: fieldText(r, 'beschreibung') }) },
 *   });
 *   <IntentWizardShell forms={flow.forms} draftKey={flow.draftKey} …>
 *     <EntitySelectStep {...flow.picks.schicht.select} {...flow.pick('schicht')} />
 *     <EntitySelectStep {...flow.picks.fruehere_anmeldung.select} {...flow.pick('fruehere_anmeldung')} />
 *     <Bound form={flow.forms.anmeldungen} name="vorname" />
 *     <Bound form={flow.forms.anmeldungen} name="nachname" />
 *     <Bound form={flow.forms.anmeldungen} name="handy" />
 *     <Bound form={flow.forms.anmeldungen} name="email" />
 *     <Bound form={flow.forms.anmeldungen} name="parkplatz_benoetigt" />
 *     <StepNav onNext={() => flow.validateStep(n)} />
 *     {!flow.submit.done && <SummaryStep forms={flow.formList} submit={flow.submit} />}
 *     {flow.submit.result && <SuccessStep result={flow.submit.result} forms={flow.formList} submit={flow.submit} />}
 *   </IntentWizardShell>
 */
import { useEffect, useRef, useState } from 'react';
import { readJourneyExtra, writeJourneyExtra } from '@/lib/journey/draft';
import { DOOR_PARENTS, nounOne } from '@/config/plan';
import { syncDoorsAfterWrite } from '@/lib/publicDoors';
import {
  useStepForm, useJourneySubmit, useRecordSearch,
  fieldText, fieldLookup, fieldLookups, fieldNumber, fieldDate, fieldRef,
  todayIso, nowIso, isEmptyValue, policyFixedValue, withPickPolicy, usePolicyVersion, refFilter, combineFilters,  type StepForm, type JourneyRecord, type RefContext, type SelectItemLike, type FormValues, type PlanStep,} from '@/lib/journey';
import { servicePort } from '@/services/journeyPort';
import { readOnly } from '@/lib/journey/port';
import { pickHint, whereSentence, type PickWhere } from '@/lib/journey/policy';
import { labelOf, optionsOf, type EntityKey } from '@/lib/journey/rules';
import { entityLabel, displayNameOf } from '@/lib/journey/rules';

export type FuerSchichtAnmeldenFieldKey = 'email' | 'fruehere_anmeldung' | 'handy' | 'nachname' | 'parkplatz_benoetigt' | 'schicht' | 'vorname';

export interface FuerSchichtAnmeldenForms {
  anmeldungen: StepForm<'anmeldungen'>;
}

// Alias so the option generics stay readable.
type Key = FuerSchichtAnmeldenFieldKey;

export interface FuerSchichtAnmeldenFlowOptions {
  /** field → wizard step that asks it; drives „Ändern“ links and answer chips. */
  steps?: Partial<Record<Key, number>>;
  initial?: Partial<Record<Key, unknown>>;
  messages?: Partial<Record<Key, string>>;
  /** How a search hit reads — the card's title/subtitle/status per pick. */
  items?: {
    schicht?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
    fruehere_anmeldung?: (record: JourneyRecord, ctx: RefContext) => SelectItemLike;
  };
  /** A page-side narrowing per pick, on top of the plan's filter (J-3): the
   *  questions of the picked event, the open ones — `r => fieldRef(r, 'veranstaltung') === eventId`. */
  where?: {
    schicht?: (record: JourneyRecord) => boolean;
    fruehere_anmeldung?: (record: JourneyRecord) => boolean;
  };
}

const DEFAULT_STEPS: Record<string, number> = {"email": 3, "fruehere_anmeldung": 2, "handy": 3, "nachname": 3, "parkplatz_benoetigt": 3, "schicht": 1, "vorname": 3};
/** The door a page of this flow reads through — one stable object, no write on it. */
const flowReadPort = readOnly(servicePort);

export const FUERSCHICHTANMELDEN_REVIEW_STEP = 4;

function fromPick<T>(pick: { recordOf(id: string): JourneyRecord | undefined }, form: StepForm, field: string, read: (r: JourneyRecord) => T): T | undefined {
  const id = form.get(field);
  const rec = typeof id === 'string' && id ? pick.recordOf(id) : undefined;
  return rec ? read(rec) : undefined;
}
// local calendar day — the ISO-string of a Date is UTC and flips the date in the evening (J-7)
function isoDaysFromToday(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Returns T, not Partial<T>: a Record's index signature is already "maybe
// absent", and Partial<Record<string, string>> does not assign to the
// Record<string, string> useStepForm wants (tsc, live 23.09.2026 — eight
// errors, one per hook, caught only in the sandbox build).
function only<T extends Record<string, unknown>>(obj: T | undefined, keys: string[]): T | undefined {
  if (!obj) return undefined;
  const out: Record<string, unknown> = {};
  for (const k of keys) if (k in obj) out[k] = obj[k];
  return out as T;
}

function hasValues(form: StepForm): boolean {
  return form.keys.some(k => !isEmptyValue(form.values[k]));
}

export function useFuerSchichtAnmeldenFlow(options: FuerSchichtAnmeldenFlowOptions = {}) {
  const steps = { ...DEFAULT_STEPS, ...(options.steps ?? {}) } as Record<string, number>;
  const anmeldungen = useStepForm('anmeldungen', {
    fields: ["schicht", "fruehere_anmeldung", "vorname", "nachname", "handy", "email", "parkplatz_benoetigt"],
    steps: only(steps, ["schicht", "fruehere_anmeldung", "vorname", "nachname", "handy", "email", "parkplatz_benoetigt"]) as Record<string, number>,
    // the plan builds a value from these — required here, whatever the app's base view says
    required: { schicht: true },
    initial: only(options.initial as FormValues | undefined, ["schicht", "fruehere_anmeldung", "vorname", "nachname", "handy", "email", "parkplatz_benoetigt"]),
    messages: only(options.messages as Record<string, string> | undefined, ["schicht", "fruehere_anmeldung", "vorname", "nachname", "handy", "email", "parkplatz_benoetigt"]),
  });
  const forms: FuerSchichtAnmeldenForms = { anmeldungen };
  // the editor of a list is not a record of its own: the review and the success
  // page read the entries (PlanStep.review), never the half-filled editor
  const formList: StepForm[] = [anmeldungen];
  // The owner's rules after the build (intent-policies.json): a fixed value
  // for a field this flow sets itself, a narrower or wider pick — read at
  // render time, so a change works on the running application.
  usePolicyVersion();
  // a pick that belongs to another pick's record (A9): server filter + its client twin
  const dependsOn = (dep: unknown, field: string) => (typeof dep === 'string' && /^[a-f0-9]{24}$/i.test(dep) ? refFilter(field, dep) : undefined);
  const dependsWhere = (r: JourneyRecord, field: string, dep: unknown) => typeof dep !== 'string' || dep === '' || fieldRef(r, field) === dep;
  const searches = {
    schicht: useRecordSearch(servicePort, 'schichten', withPickPolicy('schicht', {
      searchFields: ["beschreibung"] as never,
      filter: "r.v_beginn >= now()",
      where: (r: JourneyRecord) => ((fieldDate(r, "beginn") ?? '') >= isoDaysFromToday(0)) && (options.where?.schicht?.(r) ?? true),
      toItem: options.items?.schicht as never,
      claim: 'anmeldungen.schicht',
    })),
    fruehere_anmeldung: useRecordSearch(servicePort, 'anmeldungen', withPickPolicy('fruehere_anmeldung', {
      searchFields: ["vorname", "nachname", "handy", "email"] as never,
      // only the anmeldungen of the schicht picked before
      filter: combineFilters(undefined, dependsOn(anmeldungen.get("schicht"), 'schicht')),
      where: (r: JourneyRecord) => (true) && dependsWhere(r, 'schicht', anmeldungen.get("schicht")) && (options.where?.fruehere_anmeldung?.(r) ?? true),
      toItem: options.items?.fruehere_anmeldung as never,
      claim: 'anmeldungen.fruehere_anmeldung',
    })),
  };
  // Whether a pick offers „Neu anlegen“ is the plan's call: off for the record
  // this flow changes, for multi picks, for a catalogue entity and for an
  // entity with its own flow. The page spreads `.select` and writes no `create=`.
  // what the person sees under the search field: the rule that narrows the
  // pick (the owner's, else the plan's) — and the link that changes it
  const hintFor = (key: string, entity: EntityKey, planned: PickWhere | null) => pickHint(key, planned,
    w => whereSentence(w, f => labelOf(entity, f), (f, v) => optionsOf(entity, f).find(o => o.key === String(v))?.label ?? String(v)),
    `#/verwaltung/anwendung?line=intent:fuer-schicht-anmelden:read:${entity}`);
  const picks = {
    schicht: { ...searches.schicht, select: { ...searches.schicht.select, create: true as boolean, hint: hintFor('schicht', 'schichten', {"conditions": [{"field": "beginn", "op": "gte", "value": {"rel": "now"}}], "mode": "all"} as PickWhere | null) } },
    fruehere_anmeldung: { ...searches.fruehere_anmeldung, select: { ...searches.fruehere_anmeldung.select, create: false as boolean, hint: hintFor('fruehere_anmeldung', 'anmeldungen', null as PickWhere | null) } },
  };

  const plan: PlanStep[] = [
    {
      key: 'anmeldungen', entity: 'anmeldungen', form: anmeldungen, label: nounOne('anmeldungen', entityLabel('anmeldungen')), primary: true,    },
  ];

  const submit = useJourneySubmit(servicePort, plan, { draftKey: 'fuer-schicht-anmelden', onSuccess: (r) => {
    // EF-51: a created or changed parent record keeps its pair of doors in step (made, closed, reopened)
    for (const [k, rec] of Object.entries(r.records)) {
      const ent = plan.find(s => s.key === k)?.entity;
      if (ent && Object.values(DOOR_PARENTS).some(d => d.entity === ent)) void syncDoorsAfterWrite(ent, rec.id, rec.fields);
    }
  } });

  // A typed field the plan prefills from the picked record (`user:from_pick`),
  // still the person's to change: filled once, only while empty (PV-12)
  // a path prefill follows the references one record at a time (J-10)
  const followRefs = async (rec: JourneyRecord, hops: [string, EntityKey][]): Promise<JourneyRecord | null> => {
    let cur: JourneyRecord | null = rec;
    for (const [field, entity] of hops) {
      const id: string | null = cur ? fieldRef(cur, field) : null;
      cur = id ? await servicePort.get(entity, id).catch(() => null) : null;
      if (!cur) return null;
    }
    return cur;
  };
  // a reference lands with its name — the review never shows an id
  const prefillRef = (form: StepForm, field: string, entity: EntityKey, id: string | null) => {
    if (!id) return;
    void servicePort.get(entity, id).then(t => {
      if (t && isEmptyValue(form.get(field))) (form.set as (k: string, v: unknown, l?: string) => void)(field, id, displayNameOf(entity, t.fields) || undefined);
    }).catch(() => undefined);
  };
  const prefillFrom = (pickKey: string, rec: JourneyRecord) => {
    if (pickKey === 'fruehere_anmeldung' && isEmptyValue(forms.anmeldungen.get('vorname'))) void followRefs(rec, [["fruehere_anmeldung", "anmeldungen"]] as [string, EntityKey][]).then(end => {
      if (!end || !isEmptyValue(forms.anmeldungen.get('vorname'))) return;
      forms.anmeldungen.prefill('vorname', fieldText(end, 'vorname') ?? '');
    });
    if (pickKey === 'fruehere_anmeldung' && isEmptyValue(forms.anmeldungen.get('nachname'))) void followRefs(rec, [["fruehere_anmeldung", "anmeldungen"]] as [string, EntityKey][]).then(end => {
      if (!end || !isEmptyValue(forms.anmeldungen.get('nachname'))) return;
      forms.anmeldungen.prefill('nachname', fieldText(end, 'nachname') ?? '');
    });
    if (pickKey === 'fruehere_anmeldung' && isEmptyValue(forms.anmeldungen.get('handy'))) void followRefs(rec, [["fruehere_anmeldung", "anmeldungen"]] as [string, EntityKey][]).then(end => {
      if (!end || !isEmptyValue(forms.anmeldungen.get('handy'))) return;
      forms.anmeldungen.prefill('handy', fieldText(end, 'handy') ?? '');
    });
    if (pickKey === 'fruehere_anmeldung' && isEmptyValue(forms.anmeldungen.get('email'))) void followRefs(rec, [["fruehere_anmeldung", "anmeldungen"]] as [string, EntityKey][]).then(end => {
      if (!end || !isEmptyValue(forms.anmeldungen.get('email'))) return;
      forms.anmeldungen.prefill('email', fieldText(end, 'email') ?? '');
    });
    void pickKey; void rec;
  };

  // Opened with `?<field>=<value>` for a field this flow asks — a dashboard
  // link that pre-picks the event, a form that hands the question on (J-2):
  // a typed field takes the value while it is empty (a draft wins), a pick
  // loads the record, takes it into the pick and selects it WITH its name.
  // `initial` with a bare record id gets its name the same way.
  const [linkedParams] = useState(() => new URLSearchParams(window.location.hash.split('?')[1] ?? ''));
  useEffect(() => {
    let on = true;
    const coerce = (form: StepForm, key: string, raw: string): unknown => {
      const kind = form.rules[key]?.kind;
      if (kind === 'number') { const n = Number(raw); return Number.isFinite(n) ? n : raw; }
      if (kind === 'bool') return raw === 'true' || raw === '1' || raw === 'ja';
      return raw;
    };
    { const v = linkedParams.get('vorname'); if (v !== null && isEmptyValue(anmeldungen.get('vorname'))) (anmeldungen.set as (k: string, v: unknown) => void)('vorname', coerce(anmeldungen, 'vorname', v)); }
    { const v = linkedParams.get('nachname'); if (v !== null && isEmptyValue(anmeldungen.get('nachname'))) (anmeldungen.set as (k: string, v: unknown) => void)('nachname', coerce(anmeldungen, 'nachname', v)); }
    { const v = linkedParams.get('handy'); if (v !== null && isEmptyValue(anmeldungen.get('handy'))) (anmeldungen.set as (k: string, v: unknown) => void)('handy', coerce(anmeldungen, 'handy', v)); }
    { const v = linkedParams.get('email'); if (v !== null && isEmptyValue(anmeldungen.get('email'))) (anmeldungen.set as (k: string, v: unknown) => void)('email', coerce(anmeldungen, 'email', v)); }
    { const v = linkedParams.get('parkplatz_benoetigt'); if (v !== null && isEmptyValue(anmeldungen.get('parkplatz_benoetigt'))) (anmeldungen.set as (k: string, v: unknown) => void)('parkplatz_benoetigt', coerce(anmeldungen, 'parkplatz_benoetigt', v)); }
    {
      const cur = forms.anmeldungen.get('schicht');
      const fromLink = linkedParams.get('schicht');
      const unnamed = typeof cur === 'string' && cur !== '' && !forms.anmeldungen.labels[cur] ? cur : null;
      const id = fromLink && isEmptyValue(cur) ? fromLink : unnamed;
      if (id) void servicePort.get('schichten', id).then(rec => {
        if (!on || !rec) return;
        picks.schicht.adopt(rec);
        const name = picks.schicht.labelOf(rec.id) ?? rec.id;
        (forms.anmeldungen.set as (k: string, v: unknown, l?: string) => void)('schicht', rec.id, name);
        prefillFrom('schicht', rec);
      }).catch(() => undefined);
    }
    {
      const cur = forms.anmeldungen.get('fruehere_anmeldung');
      const fromLink = linkedParams.get('fruehere_anmeldung');
      const unnamed = typeof cur === 'string' && cur !== '' && !forms.anmeldungen.labels[cur] ? cur : null;
      const id = fromLink && isEmptyValue(cur) ? fromLink : unnamed;
      if (id) void servicePort.get('anmeldungen', id).then(rec => {
        if (!on || !rec) return;
        picks.fruehere_anmeldung.adopt(rec);
        const name = picks.fruehere_anmeldung.labelOf(rec.id) ?? rec.id;
        (forms.anmeldungen.set as (k: string, v: unknown, l?: string) => void)('fruehere_anmeldung', rec.id, name);
        prefillFrom('fruehere_anmeldung', rec);
      }).catch(() => undefined);
    }
    return () => { on = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once per link
  }, []);

  /** Props for a single-record pick step: {...flow.picks.x.select} {...flow.pick('x')} */
  const pick = (field: FuerSchichtAnmeldenFieldKey) => {
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined; recordOf?(id: string): JourneyRecord | undefined }>)[field];
    return {
      selectedId: (typeof owner.get(field) === 'string' ? (owner.get(field) as string) : null) || null,
      // `field as never` collapsed the conditional SetArgs<E, never> to never and
      // no argument was assignable any more (tsc, live 23.09.2026); widen `set`
      // itself instead — the label stays a required third argument.
      onSelect: (id: string) => {
        (owner.set as (k: string, v: unknown, l?: string) => void)(field, id, search?.labelOf(id));
        const rec = search?.recordOf?.(id);
        if (rec) prefillFrom(field, rec);
      },
    };
  };
  /** Props for a multi-record pick step: {...flow.picks.x.select} {...flow.pickMany('x')} */
  const pickMany = (field: FuerSchichtAnmeldenFieldKey) => {
    const owner = formList.find(f => f.keys.includes(field)) ?? formList[0];
    const search = (picks as Record<string, { labelOf(id: string): string | undefined }>)[field];
    return owner.records(field, id => search?.labelOf(id));
  };
  /** Validate every field the wizard asks in step `n` — for StepNav.onNext. */
  const validateStep = (n: number): boolean =>
    formList.every(f => f.validate(f.keys.filter(k => steps[k] === n)));
  const reset = () => { submit.reset(); formList.forEach(f => f.reset()); };

  return {
    slug: 'fuer-schicht-anmelden' as const,
    draftKey: 'fuer-schicht-anmelden' as const,    entity: 'anmeldungen' as const,
    form: anmeldungen,
    forms, formList, picks, submit, steps,    reviewStep: FUERSCHICHTANMELDEN_REVIEW_STEP,
    pick, pickMany, validateStep, reset,    // the door the hook reads through — for what it does not own: availability
    // (useOccupancy(flow.port, …)), a count (useRecordCount(flow.port, …)). A page
    // importing servicePort next to the hook fails gate 3 (fewo 05.10.2026: the
    // gate taught useOccupancy(servicePort, …) and forbade servicePort at once)
    // READ ONLY (list, count, get): the hook's submit plan is the one way this flow
    // writes — `flow.port.create` / `.update` do not exist, in the type or at runtime.
    port: flowReadPort,
  };
}

export type FuerSchichtAnmeldenFlow = ReturnType<typeof useFuerSchichtAnmeldenFlow>;
