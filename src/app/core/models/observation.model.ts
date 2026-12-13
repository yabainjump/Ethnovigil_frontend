import type { SyncStatus } from './survey.model';
import {
  type AdministrationRoute, type AgeUnit, type BodySystem, type ConcomitantStatus, type ConcomitantType, type DoseComparison, type DoseStatus, type DoseUnit,
  type EventConsequence, type EventEvolution, type HarvestPlace, type HarvestSeason, type InformantProfile, type KnowledgeAnswer,
  type MixtureFrequency, type MixtureStatus, type NormalizationActor, type NormalizationStatus, type MixtureSubstance, type OnsetCategory, type PlantContinuation, type PlantOrigin, type PlantPart,
  type PreparationMethod, type RechallengeOutcome, type Severity, type Sex, type YesNoUnknown,
  AGE_UNIT_OPTIONS, BODY_SYSTEM_OPTIONS, CONCOMITANT_STATUS_OPTIONS, CONCOMITANT_TYPE_OPTIONS, CONSEQUENCE_OPTIONS, CONTINUATION_OPTIONS,
  DOSE_COMPARISON_OPTIONS, DOSE_STATUS_OPTIONS, DOSE_UNIT_OPTIONS, EVOLUTION_OPTIONS, HARVEST_PLACE_OPTIONS, HARVEST_SEASON_OPTIONS, INFORMANT_PROFILE_OPTIONS,
  KNOWLEDGE_ANSWER_OPTIONS, MAX_ADVERSE_EVENTS, MAX_CONCOMITANT_PRODUCTS, MIXTURE_FREQUENCY_OPTIONS, MIXTURE_STATUS_OPTIONS,
  MIXTURE_SUBSTANCE_OPTIONS, NORMALIZATION_ACTOR_OPTIONS, NORMALIZATION_STATUS_OPTIONS, ONSET_CATEGORY_OPTIONS, PLANT_ORIGIN_OPTIONS, PLANT_PART_OPTIONS, PREPARATION_OPTIONS, RECHALLENGE_OPTIONS,
  ROUTE_OPTIONS, SEVERITY_OPTIONS, SEX_OPTIONS, YES_NO_UNKNOWN_OPTIONS, allowedValue, allowedValues,
} from './field-vocabulary';
import { AGE_LIMITS, type AgeGroup, resolveAgeGroup } from './age-groups';

export type IdentificationStatus = 'unknown' | 'provisional' | 'confirmed';
export type IdentificationCertainty = 'unknown' | 'low' | 'medium' | 'high';
export type LifeForm = 'tree' | 'shrub' | 'herb' | 'liana' | 'other' | 'unknown';
export type InformationSourceType = 'direct-observation' | 'interview' | 'literature' | 'other';
export type PhotoType = 'whole-plant' | 'leaf' | 'flower' | 'fruit' | 'bark' | 'root' | 'other';
export type PhotoTransferStatus = 'pending' | 'uploading' | 'uploaded' | 'error';
export type LocationAcquisitionMode = 'automatic' | 'manual';
export type ConsentStatus = 'not-applicable' | 'obtained' | 'refused' | 'not-documented';

export interface EthnobotanicalUse {
  id: string;
  observationId: string;
  category: string;
  reportedIndication: string;
  plantPart: string;
  reportedPreparation: string;
  reportedAdministration: string;
  reportedFrequency: string;
  reportedPrecautions: string;
  notes: string;
  // J5.1 (ADR-0019) : listes contrôlées et dose, en complément des champs libres historiques.
  plantParts: PlantPart[];
  preparationMethods: PreparationMethod[];
  administrationRoutes: AdministrationRoute[];
  /** Retirés de la saisie par l’amendement de l’ADR-0021 ; conservés pour les fiches déjà recueillies. */
  plantQuantity: string;
  preparedQuantity: string;
  administeredQuantity: string;
  administeredAmount: number | null;
  administeredUnit: DoseUnit;
  useDuration: string;
  doseStatus: DoseStatus;
  // J5.3 (ADR-0021) : plante seule ou en mélange.
  mixtureStatus: MixtureStatus;
  mixturePlants: string;
  mixtureSubstances: MixtureSubstance[];
  mixtureFrequency: MixtureFrequency;
}

