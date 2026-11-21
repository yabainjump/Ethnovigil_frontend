import { computeFieldStatistics, plantOf, textKey, type StatEvent, type StatObservation, type StatSurvey } from './field-statistics';

const event = (reportedTerm: string, bodySystems: string[] = [], extra: Partial<StatEvent> = {}): StatEvent =>
  ({ reportedTerm, normalizedTerm: '', bodySystems, severity: 'unknown', evolution: 'unknown', onsetCategory: 'unknown', patientAgeGroup: 'unknown', ...extra }) as StatEvent;
const observation = (id: string, surveyId: string, plant: Partial<StatObservation>, extra: Partial<StatObservation> = {}): StatObservation => ({
  id, surveyId, localName: '', presumedScientificName: '', identificationStatus: 'unknown',
  uses: [{ plantParts: ['leaf'], preparationMethods: ['decoction'], administrationRoutes: ['oral'], mixtureStatus: 'single' }],
  sources: [{ respondentAlias: 'R-1', informantProfile: 'traditional-healer', informantAgeGroup: '45-49' }],
  adverseEvents: [], ...plant, ...extra,
});

function fixture(): { surveys: StatSurvey[]; observations: StatObservation[] } {
  const surveys = [{ id: 's1', locality: 'Bangangté' }, { id: 's2', locality: ' bangangté ' }, { id: 's3', locality: 'Bazou' }];
  const observations = [
    observation('o1', 's1', { presumedScientificName: 'Combretum micranthum', identificationStatus: 'confirmed' }, {
      adverseEvents: [event('« mal au ventre »', ['digestive']), event('Vertiges.', ['neurological', 'general'], { severity: 'mild' })] }),
    observation('o2', 's2', { presumedScientificName: 'combretum  micranthum', localName: 'Kinkéliba' }, {
      sources: [{ respondentAlias: 'r-1', informantProfile: 'market-vendor', informantAgeGroup: '30-34' }],
      adverseEvents: [event('Mal au ventre', ['digestive', 'hepatic'])] }),
    observation('o3', 's3', { localName: 'Ndolé' }, {
      uses: [{ plantParts: ['root', 'bark'], preparationMethods: ['maceration'], administrationRoutes: ['rectal'], mixtureStatus: 'mixture' }],
      sources: [{ respondentAlias: '', informantProfile: 'unknown', informantAgeGroup: 'unknown' }], adverseEvents: [event('ça gratte')] }),
    observation('o4', 's3', { localName: 'Ndolé' }),
  ];
  return { surveys, observations };
}

