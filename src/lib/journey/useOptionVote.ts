/**
 * useOptionVote — the WORKINGS of a vote, without a single pixel (public-page-design).
 *
 * Everything a voting page does and no surface may rebuild: the options of the link record
 * in their order, one row per submission (never per record, never per name), the counts, the
 * ONE most popular option (most yes, then most maybe, then the earliest), the person's
 * choices kept across a reload, the send (one record per option, checked fresh against the
 * link record's status, saved offline and sent once), the device's memory of what it sent,
 * „the same name again asks first“, the closed state with its result.
 *
 * A surface reads `view.status` and draws that state — the block `OptionVote` is the default
 * surface, a designed page (`src/pages/public/<Page>.tsx`) another.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MutableRefObject } from 'react';
import { locale, tx } from '@/i18n';
import { formatDate, formatDateTime } from '@/lib/formatters';
import { readJourneyExtra, writeJourneyExtra } from './draft';
import { fieldDate, fieldLookup, fieldRef } from './fields';
import { newRecordKey, rememberSubmission } from './ownSubmissions';
import { isIncompleteList, type JourneyPort, type JourneyRecord } from './port';
import { topOne } from './ranking';
import { displayNameOf, optionsOf, type EntityKey } from './rules';
import { submissionsOf, type Submission } from './submissions';
import { useJourneySubmit, type JourneySubmit, type PlanStep } from './useJourneySubmit';
import { useLiveList } from './useLiveList';
import { useStepForm, type StepForm } from './useStepForm';
import { rememberOwnRecord, useVisitorKey } from './visitorKey';
import type { VoteSpec } from './votes';

export interface VoteMine { name: string; at: string; choices: Record<string, string>; ids: string[] }
export interface VoteChoice { key: string; label: string }
export interface VoteTitle { title: string; subtitle?: string }
export type VoteSubmission = Submission<JourneyRecord>;

export interface UseOptionVoteOptions {
  /** The page's door (`createPublicPort(cfg, page)` on a public page). */
  port: JourneyPort | null | undefined;
  /** The page's pattern: `VOTES['<slug>']`. */
  vote: VoteSpec;
  /** The link record (the poll) — options and answers of this record only. */
  parentId?: string | null;
  /** Keeps a half-filled form across a reload; also the device's memory of what it sent. */
  draftKey: string;
  /** Overrules the link record's status (a page that knows better). */
  closed?: boolean;
  /** How an option reads. Default: its date (start – end), else its display name. */
  optionTitle?: (option: JourneyRecord) => VoteTitle;
}

export interface OptionVoteView {
  /** loading · error (the options could not be read) · empty (no options) · closed · done (this device has sent) · form */
  status: 'loading' | 'error' | 'empty' | 'closed' | 'done' | 'form';
  reload: () => void;
  /** the link record, once read */
  parent: JourneyRecord | null;
  options: JourneyRecord[];
  /** the small choice's options, in the structure's order */
  choiceOptions: VoteChoice[];
  /** the choice keys that mean yes / maybe (the winner rule and the counts) */
  yesKey: string;
  maybeKey: string | null;
  labelOfChoice: (key: string | undefined) => string;
  titleOf: (option: JourneyRecord) => VoteTitle;
  /** „3 Ja · 1 Vielleicht“ */
  tally: (optionId: string) => string;
  /** option id → choice key → how many */
  counts: Record<string, Record<string, number>>;
  /** the ONE most popular option, null while nobody said yes or maybe */
  top: JourneyRecord | null;
  /** the decided option — only once the vote is closed */
  finalId: string | null;
  final: JourneyRecord | null;
  /** one row per submission */
  submissions: VoteSubmission[];
  /** what a submission answered for an option */
  answerOf: (submission: VoteSubmission, optionId: string) => string | undefined;
  // ── the person's input ──
  form: StepForm;
  /** the typed fields of the send (names first) */
  fields: string[];
  choices: Record<string, string>;
  choose: (optionId: string, key: string) => void;
  missing: JourneyRecord[];
  chosen: number;
  /** a send was tried: what is missing may be marked */
  tried: boolean;
  /** the same name already sent from this device — ask before a second row */
  askDouble: boolean;
  confirmDouble: () => void;
  cancelDouble: () => void;
  nameNow: () => string;
  send: (e?: FormEvent) => Promise<void>;
  submit: JourneySubmit;
  /** set on the first option still open — a surface scrolls there on a failed send */
  firstMissing: MutableRefObject<HTMLDivElement | null>;
  // ── after sending ──
  /** what this device sent for this link record, oldest first */
  mine: VoteMine[];
  /** true right after a send, false for a returning visitor */
  justSent: boolean;
  another: () => void;
}

