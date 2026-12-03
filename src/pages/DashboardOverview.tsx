import { useMemo, useState } from 'react';
import { format, parseISO, addHours, isValid } from 'date-fns';
import { IconPlus, IconAlertTriangle, IconUsersPlus } from '@tabler/icons-react';
import type { DashboardData } from '@/hooks/useDashboardData';
import { useEntityCrud } from '@/components/EntityCrud';
import type { Schichten } from '@/types/app';
import { extractRecordId } from '@/services/livingAppsService';
import { lookupKey } from '@/lib/formatters';
import { tx, appLabel, dateFnsLocale } from '@/i18n';
import { useClock, gruss, namen } from '@/lib/polish';
import { countOf } from '@/config/plan';
import { Button } from '@/components/ui/button';
import { DashboardGrid } from '@/components/DashboardGrid';
import { StatStrip, StatStripItem } from '@/components/StatCard';
import { WorkList } from '@/components/WorkList';
import { HeroBanner } from '@/components/HeroBanner';
import { CalendarWidget, type CalendarEvent } from '@/components/widgets/CalendarWidget';
import { ChartWidget, type ChartRow } from '@/components/widgets/ChartWidget';
import type { Anmeldungen } from '@/types/app';

type Filter = 'all' | 'offen' | 'warte';

interface Stat {
  fest: number;
  warte: number;
  park: number;
  need: number;
  parkCap: number;
}

