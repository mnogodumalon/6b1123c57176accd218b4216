/**
 * Für Schicht anmelden — 5-Schritt-Wizard.
 * Steps: 1) Schicht wählen → 2) Frühere Anmeldung übernehmen (optional) → 3) Kontaktdaten
 *        → 4) Parkplatz & Hinweise → 5) Prüfen & absenden (fest dabei oder Warteliste).
 * Reads: schichten, anmeldungen (Belegung, Parkplätze, andere Schicht am selben Tag). Writes: anmeldungen (via Flow-Hook).
 * Composes: IntentWizardShell, EntitySelectStep, Bound, BudgetTracker, StepNav, SummaryStep, SuccessStep.
 */
import { useState } from 'react';
import { format, parseISO } from 'date-fns';
import { IconAlertTriangle, IconCircleCheck, IconInfoCircle } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { IntentWizardShell, WizardStep } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep } from '@/components/blocks/EntitySelectStep';
import { Bound } from '@/components/blocks/Bound';
import { BudgetTracker } from '@/components/blocks/BudgetTracker';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import {
  fieldText, fieldLookup, fieldNumber, fieldDate, fieldRef,
  useRecordCount, useLiveList, refFilter, combineFilters,
} from '@/lib/journey';
import type { JourneyRecord } from '@/lib/journey';
import { useFuerSchichtAnmeldenFlow } from '@/lib/journey/flows/FuerSchichtAnmelden';
import { tx } from '@/i18n';

