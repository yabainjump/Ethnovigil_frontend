import { describe, expect, it } from 'vitest';
import type { AiExtractionRun, AiProposedAssertion } from '../../core/models/ai-extraction.model';
import { extractionNote, modelNote } from './ai-assistance-labels';

/**
 * Aide documentaire (ADR-0034). Ce que ces tests gardent : une affirmation écrite par un modèle ne se confond
 * jamais avec une saisie humaine, et ce qui a été écarté est annoncé — sans quoi un réviseur ne saurait pas ce
 * qu'il valide ni ce qu'il ne voit pas.
 */
const proposal = (overrides: Partial<AiProposedAssertion> = {}): AiProposedAssertion => ({
  id: 'a1', category: 'toxicity', evidenceNature: 'experimental',
  statement: 'Le résumé rapporte une élévation des enzymes hépatiques chez le rat.',
  plantPart: 'feuilles', preparation: 'extrait aqueux', administrationRoute: 'orale', reportedDose: '400 mg/kg',
  reportedDuration: '28 jours', population: 'rats Wistar', createdAt: '2026-12-12T10:00:00.000Z',
  quotedPassage: 'hepatic enzyme elevation in Wistar rats', provider: 'anthropic', model: 'claude-opus-5-5',
  modelVersion: 'claude-opus-5-5', extractedAt: '2026-12-12T10:00:00.000Z',
  sourceTitle: 'Subchronic toxicity of Vernonia amygdalina leaf extract', sourceDoi: '10.1016/j.jep.2021.03',
  ...overrides,
});

const run = (overrides: Partial<AiExtractionRun> = {}): AiExtractionRun => ({
  id: 'r1', status: 'completed', provider: 'anthropic', model: 'claude-opus-5-5', modelVersion: 'claude-opus-5-5',
  proposedCount: 3, discardedCount: 0, safeMessage: '', createdAt: '2026-12-12T10:00:00.000Z',
  finishedAt: '2026-12-12T10:01:00.000Z', sourceTitle: 'Subchronic toxicity', sourceDoi: null, ...overrides,
});

describe('mention portée par une affirmation proposée', () => {
  it('nomme le modèle et la date, et dit que la proposition reste à vérifier', () => {
    const note = modelNote(proposal());
    expect(note).toContain('modèle de langage');
    expect(note).toContain('claude-opus-5-5');
    expect(note).toContain('12 décembre 2026');
    expect(note).toContain('à vérifier');
  });

  it('ne présente jamais une proposition comme validée, vérifiée ou prouvée', () => {
    expect(modelNote(proposal())).not.toMatch(/validé|confirmé|prouvé|établi/i);
  });

  it('retombe sur le modèle demandé quand le fournisseur n’a pas renvoyé de version', () => {
    expect(modelNote(proposal({ modelVersion: '' }))).toContain('claude-opus-5-5');
  });
});

describe('compte rendu de la dernière extraction', () => {
  it('annonce les propositions et celles qui ont été écartées', () => {
    expect(extractionNote(run({ proposedCount: 3, discardedCount: 2 })))
      .toBe('Dernière extraction : 3 propositions, 2 écartées faute de passage retrouvé.');
    expect(extractionNote(run({ proposedCount: 1, discardedCount: 0 })))
      .toBe('Dernière extraction : 1 proposition.');
    expect(extractionNote(run({ proposedCount: 2, discardedCount: 1 })))
      .toBe('Dernière extraction : 2 propositions, 1 écartée faute de passage retrouvé.');
  });

  it('dit qu’une extraction est en cours plutôt que de laisser un écran vide', () => {
    expect(extractionNote(run({ status: 'running' }))).toContain('en cours');
    expect(extractionNote(run({ status: 'pending' }))).toContain('en cours');
  });

  it('rapporte un échec sans détail technique', () => {
    const note = extractionNote(run({ status: 'failed', safeMessage: "Le fournisseur d'IA est indisponible" }));
    expect(note).toBe("Le fournisseur d'IA est indisponible");
    expect(note).not.toMatch(/http|api|token|key|stack/i);
  });

  it('ne dit rien quand aucune extraction n’a eu lieu', () => {
    expect(extractionNote(null)).toBe('');
  });
});
