import { AGE_GROUP_OPTIONS, ageGroupConsistent, ageGroupsFor, resolveAgeGroup } from './age-groups';
import { normalizeAdverseEvent, normalizeSource, normalizeUse } from './observation.model';

describe('Age groups (ADR-0021)', () => {
  it('lists paediatric groups, five-year adult bands and a final open band', () => {
    const values = AGE_GROUP_OPTIONS.map(([value]) => value);
    expect(values.slice(0, 6)).toEqual(['unknown', 'newborn', 'infant', 'young-child', 'child', 'adolescent']);
    expect(values).toContain('18-24'); expect(values).toContain('25-29'); expect(values).toContain('80-84');
    expect(values.at(-1)).toBe('85-plus');
  });

  it('derives the group from an exact age in days, months or years', () => {
    expect(ageGroupsFor(10, 'days')).toEqual(['newborn']);
    expect(ageGroupsFor(28, 'days')).toEqual(['infant']);
    expect(ageGroupsFor(23, 'months')).toEqual(['infant']);
    expect(ageGroupsFor(24, 'months')).toEqual(['young-child']);
    expect(ageGroupsFor(5, 'years')).toEqual(['young-child']);
    expect(ageGroupsFor(6, 'years')).toEqual(['child']);
    expect(ageGroupsFor(12, 'years')).toEqual(['adolescent']);
    expect(ageGroupsFor(17, 'years')).toEqual(['adolescent']);
    expect(ageGroupsFor(18, 'years')).toEqual(['18-24']);
    expect(ageGroupsFor(60, 'years')).toEqual(['60-64']);
    expect(ageGroupsFor(90, 'years')).toEqual(['85-plus']);
    expect(ageGroupsFor(121, 'years')).toEqual([]);
  });

  it('keeps the chosen group when the exact age is ambiguous, and corrects an inconsistent one', () => {
    expect(ageGroupsFor(0, 'years')).toEqual(['newborn', 'infant']);
    expect(resolveAgeGroup(0, 'years', 'newborn')).toBe('newborn');
    expect(resolveAgeGroup(0, 'years', 'child')).toBe('unknown');
    expect(resolveAgeGroup(42, 'years', 'child')).toBe('40-44');
    expect(resolveAgeGroup(null, 'years', 'adolescent')).toBe('adolescent');
    expect(ageGroupConsistent(42, 'years', '40-44')).toBe(true);
    expect(ageGroupConsistent(42, 'years', 'child')).toBe(false);
    expect(ageGroupConsistent(0, 'months', 'unknown')).toBe(true);
  });
});

describe('J5.3 normalisation of earlier records', () => {
  it('turns a J5 single body system into a one-item list and keeps the legacy field in sync', () => {
    const legacy = normalizeAdverseEvent({ id: 'e', observationId: 'o', reportedTerm: 'mal au ventre', bodySystem: 'hepatic' });
    expect(legacy).toMatchObject({ bodySystem: 'hepatic', bodySystems: ['hepatic'], onsetCategory: 'unknown', patientAgeGroup: 'unknown', intakesBeforeEvent: null });
    const multiple = normalizeAdverseEvent({ id: 'e', observationId: 'o', reportedTerm: 'x', bodySystem: 'hepatic', bodySystems: ['digestive', 'hepatic', 'unclassified'] });
    expect(multiple).toMatchObject({ bodySystem: 'digestive', bodySystems: ['digestive', 'hepatic'] });
    expect(normalizeAdverseEvent({ id: 'e', observationId: 'o', reportedTerm: 'x', bodySystems: [] }).bodySystem).toBe('unclassified');
  });

  it('drops dependent details that contradict their parent answer', () => {
    expect(normalizeUse({ id: 'u', observationId: 'o', mixtureStatus: 'single', mixturePlants: 'citronnelle', mixtureSubstances: ['honey'] }))
      .toMatchObject({ mixturePlants: '', mixtureSubstances: [], mixtureFrequency: 'unknown' });
    expect(normalizeSource({ id: 's', observationId: 'o', pregnancyAdvice: 'no', pregnancyAdvicePlants: 'x' }).pregnancyAdvicePlants).toBe('');
    expect(normalizeAdverseEvent({ id: 'e', observationId: 'o', reportedTerm: 'x', pregnancy: 'no', pregnancyMonth: 4 }).pregnancyMonth).toBeNull();
    expect(normalizeAdverseEvent({ id: 'e', observationId: 'o', reportedTerm: 'x', pregnancy: 'yes', pregnancyMonth: 12 }).pregnancyMonth).toBeNull();
  });

  it('rejects non-integer or out-of-range counts instead of truncating them', () => {
    const event = normalizeAdverseEvent({ id: 'e', observationId: 'o', reportedTerm: 'x', intakesBeforeEvent: 2.5, treatmentDurationDays: -1, patientAgeValue: 300 });
    expect(event).toMatchObject({ intakesBeforeEvent: null, treatmentDurationDays: null, patientAgeValue: null });
  });
});
