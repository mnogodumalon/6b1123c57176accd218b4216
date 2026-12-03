/**
 * DesignedDisplay — a DISPLAY LIST block of a planned public page (K1): a list the visitor reads next to
 * the page's main part (the programme under a registration, the opening hours beside the directory).
 *
 * It shows exactly the columns the plan names for that list (`PAGES[slug].sources`, role `display`) — the
 * door projects nothing else. The door does not sort: the records are ordered by the block's date field,
 * else by the time they were made. No filter, no search, no map — those are the main list's.
 */
import { useMemo } from 'react';
import { tx } from '@/i18n';
import type { DisplayDesign } from '@/config/designs';
import { displayOrder } from '@/lib/journey/displayOrder';
import { useRefNames } from '@/lib/journey/refNames';
import { fieldRef, fieldText } from '@/lib/journey/fields';
import type { JourneyRecord, ReadPort } from '@/lib/journey/port';
import { labelOf, type EntityKey } from '@/lib/journey/rules';
import { useLiveList } from '@/lib/journey/useLiveList';

interface WithPort { base?: { port: ReadPort | null; linkedId?: string | null } }

export function DesignedDisplay({ page, design, entity }: { page: WithPort; design: DisplayDesign; entity: string }) {
  const E = entity as EntityKey;
  const list = useLiveList(page.base?.port ?? null, E, { enabled: Boolean(page.base?.port) });
  // on a page opened for ONE record of its link the block shows what belongs to that record (`design.per`)
  const linkedId = page.base?.linkedId ?? null;
  const records = useMemo(() => displayOrder(design.per ? list.records.filter(r => fieldRef(r, design.per as string) === linkedId) : list.records, design.sort),
    [list.records, design.sort, design.per, linkedId]);
  const details = design.details.filter(k => k !== design.title);
  const names = useRefNames(page.base?.port ?? null, design.refs);
  // a reference column reads as the NAME of its record, never as an id or address
  const value = (r: JourneyRecord, k: string): string => (design.refs?.[k] ? names[k]?.[fieldRef(r, k) ?? ''] ?? '' : fieldText(r, k));
  const waiting = list.loading && !list.loaded;
  return (
    <section className="mt-6 overflow-hidden rounded-[27px] bg-card shadow-lg" data-display={entity} aria-busy={waiting}>
      <div className="flex flex-col gap-4 p-6 sm:p-8">
        <h2 className="text-lg font-semibold tracking-tight">{design.heading}</h2>
        {waiting ? <p className="text-sm text-muted-foreground" data-display-state="loading">{tx('Wird geladen …')}</p>
          : list.error && !list.loaded ? <p className="text-sm text-muted-foreground" role="alert" data-display-state="error">{tx('Das konnte gerade nicht geladen werden.')}</p>
            : records.length === 0 ? <p className="text-sm text-muted-foreground" data-display-state="empty">{design.empty || tx('Hier gibt es noch nichts zu sehen.')}</p>
              : (
                <ul className={design.view === 'cards' ? 'grid gap-3 sm:grid-cols-2' : 'flex flex-col divide-y divide-border'}>
                  {records.map(r => (
                    <li key={r.id} data-display-row={r.id}
                      className={design.view === 'cards' ? 'rounded-2xl border border-border p-4' : 'py-3 first:pt-0 last:pb-0'}>
                      <p className="font-medium">{value(r, design.title) || '—'}</p>
                      {details.length > 0 ? (
                        <dl className="mt-1 flex flex-col gap-0.5 text-sm text-[var(--text-subtle)]">
                          {details.map(k => {
                            const v = value(r, k);
                            return v ? <div key={k} className="flex flex-wrap gap-x-2"><dt>{labelOf(E, k)}</dt><dd className="text-foreground">{v}</dd></div> : null;
                          })}
                        </dl>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
      </div>
    </section>
  );
}

export default DesignedDisplay;
