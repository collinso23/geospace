import type { EnergyForm } from '../../shared/protocol';
import { ENERGY_FORMS } from '../../shared/protocol';
import { ENERGY, fmtEnergy, fmtKeep } from '../../sim/economy';
import { KIND_LIST, KIND_NAME, KINDS } from '../../sim/kinds';
import { andList, upperFirst } from '../../shared/words';

// Words for energy, for the top bar, the selection panel and the kinds' files (from the Economy panel, which
// step 12's Part 5 shared out to what each belongs to). Every number in them is read from its source.

/** The kinds whose charge runs on a form and refills docked, as “the Anchor’s, the Tender’s and …” (the home’s own refills while it isn’t riding). */
function chargesOn(f: EnergyForm): string {
  return andList(KIND_LIST.filter((k) => KINDS[k].charge?.form === f && !KINDS[k].home).map((k) => `the ${KINDS[k].name}’s`));
}

/** Each form's name, capitalized. */
export const FORM_NAME: Record<EnergyForm, string> = { spin: 'Spin', rhythm: 'Rhythm', heat: 'Heat' };

/** What each form is, and what runs on it. */
export const FORM_WHAT: Record<EnergyForm, string> = {
  spin: `Spin: orderly turning, as a flywheel holds it. The ${KIND_NAME.mothership}’s ride runs on it, refilling its charge from its store while it isn’t riding.`,
  rhythm: `Rhythm: steady pulses. ${upperFirst(chargesOn('rhythm'))} charges run on it: they refill from the ${KIND_NAME.mothership}’s store only while docked in it.`,
  heat: `Heat: jumbled motion, the hardest form to use. The ${KIND_NAME.mothership}’s reactor makes it (${ENERGY.reactor} a second); converted to spin or rhythm, it keeps only ${fmtKeep(ENERGY.keep.heat.spin)}.`,
};

/** What a ship carries, in words: each form it holds any of (build order step 11b). */
export function carriedWords(s: Partial<Record<EnergyForm, number>>): string {
  const parts = ENERGY_FORMS.filter((f) => (s[f] ?? 0) >= 0.5).map((f) => `${fmtEnergy(s[f]!)} ${f}`);
  return parts.length ? parts.join(', ') : 'nothing';
}
