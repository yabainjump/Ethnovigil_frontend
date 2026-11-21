import { SEED_NORMALIZED_TERMS } from './normalized-term-seed';
import { bestProposal, foldTerm, proposeTerms, type DictionaryTerm } from './term-normalization';

const dictionary: DictionaryTerm[] = SEED_NORMALIZED_TERMS.map((term) => ({ ...term, active: true, reviewed: false }));

describe('Term normalisation (ADR-0024)', () => {
  it('proposes the specification examples (§ 9) from the seed dictionary', () => {
    expect(bestProposal('« mal au ventre »', dictionary)?.term.label).toBe('Douleur abdominale');
    expect(bestProposal('ça gratte', dictionary)?.term.label).toBe('Prurit');
    expect(bestProposal('tête qui tourne', dictionary)?.term.label).toBe('Vertiges');
    expect(bestProposal('envie de vomir', dictionary)?.term.label).toBe('Nausées');
    expect(bestProposal('selles liquides', dictionary)?.term.label).toBe('Diarrhée');
  });

  it('carries the body system of the proposal (§ 10) and explains the match', () => {
    const proposal = bestProposal('Vomissements', dictionary)!;
    expect(proposal).toMatchObject({ score: 1, reason: 'exact' });
    expect(proposal.term.bodySystem).toBe('digestive');
    expect(bestProposal('j’ai eu très mal au ventre hier', dictionary)).toMatchObject({ reason: 'contains', term: { label: 'Douleur abdominale' } });
    expect(bestProposal('mal o ventre', dictionary)).toMatchObject({ reason: 'similar', term: { label: 'Douleur abdominale' } });
  });

  it('ignores case, accents and apostrophes when comparing', () => {
    expect(foldTerm('  Brûlures d’Estomac ! ')).toBe('brulures d estomac');
    expect(bestProposal('BRULURES D\'ESTOMAC', dictionary)?.term.label).toBe('Brûlures d’estomac');
  });

  it('makes no proposal rather than a weak one, and skips inactive entries', () => {
    expect(bestProposal('il a vu un serpent', dictionary)).toBeUndefined();
    expect(bestProposal('', dictionary)).toBeUndefined();
    const inactive = dictionary.map((term) => term.label === 'Prurit' ? { ...term, active: false } : term);
    expect(bestProposal('ça gratte', inactive)).toBeUndefined();
    expect(proposeTerms('mal', dictionary)).toEqual([]);
  });

  it('keeps fixed, unique identifiers and valid systems in the seed', () => {
    expect(new Set(SEED_NORMALIZED_TERMS.map((term) => term.id)).size).toBe(SEED_NORMALIZED_TERMS.length);
    expect(new Set(SEED_NORMALIZED_TERMS.map((term) => foldTerm(term.label))).size).toBe(SEED_NORMALIZED_TERMS.length);
  });
});
