import type { EnrichedAnmeldungen } from '@/types/enriched';
import type { Anmeldungen, Schichten } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { displayPart } from '@/lib/journey/rules';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function resolveDisplay(url: unknown, map: Map<string, any>, ...fields: string[]): string {
  if (!url) return '';
  const id = extractRecordId(url);
  if (!id) return '';
  const r = map.get(id);
  if (!r) return '';
  return fields.map(f => displayPart(r.fields[f])).filter(Boolean).join(' ').trim();
}

interface AnmeldungenMaps {
  schichtenMap: Map<string, Schichten>;
  anmeldungenMap: Map<string, Anmeldungen>;
}

export function enrichAnmeldungen(
  anmeldungen: Anmeldungen[],
  maps: AnmeldungenMaps
): EnrichedAnmeldungen[] {
  return anmeldungen.map(r => ({
    ...r,
    schichtName: resolveDisplay(r.fields.schicht, maps.schichtenMap, 'beschreibung'),
    fruehere_anmeldungName: resolveDisplay(r.fields.fruehere_anmeldung, maps.anmeldungenMap, 'vorname', 'nachname'),
  }));
}
