/**
 * usePublicList — the WORKINGS of „visitors look things up“ (public-page-design, shape `list`):
 * a directory, a map of places, the coming dates. Without a single pixel.
 *
 *   const list = usePublicList({ port, spec: LISTS['<slug>'], search: true, filters: ['kategorie'] });
 *
 * It reads the page's ONE list through its door — exactly the plan's columns (the grant's
 * projection; the plan is the release of every field, nothing is added here) — and narrows it in
 * the browser: a search over the listed text fields, one choice per filter field. `LISTS`
 * (`@/config/lists`) is generated from plan + structure (`orchestrator/lists.py`).
 *
 * Not in the `@/lib/journey` barrel (like `usePublicPage`): only a designed list page uses it, and the
 * lanes' index (`.lane-context.md`) stays one read.
 */
import { useMemo, useState } from 'react';
import { tx } from '@/i18n';
import { fieldLookup, fieldRef, fieldText } from './fields';
import type { JourneyPort, JourneyRecord } from './port';
import { optionsOf, type EntityKey } from './rules';
import { matchesSearch } from './search';
import { useLiveList } from './useLiveList';
import { useRefNames } from './refNames';

/** One list page's pattern, generated from plan + structure (`@/config/lists`). */
export interface ListSpec {
  entity: string;
  /** the listed fields a visitor may see — the grant projects exactly these */
  columns: string[];
  /** the field that names a record when the design names none */
  title: string;
  /** listed choice / yes-no fields */
  filterable: string[];
  /** listed text fields */
  searchable: string[];
  /** the listed place, null without one */
  geo: string | null;
  /** the page is opened for ONE record of its link — the list is that record (`linkedId`) */
  linked?: boolean;
  /** reference columns shown by NAME: column → the listed entity and its naming field (a list the page reads anyway) */
  refs?: Record<string, { entity: string; title: string }>;
}

export interface UsePublicListOptions {
  port: JourneyPort | null | undefined;
  spec: ListSpec;
  /** a search box over the text fields (the design's) */
  search?: boolean;
  /** the fields a visitor narrows by (the design's) */
  filters?: string[];
  /** the record the page's link names (a `linked` list shows only it) */
  linkedId?: string | null;
}

export interface PublicListView {
  /** loading · error (the list could not be read) · ready */
  status: 'loading' | 'error' | 'ready';
  /** the records after search and filters */
  records: JourneyRecord[];
  /** how many there are before narrowing */
  total: number;
  query: string;
  setQuery: (q: string) => void;
  /** field → the chosen option key, null = all */
  chosen: Record<string, string | null>;
  choose: (field: string, value: string | null) => void;
  /** the options of a filter field, with their labels */
  options: (field: string) => Array<{ key: string; label: string }>;
  /** a record's value as text — a place by its description */
  text: (r: JourneyRecord, field: string) => string;
  /** a record's place, null without one */
  place: (r: JourneyRecord) => { lat: number; long: number; info: string } | null;
  reload: () => void;
}

const NO_FILTERS: string[] = [];

export function usePublicList({ port, spec, search = false, filters = NO_FILTERS, linkedId = null }: UsePublicListOptions): PublicListView {
  const E = spec.entity as EntityKey;
  const list = useLiveList(port, E);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Record<string, string | null>>({});

  const place = (r: JourneyRecord) => {
    const v = spec.geo ? (r.fields as Record<string, unknown>)[spec.geo] : null;
    if (!v || typeof v !== 'object') return null;
    const p = v as { lat?: unknown; long?: unknown; info?: unknown };
    return typeof p.lat === 'number' && typeof p.long === 'number' ? { lat: p.lat, long: p.long, info: String(p.info ?? '') } : null;
  };
  const names = useRefNames(port ?? null, spec.refs);
  const text = (r: JourneyRecord, field: string): string => {
    if (spec.refs?.[field]) return names[field]?.[fieldRef(r, field) ?? ''] ?? '';      // the name, never an id or address
    if (field === spec.geo) return place(r)?.info ?? '';
    return fieldText(r, field);
  };
  const options = (field: string) => {
    if (spec.filterable.includes(field) && optionsOf(E, field).length === 0) {
      return [{ key: 'true', label: tx('Ja') }, { key: 'false', label: tx('Nein') }];
    }
    return optionsOf(E, field);
  };

  const records = useMemo(() => list.records.filter(r => {
    if (spec.linked && r.id !== linkedId) return false;
    if (search && query.trim() && !matchesSearch(r.fields as Record<string, unknown>, query, spec.searchable)) return false;
    for (const f of filters) {
      const want = chosen[f];
      if (want === null || want === undefined) continue;
      const v = (r.fields as Record<string, unknown>)[f];
      if (want === 'true' || want === 'false') {
        if ((v === true) !== (want === 'true')) return false;
      } else if (fieldLookup(r, f)?.key !== want) return false;
    }
    return true;
  }), [list.records, search, query, filters, chosen, spec.searchable, spec.linked, linkedId]);

  const status: PublicListView['status'] = !port || (list.loading && !list.loaded) ? 'loading'
    : list.error && !list.loaded ? 'error' : 'ready';

  return {
    status, records, total: list.records.length, query, setQuery, chosen,
    choose: (field, value) => setChosen(c => ({ ...c, [field]: value })),
    options, text, place,
    reload: () => { void list.reload(); },
  };
}