describe('Field statistics (ADR-0023)', () => {
  it('groups free text by meaning-preserving keys only (case, quotes, spaces, final punctuation)', () => {
    expect(textKey('« Mal au  ventre ».')).toBe('mal au ventre');
    expect(plantOf({ presumedScientificName: ' Combretum  micranthum', localName: 'Kinkéliba' })).toMatchObject({ key: 's:combretum micranthum', basis: 'scientific' });
    expect(plantOf({ presumedScientificName: '', localName: 'Ndolé' })).toMatchObject({ key: 'l:ndolé', basis: 'local' });
  });

  it('computes the totals of the specification (§ 25 and § 31)', () => {
    const { surveys, observations } = fixture();
    const stats = computeFieldStatistics(surveys, observations);
    expect(stats.totals).toEqual({ surveys: 3, observations: 4, plants: 2, identifiedSpecies: 1, validatedSpecies: 0, respondents: 4, manifestations: 4,
      observationsWithManifestation: 3, associations: 3, manifestationsToNormalize: 4, observationsToVerify: 3 });
    expect(stats.denominators).toEqual({ observations: 4, uses: 4, sources: 4, manifestations: 4 });
  });

  it('counts frequencies with explicit denominators, multi-valued answers and unclassified manifestations', () => {
    const { surveys, observations } = fixture();
    const stats = computeFieldStatistics(surveys, observations);
    expect(stats.frequencies.terms[0]).toMatchObject({ value: 'mal au ventre', count: 2, share: 0.5 });
    expect(stats.frequencies.bodySystems.map((item) => [item.value, item.count])).toEqual([
      ['digestive', 2], ['general', 1], ['hepatic', 1], ['neurological', 1], ['unclassified', 1]]);
    expect(stats.frequencies.plantParts.find((item) => item.value === 'leaf')).toMatchObject({ count: 3, share: 0.75 });
    expect(stats.frequencies.localities.map((item) => [item.label, item.count])).toEqual([['Bangangté', 2], ['Bazou', 2]]);
    expect(stats.frequencies.mixtures.find((item) => item.value === 'mixture')?.count).toBe(1);
  });

  it('ranks plants by reported manifestations and lists plant–manifestation associations', () => {
    const { surveys, observations } = fixture();
    const stats = computeFieldStatistics(surveys, observations);
    expect(stats.plants[0]).toMatchObject({ label: 'Combretum micranthum', observations: 2, observationsWithManifestation: 2, manifestations: 3 });
    expect(stats.plants[1]).toMatchObject({ label: 'Ndolé', basis: 'local', observations: 2, manifestations: 1 });
    expect(stats.termAssociations[0]).toMatchObject({ plantLabel: 'Combretum micranthum', value: 'mal au ventre', count: 2 });
    expect(stats.systemAssociations.find((item) => item.value === 'digestive')).toMatchObject({ count: 2 });
  });

  it('applies the § 21 filters at observation and manifestation level', () => {
    const { surveys, observations } = fixture();
    const all = computeFieldStatistics(surveys, observations);
    const bangangte = all.options.localities.find((item) => item.label === 'Bangangté')!.key;
    expect(computeFieldStatistics(surveys, observations, { locality: bangangte }).totals.observations).toBe(2);
    const digestive = computeFieldStatistics(surveys, observations, { bodySystem: 'digestive' });
    expect(digestive.totals).toMatchObject({ observations: 2, manifestations: 2 });
    expect(digestive.frequencies.terms.map((item) => item.value)).toEqual(['mal au ventre']);
    expect(computeFieldStatistics(surveys, observations, { term: 'ça gratte' }).plants.map((item) => item.label)).toEqual(['Ndolé']);
    expect(computeFieldStatistics(surveys, observations, { route: 'rectal' }).totals.observations).toBe(1);
    expect(computeFieldStatistics(surveys, observations, { plant: 'l:ndolé', plantPart: 'leaf' }).totals.observations).toBe(1);
    expect(computeFieldStatistics(surveys, observations, { plant: 'l:inconnue' }).totals).toMatchObject({ observations: 0, plants: 0 });
    // Les choix des filtres restent ceux de l'ensemble complet.
    expect(digestive.options.terms).toHaveLength(3);
  });

  it('filters by normalized term and counts manifestations still to normalize (§ 31)', () => {
    const { surveys, observations } = fixture();
    const normalized = observations.map((item) => item.id === 'o1'
      ? { ...item, adverseEvents: [{ ...item.adverseEvents[0], normalizedTerm: 'Douleur abdominale', normalizationStatus: 'accepted' }, item.adverseEvents[1]] } : item);
    const all = computeFieldStatistics(surveys, normalized);
    expect(all.options.normalizedTerms).toEqual([{ key: 'douleur abdominale', label: 'Douleur abdominale' }]);
    expect(all.totals).toMatchObject({ manifestationsToNormalize: 3, observationsToVerify: 3 });
    const filtered = computeFieldStatistics(surveys, normalized, { normalizedTerm: 'douleur abdominale' });
    expect(filtered.totals).toMatchObject({ observations: 1, manifestations: 1, manifestationsToNormalize: 0, observationsToVerify: 0 });
  });

  it('returns zero shares rather than dividing by zero on an empty set', () => {
    const stats = computeFieldStatistics([], []);
    expect(stats.totals.observations).toBe(0);
    expect(stats.frequencies.terms).toEqual([]);
  });
});
