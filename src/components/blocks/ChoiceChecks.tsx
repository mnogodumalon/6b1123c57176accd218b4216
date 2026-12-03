import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

/**
 * ChoiceChecks — SEVERAL of a few options, one checkbox each (a multiple choice of a lookup, or
 * several records of a list a public page shows). The value is the list of chosen keys; the
 * binding is the form's `records(key)` (a `string[]`, required = at least one).
 *
 *   <ChoiceChecks {...form.records('interessen')} options={form.choice('interessen').options} />
 *
 * The group carries the form's field id, so an error summary's link lands on it. Each row is a
 * 44-px thumb target.
 */
export interface ChoiceChecksProps {
  id: string;
  selectedIds: string[];
  onToggle: (key: string) => void;
  options: Array<{ key: string; label: string }>;
  invalid?: boolean;
  'aria-describedby'?: string;
  'aria-labelledby'?: string;
  className?: string;
}

export function ChoiceChecks({ id, selectedIds, onToggle, options, invalid, className = '', ...aria }: ChoiceChecksProps) {
  return (
    <div
      id={id}
      tabIndex={-1}
      role="group"
      aria-invalid={invalid || undefined}
      aria-describedby={aria['aria-describedby']}
      aria-labelledby={aria['aria-labelledby'] ?? `${id}-label`}
      className={`flex flex-col gap-1 rounded-2xl outline-none ${invalid ? 'ring-2 ring-destructive/40 ring-offset-2 ring-offset-background' : ''} ${className}`}
      data-journey-checks=""
    >
      {options.map(opt => {
        const box = `${id}_${opt.key}`;
        return (
          // the whole 44-px row is the target: the box sits INSIDE its label (measured 02.12.2026 — the row was
          // 44 px high, but only the 16-px box and the text line could be tapped)
          <Label key={opt.key} htmlFor={box} className="flex min-h-11 cursor-pointer items-center gap-3 font-normal leading-snug">
            <Checkbox id={box} checked={selectedIds.includes(opt.key)} onCheckedChange={() => onToggle(opt.key)} />
            <span>{opt.label}</span>
          </Label>
        );
      })}
    </div>
  );
}

export default ChoiceChecks;