export interface ConcomitantProduct {
  id: string;
  type: ConcomitantType;
  name: string;
  notes: string;
}

/** Manifestation rapportée par le répondant : information déclarative, sans conclusion de causalité. */
export interface AdverseEvent {
  id: string;
  observationId: string;
  relatedUseId: string | null;
  reportedTerm: string;
  /** Premier système de `bodySystems`, conservé pour les clients J5 (choix unique). */
  bodySystem: BodySystem;
  bodySystems: BodySystem[];
  onsetCategory: OnsetCategory;
  onsetPeriod: string;
  onsetDelay: string;
  duration: string;
  perceivedIntensity: string;
  evolution: EventEvolution;
  plantContinuation: PlantContinuation;
  rechallenge: RechallengeOutcome;
  severity: Severity;
  consequences: EventConsequence[];
  consequenceNotes: string;
  concomitantStatus: ConcomitantStatus;
  concomitantProducts: ConcomitantProduct[];
  otherFactors: string;
  notes: string;
  // J5.3 (ADR-0021) : dose au moment de l’effet et profil du patient.
  doseAtEvent: string;
  doseAtEventAmount: number | null;
  doseAtEventUnit: DoseUnit;
  doseComparison: DoseComparison;
  intakesBeforeEvent: number | null;
  treatmentDurationDays: number | null;
  patientAgeValue: number | null;
  patientAgeUnit: AgeUnit;
  patientAgeGroup: AgeGroup;
  pregnancy: YesNoUnknown;
  pregnancyMonth: number | null;
  breastfeeding: YesNoUnknown;
  // J6.1 (ADR-0024) : normalisation assistée; le terme rapporté reste la référence, jamais remplacé.
  /** Terme proposé par le dictionnaire au moment de la décision. */
  proposedTerm: string;
  /** Terme retenu (accepté ou corrigé); vide tant que rien n'est décidé ou si la proposition est refusée. */
  normalizedTerm: string;
  normalizedTermId: string | null;
  normalizationStatus: NormalizationStatus;
  normalizationBy: NormalizationActor;
}

export interface InformationSource {
  id: string;
  observationId: string;
  type: InformationSourceType;
  respondentAlias: string;
  collectedAt: string;
  consent: ConsentStatus;
  provenanceNotes: string;
  // J5.3 (ADR-0021) : profil de l’informateur et questions de connaissance.
  informantProfile: InformantProfile;
  informantSex: Sex;
  informantAgeYears: number | null;
  informantAgeGroup: AgeGroup;
  pregnancyAdvice: KnowledgeAnswer;
  pregnancyAdvicePlants: string;
  childAdvice: KnowledgeAnswer;
  childAdvicePlants: string;
}

export interface ObservationLocation {
  observationId: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  altitude?: number;
  capturedAt: string;
  acquisitionMode: LocationAcquisitionMode;
  notes: string;
}

export interface BotanicalPhoto {
  id: string;
  observationId: string;
  type: PhotoType;
  localPath: string;
  mimeType: string;
  size: number;
  sha256: string;
  createdAt: string;
  caption: string;
  deletionState: 'active' | 'pending-deletion';
  transferStatus: PhotoTransferStatus;
  transferAttempts: number;
  nextTransferAt: string;
  lastTransferError?: string;
}

