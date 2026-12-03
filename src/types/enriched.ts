import type { Anmeldungen } from './app';

export type EnrichedAnmeldungen = Anmeldungen & {
  schichtName: string;
  fruehere_anmeldungName: string;
};
