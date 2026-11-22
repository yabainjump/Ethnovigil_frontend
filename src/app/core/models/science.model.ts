import type { SpeciesPhytochemistry } from './insilico.model';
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
  primaryPhotoUrl?: string | null;
  primaryPhotoStatus?: 'pending' | 'accepted' | 'rejected' | null;
  sourceCount?: number;
  assertionCount?: number;
  offlinePhotoAvailable?: boolean;
}
export interface BotanicalSpeciesDetail extends BotanicalSpecies {
  vernacularNames: Array<Record<string, unknown>>;
  images: Array<Record<string, unknown>>;
  assertions: Array<Record<string, unknown>>;
  bibliography: Array<Record<string, unknown>>;
  externalSources: Array<Record<string, unknown>>;
  observations: Array<Record<string, unknown>>;
  /** Relations plante–métabolite acceptées (J7) ; absentes des fiches mises en cache avant J7. */
  phytochemistry?: SpeciesPhytochemistry;
  /** Fiche reconstituée hors ligne à partir d'un paquet catalogue, sans les rubriques non téléchargées. */
  offlineSummary?: boolean;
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
export interface Page<T> { items: T[]; page: number; pageSize: number; total: number; pages: number; }
export type ScientificImportReviewFilter = 'all' | 'reviewable' | 'accepted' | 'rejected' | 'error';
export interface ScientificImportItemPage extends Page<ScientificImportItem> {
  counts: {
    total: number;
    pending: number;
    ambiguous: number;
    accepted: number;
    rejected: number;
    error: number;
  };
}
export interface ScientificImportJob {
  id: string; status: 'queued'|'running'|'paused'|'review_pending'|'completed'|'partial'|'failed'|'cancelled';
  source: string; total_count: number; processed_count: number; error_count: number; item_count: number; pending_count?: number; created_at: string;
}
export interface ScientificConnectorStatus {
  id: string; name: string; mode: string; state: 'available'|'configuration_required'|'manual_only'; configured: boolean; bulkMethod: string; rightsNote: string;
}
export interface CatalogPackage {
  id: string; slug: string; name: string; description: string; scopeType: string; version: number; itemCount: number; estimatedBytes: number;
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
export type ScientificEnrichmentResultStatus = 'review_pending'|'conflict'|'no_change'|'accepted'|'rejected'|'error';
export interface ScientificEnrichmentDashboard {
  total: number; enriched: number; awaitingEnrichment: number; reviewPending: number; errors: number; lastEnrichment: string | null;
}
export interface ScientificEnrichmentJob {
  id: string; status: 'queued'|'running'|'paused'|'review_pending'|'completed'|'partial'|'failed'|'cancelled';
  species_ids: string[]; providers: string[]; total_count: number; processed_count: number; error_count: number;
  result_count: number; review_count: number; created_at: string;
}
export interface ScientificEnrichmentResult {
  id: string; job_id: string; species_id: string; scientific_name: string; family: string;
  status: ScientificEnrichmentResultStatus; current_snapshot: Record<string, unknown>; proposed_changes: Record<string, unknown>;
  source_summary: Array<Record<string, unknown>>; unavailable_fields: string[]; safe_message: string | null; review_note: string;
}
export interface ScientificEnrichmentPreview {
  species: Array<Record<string, unknown>>; total: number; providers: string[]; estimatedRequests: number;
  requiresHumanReview: true; unchangedResources: string[]; notices: string[];
}
