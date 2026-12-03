import { lookupLabel } from '@/i18n';

// AUTOMATICALLY GENERATED TYPES - DO NOT EDIT

export type LookupValue = { key: string; label: string };
/** A raw record URL (applookup reference). NEVER render this directly
 *  in JSX — it is a URL, not a display value. Show the enriched `*Name`
 *  field or resolve it via the entity map instead. Assignable to/from
 *  string everywhere; the `& {}` keeps the alias NAME visible in tsc
 *  error messages (a plain primitive alias gets normalized away). */
export type RecordUrl = string & {};
export type GeoLocation = { lat: number; long: number; info?: string };
/** A geo value as the REST API takes it on WRITE: `info` is required there
 *  (400 illegal_field_value "must contain the key 'info'" without it). A point
 *  nobody named — the device's position, a map click — is named by its
 *  coordinates. Every write path calls this (service, public client); anything
 *  that is not a point passes through untouched. */
export function geoForWire(v: unknown): unknown {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return v;
  const g = v as { lat?: unknown; long?: unknown; info?: unknown };
  if (typeof g.lat !== 'number' || typeof g.long !== 'number') return v;
  if (typeof g.info === 'string' && g.info.trim()) return v;
  return { ...g, info: `${g.lat.toFixed(5)}, ${g.long.toFixed(5)}` };
}

export type AttachmentType = 'file' | 'note' | 'url' | 'json';
export interface Attachment {
  id: string;
  type: AttachmentType;
  label: string | null;
  value: string | null;
  active: boolean;
  createdat?: string | null;
  updatedat?: string | null;
}

export interface AttachmentInput {
  type: AttachmentType;
  label?: string;
  value: string;
  active?: boolean;
}

export interface Schichten {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    verfuegbare_parkplaetze?: number;
    beschreibung?: string;
    schicht_art?: LookupValue;
    beginn?: string; // Format: YYYY-MM-DD oder ISO String
    ende?: string; // Format: YYYY-MM-DD oder ISO String
    benoetigte_helfer?: number;
  };
}

export interface Anmeldungen {
  record_id: string;
  /** The API field. */
  created_at: string;
  updated_at: string | null;
  /** Alias of created_at, filled by the read helpers. The API sends
   *  snake_case only — reading `createdat` off a raw record yields
   *  undefined, which type-checks and then crashes at runtime. */
  createdat: string;
  updatedat: string | null;
  fields: {
    schicht?: RecordUrl; // applookup -> URL zu 'Schichten' Record
    vorname?: string;
    nachname?: string;
    handy?: string;
    email?: string;
    parkplatz_benoetigt?: boolean;
    status?: LookupValue;
    anmeldeschluessel?: string;
    eintragungsdatum?: string; // Format: YYYY-MM-DD oder ISO String
    fruehere_anmeldung?: RecordUrl; // applookup -> URL zu 'Anmeldungen' Record
  };
}

export const APP_IDS = {
  SCHICHTEN: '6b1123ad0087df2fcc17980c',
  ANMELDUNGEN: '6b1123b2c201c55723619659',
} as const;


export const LOOKUP_OPTIONS: Record<string, Record<string, {key: string, label: string}[]>> = {
  'schichten': {
    schicht_art: [{ key: "aufbau", get label() { return lookupLabel('schichten', 'schicht_art', "aufbau") ?? "Aufbau"; } }, { key: "grill", get label() { return lookupLabel('schichten', 'schicht_art', "grill") ?? "Grill"; } }, { key: "getraenke", get label() { return lookupLabel('schichten', 'schicht_art', "getraenke") ?? "Getränke"; } }, { key: "kasse", get label() { return lookupLabel('schichten', 'schicht_art', "kasse") ?? "Kasse"; } }, { key: "abbau", get label() { return lookupLabel('schichten', 'schicht_art', "abbau") ?? "Abbau"; } }],
  },
  'anmeldungen': {
    status: [{ key: "fest_dabei", get label() { return lookupLabel('anmeldungen', 'status', "fest_dabei") ?? "Fest dabei"; } }, { key: "warteliste", get label() { return lookupLabel('anmeldungen', 'status', "warteliste") ?? "Warteliste"; } }],
  },
};

// Optimistic LookupValue writes: never re-type a label — resolve the schema
// option instead (its label is a locale-aware getter; falls back to the key).
// WRONG: status: { key: 'offen', label: 'Offen' }   (frozen in one language)
// RIGHT: status: lookupOption('<appKey>', 'status', 'offen')
export function lookupOption(app: string, field: string, key: string): LookupValue {
  return LOOKUP_OPTIONS[app]?.[field]?.find(o => o.key === key) ?? { key, label: key };
}

export const FIELD_TYPES: Record<string, Record<string, string>> = {
  'schichten': {
    'verfuegbare_parkplaetze': 'number',
    'beschreibung': 'string/textarea',
    'schicht_art': 'lookup/select',
    'beginn': 'date/datetimeminute',
    'ende': 'date/datetimeminute',
    'benoetigte_helfer': 'number',
  },
  'anmeldungen': {
    'schicht': 'applookup/select',
    'vorname': 'string/text',
    'nachname': 'string/text',
    'handy': 'string/tel',
    'email': 'string/email',
    'parkplatz_benoetigt': 'bool',
    'status': 'lookup/radio',
    'anmeldeschluessel': 'string/text',
    'eintragungsdatum': 'date/datetimeminute',
    'fruehere_anmeldung': 'applookup/select',
  },
};

export const HUB_TOPOLOGY: Record<string, { field: string; entity: string }[]> = {
};

type StripLookup<T> = {
  [K in keyof T]: T[K] extends LookupValue | undefined ? string | LookupValue | undefined
    : T[K] extends LookupValue[] | undefined ? string[] | LookupValue[] | undefined
    : T[K];
};

// Helper Types for creating new records (lookup fields as plain strings for API)
export type CreateSchichten = StripLookup<Schichten['fields']>;
export type CreateAnmeldungen = StripLookup<Anmeldungen['fields']>;