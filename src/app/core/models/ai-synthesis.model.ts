/**
 * J10, second livrable (ADR-0034, points 10 et 14) : synthèse par plante.
 *
 * Le modèle organise des affirmations qu'un réviseur a déjà acceptées ; il n'ajoute rien. Une synthèse n'entre
 * dans un rapport qu'après avoir été acceptée elle-même : tant qu'elle est en attente, elle n'existe que dans
 * l'écran de revue.
 */
export type AiSynthesisStatus = 'pending' | 'running' | 'completed' | 'failed';
export type AiSynthesisReview = 'pending' | 'accepted' | 'rejected';
export type AiSynthesisSectionKey = 'traditional' | 'experimental' | 'safety';

export const SYNTHESIS_SECTION_TITLES: Readonly<Record<AiSynthesisSectionKey, string>> = {
  traditional: 'Usages rapportés',
  experimental: 'Données expérimentales et cliniques',
  safety: 'Signaux de sécurité',
};

export interface AiSynthesisSection {
  section: AiSynthesisSectionKey;
  text: string;
  /** Les passages cités, retrouvés par le serveur dans les énoncés validés. Ce qu'un réviseur vérifie d'abord. */
  quotedPassages: string[];
}

/** Ce que les affirmations acceptées couvrent, et ce qu'elles laissent de côté. Un comptage du serveur. */
export interface AiSynthesisCoverage {
  covered: Array<{ category: string; count: number }>;
  missing: string[];
}

export interface AiSynthesisRun {
  id: string;
  status: AiSynthesisStatus;
  reviewStatus: AiSynthesisReview;
  provider: string;
  model: string;
  modelVersion: string;
  sections: AiSynthesisSection[];
  coverage: AiSynthesisCoverage;
  assertionCount: number;
  metaboliteCount: number;
  /** Sections écartées par le serveur faute de passage retrouvé dans les énoncés validés. */
  discardedCount: number;
  safeMessage: string;
  reviewNote: string;
  createdAt: string;
  finishedAt: string | null;
  reviewedAt: string | null;
}

/** La synthèse en vigueur : celle qu'un rapport produit maintenant figerait. */
export interface AiSynthesisCurrent {
  id: string;
  provider: string;
  model: string;
  modelVersion: string;
  generatedAt: string;
  reviewedAt: string;
  sections: Array<{ section: AiSynthesisSectionKey; title: string; text: string }>;
  coverage: AiSynthesisCoverage;
  assertionCount: number;
}

export interface AiSynthesisOverview {
  provider: string;
  model: string;
  /** Faux quand aucune clé n'est configurée : la fonction est alors simplement absente de l'écran. */
  available: boolean;
  maxAssertions: number;
  minAssertions: number;
  /**
   * Point 9 de l'ADR-0034 : la même borne par utilisateur que l'aide documentaire, et les mêmes compteurs — une
   * extraction demandée réduit ce qui reste pour une synthèse, et l'inverse.
   */
  quota: { maxActivePerUser: number; maxDailyPerUser: number; active: number; daily: number };
  runs: AiSynthesisRun[];
  current: AiSynthesisCurrent | null;
}
