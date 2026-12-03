import type { Anmeldungen, Schichten } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf } from '@/lib/journey/rules';

export interface AnmeldungenDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Anmeldungen;
  /** N:1-Ziel „Schichten": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  schichtenList: Schichten[];
  /** Klick auf die Schichten-Relation → overlay.push auf dessen Detail. */
  onOpenSchichten?: (record: Schichten) => void;
  /** N:1-Ziel „Anmeldungen": volle Liste (Hook-Array) — der Block löst Name + Schlüsselfelder selbst auf. */
  anmeldungenList: Anmeldungen[];
  /** Klick auf die Anmeldungen-Relation → overlay.push auf dessen Detail. */
  onOpenAnmeldungen?: (record: Anmeldungen) => void;
}

export function AnmeldungenDetails({
  record,
  schichtenList,
  onOpenSchichten,
  anmeldungenList,
  onOpenAnmeldungen,
}: AnmeldungenDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  const schichtTarget = schichtenList.find(r => r.record_id === extractRecordId(record.fields.schicht));
  const fruehere_anmeldungTarget = anmeldungenList.find(r => r.record_id === extractRecordId(record.fields.fruehere_anmeldung));
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('anmeldungen', 'vorname')} value={record.fields.vorname} format="text" />
        <RecordField label={fieldLabel('anmeldungen', 'nachname')} value={record.fields.nachname} format="text" />
        <RecordField label={fieldLabel('anmeldungen', 'handy')} value={record.fields.handy} format="text" />
        <RecordField label={fieldLabel('anmeldungen', 'email')} value={record.fields.email} format="email" />
        <RecordField label={fieldLabel('anmeldungen', 'parkplatz_benoetigt')} value={record.fields.parkplatz_benoetigt} format="bool" />
        <RecordField label={fieldLabel('anmeldungen', 'status')} value={record.fields.status} format="pill" />
        <RecordField label={fieldLabel('anmeldungen', 'anmeldeschluessel')} value={record.fields.anmeldeschluessel} format="text" />
        <RecordField label={fieldLabel('anmeldungen', 'eintragungsdatum')} value={record.fields.eintragungsdatum} format="datetime" />
      </RecordSection>

      {/* N:1 — verknüpfte Records: IMMER klickbar, nie eine Text-Sackgasse. */}
      <RecordSection title={t('relations')} cols={2}>
        <RecordRelation
          label={fieldLabel('anmeldungen', 'schicht')}
          name={schichtTarget ? (displayNameOf('schichten', schichtTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={undefined}
          onClick={schichtTarget && onOpenSchichten ? () => onOpenSchichten!(schichtTarget!) : undefined}
        />
        <RecordRelation
          label={fieldLabel('anmeldungen', 'fruehere_anmeldung')}
          name={fruehere_anmeldungTarget ? (displayNameOf('anmeldungen', fruehere_anmeldungTarget.fields as Record<string, unknown>) || '—') : '—'}
          meta={[fruehere_anmeldungTarget?.fields.handy, fruehere_anmeldungTarget?.fields.email].filter(Boolean).join(' · ') || undefined}
          onClick={fruehere_anmeldungTarget && onOpenAnmeldungen ? () => onOpenAnmeldungen!(fruehere_anmeldungTarget!) : undefined}
        />
      </RecordSection>

      <RecordAttachments appId={APP_IDS.ANMELDUNGEN} recordId={record.record_id} readOnly={!perms.canWrite('anmeldungen')} />
    </>
  );
}
