import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import type { InsilicoAnalysis } from '../../core/models/insilico.model';
import { analysisSummary, errorMessage } from './phytochemistry-panel.component';

const analysis = (overrides: Partial<InsilicoAnalysis>): InsilicoAnalysis => ({
  id: 'a1', kind: 'phytochemistry', status: 'awaiting_validation', requestedBy: 'u1', requestedByName: 'Test', parameters: {}, resultSummary: {},
  toolVersions: {}, inputSha256: null, progress: {}, errorCode: null, safeMessage: null, cancelRequested: false, createdAt: '2026-11-21T19:00:00Z',
  startedAt: null, finishedAt: null, validatedAt: null, mine: true, canCancel: false, ...overrides,
});

describe('phytochemistry panel', () => {
  it('summarizes the archived output of a LOTUS analysis, including the name used and discarded structures', () => {
    const lines = analysisSummary(analysis({ resultSummary: {
      occurrences: 1048, structures: 402, evidenceCreated: 1000, evidenceAlreadyKnown: 48, invalidStructures: 2, withoutReference: 0,
      matchedNames: [{ name: 'Gymnanthemum amygdalinum', kind: 'gbif_accepted', occurrences: 48 }], warnings: ['gbif_unavailable'],
    } }));
    expect(lines[0]).toBe('1 048 occurrence(s) LOTUS, 402 structure(s) contrôlée(s) par RDKit');
    expect(lines).toContain('2 structure(s) écartée(s) car illisibles ou incohérentes');
    expect(lines).toContain('Trouvé sous : Gymnanthemum amygdalinum (nom accepté GBIF)');
    expect(lines).toContain('GBIF indisponible : synonymes GBIF non utilisés');
    expect(lines.some((line) => line.includes('sans référence'))).toBe(false);
  });

  it('summarizes a manual entry and stays empty while nothing has been computed', () => {
    expect(analysisSummary(analysis({ kind: 'manual_metabolite', resultSummary: { inchikey: 'REFJWTPEDVJJIY-UHFFFAOYSA-N', name: 'Quercetin', evidenceCreated: 1 } })))
      .toEqual(['Quercetin : relation créée, à valider']);
    expect(analysisSummary(analysis({ status: 'pending' }))).toEqual([]);
  });

  it('turns API refusals into actionable French messages', () => {
    expect(errorMessage(new HttpErrorResponse({ status: 429, error: { message: 'Limite de 1 analyse(s) simultanée(s) atteinte.' } }))).toContain('simultanée');
    expect(errorMessage(new HttpErrorResponse({ status: 409 }))).toContain('déjà en file');
    expect(errorMessage(new Error('offline'))).toContain('connexion');
  });
});
