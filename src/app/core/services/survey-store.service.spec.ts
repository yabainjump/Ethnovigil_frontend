import { TestBed } from '@angular/core/testing';
import type { EthnobotanyRepository } from '../data/ethnobotany.repository';
import { ETHNOBOTANY_REPOSITORY } from '../data/ethnobotany.repository';
import type { DashboardStatistics, Survey, SurveyInput } from '../models/survey.model';
import { SurveyStoreService, type SurveyCreationIdentity } from './survey-store.service';

describe('SurveyStoreService', () => {
  it('does not insert twice when refresh fails after a committed insert', async () => {
    let persisted: Survey | undefined;
    let createCount = 0;
    let failRefresh = true;
    const statistics: DashboardStatistics = { surveyCount: 1, completedSurveyCount: 0, draftSurveyCount: 1, observationCount: 0, distinctPlantCount: 0, adverseEventCount: 0 };
    const repository = {
      findSurveyById: async () => persisted,
      createSurvey: async (survey: Survey) => { createCount += 1; persisted = survey; },
      updateSurvey: async (survey: Survey) => { persisted = survey; },
      listSurveys: async () => {
        if (failRefresh) throw new Error('simulated refresh failure');
        return persisted ? [persisted] : [];
      },
      getDashboardStatistics: async () => statistics,
    } as unknown as EthnobotanyRepository;
    TestBed.configureTestingModule({ providers: [{ provide: ETHNOBOTANY_REPOSITORY, useValue: repository }] });
    const store = TestBed.runInInjectionContext(() => new SurveyStoreService());
    const identity: SurveyCreationIdentity = { id: 'fixed-local-id', code: 'ENQ-2026-FIXED' };
    const input: SurveyInput = { title: 'Inventaire', investigatorName: 'Agent', region: '', department: '', subdivision: '', locality: 'Site', objective: '', generalNotes: '' };

    await expect(store.saveSurvey(input, undefined, identity)).rejects.toThrow('Survey refresh failed after persistence');
    expect(persisted?.id).toBe(identity.id);
    expect(createCount).toBe(1);

    failRefresh = false;
    await expect(store.saveSurvey(input, undefined, identity)).resolves.toMatchObject(identity);
    expect(createCount).toBe(1);
  });
});
