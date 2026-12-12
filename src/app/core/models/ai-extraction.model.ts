/** J10 (ADR-0034) : aide documentaire. Le modèle propose, le réviseur tranche. */
export type AiExtractionStatus = 'pending' | 'running' | 'completed' | 'failed';

export interface AiExtractionRun {
  id: string;
  status: AiExtractionStatus;
  provider: string;
  model: string;
  modelVersion: string;
  proposedCount: number;
  /** Propositions écartées par le serveur faute de passage retrouvé dans le texte envoyé. */
  discardedCount: number;
  safeMessage: string;
  createdAt: string;
  finishedAt: string | null;
  sourceTitle: string;
  sourceDoi: string | null;
}

/** Une affirmation en attente dont la rédaction vient d'un modèle de langage. */
export interface AiProposedAssertion {
  id: string;
  category: string;
  evidenceNature: string;
  statement: string;
  plantPart: string;
  preparation: string;
  administrationRoute: string;
  reportedDose: string;
  reportedDuration: string;
  population: string;
  createdAt: string;
  quotedPassage: string;
  provider: string;
  model: string;
  modelVersion: string;
  extractedAt: string;
  sourceTitle: string;
  sourceDoi: string | null;
}

export interface AiExtractionOverview {
  provider: string;
  model: string;
  /** Faux quand aucune clé n'est configurée : la fonction est alors simplement absente de l'écran. */
  available: boolean;
  maxProposals: number;
  maxAbstractChars: number;
  runs: AiExtractionRun[];
  pending: AiProposedAssertion[];
}
