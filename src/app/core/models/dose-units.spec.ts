import { DOSE_UNIT_OPTIONS } from './field-vocabulary';
import { MAX_DOSE_AMOUNT, boundedAmount, normalizeAdverseEvent, normalizeUse } from './observation.model';

/**
 * Doses au vocabulaire du terrain — ADR-0021 amendé.
 *
 * Ce que ces tests figent : une fiche ancienne se relit sans dose chiffrée plutôt qu'avec une valeur inventée,
 * les quantités en toutes lettres restent intactes, et la liste d'unités commence par les contenants du village.
 */
describe('Doses au vocabulaire du terrain (ADR-0021 amendé)', () => {
  const use = (raw: Record<string, unknown>) => normalizeUse({ id: 'u1', observationId: 'o1', ...raw });
  const event = (raw: Record<string, unknown>) => normalizeAdverseEvent({ id: 'e1', observationId: 'o1', ...raw });

  it('propose les contenants du village avant les unités métriques', () => {
    const values = DOSE_UNIT_OPTIONS.map(([value]) => value);
    expect(values[0]).toBe('unknown');
    expect(values.slice(1, 9)).toEqual(['teaspoon', 'tablespoon', 'glass', 'bamboo-glass', 'cup', 'bowl', 'bottle', 'calabash']);
    expect(values.indexOf('milliliter')).toBeGreaterThan(values.indexOf('glass'));
    expect(values).toContain('handful');
    expect(values.at(-1)).toBe('other');
  });

  it('nomme les unités en français, telles qu’elles se disent', () => {
    const labels = new Map(DOSE_UNIT_OPTIONS as readonly (readonly [string, string])[]);
    expect(labels.get('tablespoon')).toBe('Cuillère à soupe');
    expect(labels.get('bamboo-glass')).toBe('Verre en bambou');
    expect(labels.get('handful')).toBe('Poignée');
    expect(labels.get('unknown')).toBe('Non précisée');
  });

  it('lit une fiche antérieure sans quantité chiffrée ni unité devinée', () => {
    const value = use({ administeredQuantity: 'une cuillère à soupe' });
    expect(value.administeredAmount).toBeNull();
    expect(value.administeredUnit).toBe('unknown');
    expect(value.administeredQuantity).toBe('une cuillère à soupe');
  });

  it('garde la quantité décimale et l’unité choisie', () => {
    const value = use({ administeredAmount: 0.5, administeredUnit: 'tablespoon' });
    expect(value.administeredAmount).toBe(0.5);
    expect(value.administeredUnit).toBe('tablespoon');
  });

  it('écarte une quantité hors bornes ou illisible plutôt que de la tronquer', () => {
    expect(use({ administeredAmount: -1 }).administeredAmount).toBeNull();
    expect(use({ administeredAmount: MAX_DOSE_AMOUNT + 1 }).administeredAmount).toBeNull();
    expect(use({ administeredAmount: '2' }).administeredAmount).toBeNull();
    expect(use({ administeredAmount: Number.NaN }).administeredAmount).toBeNull();
    expect(boundedAmount(2.25, 0, MAX_DOSE_AMOUNT)).toBe(2.25);
    expect(boundedAmount(Number.POSITIVE_INFINITY, 0, MAX_DOSE_AMOUNT)).toBeNull();
  });

  it('refuse une unité inconnue sans refuser la fiche', () => {
    expect(use({ administeredUnit: 'barrique' }).administeredUnit).toBe('unknown');
  });

  it('conserve les deux quantités retirées de la saisie', () => {
    const value = use({ plantQuantity: 'trois feuilles', preparedQuantity: 'un litre de décoction' });
    expect(value.plantQuantity).toBe('trois feuilles');
    expect(value.preparedQuantity).toBe('un litre de décoction');
  });

  it('applique la même règle à la dose prise au moment de l’effet', () => {
    expect(event({ doseAtEvent: '2 verres en bambou' }).doseAtEventAmount).toBeNull();
    expect(event({ doseAtEvent: '2 verres en bambou' }).doseAtEventUnit).toBe('unknown');
    const chiffree = event({ doseAtEventAmount: 2, doseAtEventUnit: 'bamboo-glass' });
    expect(chiffree.doseAtEventAmount).toBe(2);
    expect(chiffree.doseAtEventUnit).toBe('bamboo-glass');
    expect(event({ doseAtEventAmount: MAX_DOSE_AMOUNT * 2 }).doseAtEventAmount).toBeNull();
  });
});
