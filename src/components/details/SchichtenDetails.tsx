import type { Schichten, Anmeldungen } from '@/types/app';
import { APP_IDS } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import {
  RecordSection, RecordField, RecordRelation, RecordAttachments,
} from '@/components/widgets/RecordView';
import { t, appLabel, fieldLabel } from '@/i18n';
import { SatelliteSection } from '@/components/SatelliteSection';
import { usePermissions } from '@/lib/permissions';
import { displayNameOf, displayPart } from '@/lib/journey/rules';

export interface SchichtenDetailsProps {
  /** Der Record — enriched oder roh; alle Felder werden hier gerendert. */
  record: Schichten;
  /** 1:N „Anmeldungen" (schicht): VOLLE Liste — der Block filtert auf diesen Record. */
  anmeldungenList: Anmeldungen[];
  /** Zeilen-Klick → overlay.push auf das Anmeldungen-Detail (nie der Edit-Dialog). */
  onOpenAnmeldungen: (record: Anmeldungen) => void;
  /** Kontextuelles „+": öffnet den Anmeldungen-Dialog mit diesem Record vorgesetzt. */
  onAddAnmeldungen?: () => void;
}

export function SchichtenDetails({
  record,
  anmeldungenList,
  onOpenAnmeldungen,
  onAddAnmeldungen,
}: SchichtenDetailsProps) {
  // attachments are a write to this record — read-only without the platform right
  const perms = usePermissions();
  return (
    <>
      <RecordSection title={t('details')} cols={2}>
        <RecordField label={fieldLabel('schichten', 'verfuegbare_parkplaetze')} value={record.fields.verfuegbare_parkplaetze} format="text" />
        <RecordField label={fieldLabel('schichten', 'beschreibung')} value={record.fields.beschreibung} format="longtext" className="md:col-span-2" />
        <RecordField label={fieldLabel('schichten', 'schicht_art')} value={record.fields.schicht_art} format="pill" />
        <RecordField label={fieldLabel('schichten', 'beginn')} value={record.fields.beginn} format="datetime" />
        <RecordField label={fieldLabel('schichten', 'ende')} value={record.fields.ende} format="datetime" />
        <RecordField label={fieldLabel('schichten', 'benoetigte_helfer')} value={record.fields.benoetigte_helfer} format="text" />
      </RecordSection>

      <SatelliteSection
        title={appLabel('anmeldungen')}
        items={anmeldungenList.filter(r => extractRecordId(r.fields.schicht) === record.record_id)}
        map={r => ({ name: displayNameOf('anmeldungen', r.fields as Record<string, unknown>) || appLabel('anmeldungen'), meta: displayPart(r.fields.eintragungsdatum) })}
        onOpen={onOpenAnmeldungen}
        onAdd={onAddAnmeldungen}
        getKey={r => r.record_id}
      />

      <RecordAttachments appId={APP_IDS.SCHICHTEN} recordId={record.record_id} readOnly={!perms.canWrite('schichten')} />
    </>
  );
}
