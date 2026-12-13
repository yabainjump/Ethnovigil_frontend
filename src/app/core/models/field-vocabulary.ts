// Listes fermées J5/J5.1 (ADR-0019), alignées sur ethnovigil_backend/src/observations/field-vocabulary.ts.
export type Option<T extends string = string> = readonly [value: T, label: string];

export const PLANT_PART_OPTIONS = [
  ['leaf', 'Feuille'], ['root', 'Racine'], ['bark', 'Écorce'], ['stem', 'Tige'], ['fruit', 'Fruit'], ['seed', 'Graine'],
  ['flower', 'Fleur'], ['bulb', 'Bulbe'], ['rhizome', 'Rhizome'], ['whole-plant', 'Plante entière'], ['other', 'Autre'], ['unknown', 'Non précisé'],
] as const satisfies readonly Option[];

// J5.3 (ADR-0021) : valeurs ajoutées en fin de liste; les valeurs existantes ne changent pas, seuls des libellés évoluent.
export const PREPARATION_OPTIONS = [
  ['infusion', 'Infusion'], ['decoction', 'Décoction'], ['maceration', 'Macération'], ['cold-water-maceration', 'Macération à froid dans l’eau'],
  ['alcohol-maceration', 'Macération alcoolique (vin de palme, arki)'], ['powder', 'Trituration ou poudre'], ['juice', 'Jus'],
  ['poultice', 'Cataplasme ou usage externe'], ['direct-application', 'Application directe'], ['inhalation', 'Inhalation'], ['other', 'Autre'], ['unknown', 'Non précisé'],
] as const satisfies readonly Option[];

export const ROUTE_OPTIONS = [
  ['oral', 'Orale'], ['cutaneous', 'Cutanée ou friction'], ['rectal', 'Rectale (lavement)'], ['ocular', 'Oculaire'], ['auricular', 'Auriculaire'],
  ['nasal', 'Nasale'], ['inhaled', 'Inhalée'], ['other', 'Autre'], ['unknown', 'Non précisée'],
] as const satisfies readonly Option[];

export const DOSE_STATUS_OPTIONS = [
  ['not-asked', 'Non abordée'], ['reported', 'Renseignée'], ['partial', 'Partielle'], ['unknown', 'Inconnue / non précisée'],
] as const satisfies readonly Option[];

