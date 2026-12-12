import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import type { PhytochemistryEvidence, PhytochemistryMetabolite } from '../../core/models/insilico.model';
import { MoleculeRendererService } from '../../core/services/molecule-renderer.service';
import { MoleculeCardComponent } from './molecule-card.component';

/**
 * Classement documentaire des métabolites (ADR-0033). Ce que ces tests gardent : on annonce des articles, jamais une
 * quantité ; un nom d'espèce incertain reste distingué ; une panne de doi.org ne se lit pas comme un lien mort.
 */
function build(): MoleculeCardComponent {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [{ provide: MoleculeRendererService, useValue: { image: vi.fn(async () => null) } }],
  });
  return TestBed.runInInjectionContext(() => new MoleculeCardComponent());
}

const molecule = (overrides: Partial<PhytochemistryMetabolite>): PhytochemistryMetabolite => ({
  id: 'm1', inchikey: 'REFJWTPEDVJJIY-UHFFFAOYSA-N', name: 'Quercétine', iupacName: '', formula: 'C15H10O7', exactMass: 302.0427,
  smiles: '', pubchemCid: 5280343, wikidata: null, npPathway: '', npSuperclass: '', npClass: '', classyfireClass: '',
  structureWarnings: [], highestLevel: 'reported', evidence: [], articleCount: 0, uncertainArticleCount: 0,
  pendingEvidenceCount: 0, ...overrides,
});

const evidence = (overrides: Partial<PhytochemistryEvidence>): PhytochemistryEvidence => ({
  id: 'e1', level: 'reported', source: 'lotus', doi: '10.1055/s-2007-969351', wikidata: null, matchedName: 'Vernonia amygdalina',
  matchKind: 'accepted_name', plantPart: '', extractType: '', method: '', note: '', reviewStatus: 'accepted',
  referenceChecked: false, lotusVersion: '260413', referenceCheckedAt: null, referenceCheckResult: null, ...overrides,
});

describe('fiche moléculaire : articles qui rapportent la molécule', () => {
  it('annonce un nombre d’articles, au singulier comme au pluriel, et jamais une quantité', () => {
    const card = build();
    expect(card.citations(molecule({ articleCount: 1 }))).toBe('Cité par 1 article');
    expect(card.citations(molecule({ articleCount: 7 }))).toBe('Cité par 7 articles');
    expect(card.citations(molecule({ articleCount: 0 }))).toBe('Aucun article recensé');
    expect(card.citations(molecule({ articleCount: 12 }))).not.toMatch(/quantit|teneur|abondan/i);
  });

  it('distingue les articles trouvés sous un nom à vérifier', () => {
    const card = build();
    expect(card.uncertainCitations(molecule({ articleCount: 3, uncertainArticleCount: 2 }))).toBe('dont 2 sous un nom à vérifier');
    expect(card.uncertainCitations(molecule({ articleCount: 3 }))).toBe('');
    expect(card.citations(molecule({ articleCount: 0, uncertainArticleCount: 4 }))).toBe('Aucun article sous le nom de l’espèce');
  });

  it('dit ce qui reste à examiner, sans le mêler aux articles comptés', () => {
    const card = build();
    expect(card.pendingNote(molecule({ articleCount: 3, pendingEvidenceCount: 2 }))).toBe('et 2 relations encore à examiner');
    expect(card.pendingNote(molecule({ articleCount: 3 }))).toBe('');
  });

  it('ne présente comme introuvable qu’un lien que doi.org a vraiment refusé', () => {
    const card = build();
    expect(card.linkState(evidence({ referenceCheckResult: 'not_found' }))).toBe('lien introuvable sur doi.org');
    expect(card.linkState(evidence({ referenceCheckResult: 'resolved', referenceCheckedAt: '2026-12-12T09:00:00.000Z' })))
      .toBe('lien vérifié le 12 décembre 2026');
    expect(card.linkState(evidence({}))).toBe('lien non vérifié');
    // Une référence sans DOI n'est pas en faute : son lien Wikidata reste ouvrable.
    expect(card.linkState(evidence({ doi: null, wikidata: 'Q42' }))).toBe('');
  });
});
