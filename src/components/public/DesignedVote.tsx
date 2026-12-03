/**
 * DesignedVote — a voting page drawn from its DESIGN (public-page-design).
 *
 * The page's workings come from its generated hook (`use<Page>Page()`), the decisions about
 * its look from the plan's `design` (`src/config/designs.ts`): which head, how the options
 * read (a matrix of everybody, one large card per option, a dense list with bars), whether
 * the names come first or after the choice, how people show (names, a count, not at all),
 * the page's own words, what the closed page says. Every combination the design can express
 * renders here — a design can be unusual, never broken.
 *
 *   export default function TerminAbstimmen() {
 *     return <DesignedVote page={useTerminAbstimmenPage()} design={DESIGNS['termin-abstimmen']} />;
 *   }
 */
import { useEffect, useState, type ReactNode } from 'react';
import { IconCircleCheck, IconLoader2 } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { tx } from '@/i18n';
import { formatDateTime } from '@/lib/formatters';
import type { JourneyRecord, OptionVoteView, VoteSubmission } from '@/lib/journey';
import type { VoteDesign } from '@/config/designs';
import { Bound } from '@/components/blocks/Bound';
import { PublicShell } from '@/components/PublicShell';

/** What a voting page hook returns — every generated `use<Page>Page()` of shape `vote` fits. */
export interface VotePageModel {
  state: 'loading' | 'unavailable' | 'missing-link' | 'empty' | 'open' | 'sent' | 'closed';
  heading: string;
  lead: string;
  facts: Array<{ key: string; label: string; text: string }>;
  vote: OptionVoteView;
  retry(): void;
}

const WIDE = '(min-width: 640px)';

function useWide(): boolean {
  const get = () => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(WIDE).matches;
  const [wide, setWide] = useState(get);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener?.('change', on);
    return () => mq.removeEventListener?.('change', on);
  }, []);
  return wide;
}

