/**
 * DesignedList — a page visitors only READ, drawn from its DESIGN (public-page-design, shape `list`):
 * a directory, a map of places, the coming dates.
 *
 * The workings come from the page's generated hook (`use<Page>Page()` on `usePublicList`): what it
 * reads (exactly the plan's columns), the search, the filters. This renderer draws the head, the
 * search box, one choice row per filter, the records as cards, a list or a map, and the empty and
 * unavailable frames. It writes nothing.
 *
 *   export default function Atlas() {
 *     return <DesignedList page={useAtlasPage()} design={LIST_DESIGNS['atlas']} />;
 *   }
 */
import type { ReactNode } from 'react';
import { IconSearch } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { tx } from '@/i18n';
import { labelOf, type EntityKey } from '@/lib/journey/rules';
import type { JourneyRecord } from '@/lib/journey';
import type { PublicListView } from '@/lib/journey/usePublicList';
import type { Counters } from '@/lib/journey/useCounters';
import type { ListDesign } from '@/config/designs';
import { ChoiceGroup } from '@/components/blocks/ChoiceGroup';
import { MapWidget } from '@/components/widgets/MapWidget';
import { PublicShell } from '@/components/PublicShell';

/** What a list page hook returns — every generated `use<Page>Page()` of shape `list` fits. */
export interface ListPageModel {
  state: 'loading' | 'unavailable' | 'ready';
  heading: string;
  lead: string;
  list: PublicListView;
  /** the display counters per listed record — absent on a page without a count source */
  counters?: Counters;
  retry(): void;
}

export function DesignedList({ page, design, entity, after }: { page: ListPageModel; design: ListDesign; entity: string; after?: ReactNode }) {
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
  const l = page.list;
  const E = entity as EntityKey;
  const name = (r: JourneyRecord) => l.text(r, design.title) || '—';
  // S2: the display counter — „Noch 7 frei“ with a capacity, „3 belegt“ without one; nothing while the
  // count cannot be read whole (never a number from half a list)
  const counted = (r: JourneyRecord): ReactNode => {
    const c = page.counters;
    if (!c || c.loading || c.uncertain) return null;
    const values = c.of(r, entity);
    if (values.length === 0) return null;
    return (
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-sm font-medium" data-counter="">
        {values.map(v => (
          <span key={v.of} className={v.free === 0 ? 'text-destructive' : 'text-[var(--text-subtle)]'} data-counter-of={v.of}>
            {v.free === null ? tx('{n} belegt').replace('{n}', String(v.taken))
              : v.free === 0 ? tx('Ausgebucht') : tx('Noch {n} frei').replace('{n}', String(v.free))}
          </span>
        ))}
      </p>
    );
  };
  const details = (r: JourneyRecord): ReactNode => (
    <dl className="mt-1 flex flex-col gap-0.5 text-sm">
      {design.details.map(k => {
        const t = l.text(r, k);
        return t ? (
          <div key={k} className="flex flex-wrap gap-x-2">
            <dt className="text-[var(--text-subtle)]">{labelOf(E, k)}</dt>
            <dd className="whitespace-pre-line">{t}</dd>
          </div>
        ) : null;
      })}
    </dl>
  );

  const head = (
    <header className={design.head === 'invitation' ? 'bg-accent px-6 py-7 sm:px-8 sm:py-9' : 'border-b border-border px-6 pb-5 pt-6 sm:px-8 sm:pt-8'} data-design-head={design.head}>
      {design.eyebrow ? <p className="text-sm font-semibold text-accent-foreground">{design.eyebrow}</p> : null}
      <h1 className={`${design.head === 'invitation' ? 'mt-1 text-3xl' : 'text-2xl'} font-semibold leading-tight tracking-tight`}>{page.heading}</h1>
      {design.lead || page.lead ? <p className="mt-2 text-base text-[var(--text-subtle)]">{design.lead || page.lead}</p> : null}
    </header>
  );

  const narrow = (design.search || design.filters.length > 0) ? (
    <div className="flex flex-col gap-3" data-list-narrow="">
      {design.search ? (
        <label className="relative block">
          <span className="sr-only">{tx('Suchen')}</span>
          <IconSearch size={18} stroke={1.5} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <Input type="search" value={l.query} onChange={ev => l.setQuery(ev.target.value)} placeholder={tx('Suchen')} className="min-h-11 pl-9" data-list-search="" />
        </label>
      ) : null}
      {design.filters.map(f => (
        <div key={f} className="flex flex-col gap-1" data-list-filter={f}>
          <span className="text-sm font-medium" id={`filter-${f}-label`}>{labelOf(E, f)}</span>
          <ChoiceGroup
            id={`filter-${f}`}
            aria-labelledby={`filter-${f}-label`}
            value={l.chosen[f] ?? null}
            onChange={v => l.choose(f, v)}
            options={l.options(f)}
            allowClear
          />
        </div>
      ))}
    </div>
  ) : null;

  const records = l.records;
  const empty = (
    <p className="text-sm text-muted-foreground" data-list-empty="">
      {l.total > 0 ? tx('Nichts gefunden. Ändere die Suche oder die Auswahl.') : (design.empty || tx('Hier ist noch nichts eingetragen.'))}
    </p>
  );

  let shown: ReactNode;
  if (records.length === 0) {
    shown = empty;
  } else if (design.view === 'list') {
    shown = (
      <ul className="flex flex-col divide-y divide-border rounded-2xl border border-border bg-card" data-list-records="list">
        {records.map(r => (
          <li key={r.id} className="p-3 sm:p-4" data-list-record={r.id}>
            <p className="font-semibold leading-snug">{name(r)}</p>
            {details(r)}
            {counted(r)}
          </li>
        ))}
      </ul>
    );
  } else {
    const cards = (
      <ul className="grid gap-3 sm:grid-cols-2" data-list-records="cards">
        {records.map(r => (
          <li key={r.id} className="rounded-2xl border border-border bg-card p-4" data-list-record={r.id}>
            <p className="text-lg font-semibold leading-snug">{name(r)}</p>
            {details(r)}
            {counted(r)}
          </li>
        ))}
      </ul>
    );
    if (design.view === 'map') {
      const markers = records.flatMap(r => {
        const p = l.place(r);
        return p ? [{ id: r.id, lat: p.lat, long: p.long, title: name(r), subtitle: p.info || undefined }] : [];
      });
      shown = (
        <div className="flex flex-col gap-4">
          {markers.length > 0 ? (
            <div className="h-80 overflow-hidden rounded-2xl border border-border sm:h-96" data-list-map="">
              <MapWidget markers={markers} />
            </div>
          ) : null}
          {cards}
        </div>
      );
    } else {
      shown = cards;
    }
  }

  return (
    <PublicShell plain>
      <Frame>
        {head}
        <div className="flex flex-col gap-5 p-6 sm:p-8">
          {narrow}
          <p className="text-sm text-muted-foreground" aria-live="polite" data-list-count="">
            {records.length === 1 ? tx('1 Eintrag') : tx('{n} Einträge').replace('{n}', String(records.length))}
          </p>
          {shown}
        </div>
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

export default DesignedList;
