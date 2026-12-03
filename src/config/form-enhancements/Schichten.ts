// Auto-generated. Per-entity form-enhancements config for "Schichten".
// Written by the backend form polish (app/services/form_polish.py) from the
// generator's manifest; scripts/parse-formulas.mjs expands the formula strings.
// Schema: see ./types.ts.

import type { FormEnhancements } from './types';

export const formEnhancements: FormEnhancements = {
  fieldOrder: ["schicht_art", {"row": ["beginn", "ende"]}, {"row": ["benoetigte_helfer", "verfuegbare_parkplaetze"], "cols": "1fr 1fr"}, "beschreibung"],
  defaults: {
    'beginn': { kind: 'today', withTime: true },
    'benoetigte_helfer': { kind: 'literal', value: 1 },
  },
  computed: {
    '_schicht_dauer_stunden': { kind: 'dateDiff', from: 'beginn', to: 'ende', unit: 'hours' },
  },
};

export const computedDeps: Record<string, string[]> = {};
export const computedApplookupRefs: Record<string, {lookupKey: string}[]> = {};
