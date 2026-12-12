import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogPackageSummary } from '../../core/models/tranquil.model';
import { TranquilApiService } from '../../core/services/tranquil-api.service';
import { TranquilComputeComponent } from './tranquil-compute.component';

const api = {
  compute: vi.fn(async () => ({ analyses: [], submissions: [] })),
  quotas: vi.fn(async () => ({ maxActivePerUser: 1, maxDailyPerUser: 10 })),
  updateQuotas: vi.fn(async () => ({ maxActivePerUser: 1, maxDailyPerUser: 10 })),
  aiQuotas: vi.fn(async () => ({ maxActivePerUser: 2, maxDailyPerUser: 40 })),
  updateAiQuotas: vi.fn(async (input: { maxActivePerUser: number; maxDailyPerUser: number }) => input),
  catalogPackages: vi.fn(async () => [] as CatalogPackageSummary[]),
  createCatalogPackage: vi.fn(async () => ({ id: 'p1', status: 'draft' })),
};

/** Le composant charge ses données dans son constructeur : il faut laisser les promesses se résoudre. */
const settled = () => new Promise((resolve) => setTimeout(resolve, 0));

const summary = (overrides: Partial<CatalogPackageSummary>): CatalogPackageSummary => ({
  id: 'p1', slug: 'centre', name: 'Centre', description: '', scopeType: 'custom', filters: {},
  version: 1, status: 'draft', itemCount: 0, estimatedBytes: 0, publishedAt: null, ...overrides,
});

function build(): TranquilComputeComponent {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      { provide: TranquilApiService, useValue: api },
    ],
  });
  return TestBed.runInInjectionContext(() => new TranquilComputeComponent());
}

describe('paquets du catalogue dans la console', () => {
  beforeEach(() => { for (const call of Object.values(api)) call.mockClear(); });

  it('écrit la portée avec son filtre, ou seule quand elle n’en porte aucun', () => {
    const component = build();
    expect(component.scopeLabel(summary({ scopeType: 'family', filters: { family: 'Fabaceae' } })))
      .toBe('Par famille : Fabaceae');
    expect(component.scopeLabel(summary({ scopeType: 'custom', filters: {} })))
      .toBe('Tout le catalogue validé');
  });

  it('refuse un identifiant qui ne serait pas une adresse, sans appeler le serveur', async () => {
    const component = build();
    component.name = 'Catalogue Centre';
    component.slug = 'Catalogue Centre';
    component.scope = 'custom';
    await component.createPackage();
    expect(api.createCatalogPackage).not.toHaveBeenCalled();
    expect(component.error()).toContain('identifiant');
  });

  it('exige la valeur du filtre que la portée réclame', async () => {
    const component = build();
    component.name = 'Catalogue Centre';
    component.slug = 'catalogue-centre';
    component.scope = 'region';
    component.filter = '  ';
    await component.createPackage();
    expect(api.createCatalogPackage).not.toHaveBeenCalled();
    expect(component.error()).toContain('filtre');
  });

  it('envoie le filtre de la portée choisie et vide le formulaire', async () => {
    const component = build();
    component.name = '  Catalogue Centre ';
    component.slug = ' Catalogue-Centre ';
    component.scope = 'region';
    component.filter = ' Centre ';
    await component.createPackage();
    expect(api.createCatalogPackage).toHaveBeenCalledWith({
      slug: 'catalogue-centre', name: 'Catalogue Centre', scopeType: 'region', filters: { region: 'Centre' },
    });
    expect(component.error()).toBe('');
    expect(component.slug).toBe('');
  });
});

/**
 * Quotas d'aide documentaire (ADR-0034, point 9). Ce que ces tests gardent : les deux blocs de la console se
 * ressemblent, mais écrivent sur des réglages distincts — une borne d'IA ne doit jamais partir sur la route des
 * analyses in silico, ni l'inverse.
 */
describe('quotas d’aide documentaire dans la console', () => {
  beforeEach(() => { for (const call of Object.values(api)) call.mockClear(); });

  it('charge les deux jeux de bornes sans les confondre', async () => {
    const component = build();
    await settled();
    expect(api.quotas).toHaveBeenCalled();
    expect(api.aiQuotas).toHaveBeenCalled();
    expect(component.maxActive).toBe(1);
    expect(component.maxDaily).toBe(10);
    expect(component.aiMaxActive).toBe(2);
    expect(component.aiMaxDaily).toBe(40);
  });

  it('n’enregistre les bornes d’IA que sur les réglages d’IA', async () => {
    const component = build();
    await settled();
    component.aiMaxActive = 5;
    component.aiMaxDaily = 300;
    await component.saveAiQuotas();
    expect(api.updateAiQuotas).toHaveBeenCalledWith({ maxActivePerUser: 5, maxDailyPerUser: 300 });
    expect(api.updateQuotas).not.toHaveBeenCalled();
    expect(component.aiSaved()).toBe(true);
    expect(component.saved()).toBe(false);
    expect(component.error()).toBe('');
  });

  it('retient les bornes que le serveur a réellement enregistrées', async () => {
    const component = build();
    await settled();
    api.updateAiQuotas.mockResolvedValueOnce({ maxActivePerUser: 3, maxDailyPerUser: 60 });
    component.aiMaxActive = 9;
    component.aiMaxDaily = 480;
    await component.saveAiQuotas();
    expect(component.aiMaxActive).toBe(3);
    expect(component.aiMaxDaily).toBe(60);
  });

  it('dit l’échec sans prétendre avoir enregistré', async () => {
    const component = build();
    await settled();
    api.updateAiQuotas.mockRejectedValueOnce(new Error('400'));
    await component.saveAiQuotas();
    expect(component.aiSaved()).toBe(false);
    expect(component.error()).toContain('Enregistrement impossible');
    expect(component.busy()).toBe(false);
  });

  it('enregistrer les analyses ne laisse pas croire que l’IA l’a été', async () => {
    const component = build();
    await settled();
    await component.saveAiQuotas();
    expect(component.aiSaved()).toBe(true);
    await component.saveQuotas();
    expect(component.saved()).toBe(true);
    expect(component.aiSaved()).toBe(false);
  });
});
