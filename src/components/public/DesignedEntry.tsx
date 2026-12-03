/**
 * DesignedEntry — a page where a visitor makes ONE entry, drawn from its DESIGN
 * (public-page-design, shape `entry`).
 *
 * The page's workings come from its generated hook (`use<Page>Page()` on `usePublicEntry`):
 * which record it is about, what the entry carries, the fresh check before the send. This
 * renderer only draws the states: the head (the linked record), the record the visitor answers
 * about (or a choice when there are several), the form, the entries so far, the closing state
 * with the device code and „another“, the empty and the unavailable frames.
 *
 * A design with `steps` draws the form as a wizard of the layer's own blocks (IntentWizardShell +
 * StepNav): each step its fields, the record to pick on the first, „Senden“ on the last. Which
 * fields a step checks is the hook's (`entry.wizard`), from the same design — a step never asks
 * for an input it does not show. The draft, the focus move and the error summary are the shell's.
 *
 *   export default function Feedback() {
 *     return <DesignedEntry page={useFeedbackPage()} design={ENTRY_DESIGNS['feedback']} />;
 *   }
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { IconArrowLeft, IconCircleCheck, IconLoader2, IconMessageCircle } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { tx } from '@/i18n';
import { formatDate, formatDateTime } from '@/lib/formatters';
import { fieldText, type JourneyRecord } from '@/lib/journey';
import type { PublicEntryView } from '@/lib/journey/usePublicEntry';
import { formatFieldValue } from '@/lib/journey/format';
import { labelOf, type EntityKey } from '@/lib/journey/rules';
import type { EntryDesign } from '@/config/designs';
import { Bound } from '@/components/blocks/Bound';
import { FieldErrorSummary } from '@/components/blocks/FieldErrorSummary';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { ChoiceChecks } from '@/components/blocks/ChoiceChecks';
import { Field } from '@/components/blocks/Field';
import { ChoiceGroup } from '@/components/blocks/ChoiceGroup';
import { ListEntries } from '@/components/blocks/ListEntries';
import { AvailabilityRangePicker } from '@/components/blocks/AvailabilityRangePicker';
import type { StepForm } from '@/lib/journey/useStepForm';
import { PublicShell } from '@/components/PublicShell';

/** What an entry page hook returns — every generated `use<Page>Page()` of shape `entry` fits. */
export interface EntryPageModel {
  state: 'loading' | 'unavailable' | 'missing-link' | 'empty' | 'open' | 'sent';
  heading: string;
  lead: string;
  facts: Array<{ key: string; label: string; text: string }>;
  entry: PublicEntryView;
  retry(): void;
  base: { linkedId: string | null };
}

