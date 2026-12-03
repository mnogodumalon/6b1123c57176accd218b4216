import { useEffect, useMemo, useRef, useState } from 'react';
import { PublicShell } from '@/components/PublicShell';
import { tx } from '@/i18n';
import {
  loadPublicPagesConfig, PageUnavailableError,
  type PublicPagesConfig, type PublicPageConfig,
} from '@/lib/publicClient';
import { createPublicPort } from '@/lib/journey/publicPort';
import {
  useStepForm, useJourneySubmit, useLiveList, fieldText, fieldLookup, fieldNumber, fieldDate,
  newRecordKey, rememberSubmission, rememberOwnRecord, ownRecordIds,
  type JourneyRecord, type SummaryItem,
} from '@/lib/journey';
import { IntentWizardShell } from '@/components/blocks/IntentWizardShell';
import { EntitySelectStep, type SelectItem } from '@/components/blocks/EntitySelectStep';
import { StepNav } from '@/components/blocks/StepNav';
import { SummaryStep } from '@/components/blocks/SummaryStep';
import { SuccessStep } from '@/components/blocks/SuccessStep';
import { Bound } from '@/components/blocks/Bound';
import { Field } from '@/components/blocks/Field';
import { LoadProblem } from '@/components/blocks/LoadProblem';
import { Checkbox } from '@/components/ui/checkbox';

const SLUG = 'helfer-anmelden';
const DRAFT_KEY = 'helfer-anmelden';
const PROFILE_STORE = 'helfer-anmelden:profiles';

interface Profile {
  id: string;
  vorname: string;
  nachname: string;
  handy: string;
  email: string;
  schicht: string;
}

