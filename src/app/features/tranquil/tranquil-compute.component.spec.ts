import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CatalogPackageSummary } from '../../core/models/tranquil.model';
import { TranquilApiService } from '../../core/services/tranquil-api.service';
import { TranquilComputeComponent } from './tranquil-compute.component';

const api = {
  compute: vi.fn(async () => ({ analyses: [], submissions: [] })),
  quotas: vi.fn(async () => ({ maxActivePerUser: 1, maxDailyPerUser: 10 })),
  catalogPackages: vi.fn(async () => [] as CatalogPackageSummary[]),
  createCatalogPackage: vi.fn(async () => ({ id: 'p1', status: 'draft' })),
};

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
