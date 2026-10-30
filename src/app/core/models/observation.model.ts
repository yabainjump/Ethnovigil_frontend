import type { SyncStatus } from './survey.model';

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
  revision: number;
  syncStatus: SyncStatus;
  serverRevision?: number;
  syncOwnerId?: string;
  deletedAt?: string;
  uses: EthnobotanicalUse[];
  sources: InformationSource[];
  location?: ObservationLocation;
  photos: BotanicalPhoto[];
  legacyId?: string;
}

export type ObservationInput = Omit<BotanicalObservation,
  'id' | 'createdAt' | 'updatedAt' | 'revision' | 'syncStatus' | 'photos' |
  'uses' | 'sources'> & {
    uses: Array<Omit<EthnobotanicalUse, 'id' | 'observationId'>>;
    sources: Array<Omit<InformationSource, 'id' | 'observationId'>>;
  };
