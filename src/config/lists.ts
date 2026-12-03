/**
 * lists — the plan's LIST pages (public-page-design, shape `list`): a VIEW of `PAGES` (`@/config/pages`,
 * the one spec per page from `orchestrator/pagespec.py`) — no data of its own: the one entity a page
 * shows, the columns it may show (the grant projects exactly these), its choice, text and place fields.
 * Its hook runs `usePublicList` with it.
 */
import type { ListSpec } from '@/lib/journey/usePublicList';
import { listView } from '@/lib/journey/pageSpec';
import { PAGES } from './pages';

/** slug → the page's list pattern. Empty when the plan has no such page. */
export const LISTS: Record<string, ListSpec> = Object.fromEntries(
  Object.entries(PAGES).flatMap(([slug, ps]) => { const l = listView(ps); return l ? [[slug, l] as const] : []; }),
);