export interface BotanicalObservation {
  id: string;
  surveyId: string;
  createdAt: string;
  updatedAt: string;
  localName: string;
  localNameLanguage: string;
  presumedScientificName: string;
  botanicalFamily: string;
  otherLocalNames: string[];
  identificationCertainty: IdentificationCertainty;
  identificationStatus: IdentificationStatus;
  identificationNotes: string;
  lifeForm: LifeForm;
  generalDescription: string;
  leavesDescription: string;
  flowersDescription: string;
  fruitsDescription: string;
  barkOrStemDescription: string;
  rootsDescription: string;
  observedHabitat: string;
  plantCondition: string;
  additionalNotes: string;
  plantOrigins: PlantOrigin[];
  // J5.3 (ADR-0021) : numéro de fiche papier, lieu et période de récolte.
  formNumber: string;
  harvestPlaces: HarvestPlace[];
  harvestVillage: string;
  harvestSeason: HarvestSeason;
  harvestMonth: number | null;
  /**
   * J11 (ADR-0035), point 14 : l'accord du répondant pour qu'une photographie de cette plante soit envoyée à un
   * service d'identification. Faux par défaut, y compris pour toute observation collectée avant J11 : sans accord
   * explicite, la fonction est absente de l'écran, et non pas grisée.
   */
  aiPhotoConsent: boolean;
  revision: number;
  syncStatus: SyncStatus;
  serverRevision?: number;
  syncOwnerId?: string;
  deletedAt?: string;
  uses: EthnobotanicalUse[];
  sources: InformationSource[];
  location?: ObservationLocation;
  photos: BotanicalPhoto[];
  adverseEvents: AdverseEvent[];
  legacyId?: string;
}

export type ObservationInput = Omit<BotanicalObservation,
  'id' | 'createdAt' | 'updatedAt' | 'revision' | 'syncStatus' | 'photos' |
  'uses' | 'sources' | 'adverseEvents'> & {
    uses: Array<Omit<EthnobotanicalUse, 'id' | 'observationId'> & { id?: string }>;
    sources: Array<Omit<InformationSource, 'id' | 'observationId'>>;
    adverseEvents: Array<Omit<AdverseEvent, 'id' | 'observationId'> & { id?: string }>;
  };

const text = (value: unknown, max: number): string => typeof value === 'string' ? value.slice(0, max) : '';
/** Entier borné ou `null`; une valeur hors bornes n’est pas tronquée mais retirée. */
export const boundedInteger = (value: unknown, min: number, max: number): number | null =>
  typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max ? value : null;

/** Quantité bornée ou `null`. Décimale, parce qu’une demi-cuillère est une dose courante. */
export const boundedAmount = (value: unknown, min: number, max: number): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max ? value : null;

/** Valeurs neutres des champs de fiche J5.3 pour une observation créée sans eux (import historique). */
export function observationFieldDefaults(): Pick<BotanicalObservation, 'formNumber' | 'harvestPlaces' | 'harvestVillage' | 'harvestSeason' | 'harvestMonth' | 'aiPhotoConsent'> {
  return { formNumber: '', harvestPlaces: [], harvestVillage: '', harvestSeason: 'unknown', harvestMonth: null, aiPhotoConsent: false };
}

/**
 * Champs J5.3 par entité; SQLite les range dans une colonne JSON `fiche_details` (schéma v6).
 *
 * `aiPhotoConsent` (J11) y est ajouté plutôt que dans une colonne : la colonne JSON existe déjà, et une migration
 * de schéma sur les téléphones déjà en service se paie en risque pour un booléen. Les enregistrements antérieurs
 * n'ont pas la clé, et `normalizeObservationAggregate` la lit alors comme fausse — ce qui est la bonne réponse.
 */
export const OBSERVATION_FICHE_KEYS = ['formNumber', 'harvestPlaces', 'harvestVillage', 'harvestSeason', 'harvestMonth', 'aiPhotoConsent'] as const;
export const SOURCE_FICHE_KEYS = ['informantProfile', 'informantSex', 'informantAgeYears', 'informantAgeGroup', 'pregnancyAdvice', 'pregnancyAdvicePlants', 'childAdvice', 'childAdvicePlants'] as const;
export const USE_FICHE_KEYS = ['mixtureStatus', 'mixturePlants', 'mixtureSubstances', 'mixtureFrequency',
  'administeredAmount', 'administeredUnit'] as const;
export const EVENT_FICHE_KEYS = ['bodySystems', 'onsetCategory', 'doseAtEvent', 'doseAtEventAmount', 'doseAtEventUnit', 'doseComparison', 'intakesBeforeEvent', 'treatmentDurationDays',
  'patientAgeValue', 'patientAgeUnit', 'patientAgeGroup', 'pregnancy', 'pregnancyMonth', 'breastfeeding',
  'proposedTerm', 'normalizedTerm', 'normalizedTermId', 'normalizationStatus', 'normalizationBy'] as const;

