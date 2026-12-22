import { describe, expect, it } from 'vitest';
import type { AiExtractionRun, AiProposedAssertion } from '../../core/models/ai-extraction.model';
import type { AiSynthesisRun } from '../../core/models/ai-synthesis.model';
import {
  DECISION_NOTE_REQUIRED, assistanceErrorMessage, coverageNote, decisionNote, extractionNote, modelNote, synthesisBlocker, synthesisNote,
} from './ai-assistance-labels';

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

/**
 * Synthèse par plante (ADR-0034, points 10 et 14). Ce que ces tests gardent : une synthèse non acceptée ne se
 * présente jamais comme entrant dans un rapport, et ce que les affirmations validées ne couvrent pas est nommé.
 */
describe('compte rendu d’une synthèse par plante', () => {
  const synthesis = (overrides: Partial<AiSynthesisRun> = {}): AiSynthesisRun => ({
    id: 'syn-1', status: 'completed', reviewStatus: 'pending', provider: 'anthropic', model: 'claude-opus-5-5',
    modelVersion: 'claude-opus-5-5', assertionCount: 7, metaboliteCount: 3, discardedCount: 0, safeMessage: '',
    reviewNote: '', createdAt: '2026-12-12T10:00:00.000Z', finishedAt: '2026-12-12T10:01:00.000Z', reviewedAt: null,
    coverage: { covered: [{ category: 'toxicity', count: 2 }], missing: [] },
    sections: [{ section: 'traditional', text: 'Usages.', quotedPassages: ['un énoncé validé'] }],
    ...overrides,
  });

  it('dit qu’une synthèse à relire n’entrera dans aucun rapport', () => {
    const note = synthesisNote(synthesis());
    expect(note).toContain('à relire');
    expect(note).toContain('7 affirmations validées');
    expect(note).toMatch(/n’entrera dans aucun rapport avant d’être acceptée/);
  });

  it('dit, pour une synthèse acceptée, qu’elle sera figée dans le prochain rapport', () => {
    const note = synthesisNote(synthesis({ reviewStatus: 'accepted', reviewedAt: '2026-12-12T11:30:00.000Z' }));
    expect(note).toContain('acceptée le 12 décembre 2026');
    expect(note).toContain('Le prochain rapport produit la contiendra');
  });

  it('annonce les sections écartées faute de passage retrouvé', () => {
    expect(synthesisNote(synthesis({ discardedCount: 2 }))).toContain('2 écartées faute de passage retrouvé');
  });

  it('distingue une synthèse sans section d’un échec', () => {
    expect(synthesisNote(synthesis({ sections: [], discardedCount: 3 }))).toMatch(/aucune section ne citait un énoncé validé/);
    expect(synthesisNote(synthesis({ sections: [], discardedCount: 0 }))).toMatch(/n’a produit aucune section/);
    const failed = synthesisNote(synthesis({ status: 'failed', safeMessage: 'Le fournisseur d’IA est indisponible' }));
    expect(failed).toBe('Le fournisseur d’IA est indisponible');
    expect(failed).not.toMatch(/http|api|token|key|stack/i);
  });

  it('dit qu’une synthèse est en cours, et rien quand il n’y en a aucune', () => {
    expect(synthesisNote(synthesis({ status: 'running' }))).toContain('en cours');
    expect(synthesisNote(null)).toBe('');
  });

  it('nomme en français les catégories sans affirmation validée', () => {
    const note = coverageNote({ covered: [], missing: ['adverse_effect', 'risk_population'] });
    expect(note).toContain('effet indésirable, population à risque');
    expect(note).toMatch(/ne signifie pas qu’ils soient sans objet/);
    expect(coverageNote({ covered: [], missing: [] })).toBe('');
    expect(coverageNote(null)).toBe('');
  });

  it('explique pourquoi la synthèse n’est pas proposée', () => {
    expect(synthesisBlocker(false, 10, 3)).toMatch(/n’est pas configurée/);
    expect(synthesisBlocker(true, 2, 3)).toContain('il en faut au moins 3, et cette plante en compte 2');
    expect(synthesisBlocker(true, 3, 3)).toBe('');
  });
});

/**
 * Refus du serveur (point 9 de l'ADR-0034). Ce que ces tests gardent : un quota atteint se dit comme tel, avec la
 * borne que le serveur nomme, et jamais comme une panne de connexion — le réviseur chercherait au mauvais endroit.
 * Le statut est fourni par typage structurel, comme le fait l'écran : construire un HttpErrorResponse ici tirerait
 * la couche HTTP d'Angular dans la spec.
 */
describe('message d’un refus de l’aide documentaire', () => {
  it('reprend la borne nommée par le serveur quand le quota est atteint', () => {
    expect(assistanceErrorMessage({ status: 429, error: { message: 'Limite de 2 demande(s) d’aide documentaire simultanée(s) atteinte.' } }))
      .toBe('Limite de 2 demande(s) d’aide documentaire simultanée(s) atteinte.');
  });

  it('ne présente jamais un quota atteint comme un problème de connexion', () => {
    expect(assistanceErrorMessage({ status: 429, error: null })).not.toMatch(/connexion/);
    expect(assistanceErrorMessage({ status: 429, error: { message: 42 } })).toContain('simultanées atteinte');
  });

  it('dit laquelle des deux demandes est déjà en cours, puisque le serveur le sait', () => {
    // Le même 409 vient d'une extraction en cours pour une référence ou d'une synthèse en cours pour la plante.
    expect(assistanceErrorMessage({ status: 409, error: { message: 'Une synthèse est déjà en cours pour cette plante' } }))
      .toBe('Une synthèse est déjà en cours pour cette plante');
    expect(assistanceErrorMessage({ status: 409, error: { message: 'Une extraction est déjà en cours pour cette source' } }))
      .toBe('Une extraction est déjà en cours pour cette source');
    expect(assistanceErrorMessage({ status: 409 })).toContain('plante ou cette référence');
  });

  it('garde les refus déjà traités', () => {
    expect(assistanceErrorMessage({ status: 403 })).toContain('réservée aux réviseurs');
    expect(assistanceErrorMessage({ status: 409 })).toContain('déjà en cours');
    expect(assistanceErrorMessage({ status: 503 })).toContain('n’est pas configurée');
    expect(assistanceErrorMessage({ status: 400 })).toContain('Saisie refusée');
  });

  it('n’accepte un motif de décision qu’à partir de trois caractères, espaces retirés', () => {
    expect(decisionNote('')).toBeNull();
    expect(decisionNote('   ')).toBeNull();
    expect(decisionNote(' ok ')).toBeNull();
    expect(decisionNote('  Lu.  ')).toBe('Lu.');
    expect(DECISION_NOTE_REQUIRED).toContain('3 caractères');
  });

  it('retombe sur la connexion pour ce qu’il ne sait pas nommer', () => {
    expect(assistanceErrorMessage(new Error('offline'))).toContain('connexion');
    expect(assistanceErrorMessage({ status: 500 })).toContain('connexion');
    expect(assistanceErrorMessage(null)).toContain('connexion');
  });
});
