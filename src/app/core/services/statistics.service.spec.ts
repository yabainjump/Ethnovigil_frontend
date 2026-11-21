import { HttpClient, HttpHeaders, type HttpParams } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { normalizeAdverseEvent, normalizeSource, normalizeUse, observationFieldDefaults, type BotanicalObservation } from '../models/observation.model';
import type { Survey } from '../models/survey.model';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';
import { DataExportService } from './data-export.service';
import { StatisticsService, frequencyLabel } from './statistics.service';

describe('StatisticsService (J6)', () => {
  const saved: Array<{ filename: string; content: string }> = [];
  let requested: { url: string; params?: HttpParams } | undefined;

  function create(role: 'collector' | 'reviewer') {
    saved.length = 0; requested = undefined;
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: HttpClient, useValue: { get: (url: string, options: { params?: HttpParams }) => { requested = { url, params: options.params }; return of({ scope: 'study', generatedAt: 'now', totals: {}, denominators: {}, frequencies: {}, plants: [], systemAssociations: [], termAssociations: [], options: { plants: [], localities: [], terms: [] } }); } } },
      { provide: ApiConfigService, useValue: { apiUrl: () => 'https://api.test/api' } },
      { provide: AuthSessionService, useValue: { user: () => ({ role }), authorizationHeaders: new HttpHeaders() } },
      { provide: DataExportService, useValue: { collectBundles: () => Promise.resolve([fixture()]), saveCsv: (filename: string, content: string) => { saved.push({ filename, content }); return Promise.resolve({ filename, location: 'test' }); } } },
    ] });
    return TestBed.inject(StatisticsService);
  }

  it('computes « Mes fiches » offline from the local bundles', async () => {
    const service = create('collector');
    expect(service.canSeeStudy()).toBe(false);
    const result = await service.compute('own', {});
    expect(result).toMatchObject({ scope: 'own', offline: true });
    expect(result.totals).toMatchObject({ observations: 1, manifestations: 2, plants: 1 });
    expect(requested).toBeUndefined();
  });

  it('asks the server for the whole study with only the filters that are set', async () => {
    const service = create('reviewer');
    expect(service.canSeeStudy()).toBe(true);
    await service.compute('study', { bodySystem: 'digestive', plant: '' });
    expect(requested?.url).toBe('https://api.test/api/v1/statistics');
    expect(requested?.params?.keys()).toEqual(['bodySystem']);
  });

  it('exports three long-format CSV files with readable labels', async () => {
    const service = create('collector');
    const files = await service.exportCsv(await service.compute('own', {}));
    expect(files.map((file) => file.filename)).toEqual([
      expect.stringMatching(/^ethnovigil-statistiques-frequences-mes-fiches-\d{8}-\d{4}\.csv$/),
      expect.stringMatching(/^ethnovigil-statistiques-plantes-mes-fiches-/), expect.stringMatching(/^ethnovigil-statistiques-associations-mes-fiches-/)]);
    expect(saved[0].content).toContain('"Systèmes ou appareils";"Hépatique";"hepatic";"1"');
    expect(saved[1].content).toContain('"Combretum micranthum";"Nom scientifique présumé";"1";"1";"2"');
    expect(saved[2].content).toContain('"Combretum micranthum";"Terme rapporté";"mal au ventre";"1"');
    expect(frequencyLabel('localities', '', '')).toBe('Non renseignée');
  });
});

function fixture(): { survey: Survey; observations: BotanicalObservation[] } {
  const now = '2026-11-20T10:00:00.000Z';
  const survey: Survey = { id: 's1', code: 'ENQ-2026-S', title: 'Stats', investigatorName: 'E', createdAt: now, updatedAt: now, region: '', department: '',
    subdivision: '', locality: 'Bazou', objective: '', generalNotes: '', status: 'draft', observationCount: 1, revision: 1, syncStatus: 'local-only' };
  const observation: BotanicalObservation = {
    id: 'o1', surveyId: 's1', createdAt: now, updatedAt: now, localName: 'Kinkéliba', localNameLanguage: '', presumedScientificName: 'Combretum micranthum',
    botanicalFamily: '', otherLocalNames: [], identificationCertainty: 'unknown', identificationStatus: 'unknown', identificationNotes: '', lifeForm: 'unknown',
    generalDescription: '', leavesDescription: '', flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '', rootsDescription: '',
    observedHabitat: '', plantCondition: '', additionalNotes: '', revision: 1, syncStatus: 'local-only', photos: [], plantOrigins: [], ...observationFieldDefaults(),
    uses: [normalizeUse({ id: 'u1', observationId: 'o1', plantParts: ['leaf'], preparationMethods: ['decoction'], administrationRoutes: ['oral'] })],
    sources: [normalizeSource({ id: 'r1', observationId: 'o1', respondentAlias: 'R-1', collectedAt: now })],
    adverseEvents: [normalizeAdverseEvent({ id: 'e1', observationId: 'o1', reportedTerm: 'mal au ventre', bodySystems: ['digestive', 'hepatic'] }),
      normalizeAdverseEvent({ id: 'e2', observationId: 'o1', reportedTerm: 'vertiges', bodySystems: ['neurological'] })],
  };
  return { survey, observations: [observation] };
}
