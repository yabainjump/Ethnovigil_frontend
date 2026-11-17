// Listes fermées J5/J5.1 (ADR-0019), alignées sur ethnovigil_backend/src/observations/field-vocabulary.ts.
export type Option<T extends string = string> = readonly [value: T, label: string];

export const PLANT_PART_OPTIONS = [
  ['leaf', 'Feuille'], ['root', 'Racine'], ['bark', 'Écorce'], ['stem', 'Tige'], ['fruit', 'Fruit'], ['seed', 'Graine'],
  ['flower', 'Fleur'], ['bulb', 'Bulbe'], ['rhizome', 'Rhizome'], ['whole-plant', 'Plante entière'], ['other', 'Autre'], ['unknown', 'Non précisé'],
] as const satisfies readonly Option[];

export const PREPARATION_OPTIONS = [
  ['infusion', 'Infusion'], ['decoction', 'Décoction'], ['maceration', 'Macération'], ['powder', 'Poudre'], ['juice', 'Jus'],
  ['poultice', 'Cataplasme'], ['direct-application', 'Application directe'], ['inhalation', 'Inhalation'], ['other', 'Autre'], ['unknown', 'Non précisé'],
] as const satisfies readonly Option[];

export const ROUTE_OPTIONS = [
  ['oral', 'Orale'], ['cutaneous', 'Cutanée'], ['ocular', 'Oculaire'], ['nasal', 'Nasale'], ['inhaled', 'Inhalée'], ['other', 'Autre'], ['unknown', 'Non précisée'],
] as const satisfies readonly Option[];

export const DOSE_STATUS_OPTIONS = [
  ['not-asked', 'Non abordée'], ['reported', 'Renseignée'], ['partial', 'Partielle'], ['unknown', 'Inconnue / non précisée'],
] as const satisfies readonly Option[];

export const PLANT_ORIGIN_OPTIONS = [
  ['wild', 'Sauvage'], ['cultivated', 'Cultivée'], ['purchased', 'Achetée'], ['self-harvested', 'Récoltée par le répondant'], ['other', 'Autre'], ['unknown', 'Inconnue'],
] as const satisfies readonly Option[];

export const BODY_SYSTEM_OPTIONS = [
  ['unclassified', 'Non classé'], ['digestive', 'Digestif'], ['neurological', 'Neurologique'], ['cutaneous', 'Cutané'],
  ['cardiovascular', 'Cardiovasculaire'], ['respiratory', 'Respiratoire'], ['hepatic', 'Hépatique'], ['renal-urinary', 'Rénal / urinaire'],
  ['hematological', 'Hématologique'], ['immunological-allergic', 'Immunologique / allergique'], ['reproductive', 'Reproductif'],
  ['general', 'Général'], ['other', 'Autre'],
] as const satisfies readonly Option[];

export const EVOLUTION_OPTIONS = [
  ['unknown', 'Inconnue'], ['resolved', 'Disparue'], ['improving', 'En amélioration'], ['persisting', 'Persistante'], ['worsening', 'En aggravation'],
] as const satisfies readonly Option[];

export const CONTINUATION_OPTIONS = [
  ['unknown', 'Inconnu'], ['stopped', 'Plante arrêtée'], ['reduced', 'Prise réduite'], ['continued', 'Prise poursuivie'],
] as const satisfies readonly Option[];

export const RECHALLENGE_OPTIONS = [
  ['unknown', 'Inconnu'], ['recurred', 'Réapparue après nouvelle prise'], ['not-recurred', 'Non réapparue après nouvelle prise'], ['not-retaken', 'Plante non reprise'],
] as const satisfies readonly Option[];

export const SEVERITY_OPTIONS = [
  ['unknown', 'Inconnue'], ['mild', 'Légère'], ['moderate', 'Modérée'], ['severe', 'Sévère'],
] as const satisfies readonly Option[];

export const CONSEQUENCE_OPTIONS = [
  ['none', 'Aucune conséquence rapportée'], ['plant-stopped', 'Arrêt de la plante'], ['medical-consultation', 'Consultation médicale'],
  ['hospitalization', 'Hospitalisation'], ['treatment', 'Traitement'], ['temporary-incapacity', 'Incapacité temporaire'], ['other', 'Autre'],
] as const satisfies readonly Option[];

export const CONCOMITANT_STATUS_OPTIONS = [
  ['unknown', 'Non renseigné'], ['none', 'Aucun autre produit'], ['reported', 'Autres produits rapportés'],
] as const satisfies readonly Option[];

export const CONCOMITANT_TYPE_OPTIONS = [
  ['medication', 'Médicament'], ['other-plant', 'Autre plante médicinale'], ['supplement', 'Complément alimentaire'],
  ['food', 'Aliment particulier'], ['alcohol-substance', 'Alcool ou autre substance'], ['other', 'Autre'],
] as const satisfies readonly Option[];

type Values<T extends readonly Option[]> = T[number][0];
export type PlantPart = Values<typeof PLANT_PART_OPTIONS>;
export type PreparationMethod = Values<typeof PREPARATION_OPTIONS>;
export type AdministrationRoute = Values<typeof ROUTE_OPTIONS>;
export type DoseStatus = Values<typeof DOSE_STATUS_OPTIONS>;
export type PlantOrigin = Values<typeof PLANT_ORIGIN_OPTIONS>;
export type BodySystem = Values<typeof BODY_SYSTEM_OPTIONS>;
export type EventEvolution = Values<typeof EVOLUTION_OPTIONS>;
export type PlantContinuation = Values<typeof CONTINUATION_OPTIONS>;
export type RechallengeOutcome = Values<typeof RECHALLENGE_OPTIONS>;
export type Severity = Values<typeof SEVERITY_OPTIONS>;
export type EventConsequence = Values<typeof CONSEQUENCE_OPTIONS>;
export type ConcomitantStatus = Values<typeof CONCOMITANT_STATUS_OPTIONS>;
export type ConcomitantType = Values<typeof CONCOMITANT_TYPE_OPTIONS>;

export const MAX_ADVERSE_EVENTS = 50;
export const MAX_CONCOMITANT_PRODUCTS = 20;

/** Libellé lisible d’une valeur contrôlée; une valeur inconnue est restituée telle quelle. */
export function optionLabel(options: readonly Option[], value: string): string {
  return options.find(([key]) => key === value)?.[1] ?? value;
}

/** Ne garde que les valeurs autorisées, sans doublon, dans l’ordre de saisie. */
export function allowedValues<T extends string>(options: readonly Option<T>[], values: unknown): T[] {
  if (!Array.isArray(values)) return [];
  const allowed = new Set<string>(options.map(([key]) => key));
  return [...new Set(values.filter((value): value is T => typeof value === 'string' && allowed.has(value)))];
}

export function allowedValue<T extends string>(options: readonly Option<T>[], value: unknown, fallback: T): T {
  return typeof value === 'string' && options.some(([key]) => key === value) ? value as T : fallback;
}