export default function DashboardOverview({ data }: { data: DashboardData }) {
  const { schichten, anmeldungen } = data;
  const crud = useEntityCrud(data);
  const enrichedAnmeldungen = crud.enriched.anmeldungen;
  const clock = useClock();
  const [filter, setFilter] = useState<Filter>('all');

  const startOf = (s: Schichten) => (s.fields.beginn ? parseISO(s.fields.beginn) : null);
  const endOf = (s: Schichten) => (s.fields.ende ? parseISO(s.fields.ende) : null);

  // Besetzung je Schicht
  const stats = useMemo(() => {
    const m = new Map<string, Stat>();
    for (const s of schichten) {
      m.set(s.record_id, {
        fest: 0,
        warte: 0,
        park: 0,
        need: s.fields.benoetigte_helfer ?? 0,
        parkCap: s.fields.verfuegbare_parkplaetze ?? 0,
      });
    }
    for (const a of anmeldungen) {
      const id = extractRecordId(a.fields.schicht);
      const st = id ? m.get(id) : undefined;
      if (!st) continue;
      if (lookupKey(a.fields.status) === 'warteliste') st.warte += 1;
      else {
        st.fest += 1;
        if (a.fields.parkplatz_benoetigt) st.park += 1;
      }
    }
    return m;
  }, [schichten, anmeldungen]);

  const statOf = (s: Schichten): Stat =>
    stats.get(s.record_id) ?? { fest: 0, warte: 0, park: 0, need: 0, parkCap: 0 };
  const missing = (s: Schichten) => Math.max(0, statOf(s).need - statOf(s).fest);
  const artLabel = (s: Schichten) => s.fields.schicht_art?.label ?? appLabel('schichten');

  const upcoming = useMemo(
    () =>
      schichten
        .filter(s => {
          const e = endOf(s) ?? startOf(s);
          return e && isValid(e) && e >= clock;
        })
        .sort((a, b) => (a.fields.beginn ?? '').localeCompare(b.fields.beginn ?? '')),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [schichten, clock],
  );

  const openSlots = upcoming.reduce((n, s) => n + missing(s), 0);
  const needTotal = upcoming.reduce((n, s) => n + statOf(s).need, 0);
  const festTotal = upcoming.reduce((n, s) => n + Math.min(statOf(s).fest, statOf(s).need), 0);
  const parkCapTotal = upcoming.reduce((n, s) => n + statOf(s).parkCap, 0);
  const parkTotal = upcoming.reduce((n, s) => n + statOf(s).park, 0);
  const warteTotal = upcoming.reduce((n, s) => n + statOf(s).warte, 0);

  const upcomingIds = new Set(upcoming.map(s => s.record_id));
  const waitlist = enrichedAnmeldungen.filter(
    a => lookupKey(a.fields.status) === 'warteliste' && upcomingIds.has(extractRecordId(a.fields.schicht) ?? ''),
  );

  // Hero: nächste unterbesetzte Schicht in den kommenden 48 Stunden
  const horizon = addHours(clock, 48);
  const urgent = upcoming.find(s => {
    const b = startOf(s);
    return b && b <= horizon && missing(s) > 0;
  });

  const events: CalendarEvent[] = schichten
    .filter(s => s.fields.beginn)
    .filter(s => (filter === 'offen' ? missing(s) > 0 : filter === 'warte' ? statOf(s).warte > 0 : true))
    .map(s => {
      const st = statOf(s);
      return {
        id: `schicht:${s.record_id}`,
        start: s.fields.beginn as string,
        end: s.fields.ende,
        title: artLabel(s),
        subtitle:
          st.warte > 0
            ? tx`${st.fest}/${st.need} Helfer · ${st.warte} auf Warteliste`
            : tx`${st.fest}/${st.need} Helfer`,
        tone: st.need > 0 && st.fest >= st.need ? 'success' : st.fest === 0 ? 'destructive' : 'warning',
      } satisfies CalendarEvent;
    });

  const statusRows = useMemo<ChartRow<Anmeldungen>[]>(
    () => anmeldungen.map(a => ({ id: `anmeldungen:${a.record_id}`, data: a })),
    [anmeldungen],
  );

  const when = (s: Schichten) => {
    const b = startOf(s);
    return b ? format(b, 'EEE d.M., HH:mm', { locale: dateFnsLocale() }) : '';
  };

  let context: string;
  if (schichten.length === 0) {
    context = tx`Lege die erste Schicht für das Sommerfest an.`;
  } else if (urgent) {
    context = tx`Als Nächstes: ${artLabel(urgent)} am ${when(urgent)} — es fehlen noch ${missing(urgent)} Helfer.`;
  } else if (upcoming.length > 0) {
    const names = namen(upcoming.slice(0, 3).map(artLabel));
    context = tx`Anstehend: ${names} — alle nächsten Schichten sind gut besetzt.`;
  } else {
    context = tx`Alle Schichten sind vorbei — danke an alle Helferinnen und Helfer!`;
  }

  const hero =
    schichten.length === 0 ? (
      <HeroBanner
        icon={<IconUsersPlus size={48} />}
        action={{ label: tx('Erste Schicht anlegen'), onClick: () => crud.schichten.openCreate({}) }}
      >
        {tx('Noch keine Schichten — lege Aufbau, Grill, Getränke, Kasse und Abbau an, dann können sich Helfer eintragen.')}
      </HeroBanner>
    ) : urgent ? (
      <HeroBanner
        icon={<IconAlertTriangle size={18} />}
        action={{ label: tx('Schicht öffnen'), onClick: () => crud.schichten.openDetail(urgent) }}
      >
        <b>{artLabel(urgent)}</b> {tx`am ${when(urgent)} ist noch nicht voll besetzt — ${missing(urgent)} Helfer fehlen.`}
      </HeroBanner>
    ) : undefined;

  const toggle = (f: Filter) => setFilter(cur => (cur === f ? 'all' : f));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">{gruss(clock)}</h1>
          <p className="text-sm text-muted-foreground">{context}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <a href="#/intents/fuer-schicht-anmelden">
              <IconUsersPlus size={16} className="shrink-0" />
              {tx('Helfer anmelden')}
            </a>
          </Button>
          {crud.schichten.canWrite && (
            <Button onClick={() => crud.schichten.openCreate({})}>
              <IconPlus size={16} className="shrink-0" />
              {tx('Neue Schicht')}
            </Button>
          )}
        </div>
      </div>

      <DashboardGrid
        variant="wide"
        hero={hero}
        kpis={
          schichten.length > 0 ? (
            <StatStrip>
              <StatStripItem
                title={tx('Besetzt')}
                value={`${festTotal}/${needTotal}`}
                tone="default"
              />
              <StatStripItem
                title={tx('Offene Plätze')}
                value={openSlots}
                tone={openSlots > 0 ? 'warning' : 'success'}
                onClick={() => toggle('offen')}
                active={filter === 'offen'}
              />
              <StatStripItem
                title={tx('Warteliste')}
                value={warteTotal}
                onClick={() => toggle('warte')}
                active={filter === 'warte'}
              />
              <StatStripItem
                title={tx('Parkplätze belegt')}
                value={`${parkTotal}/${parkCapTotal}`}
                tone={parkCapTotal > 0 && parkTotal >= parkCapTotal ? 'warning' : 'default'}
              />
            </StatStrip>
          ) : undefined
        }
        primary={
          <CalendarWidget
            events={events}
            defaultView="agenda"
            locale={dateFnsLocale()}
            weekStartsOn={1}
            onEventClick={ev => {
              const rec = schichten.find(s => s.record_id === ev.id.split(':')[1]);
              if (rec) crud.schichten.openDetail(rec);
            }}
            onEmptyClick={
              crud.schichten.canWrite
                ? d => crud.schichten.openCreate({ beginn: format(d, "yyyy-MM-dd'T'HH:mm") })
                : undefined
            }
          />
        }
        aside={
          <>
            <WorkList
              title={tx('Warteliste')}
              items={waitlist.slice(0, 8).map(a => {
                const s = schichten.find(x => x.record_id === extractRecordId(a.fields.schicht));
                return {
                  id: a.record_id,
                  title: `${a.fields.vorname ?? ''} ${a.fields.nachname ?? ''}`.trim(),
                  secondLine: (
                    <>
                      <span className="font-medium text-amber-600">{tx('Warteliste')}</span>
                      <span className="text-muted-foreground"> · {a.schichtName}{s ? ` · ${when(s)}` : ''}</span>
                    </>
                  ),
                  action: { label: tx('Prüfen'), onClick: () => crud.anmeldungen.openEdit(a) },
                };
              })}
              onItemClick={id => {
                const a = anmeldungen.find(x => x.record_id === id);
                if (a) crud.anmeldungen.openDetail(a);
              }}
              empty={{ text: tx('Niemand auf der Warteliste — alle Anmeldungen sind fest dabei.') }}
            />
            <WorkList
              title={tx('Anstehende Schichten')}
              items={upcoming.slice(0, 6).map(s => {
                const st = statOf(s);
                return {
                  id: s.record_id,
                  title: artLabel(s),
                  secondLine: (
                    <>
                      <span className="text-muted-foreground">{when(s)} · </span>
                      <span className={missing(s) > 0 ? 'font-medium text-amber-600' : 'font-medium text-emerald-600'}>
                        {tx`${st.fest}/${st.need} Helfer`}
                      </span>
                      <span className="text-muted-foreground"> · {tx`Parkplätze ${st.park}/${st.parkCap}`}</span>
                    </>
                  ),
                  action: crud.schichten.canWrite
                    ? { label: tx('Bearbeiten'), onClick: () => crud.schichten.openEdit(s) }
                    : undefined,
                };
              })}
              onItemClick={id => {
                const s = schichten.find(x => x.record_id === id);
                if (s) crud.schichten.openDetail(s);
              }}
              empty={{
                text: tx('Keine anstehenden Schichten.'),
                action: crud.schichten.canWrite
                  ? { label: tx('Neue Schicht'), onClick: () => crud.schichten.openCreate({}) }
                  : undefined,
              }}
            />
            <ChartWidget<Anmeldungen>
              title={tx('Anmeldungen nach Status')}
              rows={statusRows}
              dimension={{
                kind: 'category',
                accessor: r => r.data.fields.status,
                label: tx('Status'),
              }}
              tone={seg => (seg.key === 'warteliste' ? 'warning' : 'default')}
            />
          </>
        }
      />
      <span className="sr-only">{countOf('anmeldungen', anmeldungen.length, appLabel('anmeldungen'))}</span>
      {crud.surfaces}
    </div>
  );
}
