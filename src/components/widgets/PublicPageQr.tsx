/**
 * widgets/PublicPageQr.tsx — the QR code and link of a public page about ONE record.
 *
 * @since 2026-11-04 (Abnahme 5: the beamer QR encoded a record's seeded link field)
 *
 *   <PublicPageQr entity="veranstaltungen" recordId={v.record_id} size="34vh" />
 *   const { link } = usePublicPageLink('veranstaltungen', v.record_id);
 *
 * The link is BUILT from the published page whose `link_param` names the entity
 * (public-pages.json — a kept or renamed slug cannot drift): `{origin}{path}
 * #/public/<slug>?<param>=<record id>`, the link the page admin's QR dialog
 * hands out. Never read it from a record's field (check-dashboard gate 27).
 */
import { useEffect, useMemo, useState } from 'react';
import { forgetPublicPagesConfig, loadPublicPagesConfig, type PublicPagesConfig } from '@/lib/publicClient';
import { tx } from '@/i18n';
import { doorOf, ensureDoors } from '@/lib/publicDoors';
import { openQrTab, QrCode, type QrCodeProps } from '@/components/widgets/QrCode';

let pagesPromise: Promise<PublicPagesConfig | null> | null = null;

/** The slugs of the PLAN's public pages (generated). A slug named here is a page the plan orders —
 *  also one the build did not make (UNBUILT_SLUGS): no other page ever falls back to it. */
const PLAN_SLUGS: readonly string[] = ["helfer-anmelden"];
/** Planned pages the build did NOT make (their design was invalid twice): never a link, never a
 *  fallback away from them to another page — the place says that the page was not built. */
const UNBUILT_SLUGS: readonly string[] = [];
const UNBUILT_NOTE = "Die Teilnahmeseite wurde nicht gebaut: Ihr Entwurf war nicht gültig.";
/** slug → the link entity of every plan page that opens per record (unbuilt ones included). */
const PLAN_ENTITIES: Readonly<Record<string, string>> = {};
const AMBIGUOUS_NOTE = "Mehrere Teilnahmeseiten passen zu diesem QR-Code; er nennt nicht, welche.";

/** The slug to look for. A bound component (widgets/JoinQr) names the PLAN's slug; a rebuild keeps
 *  the owner's live slug for a page (the shared links), so a named PLAN slug that is not published
 *  falls back to the ONE published page about the same entity whose slug is NOT a plan slug — the
 *  kept one. Never to another page of the plan: public-pages.json lists published pages only, so a
 *  plan page that is still a draft looks exactly like a renamed one (26.11.2026: the tile „QR-Code
 *  für die Abschlussbewertung“ carried the link of the published feedback page). */
export function slugFor(cfg: PublicPagesConfig, entity: string, page: string | undefined): string | undefined {
  if (page === undefined || UNBUILT_SLUGS.includes(page) || cfg.pages?.[page] || !entity || !PLAN_SLUGS.includes(page)) return page;
  const kept = Object.entries(cfg.pages ?? {}).filter(([slug, p]) => p.link_param?.entity === entity && !PLAN_SLUGS.includes(slug));
  return kept.length === 1 ? kept[0][0] : page;
}

/** The page a call means. With `page` named: that page (`slugFor`), or `unbuilt`. Without one, only a
 *  choice that is UNIQUE: one page of the plan and at most one published page about `entity` — never
 *  „the first one found“ (two pages on one entity: the feedback QR went to the final review). A plan
 *  page about `entity` that was not built makes the call `unbuilt`; several pages make it `ambiguous`. */
export function resolveSlug(cfg: PublicPagesConfig, entity: string, page: string | undefined): { slug?: string; why?: 'unbuilt' | 'ambiguous' } {
  if (page !== undefined) return UNBUILT_SLUGS.includes(page) ? { why: 'unbuilt' } : { slug: slugFor(cfg, entity, page) };
  if (!entity) return {};
  const planned = Object.entries(PLAN_ENTITIES).filter(([, e]) => e === entity).map(([s]) => s);
  if (planned.some(s => UNBUILT_SLUGS.includes(s))) return { why: 'unbuilt' };
  const live = Object.entries(cfg.pages ?? {}).filter(([, p]) => p.link_param?.entity === entity).map(([s]) => s);
  if (planned.length > 1 || live.length > 1) return { why: 'ambiguous' };
  return { slug: live[0] };
}

/** The join link for ONE record of `entity`: the published page whose link_param
 *  is that entity (or `page` when several are). null while loading, or when no
 *  such page is published yet. */