const EMAIL_SAFE = /^[^\s'"\\]+@[^\s'"\\]+$/;

function when(iso: string | null): string {
  if (!iso) return '';
  try {
    return format(parseISO(iso), 'dd.MM.yyyy HH:mm');
  } catch {
    return iso;
  }
}

function dayOf(iso: string | null): string {
  return iso ? iso.slice(0, 10) : '';
}

function schichtTitle(r: JourneyRecord): string {
  return fieldLookup(r, 'schicht_art')?.label ?? fieldText(r, 'beschreibung');
}

export default function FuerSchichtAnmeldenPage() {
  const [step, setStep] = useState(1);

  const flow = useFuerSchichtAnmeldenFlow({
    steps: { schicht: 1, fruehere_anmeldung: 2, vorname: 3, nachname: 3, handy: 3, email: 3, parkplatz_benoetigt: 4 },
    items: {
      schicht: r => ({
        id: r.id,
        title: schichtTitle(r),
        subtitle: tx`${when(fieldDate(r, 'beginn'))} – ${when(fieldDate(r, 'ende'))}`,
      }),
      fruehere_anmeldung: (r, ctx) => ({
        id: r.id,
        title: `${fieldText(r, 'vorname')} ${fieldText(r, 'nachname')}`.trim(),
        subtitle: [fieldText(r, 'email'), ctx.ref('schicht')].filter(Boolean).join(' · '),
      }),
    },
    where: {
      fruehere_anmeldung: r => fieldText(r, 'email') !== '',
    },
  });

  const form = flow.forms.anmeldungen;
  const schichtId = (form.get('schicht') as string | null) || '';
  const email = String(form.get('email') ?? '').trim();
  const emailOk = EMAIL_SAFE.test(email);
  const wantsParking = form.get('parkplatz_benoetigt') === true;

  const schichten = useLiveList(flow.port, 'schichten', { intervalMs: 0 });
  const schicht = schichten.records.find(r => r.id === schichtId) ?? null;

  const helfer = schicht ? fieldNumber(schicht, 'benoetigte_helfer') : null;
  const parkplaetze = schicht ? fieldNumber(schicht, 'verfuegbare_parkplaetze') : null;

  const festCount = useRecordCount(flow.port, 'anmeldungen', {
    filter: schichtId ? combineFilters(refFilter('schicht', schichtId), tx('r.v_status == \'fest_dabei\'')) : undefined,
    where: a => fieldRef(a, 'schicht') === schichtId && fieldLookup(a, 'status')?.key === 'fest_dabei',
    enabled: Boolean(schichtId),
  });
  const parkCount = useRecordCount(flow.port, 'anmeldungen', {
    filter: schichtId ? combineFilters(refFilter('schicht', schichtId), tx('r.v_parkplatz_benoetigt == True')) : undefined,
    where: a => fieldRef(a, 'schicht') === schichtId && a.fields.parkplatz_benoetigt === true,
    enabled: Boolean(schichtId),
  });
  const mine = useLiveList(flow.port, 'anmeldungen', {
    intervalMs: 0,
    enabled: emailOk,
    list: { filter: `r.v_email == '${email}'` },
  });

  const mineSame = mine.records.filter(a => fieldText(a, 'email').toLowerCase() === email.toLowerCase());
  const duplicate = emailOk && Boolean(schichtId) && mineSame.some(a => fieldRef(a, 'schicht') === schichtId);
  const day = dayOf(schicht ? fieldDate(schicht, 'beginn') : null);
  const sameDay = emailOk && Boolean(day) && mineSame.some(a => {
    const other = fieldRef(a, 'schicht');
    if (!other || other === schichtId) return false;
    const rec = schichten.records.find(r => r.id === other);
    return rec ? dayOf(fieldDate(rec, 'beginn')) === day : false;
  });

  const full = helfer !== null && festCount.count !== null && festCount.count >= helfer;
  const parkingLeft = parkplaetze !== null && parkCount.count !== null ? parkplaetze - parkCount.count : null;
  const parkingGone = parkingLeft !== null && parkingLeft <= 0;

  const statusText = full ? tx('Warteliste') : tx('Fest dabei');
  const statusLine = full
    ? tx('Die Schicht ist voll, du kommst auf die Warteliste.')
    : tx('Es ist noch ein Platz frei — du bist fest dabei.');

  const parkingMessage = tx('Die Parkplätze am Platz sind vergeben. Bitte trage dich ohne Parkplatz ein.');
  const sameDayMessage = tx('Du hast am selben Tag schon eine andere Schicht. Du kannst dich trotzdem eintragen.');
  const duplicateMessage = tx('Diese E-Mail-Adresse ist für diese Schicht schon angemeldet.');

  const sameDayNotice = sameDay && (
    <div className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
      <IconInfoCircle size={18} className="mt-0.5 shrink-0" />
      <span>{sameDayMessage}</span>
    </div>
  );

  return (
    <IntentWizardShell
      title={tx('Für Schicht anmelden')}
      currentStep={step}
      onStepChange={setStep}
      loading={schichten.loading && !schichten.loaded}
      error={schichten.error}
      onRetry={() => { void schichten.reload(); }}
      forms={flow.formList}
      draftKey={flow.draftKey}
      intro={{
        description: tx('Trage dich für eine Helferschicht ein und sieh gleich, ob du fest dabei bist.'),
        needs: [tx('Handynummer'), tx('E-Mail-Adresse')],
      }}
    >
      <WizardStep label={tx('Schicht')} description={tx('Für welche Schicht möchtest du dich anmelden?')}>
        <EntitySelectStep
          {...flow.picks.schicht.select}
          {...flow.pick('schicht')}
          avatar="none"
          emptyText={tx('Es sind noch keine Schichten angelegt.')}
        />
      </WizardStep>

      <WizardStep
        label={tx('Frühere Anmeldung')}
        description={tx('Optional: Übernimm deine Daten aus einer früheren Anmeldung — oder überspringe den Schritt.')}
        needs={['schicht']}
      >
        <EntitySelectStep
          {...flow.picks.fruehere_anmeldung.select}
          {...flow.pick('fruehere_anmeldung')}
          avatar="initials"
          create={false}
          searchPlaceholder={tx('Name oder E-Mail …')}
          emptyText={tx('Keine frühere Anmeldung gefunden — weiter mit der Eingabe deiner Daten.')}
        />
        <StepNav onBack={() => setStep(1)} onNext={() => true} nextStepLabel={tx('Kontaktdaten')} />
      </WizardStep>

      <WizardStep label={tx('Kontaktdaten')} description={tx('Wie heißt du und wie erreichen wir dich?')} needs={['schicht']}>
        <div className="space-y-4">
          <Bound form={form} name="vorname" />
          <Bound form={form} name="nachname" />
          <Bound form={form} name="handy" />
          <Bound form={form} name="email" />
          <StepNav
            onBack={() => setStep(2)}
            onNext={() => {
              const ok = flow.validateStep(3);
              if (!ok) return ok;
              if (duplicate) return duplicateMessage;
              return true;
            }}
            nextStepLabel={tx('Parkplatz')}
          />
        </div>
      </WizardStep>

      <WizardStep
        label={tx('Parkplatz')}
        description={tx('Brauchst du einen Parkplatz direkt am Platz?')}
        needs={['schicht']}
      >
        <div className="space-y-4">
          {parkplaetze !== null && parkCount.count !== null && (
            <BudgetTracker
              format="count"
              unit={tx('Parkplätze')}
              budget={parkplaetze}
              booked={parkCount.count}
              label={tx('Parkplätze am Platz')}
            />
          )}
          <Bound form={form} name="parkplatz_benoetigt" />
          {wantsParking && parkingGone && (
            <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
              <div className="flex items-start gap-2">
                <IconAlertTriangle size={18} className="mt-0.5 shrink-0" />
                <span>{parkingMessage}</span>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => form.set('parkplatz_benoetigt', false)}>
                {tx('Ohne Parkplatz anmelden')}
              </Button>
            </div>
          )}
          {sameDayNotice}
          <StepNav
            onBack={() => setStep(3)}
            onNext={() => {
              const ok = flow.validateStep(4);
              if (!ok) return ok;
              if (wantsParking && parkingGone) return parkingMessage;
              return true;
            }}
            nextStepLabel={tx('Prüfen')}
          />
        </div>
      </WizardStep>

      <WizardStep label={tx('Prüfen')}>
        {!flow.submit.done && (
          <SummaryStep
            forms={flow.formList}
            submit={flow.submit}
            items={[{ key: 'status', label: tx('Status'), value: statusText }]}
            whatHappensNext={tx('Wir tragen dich ein und speichern deine Anmeldung. Bei schlechtem Netz bleibt sie erhalten und wird nur einmal gesendet.')}
          >
            <div className="space-y-3">
              <div
                className={
                  full
                    ? 'flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800'
                    : 'flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800'
                }
              >
                {full ? <IconAlertTriangle size={18} className="mt-0.5 shrink-0" /> : <IconCircleCheck size={18} className="mt-0.5 shrink-0" />}
                <span><b>{statusText}</b> — {statusLine}</span>
              </div>
              {sameDayNotice}
            </div>
          </SummaryStep>
        )}
      </WizardStep>

      {flow.submit.result && (
        <SuccessStep
          result={flow.submit.result}
          submit={flow.submit}
          forms={flow.formList}
          facts={[
            { label: tx('Schicht'), value: schicht ? `${schichtTitle(schicht)} · ${when(fieldDate(schicht, 'beginn'))}` : (form.labels.schicht ?? '—') },
            { label: tx('Status'), value: fieldLookup(flow.submit.result.primary, 'status')?.label ?? statusText },
            { label: tx('Name'), value: `${String(form.get('vorname') ?? '')} ${String(form.get('nachname') ?? '')}`.trim() },
          ]}
          whatHappensNext={tx('Wir melden uns bei dir, falls sich an deiner Schicht etwas ändert.')}
          next={[{ label: tx('Zum Dashboard'), href: '#/' }]}
        />
      )}
    </IntentWizardShell>
  );
}
