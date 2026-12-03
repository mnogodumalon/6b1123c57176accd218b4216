/**
 * entries — the plan's ENTRY pages (public-page-design, shape `entry`): a VIEW of `PAGES`
 * (`@/config/pages`, the one spec per page from `orchestrator/pagespec.py`) — no data of its own.
 *
 * A page where a visitor makes ONE entry — feedback on the linked event's active question, a
 * registration through a workshop's door, a plain guest book — is not hand-built: its hook
 * (`@/lib/journey/pages/<Page>`) runs `usePublicEntry` with this spec, and everything the entry
 * carries besides the typed fields is decided in the plan, never by a surface.
 */
import type { EntrySpec } from '@/lib/journey/usePublicEntry';
import { entryView } from '@/lib/journey/pageSpec';
import { PAGES } from './pages';

/** slug → the page's entry pattern. Empty when the plan has no such page. */
export const ENTRIES: Record<string, EntrySpec> = Object.fromEntries(
  Object.entries(PAGES).flatMap(([slug, ps]) => { const e = entryView(ps); return e ? [[slug, e] as const] : []; }),
);