export function usePublicPageLink(entity: string, recordId: string | null | undefined, pageProp?: string): { link: string | null; loading: boolean; noDoor?: boolean; unbuilt?: boolean; ambiguous?: boolean } {
  const [cfg, setCfg] = useState<PublicPagesConfig | null | undefined>(undefined);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    pagesPromise ??= loadPublicPagesConfig().catch(() => null);
    void pagesPromise.then(c => { if (alive) setCfg(c); });
    return () => { alive = false; };
  }, [tick]);
  const why = useMemo(() => (cfg ? resolveSlug(cfg, entity, pageProp).why : (pageProp !== undefined && UNBUILT_SLUGS.includes(pageProp) ? 'unbuilt' : undefined)), [cfg, entity, pageProp]);
  const unbuilt = why === 'unbuilt';
  const ambiguous = why === 'ambiguous';
  const plain = useMemo(() => {
    if (!cfg || why) return null;
    const page = resolveSlug(cfg, entity, pageProp).slug;
    if (!recordId && !(page !== undefined && cfg.pages?.[page] && !cfg.pages[page].link_param)) return null;
    // EF-50: a page named by its slug that is about nobody in particular (no link_param) still
    // has ONE link — the bare page — so an edit link can be built for it too
    const hit = Object.entries(cfg.pages ?? {}).find(([slug, p]) =>
      (p.link_param?.entity === entity && (page === undefined || slug === page)) || (page !== undefined && slug === page && !p.link_param));
    if (!hit) return null;
    const [slug, p] = hit;
    const base = `${window.location.origin}${window.location.pathname}`;
    if (!p.link_param) return `${base}#/public/${slug}`;
    if (!recordId) return null;
    return `${base}#/public/${slug}?${encodeURIComponent(p.link_param!.name)}=${encodeURIComponent(recordId)}`;
  }, [cfg, entity, recordId, pageProp, why]);
  // EF-57: a page with a door per record is reached through the record's OWN link
  // (`&tor=<read>.<write>`) — the plain link opens nothing. The doors are looked up; a record
  // that has none yet (made on the platform) gets its pair here, once.
  const doorSlug = useMemo(() => {
    if (!cfg || !recordId || why) return null;
    const page = resolveSlug(cfg, entity, pageProp).slug;
    const hit = Object.entries(cfg.pages ?? {}).find(([slug, p]) => p.link_param?.entity === entity && slug === page);
    return hit && hit[1].door_per_record ? hit[0] : null;
  }, [cfg, entity, recordId, pageProp, why]);
  const [door, setDoor] = useState<{ key: string; link: string | null } | null>(null);
  const doorKey = doorSlug && recordId ? `${doorSlug}:${recordId}` : null;
  useEffect(() => {
    if (!doorSlug || !recordId || !doorKey) return;
    let alive = true;
    (async () => {
      try {
        const d = (await doorOf(doorSlug, recordId)) ?? (await ensureDoors(doorSlug, recordId));
        if (alive) setDoor({ key: doorKey, link: d?.link ?? null });
      } catch {
        if (alive) setDoor({ key: doorKey, link: null });
      }
    })();
    return () => { alive = false; };
  }, [doorSlug, recordId, doorKey, tick]);
  const doorState = doorKey && door?.key === doorKey ? door : null;
  const link = doorKey ? (doorState?.link ?? null) : plain;
  // a page published while the beamer is already open (Abnahme 7): look again every 30 s until it is there
  useEffect(() => {
    if (link || cfg === undefined || why) return;
    // both caches go: this hook's and publicClient's page-load cache (S-24: the second kept `{pages: {}}`)
    const t = window.setInterval(() => { pagesPromise = null; forgetPublicPagesConfig(); setTick(n => n + 1); }, 30_000);
    return () => window.clearInterval(t);
  }, [link, cfg, why]);
  if (why) return { link: null, loading: false, noDoor: false, unbuilt, ambiguous };
  return { link, loading: cfg === undefined || Boolean(doorKey && !doorState), noDoor: Boolean(doorKey && doorState && !doorState.link), unbuilt: false, ambiguous: false };
}

export interface PublicPageQrProps extends Omit<QrCodeProps, 'value'> {
  /** The entity the public page is about (its link_param), e.g. 'veranstaltungen'. */
  entity: string;
  /** The record the link names. */
  recordId: string | null | undefined;
  /** The page's slug when several published pages name the same entity. */
  page?: string;
  /** The link as text under the symbol (default true — a phone that cannot scan still gets in). */
  showLink?: boolean;
  linkClassName?: string;
}

/** A QR code of the join link for one record — never of a record's own link field. */
export function PublicPageQr({ entity, recordId, page, showLink = true, linkClassName, ...qr }: PublicPageQrProps) {
  const { link, loading, noDoor, unbuilt, ambiguous } = usePublicPageLink(entity, recordId, page);
  if (unbuilt) return <p data-public-qr-unbuilt className={`text-sm text-muted-foreground ${linkClassName ?? ''}`}>{UNBUILT_NOTE}</p>;
  if (ambiguous) return <p data-public-qr-ambiguous className={`text-sm text-muted-foreground ${linkClassName ?? ''}`}>{AMBIGUOUS_NOTE}</p>;
  if (loading) return null;
  if (!link) {
    return <p data-public-qr-missing className={`text-sm text-muted-foreground ${linkClassName ?? ''}`}>{noDoor ? tx('Der Link für diesen Eintrag ist gerade nicht verfügbar.') : tx('Die Teilnahmeseite ist noch nicht veröffentlicht.')}</p>;
  }
  return (
    <div className="flex flex-col items-center gap-3" data-public-qr data-public-link={link}>
      <button type="button" onClick={() => openQrTab(link)} title={tx('QR-Code in eigenem Tab öffnen')} aria-label={tx('QR-Code in eigenem Tab öffnen')} className="cursor-pointer rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40" data-public-qr-open="">
        <QrCode value={link} {...qr} />
      </button>
      {showLink ? <p className={`break-all text-center ${linkClassName ?? 'text-sm text-muted-foreground'}`}>{tx('Oder öffne:')} {link}</p> : null}
    </div>
  );
}