// Unités de dose du terrain (ADR-0021 amendé) : les contenants usuels d'abord, le métrique ensuite. Personne ne
// dit « 15 ml » au village ; « une cuillère à soupe » se note telle quelle et reste comparable d'une fiche à l'autre.
export const DOSE_UNIT_OPTIONS = [
  ['unknown', 'Non précisée'], ['teaspoon', 'Cuillère à café'], ['tablespoon', 'Cuillère à soupe'], ['glass', 'Verre'],
  ['bamboo-glass', 'Verre en bambou'], ['cup', 'Tasse'], ['bowl', 'Bol'], ['bottle', 'Bouteille'], ['calabash', 'Calebasse'],
  ['handful', 'Poignée'], ['pinch', 'Pincée'], ['drop', 'Goutte'], ['liter', 'Litre'], ['milliliter', 'Millilitre'],
  ['gram', 'Gramme'], ['other', 'Autre (à préciser)'],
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
  ['unknown', 'Inconnue'], ['recovered', 'Guérison sans séquelle'], ['resolved', 'Disparue (épisode unique, ne s’est plus reproduit)'],
  ['improving', 'En amélioration'], ['persisting', 'Persistante'], ['worsening', 'En aggravation'], ['sequelae', 'Séquelles'], ['death', 'Décès'],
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

// Fiche d’enquête terrain — J5.3 (ADR-0021).
export const HARVEST_PLACE_OPTIONS = [
  ['forest', 'Forêt'], ['field-garden', 'Champ ou jardin'], ['roadside-fallow', 'Bord de route ou jachère'], ['market', 'Marché'],
  ['other', 'Autre'], ['unknown', 'Inconnu'],
] as const satisfies readonly Option[];

export const HARVEST_SEASON_OPTIONS = [
  ['unknown', 'Non renseignée'], ['dry-season', 'Saison sèche'], ['rainy-season', 'Saison des pluies'], ['all-year', 'Toute l’année'],
] as const satisfies readonly Option[];

export const INFORMANT_PROFILE_OPTIONS = [
  ['unknown', 'Non renseigné'], ['traditional-healer', 'Tradipraticien ou herboriste'], ['market-vendor', 'Vendeur de plantes au marché'],
  ['patient-household', 'Patient ou ménage'], ['health-professional', 'Professionnel de santé'], ['other', 'Autre'],
] as const satisfies readonly Option[];

export const SEX_OPTIONS = [
  ['unknown', 'Non renseigné'], ['male', 'Masculin'], ['female', 'Féminin'],
] as const satisfies readonly Option[];

export const KNOWLEDGE_ANSWER_OPTIONS = [
  ['not-asked', 'Non abordé'], ['yes', 'Oui'], ['no', 'Non'], ['dont-know', 'Ne sait pas'],
] as const satisfies readonly Option[];

export const MIXTURE_STATUS_OPTIONS = [
  ['unknown', 'Non renseigné'], ['single', 'Plante utilisée seule'], ['mixture', 'En mélange'],
] as const satisfies readonly Option[];

export const MIXTURE_SUBSTANCE_OPTIONS = [
  ['honey', 'Miel'], ['salt', 'Sel'], ['lemon', 'Citron'], ['alcohol', 'Alcool'], ['other', 'Autre'],
] as const satisfies readonly Option[];

export const MIXTURE_FREQUENCY_OPTIONS = [
  ['unknown', 'Non renseignée'], ['always', 'Toujours'], ['often', 'Souvent'], ['sometimes', 'Parfois'],
] as const satisfies readonly Option[];

export const ONSET_CATEGORY_OPTIONS = [
  ['unknown', 'Inconnu'], ['immediate', 'Immédiat (moins de 2 h)'], ['early', 'Précoce (2 à 24 h)'], ['late', 'Tardif (plus de 24 h ou prises répétées)'],
] as const satisfies readonly Option[];

export const DOSE_COMPARISON_OPTIONS = [
  ['unknown', 'Inconnue'], ['same', 'Identique à la dose habituelle'], ['higher', 'Supérieure'], ['lower', 'Inférieure'],
] as const satisfies readonly Option[];

export const YES_NO_UNKNOWN_OPTIONS = [
  ['unknown', 'Non renseigné'], ['yes', 'Oui'], ['no', 'Non'],
] as const satisfies readonly Option[];

export const AGE_UNIT_OPTIONS = [
  ['years', 'ans'], ['months', 'mois'], ['days', 'jours'],
] as const satisfies readonly Option[];

// Normalisation assistée des termes — J6.1 (ADR-0024).
export const NORMALIZATION_STATUS_OPTIONS = [
  ['pending', 'À examiner'], ['accepted', 'Proposition acceptée'], ['modified', 'Terme corrigé'], ['refused', 'Pas de terme normalisé'],
] as const satisfies readonly Option[];

export const NORMALIZATION_ACTOR_OPTIONS = [
  ['none', 'Aucun'], ['collector', 'Enquêteur'], ['reviewer', 'Réviseur'],
] as const satisfies readonly Option[];

/** Localités de la fiche, proposées en suggestion; la saisie libre reste possible. */
export const SUGGESTED_LOCALITIES = ['Bangangté', 'Bazou', 'Banekane', 'Banngoulap'] as const;
export const SUGGESTED_LANGUAGES = ['Medumba'] as const;

type Values<T extends readonly Option[]> = T[number][0];
export type PlantPart = Values<typeof PLANT_PART_OPTIONS>;
export type PreparationMethod = Values<typeof PREPARATION_OPTIONS>;
export type AdministrationRoute = Values<typeof ROUTE_OPTIONS>;
export type DoseStatus = Values<typeof DOSE_STATUS_OPTIONS>;
export type DoseUnit = Values<typeof DOSE_UNIT_OPTIONS>;
export type PlantOrigin = Values<typeof PLANT_ORIGIN_OPTIONS>;
export type BodySystem = Values<typeof BODY_SYSTEM_OPTIONS>;
export type EventEvolution = Values<typeof EVOLUTION_OPTIONS>;
export type PlantContinuation = Values<typeof CONTINUATION_OPTIONS>;
export type RechallengeOutcome = Values<typeof RECHALLENGE_OPTIONS>;
export type Severity = Values<typeof SEVERITY_OPTIONS>;
export type EventConsequence = Values<typeof CONSEQUENCE_OPTIONS>;
export type ConcomitantStatus = Values<typeof CONCOMITANT_STATUS_OPTIONS>;
export type ConcomitantType = Values<typeof CONCOMITANT_TYPE_OPTIONS>;
export type HarvestPlace = Values<typeof HARVEST_PLACE_OPTIONS>;
export type HarvestSeason = Values<typeof HARVEST_SEASON_OPTIONS>;
export type InformantProfile = Values<typeof INFORMANT_PROFILE_OPTIONS>;
export type Sex = Values<typeof SEX_OPTIONS>;
export type KnowledgeAnswer = Values<typeof KNOWLEDGE_ANSWER_OPTIONS>;
export type MixtureStatus = Values<typeof MIXTURE_STATUS_OPTIONS>;
export type MixtureSubstance = Values<typeof MIXTURE_SUBSTANCE_OPTIONS>;
export type MixtureFrequency = Values<typeof MIXTURE_FREQUENCY_OPTIONS>;
export type OnsetCategory = Values<typeof ONSET_CATEGORY_OPTIONS>;
export type DoseComparison = Values<typeof DOSE_COMPARISON_OPTIONS>;
export type YesNoUnknown = Values<typeof YES_NO_UNKNOWN_OPTIONS>;
export type AgeUnit = Values<typeof AGE_UNIT_OPTIONS>;
export type NormalizationStatus = Values<typeof NORMALIZATION_STATUS_OPTIONS>;
export type NormalizationActor = Values<typeof NORMALIZATION_ACTOR_OPTIONS>;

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
