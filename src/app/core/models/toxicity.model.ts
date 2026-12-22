/** Toxicologie prédictive par import contrôlé (J8, ADR-0027). Contrat de /v1/insilico/toxicity. */
export type ToxicityTool = 'protox3' | 'generic';
export type SubmissionStatus = 'awaiting_results' | 'importing' | 'awaiting_validation' | 'completed' | 'failed' | 'cancelled';
export type PredictionCategory = 'acute' | 'organ' | 'endpoint' | 'pathway' | 'mie' | 'target' | 'metabolism' | 'other';

export interface ToxicityPrediction {
  id: string; submissionId: string; metaboliteId: string; metaboliteName: string; inchikey: string;
  category: PredictionCategory; endpointKey: string; endpointLabel: string;
  /** Sorties du modèle. Une valeur nulle signifie « absente du fichier » : elle n'est jamais remplacée. */
  outcome: 'active' | 'inactive' | 'value' | 'class' | null;
  numericValue: number | null; unit: string | null; classLabel: string | null; probability: number | null;
  modelName: string; modelVersion: string; reviewStatus: 'pending' | 'accepted' | 'rejected'; reviewNote: string;
  toolVersion: string; predictedOn: string | null;
}
export interface MoleculeToxicity { metaboliteId: string; name: string; inchikey: string; predictions: ToxicityPrediction[] }
export interface ToxicitySubmission {
  id: string; speciesId: string; tool: ToxicityTool; toolVersion: string; predictedOn: string | null; status: SubmissionStatus;
  moleculeCount: number; sourceFileName: string; sourceSha256: string | null; sourceBytes: number | null;
  resultSummary: Record<string, unknown>; note: string; requestedBy: string; requestedByName: string;
  createdAt: string; importedAt: string | null; analysisStatus: string | null; analysisError: string | null;
  mine: boolean; canCancel: boolean;
}
/**
 * Molécule d'un lot et l'état de SON fichier (amendement de l'ADR-0027 du 22 décembre 2026 : un fichier par
 * molécule, l'export de ProTox ne nommant pas la sienne).
 */
export interface ToxicityMoleculeFile {
  id: string; name: string; inchikey: string; smiles: string;
  sourceFileName: string; sourceSha256: string | null; sourceBytes: number | null;
  depositedAt: string | null; importedAt: string | null;
  analysisStatus: string | null; analysisError: string | null; predictionCount: number;
}
export interface ToxicityMoleculeFiles { submissionId: string; tool: ToxicityTool; molecules: ToxicityMoleculeFile[] }

export interface ToxicityOverview {
  species: { id: string; scientificName: string; validationStatus: string };
  notice: string;
  counts: Record<'pending' | 'accepted' | 'rejected', number>;
  canReview: boolean; canSubmit: boolean;
  submissions: ToxicitySubmission[];
  accepted: MoleculeToxicity[];
  pending: MoleculeToxicity[];
}

export const TOOL_LABELS: Record<ToxicityTool, string> = {
  protox3: 'ProTox 3.0 (Charité Berlin)', generic: 'Autre outil (fichier générique)',
};
export const SUBMISSION_STATUS_LABELS: Record<SubmissionStatus, string> = {
  awaiting_results: 'En attente du fichier de résultats', importing: 'Lecture du fichier en cours',
  awaiting_validation: 'En attente de validation', completed: 'Terminé', failed: 'Échoué', cancelled: 'Annulé',
};
export const CATEGORY_LABELS: Record<PredictionCategory, string> = {
  acute: 'Toxicité aiguë', organ: 'Toxicité d’organe', endpoint: 'Effets étudiés', pathway: 'Voies de signalisation',
  mie: 'Événements moléculaires initiateurs', target: 'Cibles', metabolism: 'Métabolisme (cytochromes)', other: 'Autres',
};
/** Ordre d'affichage : du plus parlant pour un non-spécialiste au plus technique. */
export const CATEGORY_ORDER: PredictionCategory[] = ['acute', 'organ', 'endpoint', 'metabolism', 'pathway', 'mie', 'target', 'other'];
