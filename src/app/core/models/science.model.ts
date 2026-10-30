export interface BotanicalSpecies {
  id: string;
  scientificName: string;
  genus: string;
  family: string;
  taxonomicAuthor: string;
  taxonRank?: string;
  taxonomicStatus?: string;
  externalIdentifiers?: Record<string, string>;
  lastVerifiedAt?: string | null;
  synonyms?: unknown[];
  localNames?: Array<{ language: string; name: string }>;
  description?: unknown;
  morphologicalFeatures?: Record<string, string>;
  referencePhotos?: Array<{
    url: string;
    license: string;
    attribution: string;
  }>;
  scientificReferences?: Array<{ title: string; url: string }>;
  validationStatus: 'draft' | 'validated' | 'retired';
  version: number;
  primaryLocalName?: { name: string; language: string; region: string } | null;
  photoCount?: number;
  assertionCount?: number;
  offlinePhotoAvailable?: boolean;
}
export interface BotanicalSpeciesDetail extends BotanicalSpecies {
  vernacularNames: Array<Record<string, unknown>>;
  images: Array<Record<string, unknown>>;
  assertions: Array<Record<string, unknown>>;
  bibliography: Array<Record<string, unknown>>;
  observations: Array<Record<string, unknown>>;
}
export interface ScientificImportItem {
  id: string;
  import_id: string;
  requested_name: string;
  normalized_name: string | null;
  status: 'pending' | 'accepted' | 'rejected' | 'ambiguous' | 'error';
  candidate_payload: Record<string, unknown>;
  review_note: string;
  species_id: string | null;
}
export interface Accreditation {
  id: string;
  issuingBody: string;
  type: string;
  referenceNumber: string;
  validUntil: string | null;
  status: 'pending' | 'verified' | 'rejected' | 'expired';
  reviewNote: string;
  documentAvailable: boolean;
  createdAt: string;
}
export interface IdentificationProposal {
  id: string;
  observationId: string;
  speciesId: string | null;
  proposedName: string;
  notes: string;
  status: 'pending' | 'confirmed' | 'corrected' | 'rejected';
  decisionReason: string;
  createdAt: string;
  observation?: { localName: string; presumedScientificName: string };
  species?: BotanicalSpecies | null;
}
export interface AiReadiness {
  modelAvailable: false;
  totalAssets: number;
  acceptedAssets: number;
  validatedSpecies: number;
  versions: Array<{ dataset_version: string; count: string }>;
  message: string;
}
