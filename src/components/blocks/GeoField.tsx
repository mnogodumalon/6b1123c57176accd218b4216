import { useState } from 'react';
import { IconCurrentLocation, IconMapPin, IconX } from '@tabler/icons-react';
import { Button } from '@/components/ui/button';
import { AddressAutocomplete } from '@/components/AddressAutocomplete';
import { t } from '@/i18n';

/**
 * GeoField — ONE place for a geo field of a step form (public page or flow).
 * Bind it with `form.geo(key)` (Bound does that for a field of kind `geo`):
 *   <GeoField {...form.geo('standort')} />
 * Two ways in: the device's position (one tap) or an address that was found.
 * The value is `{ lat, long, info }` — `info` names the place (the address, or
 * the coordinates for a bare position); the API refuses a point without it.
 * Never build a point by hand in a page.
 */
export type GeoValue = { lat: number; long: number; info: string };

export interface GeoFieldProps {
  id: string;
  name: string;
  value: GeoValue | null;
  onChange: (value: GeoValue | null) => void;
  required?: boolean;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}

const coords = (lat: number, long: number) => `${lat.toFixed(5)}, ${long.toFixed(5)}`;

export function GeoField({ id, name, value, onChange, invalid, describedBy, disabled }: GeoFieldProps) {
  const [locating, setLocating] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const locate = () => {
    if (!('geolocation' in navigator)) { setProblem(t('geo_unavailable')); return; }
    setProblem(null);
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const { latitude: lat, longitude: long } = pos.coords;
        onChange({ lat, long, info: coords(lat, long) });
        setLocating(false);
      },
      err => {
        setProblem(err.code === err.PERMISSION_DENIED ? t('geo_denied') : t('geo_failed'));
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  };

  return (
    <div className="space-y-2" id={id} data-key={name} role="group" aria-invalid={invalid || undefined} aria-describedby={describedBy}>
      {value ? (
        <div className="flex min-w-0 items-center gap-2 rounded-xl border bg-card px-3 py-2">
          <IconMapPin size={16} className="shrink-0 text-muted-foreground" aria-hidden="true" />
          <span className="min-w-0 flex-1 truncate text-sm" title={value.info}>{value.info || coords(value.lat, value.long)}</span>
          <Button type="button" variant="ghost" size="icon" aria-label={t('geo_remove')} onClick={() => onChange(null)} disabled={disabled}>
            <IconX size={16} />
          </Button>
        </div>
      ) : (
        <>
          <Button
            type="button"
            variant="outline"
            className="w-full justify-start gap-2 max-sm:h-11"
            onClick={locate}
            disabled={disabled || locating}
            data-journey-geo=""
          >
            <IconCurrentLocation size={16} className="shrink-0" />
            {locating ? t('geo_locating') : t('geo_use_position')}
          </Button>
          <AddressAutocomplete
            placeholder={t('geo_address_placeholder')}
            onSelect={r => { setProblem(null); onChange({ lat: r.lat, long: r.long, info: r.label || coords(r.lat, r.long) }); }}
          />
        </>
      )}
      {problem && <p role="alert" className="text-sm text-destructive">{problem}</p>}
    </div>
  );
}
