/** Analyse in silico, moteur phytochimique (J7, ADR-0026). Contrat de l'API /v1/insilico. */
export type EvidenceLevel = 'reported' | 'identified' | 'quantified';
export type ReviewStatus = 'pending' | 'accepted' | 'rejected';
export type AnalysisStatus = 'pending' | 'running' | 'awaiting_validation' | 'completed' | 'failed' | 'cancelled';

export type ReferenceCheckResult = 'resolved' | 'not_found';
export interface PhytochemistryEvidence {
  id: string; level: EvidenceLevel; source: 'lotus' | 'manual'; doi: string | null; wikidata: string | null;
  matchedName: string; matchKind: string; plantPart: string; extractType: string; method: string; note: string;
  reviewStatus: ReviewStatus; referenceChecked: boolean; lotusVersion: string | null;
  referenceCheckedAt: string | null; referenceCheckResult: ReferenceCheckResult | null;
}
export interface PhytochemistryMetabolite {
  id: string; inchikey: string; name: string; iupacName: string; formula: string; exactMass: number | null; smiles: string;
  pubchemCid: number | null; wikidata: string | null; npPathway: string; npSuperclass: string; npClass: string; classyfireClass: string;
  structureWarnings: string[]; highestLevel: EvidenceLevel; evidence: PhytochemistryEvidence[];
  /** Articles distincts qui rapportent la molécule dans cette plante (ADR-0033) : un décompte, jamais une quantité. */
  articleCount: number;
  /** Articles trouvés seulement sous un synonyme à vérifier, comptés à part comme l'exige le protocole. */
  uncertainArticleCount: number;
  /** Relations encore à examiner : une liste incomplète ne doit pas passer pour une liste arrêtée. */
  pendingEvidenceCount: number;
}
/** Relations acceptées, jointes à la fiche plante et aux paquets catalogue : consultables hors ligne. */
export interface SpeciesPhytochemistry { attribution: string; metabolites: PhytochemistryMetabolite[] }

export interface InsilicoAnalysis {
  id: string; kind: 'phytochemistry' | 'manual_metabolite' | 'toxicity_import' | 'reference_check'; status: AnalysisStatus; requestedBy: string; requestedByName: string;
  parameters: Record<string, unknown>; resultSummary: Record<string, unknown>; toolVersions: Record<string, string>; inputSha256: string | null;
  progress: Record<string, unknown>; errorCode: string | null; safeMessage: string | null; cancelRequested: boolean;
  createdAt: string; startedAt: string | null; finishedAt: string | null; validatedAt: string | null; mine: boolean; canCancel: boolean;
}
export interface InsilicoOverview {
  species: { id: string; scientificName: string; validationStatus: string };
  counts: Record<ReviewStatus, { evidence: number; metabolites: number }>;
  lotus: { version: string; doi: string; license: string; sourceUrl: string; importedAt: string; occurrenceCount: number; structureCount: number; attribution: string } | null;
  quota: { maxActivePerUser: number; maxDailyPerUser: number; active: number; daily: number };
  canLaunch: boolean; canReview: boolean;
  analyses: InsilicoAnalysis[];
  accepted: PhytochemistryMetabolite[];
  pending: PhytochemistryMetabolite[];
}
export interface ManualMetaboliteInput {
  speciesId: string; pubchemCid: number; referenceDoi: string; evidenceLevel: EvidenceLevel;
  plantPart?: string; extractType?: string; method?: string; note?: string;
}

export const EVIDENCE_LEVEL_LABELS: Record<EvidenceLevel, string> = {
  reported: 'Rapporté', identified: 'Identifié expérimentalement', quantified: 'Quantifié',
};
export const ANALYSIS_STATUS_LABELS: Record<AnalysisStatus, string> = {
  pending: 'En attente', running: 'En cours', awaiting_validation: 'En attente de validation', completed: 'Terminée', failed: 'Échouée', cancelled: 'Annulée',
};
/** Origine du nom qui a permis de trouver la relation dans LOTUS ; les synonymes hétérotypiques demandent une vérification. */
export const MATCH_KIND_LABELS: Record<string, string> = {
  accepted_name: 'nom du catalogue', catalog_synonym: 'synonyme du catalogue', gbif_accepted: 'nom accepté GBIF',
  gbif_homotypic_synonym: 'synonyme homotypique GBIF', gbif_synonym: 'synonyme GBIF', gbif_heterotypic_synonym: 'synonyme hétérotypique GBIF',
  gbif_proparte_synonym: 'synonyme pro parte GBIF',
};
export const UNCERTAIN_MATCH_KINDS = new Set(['gbif_heterotypic_synonym', 'gbif_proparte_synonym', 'gbif_synonym']);