function readMine(storeKey: string): VoteMine[] {
  try {
    const raw = window.localStorage.getItem(storeKey);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? (list as VoteMine[]).filter(m => m && typeof m.name === 'string' && m.choices && typeof m.choices === 'object') : [];
  } catch {
    return [];
  }
}

function writeMine(storeKey: string, list: VoteMine[]): void {
  try { window.localStorage.setItem(storeKey, JSON.stringify(list.slice(-20))); } catch { /* private mode: the page still works */ }
}

export function useOptionVote({ port, vote, parentId, draftKey, closed: closedProp, optionTitle }: UseOptionVoteOptions): OptionVoteView {
  const A = vote.answer.entity as EntityKey;
  const O = vote.option.entity as EntityKey;
  const visitor = useVisitorKey();
  const optionList = useLiveList(port, O);
  const answerList = useLiveList(port, A);
  const choiceOptions = useMemo(() => optionsOf(A, vote.answer.choice), [A, vote.answer.choice]);
  const labelOfChoice = useCallback((key: string | undefined) => choiceOptions.find(o => o.key === key)?.label ?? '—', [choiceOptions]);

  // the link record: closed? decided?
  const [parent, setParent] = useState<JourneyRecord | null>(null);
  useEffect(() => {
    let alive = true;
    if (!port || !vote.parent || !parentId) { setParent(null); return; }
    port.get(vote.parent.entity as EntityKey, parentId).then(r => { if (alive) setParent(r); }).catch(() => { /* the lists say what is wrong */ });
    return () => { alive = false; };
  }, [port, vote.parent, parentId]);
  const isClosed = useCallback((rec: JourneyRecord | null): boolean => {
    const p = vote.parent;
    if (!p || !p.statusField || !rec) return false;
    const key = fieldLookup(rec, p.statusField)?.key;
    return Boolean(key && p.closedValues.includes(key));
  }, [vote.parent]);
  const closed = closedProp ?? isClosed(parent);
  // a decision counts only with its status (EF-62): an OPEN record that still carries a final option shows none
  const finalId = closed && parent && vote.parent?.finalField ? fieldRef(parent, vote.parent.finalField) : null;

  const options = useMemo(() => {
    const ref = vote.option.parentRef;
    const rows = optionList.records.filter(o => !ref || !parentId || fieldRef(o, ref) === parentId);
    const start = vote.option.start;
    return [...rows].sort((a, b) => (start ? (fieldDate(a, start) ?? '').localeCompare(fieldDate(b, start) ?? '') : 0) || a.id.localeCompare(b.id));
  }, [optionList.records, vote.option, parentId]);
  const answers = useMemo(() => {
    const ids = new Set(options.map(o => o.id));
    return answerList.records.filter(a => ids.has(fieldRef(a, vote.answer.optionRef) ?? ''));
  }, [answerList.records, options, vote.answer.optionRef]);

  const counts = useMemo(() => {
    const out: Record<string, Record<string, number>> = {};
    for (const a of answers) {
      const id = fieldRef(a, vote.answer.optionRef);
      const key = fieldLookup(a, vote.answer.choice)?.key;
      if (!id || !key) continue;
      (out[id] ??= {})[key] = (out[id][key] ?? 0) + 1;
    }
    return out;
  }, [answers, vote.answer]);
  const top = useMemo(() => topOne(
    options,
    [o => counts[o.id]?.[vote.yes] ?? 0, o => (vote.maybe ? counts[o.id]?.[vote.maybe] ?? 0 : 0)],
    o => (vote.option.start ? fieldDate(o, vote.option.start) : o.id),
  ), [options, counts, vote]);
  // unlisted answers (the plan released no names): nobody's row is shown, only the counts
  const submissions = useMemo(
    // … and with a voter record nobody's name is on an answer (and the voters' list is never read)
    () => (vote.answer.listed === false || vote.voter ? [] : submissionsOf(answers, { names: vote.answer.names })),
    [answers, vote.answer.names, vote.answer.listed, vote.voter],
  );
  const answerOf = useCallback((s: VoteSubmission, optionId: string): string | undefined => {
    const rec = s.records.find(r => fieldRef(r, vote.answer.optionRef) === optionId);
    return rec ? fieldLookup(rec, vote.answer.choice)?.key : undefined;
  }, [vote.answer]);

  const titleOf = useCallback((o: JourneyRecord): VoteTitle => {
    if (optionTitle) return optionTitle(o);
    const start = vote.option.start ? fieldDate(o, vote.option.start) : null;
    if (!start) return { title: displayNameOf(O, o.fields) || '—' };
    const timed = start.length > 10 && !/T00:00(:00)?/.test(start);
    const end = vote.option.end ? fieldDate(o, vote.option.end) : null;
    const day = new Date(start).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' });
    const time = (iso: string) => new Date(iso).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' });
    if (!timed) return { title: day || formatDate(start) || start };
    return { title: day || formatDateTime(start) || start, subtitle: end && end.slice(0, 10) === start.slice(0, 10) ? `${time(start)} – ${time(end)}` : time(start) };
  }, [optionTitle, vote.option, O]);
  const tally = useCallback((id: string): string => {
    const parts = choiceOptions.filter(o => o.key === vote.yes || o.key === vote.maybe).map(o => `${counts[id]?.[o.key] ?? 0} ${o.label}`);
    return parts.join(' · ');
  }, [choiceOptions, counts, vote]);

  // ── the person's input ──────────────────────────────────────────────────────
  // the person: typed fields of the answer — or, with a voter record, the fields of THAT record (asked once)
  const VOTER = vote.voter ?? null;
  const F = (VOTER?.entity ?? A) as EntityKey;
  const personFields = VOTER ? VOTER.fields : vote.answer.fields;
  const personNames = VOTER ? VOTER.names : vote.answer.names;
  const required = useMemo(() => Object.fromEntries((VOTER ? VOTER.required : vote.answer.names).map(k => [k, true])), [VOTER, vote.answer.names]);
  const form = useStepForm(F, { fields: personFields, required });
  const [choices, setChoicesState] = useState<Record<string, string>>(() => readJourneyExtra<Record<string, string>>(draftKey, 'choices') ?? {});
  const choicesRef = useRef(choices);
  const setChoices = useCallback((next: Record<string, string>) => {
    choicesRef.current = next;
    setChoicesState(next);
    writeJourneyExtra(draftKey, 'choices', Object.keys(next).length ? next : null);
  }, [draftKey]);
  const choose = useCallback((optionId: string, key: string) => setChoices({ ...choicesRef.current, [optionId]: key }), [setChoices]);
  const keyRef = useRef<string>(newRecordKey());
  const nameNow = () => personNames.map(k => String(form.get(k) ?? '').trim()).filter(Boolean).join(' ');

  const storeKey = `klar:vote:${draftKey}:${parentId ?? ''}`;
  const [mine, setMine] = useState<VoteMine[]>(() => readMine(storeKey));
  useEffect(() => { setMine(readMine(storeKey)); }, [storeKey]);
  const [mode, setMode] = useState<'form' | 'done'>(() => (readMine(storeKey).length > 0 ? 'done' : 'form'));
  const [justSent, setJustSent] = useState(false);
  const [tried, setTried] = useState(false);
  const [askDouble, setAskDouble] = useState(false);

  const plan: PlanStep[] = useMemo(() => [
    // the voter record FIRST, once (its own step key: a retry after a refused answer never makes a second person)
    ...(VOTER ? [{ key: 'voter', entity: F, form, primary: true,
      values: () => ({
        ...(VOTER.deviceField ? { [VOTER.deviceField]: visitor } : {}),
        ...(VOTER.keyField ? { [VOTER.keyField]: keyRef.current } : {}),
      }) } as PlanStep] : []),
    ...options.map((o, i) => ({
    key: `vote:${o.id}`,
    entity: A,
    ...(VOTER ? { link: { [VOTER.ref]: 'voter' } } : { form }),
    primary: !VOTER && i === 0,
    values: () => ({
      [vote.answer.optionRef]: o.id,
      [vote.answer.choice]: choicesRef.current[o.id],
      ...(vote.answer.parentRef && parentId ? { [vote.answer.parentRef]: parentId } : {}),
      ...(vote.answer.deviceField ? { [vote.answer.deviceField]: visitor } : {}),
      ...(vote.answer.keyField ? { [vote.answer.keyField]: keyRef.current } : {}),
    }),
  } as PlanStep)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [options, A, F, VOTER, vote.answer, parentId, visitor]);

  const submit = useJourneySubmit(port as JourneyPort, plan, {
    draftKey,
    // read fresh at every send and resend: a vote closed meanwhile takes nothing. A failed read
    // throws — offline is the layer's way (saved, sent when back online)
    check: async () => {
      if (!port || !vote.parent || !vote.parent.statusField || !parentId) return null;
      const rec = await port.get(vote.parent.entity as EntityKey, parentId);
      if (!rec) return tx('Diese Abstimmung gibt es nicht mehr.');
      return isClosed(rec) ? tx('Diese Abstimmung ist inzwischen geschlossen.') : null;
    },
  });

  // sent: the device remembers, the form gives way to the closing state
  const handled = useRef<unknown>(null);
  useEffect(() => {
    const result = submit.result;
    if (!result || handled.current === result) return;
    handled.current = result;
    const ids = Object.values(result.records).map(r => r.id).filter(Boolean);
    const entry: VoteMine = { name: nameNow(), at: new Date().toISOString(), choices: { ...choicesRef.current }, ids };
    const next = [...readMine(storeKey), entry];
    writeMine(storeKey, next);
    setMine(next);
    // each record under its own entity (the voter under the voters')
    for (const [key, rec] of Object.entries(result.records)) if (rec.id) rememberOwnRecord(key === 'voter' ? F : A, rec.id);
    if (vote.answer.keyField) rememberSubmission(A, ids, keyRef.current, { linkedId: parentId ?? null });
    setJustSent(true);
    setMode('done');
    setTried(false);
    setAskDouble(false);
    void answerList.reload();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submit.result]);

  const missing = options.filter(o => !choices[o.id]);
  const chosen = options.length - missing.length;
  const firstMissing = useRef<HTMLDivElement | null>(null);

  const run = async (e: FormEvent | undefined, confirmed: boolean) => {
    e?.preventDefault();
    if (submit.submitting || mode !== 'form') return;
    setTried(true);
    const namesOk = form.validate();
    if (!namesOk) return;
    if (missing.length > 0) {
      firstMissing.current?.scrollIntoView?.({ block: 'center', behavior: 'smooth' });
      return;
    }
    const name = nameNow().toLowerCase();
    if (!confirmed && name && mine.some(m => m.name.toLowerCase() === name)) {
      setAskDouble(true);
      return;
    }
    setAskDouble(false);
    await submit.run();
  };

  const another = () => {
    submit.reset();
    form.reset();
    setChoices({});
    keyRef.current = newRecordKey();
    handled.current = null;
    setJustSent(false);
    setTried(false);
    setAskDouble(false);
    setMode('form');
  };

  const status: OptionVoteView['status'] =
    !port || (optionList.loading && !optionList.loaded) ? 'loading'
      : optionList.error && !optionList.loaded ? 'error'
        // F3: the answers could not be read whole — the counts would be wrong; say so, never count half
        : isIncompleteList(answerList.error) ? 'error'
        : options.length === 0 ? 'empty'
          : closed ? 'closed'
            : mode === 'done' ? 'done' : 'form';

  return {
    status,
    reload: () => { void optionList.reload(); void answerList.reload(); },
    parent, options, choiceOptions, yesKey: vote.yes, maybeKey: vote.maybe, labelOfChoice, titleOf, tally, counts, top,
    finalId, final: finalId ? options.find(o => o.id === finalId) ?? null : null,
    submissions, answerOf,
    form, fields: personFields, choices, choose, missing, chosen, tried,
    askDouble, confirmDouble: () => { void run(undefined, true); }, cancelDouble: () => setAskDouble(false),
    nameNow, send: e => run(e, false), submit, firstMissing,
    mine, justSent, another,
  };
}
