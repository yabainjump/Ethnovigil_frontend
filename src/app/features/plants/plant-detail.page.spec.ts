import { ActivatedRoute } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { BotanicalSpeciesDetail } from '../../core/models/science.model';
import { AuthSessionService } from '../../core/services/auth-session.service';
import {
  ScienceApiService,
  SpeciesDetailError,
} from '../../core/services/science-api.service';
import { PlantDetailPage } from './plant-detail.page';

function render(speciesDetail: ReturnType<typeof vi.fn>) {
  TestBed.configureTestingModule({
    imports: [PlantDetailPage],
    providers: [
      { provide: ScienceApiService, useValue: { speciesDetail } },
      { provide: AuthSessionService, useValue: { user: () => ({ role: 'reviewer' }) } },
      { provide: ActivatedRoute, useValue: { snapshot: { paramMap: new Map([['id', 'species-1']]) } } },
    ],
  });
  const fixture = TestBed.createComponent(PlantDetailPage);
  const text = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const retry = () => (fixture.nativeElement as HTMLElement).querySelector('ion-button');
  return { fixture, component: fixture.componentInstance, text, retry };
}

afterEach(() => TestBed.resetTestingModule());

/**
 * Défaut trouvé en filmant le guide, le 13 décembre 2026 : un serveur lent produisait
 * « Fiche indisponible — Reconnectez-vous ou ouvrez une fiche déjà mise en cache », sans aucun
 * moyen de réessayer. L'écran accusait la connexion alors que le serveur avait répondu.
 */
describe('écran d’échec de la fiche d’espèce', () => {
  it('ne met plus la lenteur du serveur sur le compte de la connexion', async () => {
    const { fixture, text, retry } = render(vi.fn().mockRejectedValue(new SpeciesDetailError('slow')));
    await fixture.componentInstance.ionViewWillEnter();
    fixture.detectChanges();
    expect(text()).toContain('Fiche trop longue à venir');
    expect(text()).toContain('n’a pas répondu dans les temps');
    expect(text()).not.toContain('Reconnectez-vous');
    expect(retry()?.textContent).toContain('Réessayer');
  });

  it('dit l’absence de réseau quand c’est le réseau qui manque', async () => {
    const { fixture, text, retry } = render(vi.fn().mockRejectedValue(new SpeciesDetailError('offline')));
    await fixture.componentInstance.ionViewWillEnter();
    fixture.detectChanges();
    expect(text()).toContain('Aucun réseau joignable');
    expect(retry()).not.toBeNull();
  });

  it('n’invite pas à réessayer une fiche qui n’existe plus', async () => {
    const { fixture, text, retry } = render(vi.fn().mockRejectedValue(new SpeciesDetailError('not-found')));
    await fixture.componentInstance.ionViewWillEnter();
    fixture.detectChanges();
    expect(text()).toContain('Fiche introuvable');
    expect(retry()).toBeNull();
  });

  it('retombe sur un message prudent devant une erreur non classée', async () => {
    const { fixture, text } = render(vi.fn().mockRejectedValue(new Error('boum')));
    await fixture.componentInstance.ionViewWillEnter();
    fixture.detectChanges();
    expect(text()).toContain('Fiche indisponible');
  });

  it('efface l’échec dès qu’un nouvel essai ramène la fiche', async () => {
    const plant = { id: 'species-1', scientificName: 'Psidium guajava' } as unknown as BotanicalSpeciesDetail;
    const speciesDetail = vi.fn()
      .mockRejectedValueOnce(new SpeciesDetailError('slow'))
      .mockResolvedValueOnce(plant);
    const { component } = render(speciesDetail);

    await component.ionViewWillEnter();
    expect(component.failure()).toBe('slow');
    expect(component.loading()).toBe(false);

    await component.load();
    expect(component.failure()).toBeNull();
    expect(component.item()).toBe(plant);
    expect(speciesDetail).toHaveBeenCalledTimes(2);
  });
});