export function pickDetails<T extends object>(value: T, keys: readonly string[]): Record<string, unknown> {
  const source = value as Record<string, unknown>;
  return Object.fromEntries(keys.filter((key) => key in source).map((key) => [key, source[key]]));
}

export const MAX_FORM_NUMBER_LENGTH = 40;
export const MAX_DOSE_AMOUNT = 10000;
export const MAX_INTAKES = 1000;
export const MAX_TREATMENT_DAYS = 3650;

/** Complète un usage antérieur à J5.1 avec des valeurs neutres, sans toucher aux champs libres. */
export function normalizeUse(raw: Partial<EthnobotanicalUse> & Pick<EthnobotanicalUse, 'id' | 'observationId'>): EthnobotanicalUse {
  return {
    id: raw.id, observationId: raw.observationId, category: text(raw.category, 120), reportedIndication: text(raw.reportedIndication, 4000),
    plantPart: text(raw.plantPart, 120), reportedPreparation: text(raw.reportedPreparation, 4000),
    reportedAdministration: text(raw.reportedAdministration, 4000), reportedFrequency: text(raw.reportedFrequency, 200),
    reportedPrecautions: text(raw.reportedPrecautions, 4000), notes: text(raw.notes, 4000),
    plantParts: allowedValues(PLANT_PART_OPTIONS, raw.plantParts), preparationMethods: allowedValues(PREPARATION_OPTIONS, raw.preparationMethods),
    administrationRoutes: allowedValues(ROUTE_OPTIONS, raw.administrationRoutes), plantQuantity: text(raw.plantQuantity, 200),
    preparedQuantity: text(raw.preparedQuantity, 200), administeredQuantity: text(raw.administeredQuantity, 200),
    administeredAmount: boundedAmount(raw.administeredAmount, 0, MAX_DOSE_AMOUNT),
    administeredUnit: allowedValue(DOSE_UNIT_OPTIONS, raw.administeredUnit, 'unknown'),
    useDuration: text(raw.useDuration, 200), doseStatus: allowedValue(DOSE_STATUS_OPTIONS, raw.doseStatus, 'not-asked'),
    ...mixtureOf(raw),
  };
}

/** Les détails du mélange n’ont de sens que pour une plante déclarée « en mélange » (règle vérifiée aussi par l’API). */
function mixtureOf(raw: Partial<EthnobotanicalUse>): Pick<EthnobotanicalUse, 'mixtureStatus' | 'mixturePlants' | 'mixtureSubstances' | 'mixtureFrequency'> {
  const mixtureStatus = allowedValue(MIXTURE_STATUS_OPTIONS, raw.mixtureStatus, 'unknown');
  if (mixtureStatus !== 'mixture') return { mixtureStatus, mixturePlants: '', mixtureSubstances: [], mixtureFrequency: 'unknown' };
  return { mixtureStatus, mixturePlants: text(raw.mixturePlants, 500), mixtureSubstances: allowedValues(MIXTURE_SUBSTANCE_OPTIONS, raw.mixtureSubstances),
    mixtureFrequency: allowedValue(MIXTURE_FREQUENCY_OPTIONS, raw.mixtureFrequency, 'unknown') };
}

