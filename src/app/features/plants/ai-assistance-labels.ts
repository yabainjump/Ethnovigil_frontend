import type { AiExtractionRun, AiProposedAssertion } from '../../core/models/ai-extraction.model';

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