export function DesignedVote({ page, design, after }: { page: VotePageModel; design: VoteDesign; after?: ReactNode }) {
  const wide = useWide();
  const v = page.vote;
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
        <Frame><p className="p-6 text-sm sm:p-8" role="alert" data-public-link-invalid="">{tx('Dieser Link ist unvollständig. Bitte öffne den Link, den du bekommen hast.')}</p></Frame>
      </PublicShell>
    );
  }

  const label = (key: string | undefined): string => (key && design.choiceLabels[key]) || v.labelOfChoice(key);
  const full = (o: JourneyRecord): string => { const t = v.titleOf(o); return [t.title, t.subtitle].filter(Boolean).join(', '); };
  const saidYes = (optionId: string): VoteSubmission[] => v.submissions.filter(s => v.answerOf(s, optionId) === v.yesKey);
  const yesKey = v.yesKey;
  const count = (optionId: string, key: string | undefined): number => (key ? v.counts[optionId]?.[key] ?? 0 : 0);
  const most = Math.max(1, ...v.options.map(o => count(o.id, yesKey)));
  const matrixOnWide = design.options === 'matrix' && wide;

  const head = (
    <header className={design.head === 'invitation' ? 'bg-accent px-6 py-7 sm:px-8 sm:py-9' : 'border-b border-border px-6 pb-5 pt-6 sm:px-8 sm:pt-8'} data-design-head={design.head}>
      {design.eyebrow ? <p className="text-sm font-semibold text-accent-foreground">{design.eyebrow}</p> : null}
      <h1 className={`${design.head === 'invitation' ? 'mt-1 text-3xl' : 'text-2xl'} font-semibold leading-tight tracking-tight`}>{page.heading}</h1>
      {design.lead || page.lead ? <p className="mt-2 text-base text-[var(--text-subtle)]">{design.lead || page.lead}</p> : null}
      {facts(page, design).length > 0 ? (
        <ul className="mt-3 flex flex-wrap gap-2" data-design-facts="">
          {facts(page, design).map(f => (
            <li key={f.key} className={`rounded-full px-3 py-1 text-sm ${design.head === 'invitation' ? 'bg-card' : 'bg-muted/60'}`}>
              <span className="sr-only">{f.label}: </span>{f.text}
            </li>
          ))}
        </ul>
      ) : null}
    </header>
  );

  const people = (optionId: string): ReactNode => {
    if (design.people === 'hidden') return null;
    const yes = saidYes(optionId);
    if (design.people === 'count' || yes.length === 0) {
      return <p className="mt-1 text-sm text-muted-foreground" data-vote-tally="">{v.tally(optionId)}</p>;
    }
    const shown = yes.slice(0, 4);
    return (
      <div className="mt-2" data-vote-people="">
        <p className="text-sm text-muted-foreground" data-vote-tally="">{v.tally(optionId)}</p>
        <ul className="mt-1 flex flex-wrap gap-1">
          {shown.map(s => <li key={s.key} className="rounded-full bg-muted/60 px-2 py-0.5 text-xs">{s.label || '—'}</li>)}
          {yes.length > shown.length ? <li className="rounded-full bg-muted/60 px-2 py-0.5 text-xs">+{yes.length - shown.length}</li> : null}
        </ul>
      </div>
    );
  };

  const pick = (optionId: string, stacked: boolean) => (
    <div
      role="radiogroup"
      aria-label={`${v.titleOf(v.options.find(o => o.id === optionId)!).title}: ${tx('deine Antwort')}`}
      aria-invalid={(v.tried && !v.choices[optionId]) || undefined}
      data-vote-option={optionId}
      className={`grid gap-1 ${stacked ? 'grid-cols-1' : ''} ${v.tried && !v.choices[optionId] ? 'rounded-xl ring-2 ring-destructive/40 ring-offset-2 ring-offset-background' : ''}`}
      style={stacked ? undefined : { gridTemplateColumns: `repeat(${v.choiceOptions.length}, minmax(0, 1fr))` }}
    >
      {v.choiceOptions.map(c => {
        const on = v.choices[optionId] === c.key;
        return (
          <button
            key={c.key}
            type="button"
            role="radio"
            data-key={c.key}
            aria-checked={on}
            onClick={() => v.choose(optionId, c.key)}
            className={`min-h-11 rounded-xl border px-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 ${
              on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-card text-foreground hover:border-foreground/40'
            }`}
          >
            {label(c.key)}
          </button>
        );
      })}
    </div>
  );

  const topMark = (o: JourneyRecord): ReactNode => (v.finalId === o.id
    ? <span className="shrink-0 rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">{tx('Finaler Termin')}</span>
    : v.top?.id === o.id ? <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-accent-foreground" data-vote-top="">{tx('Beliebteste')}</span> : null);

  let missingRefSet = false;
  const missingRef = (o: JourneyRecord) => (!v.choices[o.id] && !missingRefSet ? (missingRefSet = true, v.firstMissing) : undefined);

  /** one large card per option — a few options, each worth a look */
  const cards = (input: boolean) => (
    <ol className="flex flex-col gap-3" data-vote-list="" data-design-options="cards">
      {v.options.map(o => {
        const t = v.titleOf(o);
        return (
          <li key={o.id}>
            <div ref={input ? missingRef(o) : undefined} className={`rounded-2xl border bg-card p-4 sm:p-5 ${v.top?.id === o.id || v.finalId === o.id ? 'border-primary' : 'border-border'}`} data-vote-card={o.id}>
              <div className="flex items-baseline justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-lg font-semibold leading-tight">{t.title}</div>
                  {t.subtitle ? <div className="text-sm text-muted-foreground">{t.subtitle}</div> : null}
                </div>
                {topMark(o)}
              </div>
              {people(o.id)}
              {input ? <div className="mt-3">{pick(o.id, false)}</div> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );

  /** a dense list with a bar per option — many options, a quick round */
  const list = (input: boolean) => (
    <ol className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-card" data-vote-list="" data-design-options="list">
      {v.options.map(o => {
        const t = v.titleOf(o);
        return (
          <li key={o.id}>
            <div ref={input ? missingRef(o) : undefined} className="grid gap-2 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,16rem)] sm:items-center sm:gap-4 sm:p-4" data-vote-card={o.id}>
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-semibold">{t.title}</span>
                  {t.subtitle ? <span className="text-sm text-muted-foreground">{t.subtitle}</span> : null}
                  {topMark(o)}
                </div>
                {design.people === 'hidden' ? null : (
                  <>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${Math.round((count(o.id, yesKey) / most) * 100)}%` }} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground" data-vote-tally="">{v.tally(o.id)}</p>
                  </>
                )}
              </div>
              {input ? pick(o.id, false) : null}
            </div>
          </li>
        );
      })}
    </ol>
  );

  /** everybody's answers side by side — the classic table, for a wide screen */
  const matrix = (input: boolean, markName?: string) => (
    <div className="relative" data-vote-matrix="" data-design-options="matrix">
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/40">
              <th scope="col" className="sticky left-0 z-10 max-w-[40vw] bg-muted px-3 py-2 text-left text-xs font-semibold text-muted-foreground">{tx('Teilnehmende')}</th>
              {v.options.map(o => {
                const t = v.titleOf(o);
                const best = v.top?.id === o.id;
                return (
                  <th key={o.id} scope="col" className={`min-w-28 px-3 py-2 text-left align-top text-xs font-semibold ${best || v.finalId === o.id ? 'text-primary' : 'text-foreground'}`} data-vote-top={best || undefined}>
                    <div>{t.title}</div>
                    {t.subtitle ? <div className="font-normal text-muted-foreground">{t.subtitle}</div> : null}
                    {v.finalId === o.id ? <div className="mt-1 font-semibold">{tx('Finaler Termin')}</div> : best ? <div className="mt-1 font-semibold">{tx('Beliebteste')}</div> : null}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {v.submissions.map(s => {
              const own = Boolean(markName) && s.name.toLowerCase() === markName!.toLowerCase();
              return (
                <tr key={s.key} className={`border-b border-border last:border-b-0 ${own ? 'bg-accent/60' : ''}`} data-vote-own={own || undefined}>
                  <th scope="row" className={`sticky left-0 z-10 max-w-[40vw] truncate px-3 py-2 text-left font-medium ${own ? 'bg-accent' : 'bg-card'}`}>{s.label || '—'}</th>
                  {v.options.map(o => {
                    const key = v.answerOf(s, o.id);
                    return <td key={o.id} className={`px-3 py-2 ${key === yesKey ? 'font-semibold text-foreground' : 'text-muted-foreground'}`}>{label(key)}</td>;
                  })}
                </tr>
              );
            })}
            {v.submissions.length === 0 && !input ? (
              <tr><td colSpan={v.options.length + 1} className="px-3 py-4 text-muted-foreground">{tx('Noch hat niemand abgestimmt.')}</td></tr>
            ) : null}
            {input ? (
              <tr className="border-t-2 border-border bg-muted/20" data-vote-input-row="">
                <th scope="row" className="sticky left-0 z-10 max-w-[40vw] bg-muted px-3 py-2 text-left font-semibold">{tx('Deine Antwort')}</th>
                {v.options.map(o => <td key={o.id} className="px-2 py-2 align-top">{pick(o.id, true)}</td>)}
              </tr>
            ) : null}
          </tbody>
          <tfoot>
            <tr className="border-t border-border bg-muted/40 text-xs text-muted-foreground">
              <th scope="row" className="sticky left-0 z-10 max-w-[40vw] bg-muted px-3 py-2 text-left font-semibold">{tx('Summe')}</th>
              {v.options.map(o => <td key={o.id} className="px-3 py-2">{v.tally(o.id)}</td>)}
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );

  /** the options in the design's form; a matrix needs a wide screen and reads as cards on a phone */
  const optionsView = (input: boolean, markName?: string): ReactNode => (
    matrixOnWide ? matrix(input, markName) : design.options === 'list' ? list(input) : cards(input));
  /** who answered what, for reading — folded away where the option view already shows people */
  const everybody = (markName?: string): ReactNode => (v.submissions.length === 0 || design.people === 'hidden' ? null : (
    <details className="rounded-xl" data-vote-others="">
      <summary className="min-h-11 cursor-pointer py-2 text-sm font-medium">{tx('Was die anderen gewählt haben')} ({v.submissions.length})</summary>
      <div className="mt-2">{matrix(false, markName)}</div>
    </details>
  ));

  let body: ReactNode;
  if (page.state === 'empty') {
    body = <p className="text-sm text-muted-foreground" data-vote-empty="">{tx('Für diese Abstimmung gibt es noch keine Auswahl.')}</p>;
  } else if (page.state === 'closed') {
    const final = v.final;
    const yes = final ? saidYes(final.id) : [];
    body = (
      <div className="flex flex-col gap-4" data-vote-state="closed" data-design-closed={design.closed}>
        {design.closed === 'result' && final ? (
          <div className="rounded-2xl bg-accent p-5 text-center sm:p-7">
            <p className="text-sm font-semibold text-accent-foreground">{design.closedTitle || tx('Der Termin steht')}</p>
            <p className="mt-1 text-2xl font-semibold leading-tight">{v.titleOf(final).title}</p>
            {v.titleOf(final).subtitle ? <p className="text-base text-[var(--text-subtle)]">{v.titleOf(final).subtitle}</p> : null}
          </div>
        ) : (
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">{design.closedTitle || tx('Diese Abstimmung ist geschlossen.')}</p>
            {final ? <p className="mt-1 text-lg font-semibold">{tx('Finaler Termin')}: {full(final)}</p> : null}
          </div>
        )}
        {design.closed === 'result' && final && yes.length > 0 && design.people !== 'hidden' ? (
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="font-semibold">{tx('{n} haben zugesagt').replace('{n}', String(yes.length))}</p>
            {design.people === 'names' ? (
              <ul className="mt-2 flex flex-wrap gap-1">{yes.map(s => <li key={s.key} className="rounded-full bg-muted/60 px-2 py-0.5 text-sm">{s.label || '—'}</li>)}</ul>
            ) : null}
          </div>
        ) : null}
        <p className="text-sm text-muted-foreground">{design.closedNote || tx('Die Abstimmung ist beendet. Du musst nichts mehr tun.')}</p>
        {design.closed === 'result' && final ? everybody() : optionsView(false)}
      </div>
    );
  } else if (page.state === 'sent') {
    const last = v.mine[v.mine.length - 1];
    body = (
      <div className="flex flex-col gap-4" data-vote-state="done">
        <div className="rounded-2xl border border-border bg-card p-4 sm:p-5" {...(v.justSent ? { 'data-journey-success': '' } : {})} role="status">
          <div className="flex items-start gap-3">
            <IconCircleCheck size={24} stroke={1.5} className="mt-0.5 shrink-0 text-primary" aria-hidden="true" />
            <h2 className="text-lg font-semibold tracking-tight">
              {v.justSent ? (design.thanks || tx('Danke — deine Antworten sind gespeichert.')) : tx('Du hast schon abgestimmt.')}
            </h2>
          </div>
          {v.mine.slice(v.justSent ? -1 : 0).map((m, i) => (
            <div key={`${m.at}-${i}`} className="mt-3" data-vote-mine="">
              <p className="text-sm text-muted-foreground">{v.justSent ? m.name : `${formatDateTime(m.at) || ''} · ${m.name}`}</p>
              <ul className="mt-1 flex flex-col gap-1 text-sm">
                {v.options.filter(o => m.choices[o.id]).map(o => (
                  <li key={o.id} className="flex justify-between gap-3"><span>{full(o)}</span><span className="font-medium">{label(m.choices[o.id])}</span></li>
                ))}
              </ul>
            </div>
          ))}
          <p className="mt-3 text-xs text-muted-foreground">
            {tx('Etwas falsch? Trage dich noch einmal ein — die Organisatorin oder der Organisator kann die alte Zeile entfernen.')}
          </p>
          <div className="mt-3">
            <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={v.another} data-journey-again="">
              {design.another || tx('Weitere Person eintragen')}
            </Button>
          </div>
        </div>
        {optionsView(false, last?.name)}
        {matrixOnWide ? null : everybody(last?.name)}
      </div>
    );
  } else {
    const names = (
      <div className="grid gap-3 sm:grid-cols-2" data-vote-names="">
        {v.fields.map(k => <Bound key={k} form={v.form} name={k} />)}
      </div>
    );
    const counter = v.chosen < v.options.length
      ? tx('{n} von {m} gewählt').replace('{n}', String(v.chosen)).replace('{m}', String(v.options.length))
      : tx('Alles gewählt');
    const sendButton = (
      <Button type="submit" disabled={v.submit.submitting} className="min-h-11 w-full sm:w-auto" data-journey-confirm="">
        {v.submit.submitting ? <IconLoader2 size={16} stroke={1.5} className="mr-2 animate-spin" aria-hidden="true" /> : null}
        {v.submit.submitting ? tx('Wird gesendet …') : (design.send || tx('Abstimmen'))}
      </Button>
    );
    body = (
      <form onSubmit={e => { void v.send(e); }} noValidate className="flex flex-col gap-4" data-vote-state="form" data-vote-layout={matrixOnWide ? 'matrix' : 'list'}>
        {design.names === 'first' ? names : null}
        {design.question ? <p className="text-base font-medium">{design.question}</p> : null}
        {optionsView(true)}
        {design.names === 'last' ? names : null}
        {v.tried && v.missing.length > 0 ? (
          <p role="alert" className="text-sm text-destructive" data-vote-missing="">{tx('Bitte noch wählen')}: {v.missing.map(full).join(' · ')}</p>
        ) : null}
        {v.askDouble ? (
          <div role="alertdialog" aria-label={tx('Schon abgestimmt')} className="rounded-xl border border-border bg-muted p-3 text-sm" data-vote-double="">
            <p>{tx('{name} hat schon abgestimmt. Trotzdem eine weitere Zeile anlegen?').replace('{name}', v.nameNow())}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="sm" className="min-h-11" onClick={v.confirmDouble}>{tx('Ja, weitere Zeile')}</Button>
              <Button type="button" variant="ghost" size="sm" className="min-h-11" onClick={v.cancelDouble}>{tx('Abbrechen')}</Button>
            </div>
          </div>
        ) : null}
        {v.submit.offline ? (
          <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm" data-vote-offline="">
            {tx('Keine Verbindung — deine Eingaben sind gesichert. Sobald das Netz wieder da ist, senden wir sie automatisch.')}
          </p>
        ) : v.submit.limited ? (
          <p role="status" className="rounded-xl bg-muted px-3 py-2 text-sm">{tx('Gerade viele Teilnehmende — wir senden gleich noch einmal.')}</p>
        ) : v.submit.error ? (
          <p role="alert" className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{v.submit.error.message}</p>
        ) : null}
        {/* the send button stays in reach on a phone: fixed to the bottom edge, above the home bar */}
        <div
          className="sticky bottom-0 z-20 -mx-6 flex flex-col gap-2 border-t border-border bg-card px-6 pt-3 sm:static sm:mx-0 sm:flex-row sm:items-center sm:gap-3 sm:border-0 sm:bg-transparent sm:px-0 sm:pt-0"
          style={{ paddingBottom: wide ? undefined : 'calc(0.75rem + env(safe-area-inset-bottom, 0px))' }}
          data-vote-bar=""
        >
          {sendButton}
          <span className="text-center text-sm text-muted-foreground sm:text-left" aria-live="polite">{counter}</span>
        </div>
        {matrixOnWide ? null : everybody()}
      </form>
    );
  }

  return (
    <PublicShell plain wide={matrixOnWide}>
      <Frame>
        {head}
        <div className="p-6 sm:p-8">{body}</div>
      </Frame>
      {after}
    </PublicShell>
  );
}

function facts(page: VotePageModel, design: VoteDesign): VotePageModel['facts'] {
  return design.facts.map(k => page.facts.find(f => f.key === k)).filter((f): f is VotePageModel['facts'][number] => Boolean(f));
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-[27px] bg-card shadow-lg" data-design-frame="">
      <div className="h-2 bg-primary" aria-hidden="true" />
      {children}
    </div>
  );
}

export default DesignedVote;
