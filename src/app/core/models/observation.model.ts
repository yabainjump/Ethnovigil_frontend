import type { SyncStatus } from './survey.model';
import {
  type AdministrationRoute, type BodySystem, type ConcomitantStatus, type ConcomitantType, type DoseStatus, type EventConsequence,
  type EventEvolution, type PlantContinuation, type PlantOrigin, type PlantPart, type PreparationMethod, type RechallengeOutcome, type Severity,
  BODY_SYSTEM_OPTIONS, CONCOMITANT_STATUS_OPTIONS, CONCOMITANT_TYPE_OPTIONS, CONSEQUENCE_OPTIONS, CONTINUATION_OPTIONS, DOSE_STATUS_OPTIONS,
  EVOLUTION_OPTIONS, MAX_ADVERSE_EVENTS, MAX_CONCOMITANT_PRODUCTS, PLANT_ORIGIN_OPTIONS, PLANT_PART_OPTIONS, PREPARATION_OPTIONS,
  RECHALLENGE_OPTIONS, ROUTE_OPTIONS, SEVERITY_OPTIONS, allowedValue, allowedValues,
} from './field-vocabulary';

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
  plantQuantity: string;
  preparedQuantity: string;
  administeredQuantity: string;
  useDuration: string;
  doseStatus: DoseStatus;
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
  bodySystem: BodySystem;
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
}

export interface InformationSource {
  id: string;
  observationId: string;
  type: InformationSourceType;
  respondentAlias: string;
  collectedAt: string;
  consent: ConsentStatus;
  provenanceNotes: string;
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
    useDuration: text(raw.useDuration, 200), doseStatus: allowedValue(DOSE_STATUS_OPTIONS, raw.doseStatus, 'not-asked'),
  };
}

export function normalizeAdverseEvent(raw: Partial<AdverseEvent> & Pick<AdverseEvent, 'id' | 'observationId'>): AdverseEvent {
  const concomitantProducts = Array.isArray(raw.concomitantProducts) ? raw.concomitantProducts.slice(0, MAX_CONCOMITANT_PRODUCTS).map((item) => ({
    id: typeof item?.id === 'string' ? item.id : crypto.randomUUID(), type: allowedValue(CONCOMITANT_TYPE_OPTIONS, item?.type, 'other'),
    name: text(item?.name, 200), notes: text(item?.notes, 500),
  })) : [];
  return {
    id: raw.id, observationId: raw.observationId, relatedUseId: typeof raw.relatedUseId === 'string' && raw.relatedUseId ? raw.relatedUseId : null,
    reportedTerm: text(raw.reportedTerm, 500), bodySystem: allowedValue(BODY_SYSTEM_OPTIONS, raw.bodySystem, 'unclassified'),
    onsetPeriod: text(raw.onsetPeriod, 200), onsetDelay: text(raw.onsetDelay, 200), duration: text(raw.duration, 200),
    perceivedIntensity: text(raw.perceivedIntensity, 200), evolution: allowedValue(EVOLUTION_OPTIONS, raw.evolution, 'unknown'),
    plantContinuation: allowedValue(CONTINUATION_OPTIONS, raw.plantContinuation, 'unknown'),
    rechallenge: allowedValue(RECHALLENGE_OPTIONS, raw.rechallenge, 'unknown'), severity: allowedValue(SEVERITY_OPTIONS, raw.severity, 'unknown'),
    consequences: allowedValues(CONSEQUENCE_OPTIONS, raw.consequences), consequenceNotes: text(raw.consequenceNotes, 1000),
    concomitantStatus: allowedValue(CONCOMITANT_STATUS_OPTIONS, raw.concomitantStatus, 'unknown'), concomitantProducts,
    otherFactors: text(raw.otherFactors, 2000), notes: text(raw.notes, 2000),
  };
}

/** Normalise un agrégat lu localement ou reçu du serveur; les enregistrements antérieurs à J5 restent valides. */
export function normalizeObservationAggregate(raw: BotanicalObservation): BotanicalObservation {
  return {
    ...raw,
    plantOrigins: allowedValues(PLANT_ORIGIN_OPTIONS, raw.plantOrigins),
    uses: (raw.uses ?? []).map((item) => normalizeUse({ ...item, observationId: raw.id })),
    adverseEvents: (Array.isArray(raw.adverseEvents) ? raw.adverseEvents : []).slice(0, MAX_ADVERSE_EVENTS)
      .map((item) => normalizeAdverseEvent({ ...item, observationId: raw.id })),
  };
}
