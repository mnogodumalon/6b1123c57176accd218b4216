/**
 * Required-field messages — WRITTEN BY THE BUILD AGENT, never by a heuristic.
 *
 * The layer knows two things about an empty required field: that it is
 * required and what its label is. Out of that it can only say „„Anreise" ist
 * ein Pflichtfeld". What the person should do instead („Bitte einen Gast
 * auswählen.") is meaning, and meaning is the agent's: the Phase-2 orchestrator
 * writes one short instruction per required field — what is needed, not why — to
 * `.intents-staging/messages.json`, the integration step validates it against
 * the app metadata and renders it into the block below. Scaffold updates keep
 * the block. Do not edit outside the markers.
 *
 * Every door reads this and nothing else: `useStepForm` (flows and public
 * pages), the generated {Entity}Dialog and the public form's server-error line.
 * A field without a sentence falls back to the label sentence — never to a
 * bare „Dieses Feld ist erforderlich".
 *
 * Required fields per entity (from the base view):
 *   - schichten: verfuegbare_parkplaetze (Verfügbare Parkplätze am Platz), schicht_art (Schicht), beginn (Beginn), ende (Ende), benoetigte_helfer (Benötigte Helfer)
 *   - anmeldungen: schicht (Schicht), vorname (Vorname), nachname (Nachname), handy (Handynummer), email (E-Mail-Adresse)
 */
import { t, tx } from '@/i18n';
import { labelOf, type EntityKey } from './rules';

/** The writable fields of each entity — the keys a message may address (generated). */
export interface MessageFields {
  "schichten": "verfuegbare_parkplaetze" | "beschreibung" | "schicht_art" | "beginn" | "ende" | "benoetigte_helfer";
  "anmeldungen": "schicht" | "vorname" | "nachname" | "handy" | "email" | "parkplatz_benoetigt" | "status" | "anmeldeschluessel" | "eintragungsdatum" | "fruehere_anmeldung";
}
export type MessageFieldKey<E extends EntityKey> = E extends keyof MessageFields ? MessageFields[E] : never;

export const REQUIRED_MESSAGES: { [E in EntityKey]?: Partial<Record<MessageFieldKey<E>, string>> } = {
  // <custom:messages>
  schichten: { verfuegbare_parkplaetze: "Bitte die Zahl der Parkplätze eingeben.", schicht_art: "Bitte die Art der Schicht wählen.", beginn: "Bitte den Beginn der Schicht wählen.", ende: "Bitte das Ende der Schicht wählen.", benoetigte_helfer: "Bitte die Zahl der benötigten Helfer eingeben." },
  anmeldungen: { schicht: "Bitte eine Schicht auswählen.", vorname: "Bitte den Vornamen eingeben.", nachname: "Bitte den Nachnamen eingeben.", handy: "Bitte die Handynummer eingeben.", email: "Bitte die E-Mail-Adresse eingeben." },
  // </custom:messages>
};

/** The sentence shown when `key` of `entity` is required and empty — the
 *  agent's own text (translated at runtime like every page string), else the
 *  label sentence. Call it while rendering, not at module scope. */
export function requiredMessage(entity: EntityKey, key: string): string {
  const own = (REQUIRED_MESSAGES as Record<string, Record<string, string | undefined> | undefined>)[entity]?.[key];
  if (own && own.trim()) return tx(own);
  return t('v_required', { label: labelOf(entity, key) });
}

/** True when the agent wrote a sentence for the field. */
export function hasOwnMessage(entity: EntityKey, key: string): boolean {
  const own = (REQUIRED_MESSAGES as Record<string, Record<string, string | undefined> | undefined>)[entity]?.[key];
  return Boolean(own && own.trim());
}
