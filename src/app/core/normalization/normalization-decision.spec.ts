import { HttpClient, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { normalizationOf, normalizeAdverseEvent } from '../models/observation.model';
import { ApiConfigService } from '../services/api-config.service';
import { AuthSessionService } from '../services/auth-session.service';
import { TermDictionaryService } from '../services/term-dictionary.service';
import { computeFieldStatistics, possibleDuplicates, type StatObservation } from '../statistics/field-statistics';

describe('Normalisation decision (ADR-0024)', () => {
  it('never keeps a normalized term without an accepted or modified decision', () => {
    expect(normalizationOf({ normalizedTerm: 'Prurit', normalizationStatus: 'pending', normalizationBy: 'collector' }))
      .toEqual({ proposedTerm: '', normalizedTerm: '', normalizedTermId: null, normalizationStatus: 'pending', normalizationBy: 'none' });
    expect(normalizationOf({ normalizedTerm: '', normalizationStatus: 'accepted' }).normalizationStatus).toBe('pending');
    expect(normalizationOf({ normalizedTerm: 'Prurit', normalizedTermId: 'pas-un-uuid', normalizationStatus: 'refused', normalizationBy: 'reviewer' }))
      .toMatchObject({ normalizedTerm: '', normalizedTermId: null, normalizationStatus: 'refused', normalizationBy: 'reviewer' });
    expect(normalizationOf({ normalizedTerm: ' Prurit ', normalizedTermId: '47ecb1cc-abce-5f5d-9712-34237fabc464', normalizationStatus: 'modified', normalizationBy: 'none' }))
      .toMatchObject({ normalizedTerm: 'Prurit', normalizationStatus: 'modified', normalizationBy: 'collector' });
  });

  it('leaves the reported term untouched and defaults earlier manifestations to « to review »', () => {
    const event = normalizeAdverseEvent({ id: 'e', observationId: 'o', reportedTerm: '« ça gratte »' });
    expect(event).toMatchObject({ reportedTerm: '« ça gratte »', normalizationStatus: 'pending', normalizedTerm: '' });
  });

  it('counts normalized terms next to reported terms and flags possible duplicate plant names', () => {
    const observation = (id: string, localName: string, presumedScientificName: string, normalizedTerm: string): StatObservation => ({
      id, surveyId: 's', localName, presumedScientificName, identificationStatus: 'unknown', uses: [], sources: [],
      adverseEvents: [{ reportedTerm: `terme ${id}`, normalizedTerm, bodySystems: [], severity: 'unknown', evolution: 'unknown', onsetCategory: 'unknown', patientAgeGroup: 'unknown' }],
    });
    const observations = [observation('1', 'Kinkéliba', 'Combretum micranthum', 'Prurit'), observation('2', 'Kinkiliba', '', 'Prurit'), observation('3', 'Nkoum', 'Combretum micranthum', '')];
    const stats = computeFieldStatistics([{ id: 's', locality: '' }], observations);
    expect(stats.frequencies.normalizedTerms.map((item) => [item.label, item.count])).toEqual([['Prurit', 2], ['', 1]]);
    expect(stats.frequencies.terms).toHaveLength(3);
    expect(possibleDuplicates(observations).map((group) => group.kind).sort()).toEqual(['local-names-same-scientific', 'similar-local-names']);
  });
});

describe('TermDictionaryService', () => {
  beforeEach(() => localStorage.removeItem('ethnovigil-normalized-terms'));

  it('offers the embedded seed offline and replaces it with the server list once received', async () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: HttpClient, useValue: { get: () => of([{ id: 'a', label: 'Prurit', bodySystem: 'cutaneous', synonyms: ['ça gratte'], active: true, reviewed: true },
        { id: 'b', label: 'Ancien', bodySystem: 'general', synonyms: [], active: false, reviewed: false }]) } },
      { provide: ApiConfigService, useValue: { apiUrl: () => 'https://api.test/api' } },
      { provide: AuthSessionService, useValue: { accessToken: 'token', authorizationHeaders: new HttpHeaders() } },
    ] });
    const service = TestBed.inject(TermDictionaryService);
    expect(service.active().length).toBeGreaterThanOrEqual(40);
    await service.refresh();
    expect(service.active().map((term) => term.label)).toEqual(['Prurit']);
    expect(service.byId('b')?.label).toBe('Ancien');
    expect(JSON.parse(localStorage.getItem('ethnovigil-normalized-terms') ?? '[]')).toHaveLength(2);
  });
});
