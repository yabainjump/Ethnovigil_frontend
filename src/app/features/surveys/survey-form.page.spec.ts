import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router } from '@angular/router';
import { ToastController } from '@ionic/angular';
import { signal } from '@angular/core';
import { ETHNOBOTANY_REPOSITORY, type EthnobotanyRepository } from '../../core/data/ethnobotany.repository';
import { LocalityService } from '../../core/services/locality.service';
import { SurveyFormPage } from './survey-form.page';

describe('SurveyFormPage', () => {
  it('requires meaningful title, investigator and locality values', async () => {
    TestBed.configureTestingModule({ providers: [
      { provide: ETHNOBOTANY_REPOSITORY, useValue: {} as EthnobotanyRepository },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: { get: () => null } } } },
      { provide: Router, useValue: { navigate: () => Promise.resolve(true) } },
      { provide: LocalityService, useValue: { names: signal(['Bangangté']), refresh: () => Promise.resolve() } },
      { provide: ToastController, useValue: { create: () => Promise.resolve({ present: () => Promise.resolve() }) } },
    ] });
    const page = TestBed.runInInjectionContext(() => new SurveyFormPage());
    page.form.setValue({ title: '   ', investigatorName: '', region: '', department: '', subdivision: '', locality: '   ', objective: '', generalNotes: '' });
    expect(page.form.invalid).toBe(true);
    page.form.patchValue({ title: 'Inventaire des plantes', investigatorName: 'ENQ-01', locality: 'Bafoussam' });
    expect(page.form.valid).toBe(true);
  });
});
