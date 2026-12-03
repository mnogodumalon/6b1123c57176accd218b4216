/**
 * usePublicPage — what EVERY public page needs before it can show anything (public-page-design).
 *
 * The page's runtime config, its door (`createPublicPort`) and the record its link names.
 * A generated page hook (`src/lib/journey/pages/<Page>.ts`) builds on it; no surface loads a
 * config, makes a port or reads the link itself.
 *
 * Not in the `@/lib/journey` barrel: it carries the public door, which the dashboard never loads.
 */
import { useEffect, useMemo, useState } from 'react';
import { loadPublicPagesConfig, type PublicPageConfig, type PublicPagesConfig } from '@/lib/publicClient';
import { createPublicPort, type PublicJourneyPort } from './publicPort';

export interface PublicPageBase {
  /** loading · unavailable (no such page, or not published) · missing-link (opened without its record) · ready */
  status: 'loading' | 'unavailable' | 'missing-link' | 'ready';
  slug: string;
  cfg: PublicPagesConfig | null;
  page: PublicPageConfig | null;
  /** null until `ready` */
  port: PublicJourneyPort | null;
  /** the record the link names (`?<link_param>=<id>`), null for a page without one */
  linkedId: string | null;
  /** the owner's words for the page (Seitenverwaltung) */
  title: string;
  description: string;
}

const RECORD_ID = /^[a-f0-9]{24}$/i;

function linkedIdOf(name: string | undefined): string | null {
  if (!name || typeof window === 'undefined') return null;
  const id = new URLSearchParams(window.location.hash.split('?')[1] ?? '').get(name);
  return id && RECORD_ID.test(id) ? id : null;
}

export function usePublicPage(slug: string): PublicPageBase {
  const [cfg, setCfg] = useState<PublicPagesConfig | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    setLoading(true);
    loadPublicPagesConfig(slug)
      .then(c => { if (alive) { setCfg(c); setLoading(false); } })
      .catch(() => { if (alive) { setCfg(null); setLoading(false); } });
    return () => { alive = false; };
  }, [slug]);
  const page = cfg?.pages[slug] ?? null;
  const port = useMemo(() => (cfg && page ? createPublicPort(cfg, page) : null), [cfg, page]);
  const hash = typeof window !== 'undefined' ? window.location.hash : '';
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const linkedId = useMemo(() => linkedIdOf(page?.link_param?.name), [page, hash]);
  const status: PublicPageBase['status'] = loading ? 'loading'
    : !cfg || !page ? 'unavailable'
      : page.link_param && !linkedId ? 'missing-link' : 'ready';
  return {
    status, slug, cfg, page, port: status === 'ready' ? port : null, linkedId,
    title: page?.title ?? '', description: page?.description ?? '',
  };
}
