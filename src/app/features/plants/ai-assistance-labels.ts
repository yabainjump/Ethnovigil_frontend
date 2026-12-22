import type { AiExtractionRun, AiProposedAssertion } from '../../core/models/ai-extraction.model';
import type { AiSynthesisCoverage, AiSynthesisRun } from '../../core/models/ai-synthesis.model';

/**
 * J10 (ADR-0034) : ce qu'un réviseur lit au-dessus d'une affirmation écrite par un modèle. Le modèle et la date y
 * figurent, et la mention « à vérifier » ne disparaît jamais tant que l'affirmation est en attente.
 */
export function modelNote(proposal: AiProposedAssertion): string {
  const date = new Date(proposal.extractedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
  return `Proposé par un modèle de langage (${proposal.modelVersion || proposal.model}), le ${date} · à vérifier`;
}

/** Compte rendu de la dernière extraction. Ce qui a été écarté est dit : un réviseur doit savoir ce qu'il ne voit pas. */
export function extractionNote(run: AiExtractionRun | null): string {
  if (!run) return '';
  if (run.status === 'pending' || run.status === 'running') return 'Extraction en cours : rechargez la fiche dans un instant.';
  if (run.status === 'failed') return run.safeMessage || 'La dernière extraction a échoué.';
  const discarded = run.discardedCount
    ? `, ${run.discardedCount} écartée${run.discardedCount > 1 ? 's' : ''} faute de passage retrouvé` : '';
  return `Dernière extraction : ${run.proposedCount} proposition${run.proposedCount > 1 ? 's' : ''}${discarded}.`;
}

/** Les neuf catégories du schéma, en français, pour nommer ce qu'une synthèse ne couvre pas. */
const CATEGORY_LABELS: Readonly<Record<string, string>> = {
  adverse_effect: 'effet indésirable', toxicity: 'toxicité', interaction: 'interaction',
  contraindication: 'contre-indication', risk_population: 'population à risque', traditional_use: 'usage traditionnel',
  therapeutic_indication: 'indication thérapeutique', preparation: 'préparation', administration: 'administration',
};

/**
 * Compte rendu de la dernière synthèse. Une synthèse acceptée dit depuis quand elle l'est, parce que c'est elle
 * que le prochain rapport figera (point 14 de l'ADR-0034).
 */
export function synthesisNote(run: AiSynthesisRun | null): string {
  if (!run) return '';
  if (run.status === 'pending' || run.status === 'running') return 'Synthèse en cours : rechargez la fiche dans un instant.';
  if (run.status === 'failed') return run.safeMessage || 'La dernière synthèse a échoué.';
  if (!run.sections.length) {
    return run.discardedCount
      ? 'La dernière synthèse n’a rien retenu : aucune section ne citait un énoncé validé.'
      : 'La dernière synthèse n’a produit aucune section.';
  }
  const sections = `${run.sections.length} section${run.sections.length > 1 ? 's' : ''}`;
  const discarded = run.discardedCount
    ? `, ${run.discardedCount} écartée${run.discardedCount > 1 ? 's' : ''} faute de passage retrouvé` : '';
  const origin = `à partir de ${run.assertionCount} affirmation${run.assertionCount > 1 ? 's' : ''} validée${run.assertionCount > 1 ? 's' : ''}`;
  if (run.reviewStatus === 'accepted') {
    const date = frenchDate(run.reviewedAt);
    return `Synthèse acceptée${date ? ` le ${date}` : ''} : ${sections}, ${origin}. Le prochain rapport produit la contiendra.`;
  }
  if (run.reviewStatus === 'rejected') return `Synthèse rejetée : ${sections}${discarded}. Relancez-la si les affirmations ont changé.`;
  return `Synthèse à relire : ${sections}${discarded}, ${origin}. Elle n’entrera dans aucun rapport avant d’être acceptée.`;
}

/** Ce que la synthèse ne peut pas dire, faute d'affirmation validée. Une absence se nomme, elle ne se devine pas. */
export function coverageNote(coverage: AiSynthesisCoverage | null | undefined): string {
  if (!coverage?.missing?.length) return '';
  const labels = coverage.missing.map((category) => CATEGORY_LABELS[category] ?? category);
  return `Aucune affirmation validée dans ${labels.length} catégorie${labels.length > 1 ? 's' : ''} : ${labels.join(', ')}. `
    + 'La synthèse ne dit rien de ces aspects, ce qui ne signifie pas qu’ils soient sans objet.';
}

/** Pourquoi la synthèse n'est pas proposée, quand elle ne l'est pas. Le dire vaut mieux qu'un bouton inerte. */
export function synthesisBlocker(available: boolean, acceptedAssertions: number, minimum: number): string {
  if (!available) return 'La synthèse assistée n’est pas configurée sur ce serveur.';
  if (acceptedAssertions < minimum)
    return `La synthèse part des affirmations déjà validées : il en faut au moins ${minimum}, et cette plante en compte ${acceptedAssertions}.`;
  return '';
}

/**
 * Ce qu'un réviseur lit quand le serveur refuse une action d'aide documentaire ou de synthèse.
 *
 * Deux refus reprennent le message du serveur plutôt qu'un texte figé, parce que lui seul sait de quoi il parle :
 * le quota (429), qui nomme la borne atteinte — annoncer un problème de connexion serait faux et ferait chercher la
 * panne au mauvais endroit —, et le conflit (409), qui vient soit d'une extraction déjà en cours pour une
 * référence, soit d'une synthèse déjà en cours pour la plante. Le statut est lu par typage structurel, pour que ces
 * messages se testent sans monter la couche HTTP d'Angular.
 */
/** Longueur minimale du motif de toute décision de revue de la base bibliographique (`ReviewCatalogItemDto`). */
export const MIN_DECISION_NOTE = 3;
export const DECISION_NOTE_REQUIRED = 'Indiquez un motif de décision (3 caractères au moins) : rien n’est envoyé sans lui.';

/** Le motif nettoyé s'il suffit, sinon `null` : l'écran ne doit alors rien envoyer. */
export function decisionNote(value: string): string | null {
  const note = value.trim();
  return note.length >= MIN_DECISION_NOTE ? note : null;
}

export function assistanceErrorMessage(error: unknown): string {
  const failure = (error ?? {}) as { status?: unknown; error?: { message?: unknown } };
  switch (typeof failure.status === 'number' ? failure.status : 0) {
    case 403: return 'Action réservée aux réviseurs et à l’administrateur.';
    case 409: return typeof failure.error?.message === 'string' ? failure.error.message
      : 'Une demande est déjà en cours pour cette plante ou cette référence.';
    case 429: return typeof failure.error?.message === 'string' ? failure.error.message
      : 'Limite de demandes assistées simultanées atteinte : attendez la fin des demandes en cours.';
    case 503: return 'L’aide documentaire n’est pas configurée sur ce serveur.';
    case 400: return 'Saisie refusée : références acceptées, résumé autorisé et terme du dictionnaire requis.';
    default: return 'Action impossible : vérifiez la connexion au serveur.';
  }
}

function frenchDate(value: string | null): string {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}