/** Complète une source antérieure à J5.3; la tranche d’âge est recalculée à partir de l’âge réel s’il existe. */
export function normalizeSource(raw: Partial<InformationSource> & Pick<InformationSource, 'id' | 'observationId'>): InformationSource {
  const informantAgeYears = boundedInteger(raw.informantAgeYears, 0, AGE_LIMITS.years);
  const pregnancyAdvice = allowedValue(KNOWLEDGE_ANSWER_OPTIONS, raw.pregnancyAdvice, 'not-asked');
  const childAdvice = allowedValue(KNOWLEDGE_ANSWER_OPTIONS, raw.childAdvice, 'not-asked');
  return {
    id: raw.id, observationId: raw.observationId, type: raw.type ?? 'interview', respondentAlias: text(raw.respondentAlias, 120),
    collectedAt: raw.collectedAt ?? '', consent: raw.consent ?? 'not-documented', provenanceNotes: text(raw.provenanceNotes, 4000),
    informantProfile: allowedValue(INFORMANT_PROFILE_OPTIONS, raw.informantProfile, 'unknown'),
    informantSex: allowedValue(SEX_OPTIONS, raw.informantSex, 'unknown'), informantAgeYears,
    informantAgeGroup: resolveAgeGroup(informantAgeYears, 'years', raw.informantAgeGroup ?? 'unknown'),
    pregnancyAdvice, pregnancyAdvicePlants: pregnancyAdvice === 'yes' ? text(raw.pregnancyAdvicePlants, 500) : '',
    childAdvice, childAdvicePlants: childAdvice === 'yes' ? text(raw.childAdvicePlants, 500) : '',
  };
}

/** Systèmes multiples J5.3 : une fiche J5 (choix unique) devient une liste d’un élément. */
function bodySystemsOf(raw: Partial<AdverseEvent>): BodySystem[] {
  if (Array.isArray(raw.bodySystems)) return allowedValues(BODY_SYSTEM_OPTIONS, raw.bodySystems).filter((value) => value !== 'unclassified');
  const single = allowedValue(BODY_SYSTEM_OPTIONS, raw.bodySystem, 'unclassified');
  return single === 'unclassified' ? [] : [single];
}