export function DesignedEntry({ page, design, after }: { page: EntryPageModel; design: EntryDesign; after?: ReactNode }) {
  const e = page.entry;
  const spec = e.spec;
  const thanksRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (page.state === 'sent') thanksRef.current?.focus?.();
  }, [page.state]);

  if (page.state === 'loading') return <PublicShell loading />;
  if (page.state === 'unavailable') {
    return (
      <PublicShell plain>
        <Frame>
          <div className="flex flex-col items-start gap-3 p-6 sm:p-8" role="alert">
            <p className="text-sm">{tx('Die Seite konnte gerade nicht geladen werden.')}</p>
            <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Erneut versuchen')}</Button>
          </div>
        </Frame>
      </PublicShell>
    );
  }
  if (page.state === 'missing-link') {
    return (
      <PublicShell plain>
        <Frame>
          <p className="p-6 text-sm sm:p-8" role="alert" data-public-link-invalid="">
            {page.base.linkedId
              ? tx('Dieser Link ist nicht mehr gültig. Bitte den aktuellen Link oder QR-Code verwenden.')
              : tx('Dieser Link ist unvollständig. Bitte öffne den Link, den du bekommen hast.')}
          </p>
        </Frame>
      </PublicShell>
    );
  }

  const shownFacts = design.facts.map(k => page.facts.find(f => f.key === k)).filter((f): f is EntryPageModel['facts'][number] => Boolean(f));
  const head = (
    <header className={design.head === 'invitation' ? 'bg-accent px-6 py-7 sm:px-8 sm:py-9' : 'border-b border-border px-6 pb-5 pt-6 sm:px-8 sm:pt-8'} data-design-head={design.head}>
      {design.eyebrow ? <p className="text-sm font-semibold text-accent-foreground">{design.eyebrow}</p> : null}
      <h1 className={`${design.head === 'invitation' ? 'mt-1 text-3xl' : 'text-2xl'} font-semibold leading-tight tracking-tight`}>{page.heading}</h1>
      {design.lead || page.lead ? <p className="mt-2 text-base text-[var(--text-subtle)]">{design.lead || page.lead}</p> : null}
      {shownFacts.length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2" data-design-facts="">
          {shownFacts.map(f => (
            <li key={f.key} className={`rounded-full px-3 py-1 text-sm ${design.head === 'invitation' ? 'bg-card' : 'bg-muted/60'}`}>
              <span className="sr-only">{f.label}: </span>{f.text}
            </li>
          ))}
        </ul>
      ) : null}
    </header>
  );

  const S = spec.subject;
  // every visitor field, in the design's order: the named ones first, the rest as planned — never fewer
  const fieldOrder = [...design.fields.filter(k => e.fields.includes(k)), ...e.fields.filter(k => !design.fields.includes(k))];
  const titleOf = (r: JourneyRecord): string => (S && S.title ? fieldText(r, S.title) : '') || '—';
  // gap d: the places a record still has — „noch 3 Plätze frei“, „ausgebucht — Warteliste“
  const placesOf = (r: JourneyRecord): ReactNode => {
    const free = e.capacity?.free(r) ?? null;
    if (free === null) return null;
    const text = e.capacity?.stock
      ? (free > 0 ? tx('Noch {n} vorrätig').replace('{n}', String(free)) : tx('Ausverkauft'))
      : free > 0 ? (free === 1 ? tx('Noch 1 Platz frei') : tx('Noch {n} Plätze frei').replace('{n}', String(free)))
        : e.capacity?.waitlist ? tx('Ausgebucht — Anmeldung auf die Warteliste') : tx('Ausgebucht');
    return <span className={`mt-1 block text-sm font-medium ${free > 0 ? 'text-[var(--text-subtle)]' : 'text-destructive'}`} data-entry-places={free}>{text}</span>;
  };
  const bodyOf = (r: JourneyRecord): ReactNode => (S && S.body.length ? (
    <div className="mt-1 flex flex-col gap-1">
      {S.body.map(k => { const t = fieldText(r, k); return t ? <p key={k} className="whitespace-pre-line text-sm text-[var(--text-subtle)]">{t}</p> : null; })}
      {placesOf(r)}
    </div>
  ) : placesOf(r));

  /** the record the visitor answers about — one card, or a choice when there are several */
  const subject = (): ReactNode => {
    if (!S) return null;
    if (e.needsPick) {
      const groupId = `${spec.entity}-${spec.shownRef ?? 'subject'}`;
      const open = e.tried && !e.subject;
      return (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium" id={`${groupId}-label`}>{tx('Wähle aus, worauf sich dein Eintrag bezieht')}</p>
          <div
            role="radiogroup"
            id={groupId}
            aria-labelledby={`${groupId}-label`}
            aria-required="true"
            aria-invalid={open || undefined}
            className={`flex flex-col gap-2 ${open ? 'rounded-2xl ring-2 ring-destructive/40 ring-offset-2 ring-offset-background' : ''}`}
            data-entry-subjects=""
          >
            {e.subjects.map(r => {
              const on = e.picked === r.id;
              const busy = e.booking?.taken(r.id) ?? false;
              return (
                <button
                  key={r.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => e.pick(r.id)}
                  className={`min-h-11 rounded-2xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
                    on ? 'border-primary bg-accent' : 'border-border bg-card hover:border-foreground/40'
                  }`}
                >
                  <span className="block font-semibold leading-snug">{titleOf(r)}</span>
                  {bodyOf(r)}
                  {busy ? <span className="mt-1 block text-sm font-medium text-destructive" data-entry-taken="">{tx('Im gewählten Zeitraum belegt')}</span> : null}
                </button>
              );
            })}
          </div>
          {open ? <p role="alert" className="text-sm text-destructive">{tx('Bitte wähle zuerst aus, worauf sich dein Eintrag bezieht.')}</p> : null}
        </div>
      );
    }
    const r = e.subject;
    if (!r) return null;
    if (design.subject === 'statement') {
      // the record IS the page's question: its title large, its body under it, no frame
      return (
        <div className="flex flex-col gap-1" data-entry-subject={r.id} data-design-subject="statement">
          <p className="text-2xl font-semibold leading-tight tracking-tight">{titleOf(r)}</p>
          {bodyOf(r)}
        </div>
      );
    }
    return (
      <div className="rounded-2xl bg-muted/50 p-4 sm:p-5" data-entry-subject={r.id} data-design-subject="card">
        <div className="flex items-start gap-3">
          <IconMessageCircle size={22} stroke={1.5} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-lg font-semibold leading-snug">{titleOf(r)}</p>
            {bodyOf(r)}
          </div>
        </div>
      </div>
    );
  };

  /** the entries so far, newest first — as a list, as their number, or not at all */
  // gap g: when it is busy — periods and how many, never who; no „free“ claim (the rule may be per dog, per room)
  const overviewBox = e.overview && e.overview.length > 0 ? (
    <section className="flex flex-col gap-2 rounded-2xl border border-border p-4" data-entry-overview="">
      <h2 className="text-base font-semibold">{tx('Belegung')}</h2>
      <ul className="flex flex-col gap-1 text-sm">
        {e.overview.slice(0, 12).map(p => (
          <li key={`${p.from}-${p.to}`} className="flex flex-wrap justify-between gap-2" data-entry-overview-period="">
            <span>{formatDate(p.from)} – {formatDate(p.to)}</span>
            <span className="text-[var(--text-subtle)]">{p.count === 1 ? tx('1 belegt') : tx('{n} belegt').replace('{n}', String(p.count))}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-[var(--text-subtle)]">{tx('Ob dein Wunschzeitraum möglich ist, sagen wir dir nach deiner Anfrage.')}</p>
    </section>
  ) : null;

  const entriesView = (): ReactNode => {
    if (!spec.entries || spec.entries.columns.length === 0 || design.entries === 'hidden') return null;
    if (design.entries === 'count') {
      return (
        <p className="text-sm text-muted-foreground" data-entry-entries="" data-design-entries="count">
          {e.entries.length === 1 ? tx('Bisher 1 Eintrag') : tx('Bisher {n} Einträge').replace('{n}', String(e.entries.length))}
        </p>
      );
    }
    const cols = spec.entries.columns;
    return (
      <section className="flex flex-col gap-2" data-entry-entries="" data-design-entries="list">
        <h2 className="text-base font-semibold">{tx('Bisherige Einträge')} ({e.entries.length})</h2>
        {e.entries.length === 0 ? (
          <p className="text-sm text-muted-foreground">{tx('Noch gibt es keine Einträge.')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-card">
            {e.entries.slice(0, 50).map(r => (
              <li key={r.id} className="flex flex-col gap-0.5 p-3 sm:p-4">
                {cols.map((k, i) => {
                  const t = fieldText(r, k);
                  if (!t) return null;
                  return i === cols.length - 1 || cols.length === 1
                    ? <p key={k} className="whitespace-pre-line text-sm">{t}</p>
                    : <p key={k} className="text-xs text-muted-foreground"><span className="sr-only">{labelOf(spec.entity as EntityKey, k)}: </span>{t}</p>;
                })}
                {r.createdAt ? <p className="text-xs text-muted-foreground">{formatDateTime(r.createdAt) || ''}</p> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  };

  let body: ReactNode;
  if (e.uncertain && page.state !== 'sent') {
    // F3: the page could not read its count whole — it says so instead of offering what it cannot check
    body = (
      <div className="flex flex-col items-start gap-3" role="alert" data-entry-state="uncertain">
        <p className="text-sm">{e.uncertain}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Neu laden')}</Button>
      </div>
    );
  } else if (page.state === 'empty') {
    body = (
      <div className="flex flex-col items-start gap-3" data-entry-state="empty">
        <p className="text-sm text-muted-foreground">{tx('Gerade gibt es hier nichts zu beantworten. Schau gleich noch einmal vorbei.')}</p>
        <Button type="button" variant="outline" className="min-h-11" onClick={page.retry}>{tx('Neu laden')}</Button>
      </div>
    );
  } else if (page.state === 'sent') {
    body = (
      <div className="flex flex-col gap-4" data-entry-state="done">
        <div ref={thanksRef} tabIndex={-1} className="rounded-2xl border border-border bg-card p-4 outline-none sm:p-5" data-journey-success="" role="status">
          <div className="flex items-start gap-3">
            <IconCircleCheck size={24} stroke={1.5} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
            {/* the sent state says what the record carries: on the waiting list, the design's thanks would promise a place */}
            <h2 className="text-lg font-semibold tracking-tight" data-entry-waiting={e.waiting ? '' : undefined}>
              {e.waiting ? tx('Danke — dein Eintrag steht auf der Warteliste.') : design.thanks || tx('Danke — dein Eintrag ist gespeichert.')}
            </h2>
          </div>
          {e.subject ? <p className="mt-2 text-sm text-muted-foreground">{titleOf(e.subject)}</p> : null}
          {e.sent.length > 0 ? (
            <dl className="mt-3 flex flex-col gap-1 text-sm" data-entry-sent="">
              {e.sent.map(row => (
                <div key={row.key} className="flex flex-col gap-0.5 sm:flex-row sm:gap-3">
                  <dt className="text-muted-foreground sm:w-40 sm:shrink-0">{row.label}</dt>
                  <dd className="whitespace-pre-line font-medium">{row.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {design.code === 'show' && e.code ? (
            <p className="mt-3 text-sm" data-entry-code="">
              {tx('Dein Kürzel')}: <span className="rounded-md bg-muted px-2 py-0.5 font-mono font-semibold tracking-widest">{e.code}</span>
            </p>
          ) : null}
          <div className="mt-4">
            <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={e.another} data-journey-again="">
              {design.another || tx('Weiteren Eintrag machen')}
            </Button>
          </div>
        </div>
        {entriesView()}
      </div>
    );
  } else {
    const fieldGrid = (keys: string[], of: StepForm = e.form, pickOf?: (key: string) => ReturnType<NonNullable<typeof e.children>['pickOf']>): ReactNode => (keys.length > 0 ? (
      <div className="grid gap-3 sm:grid-cols-2" data-entry-fields="">
        {keys.map(k => {
          if (of === e.form && !e.fields.includes(k)) return null;               // gap b: its condition does not hold
          if (of === e.form && e.booking && e.booking.unit !== 'time' && k === e.booking.to) return null;     // drawn with its start
          if (of === e.form && e.booking && e.booking.unit !== 'time' && k === e.booking.from) {
            // the booked period: ONE calendar, the chosen resource's taken periods greyed out
            return (
              <Field key={k} form={of} name={k} label={design.labels[k] || tx('Zeitraum')} className="sm:col-span-2">
                <div data-range-keys={`${e.booking.from} ${e.booking.to}`}>
                  <AvailabilityRangePicker {...of.range(e.booking.from, e.booking.to, { blocked: e.booking.blocked })} />
                </div>
              </Field>
            );
          }
          if (of === e.form && e.choices && k === e.choices.key) {
            // several records of a list the page shows: one checkbox each, their names from the list
            return (
              <Field key={k} form={e.form} name={k} label={design.labels[k] || undefined} className="sm:col-span-2">
                <ChoiceChecks
                  {...e.form.records(k, id => e.choices?.items.find(o => o.id === id)?.label)}
                  options={e.choices.items.map(o => ({ key: o.id, label: o.label }))}
                />
              </Field>
            );
          }
          const pk = (pickOf ?? (of === e.form ? e.pickOf : undefined))?.(k);
          if (pk) {
            // F16: a position's pick of a list the page shows — its records as the choice, by name
            return (
              <Field key={k} form={of} name={k} label={of === e.form ? design.labels[k] || undefined : undefined} className="sm:col-span-2">
                <ChoiceGroup id={pk.id} value={pk.value} onChange={pk.onChange} invalid={pk.invalid} options={pk.options} required={pk.required ?? true} />
                {pk.note ? <p className="mt-1 text-sm text-[var(--text-subtle)]" data-entry-pick-note={k}>{pk.note}</p> : null}
              </Field>
            );
          }
          const kind = of.rules[k]?.kind;
          const wide = kind === 'textarea' || kind === 'lookup' || kind === 'bool' || kind === 'geo' || kind === 'file';
          const own = of === e.form;          // the design words the MAIN record's fields
          return (
            <Bound
              key={k}
              form={of}
              name={k}
              label={own ? design.labels[k] || undefined : undefined}
              placeholder={own ? design.placeholders[k] || undefined : undefined}
              className={wide ? 'sm:col-span-2' : undefined}
              rows={4}
            />
          );
        })}
      </div>
    ) : null);
    // stage 2: the record created first, and the children's list
    const parentPart = e.parent ? (
      <section className="flex flex-col gap-3" data-entry-part="parent">
        <h2 className="text-base font-semibold">{e.parent.label}</h2>
        {fieldGrid(e.parent.fields, e.parent.form, e.parent.pickOf)}
      </section>
    ) : null;
    // S2-3: what the editor refused (a taken unit, no place left) and the units taken already — said, never who
    const kidsNote = e.children ? (
      <>
        {e.childError ? <p role="alert" className="text-sm text-destructive" data-entry-child-error>{e.childError}</p> : null}
        {e.children.taken && e.children.taken.length > 0 ? (
          <details className="text-sm text-[var(--text-subtle)]" data-entry-taken-units={e.children.taken.length}>
            <summary className="min-h-11 cursor-pointer py-2">{tx('Schon vergeben: {n}').replace('{n}', String(e.children.taken.length))}</summary>
            <p className="pb-2">{e.children.taken.join(' · ')}</p>
          </details>
        ) : null}
      </>
    ) : null;
    const childrenPart = e.children ? (
      <section className="flex flex-col gap-3" data-entry-part="children">
        <h2 className="text-base font-semibold">{e.children.label}</h2>
        <ListEntries list={e.children}>{fieldGrid(e.children.fields, e.children.form, e.children.pickOf)}</ListEntries>
        {kidsNote}
      </section>
    ) : null;
    // a period by the hour: what is taken on the chosen day for the chosen resource — a plain list, never who
    const busyBox = e.booking && e.booking.unit === 'time' && e.booking.busy.length > 0 ? (
      <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm" data-entry-busy="" aria-live="polite">
        <p className="font-medium">{tx('An diesem Tag schon belegt')}</p>
        <ul className="mt-1 flex flex-col gap-0.5">
          {e.booking.busy.map(p => (
            <li key={`${p.start}-${p.end}`} data-entry-busy-period="">{formatDateTime(p.start) || p.start} – {formatDateTime(p.end ?? p.start) || p.end}</li>
          ))}
        </ul>
      </div>
    ) : null;
    // gap c: what the record will cost/amount to — computed here, set by the application after the send
    const previewBox = e.previews.some(p => p.value !== null) ? (
      <div className="rounded-xl border border-border bg-muted/40 p-3 text-sm" data-entry-preview="" aria-live="polite">
        {e.previews.filter(p => p.value !== null).map(p => (
          <p key={p.field} className="flex flex-wrap justify-between gap-2">
            <span>{tx('Voraussichtlich')} · {labelOf(spec.entity as EntityKey, p.field)}</span>
            <span className="font-semibold" data-entry-preview-value={p.field}>{formatFieldValue(spec.entity as EntityKey, p.field, p.value)}</span>
          </p>
        ))}
        <p className="mt-1 text-xs text-[var(--text-subtle)]">{tx('Der endgültige Wert wird nach dem Absenden festgelegt.')}</p>
      </div>
    ) : null;
    const partialState = e.partial.length > 0 ? (
      <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm" data-entry-partial="">
        {tx('Schon gespeichert: {parts}. „Senden“ schickt nur den Rest — nichts doppelt.').replace('{parts}', e.partial.join(', '))}
      </p>
    ) : null;
    const sendState = e.submit.offline ? (
      <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm" data-entry-offline="">
        {tx('Keine Verbindung — deine Eingaben sind gesichert. Sobald das Netz wieder da ist, senden wir sie automatisch.')}
      </p>
    ) : e.submit.limited ? (
      <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm">{tx('Gerade sind viele gleichzeitig hier — wir senden gleich noch einmal.')}</p>
    ) : e.submit.error ? (
      <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{e.submit.error.message}</p>
    ) : null;
    const sendButton = (
      <Button type="submit" disabled={e.submit.submitting} className="min-h-11 w-full sm:w-auto" data-journey-confirm="">
        {e.submit.submitting ? <IconLoader2 size={16} stroke={1.5} className="mr-2 animate-spin" aria-hidden="true" /> : null}
        {e.submit.submitting ? tx('Wird gesendet …') : (design.send || tx('Senden'))}
      </Button>
    );
    const W = e.wizard;
    body = W ? (
      <div className="flex flex-col gap-6">
        {overviewBox}
        {/* the one record the entry answers stays in view on every step; a choice of several is step 1's */}
        {e.needsPick ? null : subject()}
        {design.question ? <p className="text-base font-medium">{design.question}</p> : null}
        <IntentWizardShell currentStep={W.step} onStepChange={W.go} forms={[e.form]} draftKey={W.draftKey} back={false} surface="plain">
          {W.steps.map((keys, i) => {
            const n = i + 1;
            const kind = W.kinds[i];
            const mainIndex = W.kinds.slice(0, i).filter(k => k === 'main').length;
            // the last INPUT step sends — unless „Alles richtig?“ follows, whose confirm sends
            const last = n === W.steps.length && !W.review;
            const title = kind === 'parent' ? e.parent?.label ?? '' : kind === 'children' ? e.children?.label ?? ''
              : design.steps[mainIndex]?.title || (W.kinds.filter(k => k === 'main').length === 1 ? tx('Deine Angaben') : tx('Schritt {n}').replace('{n}', String(n)));
            return (
              <WizardStep key={`step-${n}`} label={title}>
                <form
                  onSubmit={ev => {
                    if (last) { void e.send(ev); return; }
                    // Enter in a field of an earlier step moves on like „Weiter“ — it never sends half an entry
                    ev.preventDefault();
                    ev.currentTarget.querySelector<HTMLButtonElement>('[data-journey-next]')?.click();
                  }}
                  noValidate
                  className="flex flex-col gap-4"
                  data-entry-state="form"
                  data-entry-step={n}
                >
                  {n === W.pickStep && e.needsPick ? subject() : null}
                  {kind === 'parent' && e.parent ? fieldGrid(keys, e.parent.form, e.parent.pickOf)
                    : kind === 'children' && e.children ? <><ListEntries list={e.children}>{fieldGrid(keys, e.children.form, e.children.pickOf)}</ListEntries>{kidsNote}</>
                    : fieldGrid(keys)}
                  {last ? (
                    <>
                      {busyBox}
                {previewBox}
                      {partialState}
                      {sendState}
                      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
                        <Button type="button" variant="ghost" className="min-h-11 gap-1.5" onClick={() => W.go(n - 1)} data-journey-back="">
                          <IconArrowLeft size={16} aria-hidden="true" />{tx('Zurück')}
                        </Button>
                        {sendButton}
                      </div>
                    </>
                  ) : (
                    <StepNav onNext={W.check} nextStepLabel={n === W.steps.length ? tx('Prüfen')
                      : W.kinds[i + 1] === 'main' ? design.steps[mainIndex + (kind === 'main' ? 1 : 0)]?.title || undefined
                      : W.kinds[i + 1] === 'children' ? e.children?.label : undefined} />
                  )}
                </form>
              </WizardStep>
            );
          })}
          {W.review ? (
            <WizardStep key="review" label={tx('Prüfen')}>
              <div className="flex flex-col gap-4">
                <SummaryStep
                  forms={e.parent ? [e.parent.form, e.form] : [e.form]}
                  submit={e.submit}
                  confirmLabel={design.send || undefined}
                  items={[
                    ...(e.subject ? [{ key: 'subject', label: tx('Worauf sich dein Eintrag bezieht'), value: titleOf(e.subject), ...(e.needsPick ? { step: W.pickStep } : {}) }] : []),
                    ...(e.children ? e.children.entries.flatMap(en => en.rows.map(r => ({ ...r, key: `${en.id}:${r.key}`, step: W.kinds.indexOf('children') + 1 }))) : []),
                  ]}
                />
                {busyBox}
                {previewBox}
                {partialState}
                {sendState}
              </div>
            </WizardStep>
          ) : null}
        </IntentWizardShell>
        {entriesView()}
      </div>
    ) : (
      <div className="flex flex-col gap-6">
        {overviewBox}
        <form onSubmit={ev => { void e.send(ev); }} noValidate className="flex flex-col gap-4" data-entry-state="form">
          {subject()}
          {design.question ? <p className="text-base font-medium">{design.question}</p> : null}
          {e.tried ? <FieldErrorSummary forms={[...(e.parent ? [e.parent.form] : []), e.form, ...(e.children ? [e.children.form] : [])]} /> : null}
          {parentPart}
          {fieldGrid(fieldOrder)}
          {childrenPart}
          {busyBox}
                {previewBox}
          {partialState}
          {sendState}
          <div>{sendButton}</div>
        </form>
        {entriesView()}
      </div>
    );
  }

  return (
    <PublicShell plain>
      <Frame>
        {head}
        <div className="p-6 sm:p-8">{body}</div>
      </Frame>
      {after}
    </PublicShell>
  );
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[27px] bg-card shadow-lg" data-design-frame="">
      <div className="h-2 bg-primary" aria-hidden="true" />
      {children}
    </div>
  );
}

export default DesignedEntry;
