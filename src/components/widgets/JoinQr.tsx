/**
 * widgets/JoinQr.tsx — the plan's public pages as BOUND QR codes and links.
 *
 * @since 2026-11-26 (a QR view asked for its page by an entity the page has no link to and
 *        read „noch nicht veröffentlicht“ over a published page)
 *
 * GENERATED FROM THE PLAN — one component and one hook per public page, already tied to
 * its page. Place it; never name an entity or a slug, never call PublicPageQr or
 * usePublicPageLink yourself for a page listed here:
 *   <HelferAnmeldenQr size="34vh" />   → #/public/helfer-anmelden (one link for everybody)
 * Every component takes the QR's own props (size, showLink, linkClassName …).
 */
import { PublicPageQr, usePublicPageLink, type PublicPageQrProps } from '@/components/widgets/PublicPageQr';

type QrProps = Omit<PublicPageQrProps, 'entity' | 'recordId' | 'page'>;
type ForRecord = QrProps & { recordId: string | null | undefined };

/** „helfer-anmelden“ — one link for everybody — Helferinnen und Helfer wählen ohne Login eine kommende Schicht und sehen dabei, wie viele Plätze und Parkplätze je Schicht noch frei sind (ohne Daten anderer Pe */
export function HelferAnmeldenQr(qr: QrProps) {
  return <PublicPageQr entity="" recordId={null} page="helfer-anmelden" {...qr} />;
}
export function useHelferAnmeldenLink() {
  return usePublicPageLink('', null, 'helfer-anmelden');
}