export function normalizeAdverseEvent(raw: Partial<AdverseEvent> & Pick<AdverseEvent, 'id' | 'observationId'>): AdverseEvent {
  const concomitantProducts = Array.isArray(raw.concomitantProducts) ? raw.concomitantProducts.slice(0, MAX_CONCOMITANT_PRODUCTS).map((item) => ({
    id: typeof item?.id === 'string' ? item.id : crypto.randomUUID(), type: allowedValue(CONCOMITANT_TYPE_OPTIONS, item?.type, 'other'),
    name: text(item?.name, 200), notes: text(item?.notes, 500),
  })) : [];
  const bodySystems = bodySystemsOf(raw);
  const patientAgeUnit = allowedValue(AGE_UNIT_OPTIONS, raw.patientAgeUnit, 'years');
  const patientAgeValue = boundedInteger(raw.patientAgeValue, 0, AGE_LIMITS[patientAgeUnit]);
  const pregnancy = allowedValue(YES_NO_UNKNOWN_OPTIONS, raw.pregnancy, 'unknown');
  return {
    id: raw.id, observationId: raw.observationId, relatedUseId: typeof raw.relatedUseId === 'string' && raw.relatedUseId ? raw.relatedUseId : null,
    reportedTerm: text(raw.reportedTerm, 500), bodySystem: bodySystems[0] ?? 'unclassified', bodySystems,
    onsetCategory: allowedValue(ONSET_CATEGORY_OPTIONS, raw.onsetCategory, 'unknown'),
    onsetPeriod: text(raw.onsetPeriod, 200), onsetDelay: text(raw.onsetDelay, 200), duration: text(raw.duration, 200),
    perceivedIntensity: text(raw.perceivedIntensity, 200), evolution: allowedValue(EVOLUTION_OPTIONS, raw.evolution, 'unknown'),
    plantContinuation: allowedValue(CONTINUATION_OPTIONS, raw.plantContinuation, 'unknown'),
    rechallenge: allowedValue(RECHALLENGE_OPTIONS, raw.rechallenge, 'unknown'), severity: allowedValue(SEVERITY_OPTIONS, raw.severity, 'unknown'),
    consequences: allowedValues(CONSEQUENCE_OPTIONS, raw.consequences), consequenceNotes: text(raw.consequenceNotes, 1000),
    concomitantStatus: allowedValue(CONCOMITANT_STATUS_OPTIONS, raw.concomitantStatus, 'unknown'), concomitantProducts,
    otherFactors: text(raw.otherFactors, 2000), notes: text(raw.notes, 2000),
    doseAtEvent: text(raw.doseAtEvent, 200), doseAtEventAmount: boundedAmount(raw.doseAtEventAmount, 0, MAX_DOSE_AMOUNT),
    doseAtEventUnit: allowedValue(DOSE_UNIT_OPTIONS, raw.doseAtEventUnit, 'unknown'),
    doseComparison: allowedValue(DOSE_COMPARISON_OPTIONS, raw.doseComparison, 'unknown'),
    intakesBeforeEvent: boundedInteger(raw.intakesBeforeEvent, 0, MAX_INTAKES),
    treatmentDurationDays: boundedInteger(raw.treatmentDurationDays, 0, MAX_TREATMENT_DAYS),
    patientAgeValue, patientAgeUnit, patientAgeGroup: resolveAgeGroup(patientAgeValue, patientAgeUnit, raw.patientAgeGroup ?? 'unknown'),
    pregnancy, pregnancyMonth: pregnancy === 'yes' ? boundedInteger(raw.pregnancyMonth, 1, 9) : null,
    breastfeeding: allowedValue(YES_NO_UNKNOWN_OPTIONS, raw.breastfeeding, 'unknown'),
    ...normalizationOf(raw),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Décision de normalisation cohérente (règles vérifiées aussi par l'API) : un terme retenu n'existe que si la
 * proposition est acceptée ou corrigée, et une décision est toujours attribuée à un enquêteur ou à un réviseur.
 */
export function normalizationOf(raw: Partial<AdverseEvent>): Pick<AdverseEvent, 'proposedTerm' | 'normalizedTerm' | 'normalizedTermId' | 'normalizationStatus' | 'normalizationBy'> {
  const proposedTerm = text(raw.proposedTerm, 160).trim();
  const normalizedTerm = text(raw.normalizedTerm, 160).trim();
  let status = allowedValue(NORMALIZATION_STATUS_OPTIONS, raw.normalizationStatus, 'pending');
  if ((status === 'accepted' || status === 'modified') && !normalizedTerm) status = 'pending';
  if (status === 'pending') return { proposedTerm, normalizedTerm: '', normalizedTermId: null, normalizationStatus: 'pending', normalizationBy: 'none' };
  const actor = allowedValue(NORMALIZATION_ACTOR_OPTIONS, raw.normalizationBy, 'collector');
  return {
    proposedTerm, normalizationStatus: status, normalizationBy: actor === 'none' ? 'collector' : actor,
    normalizedTerm: status === 'refused' ? '' : normalizedTerm,
    normalizedTermId: status !== 'refused' && typeof raw.normalizedTermId === 'string' && UUID.test(raw.normalizedTermId) ? raw.normalizedTermId : null,
  };
}

/** Normalise un agrégat lu localement ou reçu du serveur; les enregistrements antérieurs à J5 restent valides. */
export function normalizeObservationAggregate(raw: BotanicalObservation): BotanicalObservation {
  return {
    ...raw,
    plantOrigins: allowedValues(PLANT_ORIGIN_OPTIONS, raw.plantOrigins),
    formNumber: text(raw.formNumber, MAX_FORM_NUMBER_LENGTH).trim(), harvestPlaces: allowedValues(HARVEST_PLACE_OPTIONS, raw.harvestPlaces),
    harvestVillage: text(raw.harvestVillage, 200), harvestSeason: allowedValue(HARVEST_SEASON_OPTIONS, raw.harvestSeason, 'unknown'),
    harvestMonth: boundedInteger(raw.harvestMonth, 1, 12),
    // J11 : tout ce qui n'est pas un accord explicite est une absence d'accord. `=== true` et rien d'autre.
    aiPhotoConsent: raw.aiPhotoConsent === true,
    uses: (raw.uses ?? []).map((item) => normalizeUse({ ...item, observationId: raw.id })),
    sources: (raw.sources ?? []).map((item) => normalizeSource({ ...item, observationId: raw.id })),
    adverseEvents: (Array.isArray(raw.adverseEvents) ? raw.adverseEvents : []).slice(0, MAX_ADVERSE_EVENTS)
      .map((item) => normalizeAdverseEvent({ ...item, observationId: raw.id })),
  };
}
