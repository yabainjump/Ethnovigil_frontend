import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it, vi } from 'vitest';
import type { BotanicalSpeciesDetail } from '../../core/models/science.model';
import { ScienceApiService } from '../../core/services/science-api.service';
import { SpeciesValidationComponent, validationError } from './species-validation.component';

function plant(validationStatus: BotanicalSpeciesDetail['validationStatus'], extra: Record<string, unknown> = {}): BotanicalSpeciesDetail {
  return { id: 'species-1', scientificName: 'Psidium guajava', validationStatus, ...extra } as unknown as BotanicalSpeciesDetail;
}

function render(current: BotanicalSpeciesDetail, setSpeciesValidation = vi.fn().mockResolvedValue({})) {
  TestBed.configureTestingModule({ imports: [SpeciesValidationComponent], providers: [{ provide: ScienceApiService, useValue: { setSpeciesValidation } }] });
  const fixture = TestBed.createComponent(SpeciesValidationComponent);
  fixture.componentRef.setInput('plant', current);
  fixture.detectChanges();
  const buttons = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('ion-button'), (b) => b.textContent?.trim());
  return { fixture, component: fixture.componentInstance, setSpeciesValidation, buttons };
}

describe('validation de la fiche (ADR-0029)', () => {
  it('propose les décisions possibles selon l’état actuel', () => {
    expect(render(plant('draft')).buttons()).toEqual(['Valider la fiche', 'Retirer']);
    TestBed.resetTestingModule();
    expect(render(plant('validated')).buttons()).toEqual(['Remettre en brouillon', 'Retirer']);
    TestBed.resetTestingModule();
    expect(render(plant('retired')).buttons()).toEqual(['Valider de nouveau', 'Remettre en brouillon']);
  });

  it('affiche le motif et la date de la dernière décision', () => {
    const { fixture } = render(plant('validated', { validation_note: 'Contrôlé sur GBIF.', validated_at: '2026-11-28T10:00:00.000Z' }));
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Validée');
    expect(text).toContain('28 novembre 2026');
    expect(text).toContain('Contrôlé sur GBIF.');
  });

  it('envoie la décision avec le motif nettoyé, puis demande le rechargement de la fiche', async () => {
    const { component, setSpeciesValidation } = render(plant('draft'));
    const changed = vi.fn();
    component.changed.subscribe(changed);
    component.note.setValue('  Contrôlé sur le référentiel.  ');
    await component.decide('validated');
    expect(setSpeciesValidation).toHaveBeenCalledWith('species-1', 'validated', 'Contrôlé sur le référentiel.');
    expect(changed).toHaveBeenCalledTimes(1);
    expect(component.message()).toBe('Fiche validée.');
    expect(component.note.value).toBe('');
  });

  it('refuse un motif trop long sans appeler le serveur', async () => {
    const { component, setSpeciesValidation } = render(plant('draft'));
    component.note.setValue('x'.repeat(1001));
    await component.decide('validated');
    expect(setSpeciesValidation).not.toHaveBeenCalled();
  });

  it('explique chaque refus en français, sans rien enregistrer', async () => {
    const { component } = render(plant('draft'), vi.fn().mockRejectedValue(new HttpErrorResponse({ status: 403 })));
    const changed = vi.fn();
    component.changed.subscribe(changed);
    await component.decide('validated');
    expect(component.error()).toContain('rôle');
    expect(changed).not.toHaveBeenCalled();
    expect(validationError(new HttpErrorResponse({ status: 0 }))).toContain('connexion');
    expect(validationError(new HttpErrorResponse({ status: 404 }))).toContain('n’existe plus');
    expect(validationError(new HttpErrorResponse({ status: 400 }))).toContain('1 000');
    expect(validationError(new Error('hors ligne'))).toContain('connexion');
  });
});