function readProfiles(): Profile[] {
  try {
    const raw = window.localStorage.getItem(PROFILE_STORE);
    const parsed = raw ? (JSON.parse(raw) as Profile[]) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeProfile(p: Profile) {
  try {
    const next = [p, ...readProfiles().filter(x => x.id !== p.id)].slice(0, 10);
    window.localStorage.setItem(PROFILE_STORE, JSON.stringify(next));
  } catch {
    /* storage unavailable — the memory is a convenience only */
  }
}

export default function HelferAnmelden() {
  const [cfg, setCfg] = useState<PublicPagesConfig | null>(null);
  const [page, setPage] = useState<PublicPageConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [gone, setGone] = useState(false);

  useEffect(() => {
    loadPublicPagesConfig(SLUG)
      .then(c => {
        setCfg(c);
        setPage(c?.pages[SLUG] ?? null);
        setLoading(false);
      })
      .catch(e => {
        if (e instanceof PageUnavailableError) setGone(true);
        setLoading(false);
      });
  }, []);

  if (loading || gone || !cfg || !page) {
    return <PublicShell loading={loading} unavailable={!loading} />;
  }
  return <Anmeldung cfg={cfg} page={page} />;
}

function Anmeldung({ cfg, page }: { cfg: PublicPagesConfig; page: PublicPageConfig }) {
  const port = useMemo(() => createPublicPort(cfg, page), [cfg, page]);
  const schichtenLive = useLiveList(port, 'schichten');

  const [step, setStep] = useState(1);
  const [profiles, setProfiles] = useState<Profile[]>(() => {
    const own = ownRecordIds('anmeldungen');
    return readProfiles().filter(p => own.includes(p.id));
  });
  const keyRef = useRef(newRecordKey());

  const f = useStepForm('anmeldungen', {
    fields: ['schicht', 'fruehere_anmeldung', 'vorname', 'nachname', 'handy', 'email', 'parkplatz_benoetigt'],
    steps: { schicht: 1, fruehere_anmeldung: 2, vorname: 3, nachname: 3, handy: 3, email: 3, parkplatz_benoetigt: 3 },
    required: { schicht: true, vorname: true, nachname: true, handy: true, email: true },
    autoComplete: true,
  });

  const schichten = useMemo(
    () => [...schichtenLive.records].sort((a, b) => (fieldDate(a, 'beginn') ?? '').localeCompare(fieldDate(b, 'beginn') ?? '')),
    [schichtenLive.records],
  );

  const shiftTitle = (s: JourneyRecord) =>
    `${fieldLookup(s, 'schicht_art')?.label ?? tx('Schicht')} · ${fieldText(s, 'beginn')} – ${fieldText(s, 'ende')}`;

  const selectedId = typeof f.get('schicht') === 'string' ? (f.get('schicht') as string) : '';
  const selected = schichten.find(s => s.id === selectedId);
  const wantsParking = f.get('parkplatz_benoetigt') === true;

  const submit = useJourneySubmit(
    port,
    [{ key: 'anmeldungen', entity: 'anmeldungen', form: f, primary: true, values: () => ({ anmeldeschluessel: keyRef.current }) }],
    {
      draftKey: DRAFT_KEY,
      onSuccess: result => {
        const id = result.primary.id;
        rememberSubmission('anmeldungen', [id], keyRef.current);
        rememberOwnRecord('anmeldungen', id);
        writeProfile({
          id,
          vorname: String(f.get('vorname') ?? ''),
          nachname: String(f.get('nachname') ?? ''),
          handy: String(f.get('handy') ?? ''),
          email: String(f.get('email') ?? ''),
          schicht: selected ? shiftTitle(selected) : '',
        });
      },
    },
  );

  const shiftItems: SelectItem[] = schichten.map(s => {
    const desc = fieldText(s, 'beschreibung');
    return {
      id: s.id,
      title: shiftTitle(s),
      subtitle: desc || undefined,
      stats: [
        { label: tx('Benötigte Helfer'), value: fieldNumber(s, 'benoetigte_helfer') ?? 0 },
        { label: tx('Parkplätze'), value: fieldNumber(s, 'verfuegbare_parkplaetze') ?? 0 },
      ],
    };
  });

  const profileItems: SelectItem[] = profiles.map(p => ({
    id: p.id,
    title: `${p.vorname} ${p.nachname}`.trim(),
    subtitle: p.schicht || undefined,
  }));

  const pickShift = (id: string) => {
    const s = schichten.find(x => x.id === id);
    (f.set as (k: string, v: unknown, l?: string) => void)('schicht', id, s ? shiftTitle(s) : undefined);
  };

  const pickProfile = (id: string) => {
    const p = profiles.find(x => x.id === id);
    if (!p) return;
    const set = f.set as (k: string, v: unknown, l?: string) => void;
    set('vorname', p.vorname);
    set('nachname', p.nachname);
    set('handy', p.handy);
    set('email', p.email);
    set('fruehere_anmeldung', p.id, `${p.vorname} ${p.nachname}`.trim());
  };

  const restart = () => {
    keyRef.current = newRecordKey();
    submit.reset();
    f.reset();
    setProfiles(readProfiles().filter(p => ownRecordIds('anmeldungen').includes(p.id)));
    setStep(1);
  };

  const steps = [
    { label: tx('Schicht'), key: 'schicht' },
    { label: tx('Frühere Anmeldung'), key: 'frueher', enabledIf: profiles.length > 0 },
    { label: tx('Deine Daten'), key: 'daten' },
    { label: tx('Prüfen'), key: 'pruefen' },
  ];

  if (!schichtenLive.loaded && schichtenLive.error) {
    return (
      <PublicShell title={page.title} description={page.description}>
        <LoadProblem onRetry={schichtenLive.reload} />
      </PublicShell>
    );
  }

  if (submit.result) {
    return (
      <PublicShell title={page.title} description={page.description}>
        <div data-journey-success="">
          <SuccessStep
            result={submit.result}
            forms={[f]}
            title={tx('Danke für deine Anmeldung!')}
            whatHappensNext={tx('Deine Anmeldung ist eingegangen. Wir melden uns bei dir.')}
            actions={{ copy: false, print: false }}
          />
          <button
            type="button"
            data-journey-again=""
            onClick={restart}
            className="mt-4 min-h-11 text-sm underline text-muted-foreground"
          >
            {tx('Noch eine Schicht eintragen')}
          </button>
        </div>
      </PublicShell>
    );
  }

  const reviewItems: SummaryItem[] = [
    ...(wantsParking ?[{ key: 'parkhinweis', label: tx('Parkplatz'), value: tx('Parkplatz angefragt') }] : []),
  ];

  return (
    <PublicShell title={page.title} description={page.description}>
      <IntentWizardShell
        steps={steps}
        currentStep={step}
        onStepChange={setStep}
        back={false}
        forms={[f]}
        draftKey={DRAFT_KEY}
      >
        {step === 1 && (
          <>
            <EntitySelectStep
              items={shiftItems}
              avatar="none"
              mode="cards"
              columns={1}
              loading={!schichtenLive.loaded}
              emptyText={tx('Zurzeit gibt es keine kommenden Schichten.')}
              selectedId={selectedId || null}
              onSelect={pickShift}
              id={f.fieldId('schicht')}
              invalid={!!f.error('schicht')}
            />
            <StepNav hideBack onNext={() => f.validate(['schicht'])} nextStepLabel={tx('Deine Daten')} />
          </>
        )}
        {step === 2 && (
          <>
            <EntitySelectStep
              items={profileItems}
              avatar="initials"
              mode="cards"
              columns={1}
              selectedId={typeof f.get('fruehere_anmeldung') === 'string' ? (f.get('fruehere_anmeldung') as string) : null}
              onSelect={pickProfile}
              emptyText={tx('Auf diesem Gerät gibt es keine frühere Anmeldung.')}
            />
            <p className="text-sm text-muted-foreground">
              {tx('Oder geh einfach weiter und tippe deine Daten neu ein.')}
            </p>
            <StepNav onBack={() => setStep(1)} nextStepLabel={tx('Deine Daten')} />
          </>
        )}
        {step === 3 && (
          <>
            <Bound form={f} name="vorname" />
            <Bound form={f} name="nachname" />
            <Bound form={f} name="handy" />
            <Bound form={f} name="email" />
            <Field form={f} name="parkplatz_benoetigt" hideLabel>
              <label className="flex min-h-11 items-start gap-3">
                <Checkbox {...f.checkbox('parkplatz_benoetigt')} />
                <span className="text-sm">{tx('Ich brauche einen Parkplatz direkt am Platz')}</span>
              </label>
            </Field>
            <StepNav onBack={() => setStep(profiles.length > 0 ? 2 : 1)} onNext={() => f.validate()} nextStepLabel={tx('Prüfen')} />
          </>
        )}
        {step === 4 && !submit.done && (
          <>
            <SummaryStep
              forms={[f]}
              submit={submit}
              items={reviewItems}
              whatHappensNext={tx('Mit dem Absenden meldest du dich für diese Schicht an.')}
            />
          </>
        )}
      </IntentWizardShell>
    </PublicShell>
  );
}
