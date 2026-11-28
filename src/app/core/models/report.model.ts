/** Rapport scientifique par plante (J8.1, ADR-0030), tel que l'API le décrit. Les fichiers restent sur le serveur. */
export type ReportStatus = 'draft' | 'validated' | 'rejected';

export interface ReportSummary {
  id: string; version: number; status: ReportStatus; format: string;
  generatedAt: string; generatedBy: string; reviewedAt: string | null; reviewedBy: string | null; reviewNote: string;
  summary: Partial<Record<'observations' | 'manifestations' | 'metabolites' | 'moleculesWithPredictions' | 'predictions' | 'documentedStatements' | 'references', number>>;
  dataSha256: string; pdf: { bytes: number; sha256: string }; csv: { bytes: number; sha256: string };
}

export const REPORT_STATUS_LABELS: Record<ReportStatus, string> = { draft: 'Brouillon', validated: 'Validé', rejected: 'Rejeté' };
