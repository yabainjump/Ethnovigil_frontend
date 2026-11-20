// Tranches d’âge J5.3 (ADR-0021), alignées sur ethnovigil_backend/src/observations/age-groups.ts.
// Les premières tranches suivent la classification pédiatrique ICH E11; les adultes sont regroupés par 5 ans.
import type { Option } from './field-vocabulary';

const ADULT_BANDS: Array<[number, number]> = [[18, 24], ...Array.from({ length: 12 }, (_, index): [number, number] => [25 + index * 5, 29 + index * 5])];

export const AGE_GROUP_OPTIONS = [
  ['unknown', 'Inconnue'], ['newborn', 'Nouveau-né (0 à 27 jours)'], ['infant', 'Nourrisson (28 jours à 23 mois)'],
  ['young-child', 'Petit enfant (2 à 5 ans)'], ['child', 'Enfant (6 à 11 ans)'], ['adolescent', 'Adolescent (12 à 17 ans)'],
  ...ADULT_BANDS.map(([from, to]): Option => [`${from}-${to}`, `${from} à ${to} ans`]),
  ['85-plus', '85 ans et plus'],
] as const satisfies readonly Option[];

export type AgeGroup = string;
export type AgeUnit = 'years' | 'months' | 'days';

export const AGE_LIMITS: Record<AgeUnit, number> = { years: 120, months: 1440, days: 3650 };
const AGE_GROUP_VALUES = new Set<string>(AGE_GROUP_OPTIONS.map(([value]) => value));

export function isAgeGroup(value: unknown): value is AgeGroup { return typeof value === 'string' && AGE_GROUP_VALUES.has(value); }

/** Tranches compatibles avec un âge réel; deux tranches quand l’âge saisi ne permet pas de trancher (moins d’un mois ou 0 an). */
export function ageGroupsFor(value: number, unit: AgeUnit): AgeGroup[] {
  if (!Number.isInteger(value) || value < 0 || value > AGE_LIMITS[unit]) return [];
  if (unit === 'days') return value <= 27 ? ['newborn'] : value < 730 ? ['infant'] : byYears(Math.floor(value / 365.25));
  if (unit === 'months') return value === 0 ? ['newborn', 'infant'] : value <= 23 ? ['infant'] : byYears(Math.floor(value / 12));
  return byYears(value);
}

function byYears(years: number): AgeGroup[] {
  if (years === 0) return ['newborn', 'infant'];
  if (years === 1) return ['infant'];
  if (years <= 5) return ['young-child'];
  if (years <= 11) return ['child'];
  if (years <= 17) return ['adolescent'];
  const band = ADULT_BANDS.find(([from, to]) => years >= from && years <= to);
  return [band ? `${band[0]}-${band[1]}` : '85-plus'];
}

/** Tranche à enregistrer : déduite de l’âge réel quand il est saisi, sinon celle choisie par l’enquêteur. */
export function resolveAgeGroup(value: number | null, unit: AgeUnit, chosen: AgeGroup): AgeGroup {
  const current = isAgeGroup(chosen) ? chosen : 'unknown';
  if (value === null) return current;
  const possible = ageGroupsFor(value, unit);
  if (possible.includes(current)) return current;
  return possible.length === 1 ? possible[0] : 'unknown';
}

/** Une tranche est cohérente si elle correspond à l’âge réel, ou reste « inconnue » quand l’âge est ambigu. */
export function ageGroupConsistent(value: number | null, unit: AgeUnit, group: AgeGroup): boolean {
  if (value === null) return isAgeGroup(group);
  const possible = ageGroupsFor(value, unit);
  return possible.includes(group) || (possible.length > 1 && group === 'unknown');
}
