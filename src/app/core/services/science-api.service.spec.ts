import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';
import { describe, expect, it } from 'vitest';
import {
  classifySpeciesDetailFailure,
  SpeciesDetailError,
  SPECIES_DETAIL_TIMEOUT_MS,
} from './science-api.service';

/**
 * Le 13 décembre 2026, le tournage du guide a mesuré un serveur qui répondait en 24 ms mais une
 * fiche affichée « Fiche indisponible — Reconnectez-vous » : le délai du frontend était dépassé
 * pendant que la réponse arrivait. L'écran accusait la connexion, qui n'était pas en cause.
 */
describe('cause d’un échec de fiche d’espèce', () => {
  it('distingue un serveur lent d’une absence de réseau', () => {
    expect(classifySpeciesDetailFailure(new TimeoutError())).toBe('slow');
    expect(classifySpeciesDetailFailure(new HttpErrorResponse({ status: 0 }))).toBe('offline');
  });

  it('reconnaît une fiche absente et une lecture refusée', () => {
    expect(classifySpeciesDetailFailure(new HttpErrorResponse({ status: 404 }))).toBe('not-found');
    expect(classifySpeciesDetailFailure(new HttpErrorResponse({ status: 401 }))).toBe('forbidden');
    expect(classifySpeciesDetailFailure(new HttpErrorResponse({ status: 403 }))).toBe('forbidden');
  });

  it('ne range pas une panne de serveur parmi les causes connues', () => {
    expect(classifySpeciesDetailFailure(new HttpErrorResponse({ status: 500 }))).toBe('unknown');
    expect(classifySpeciesDetailFailure(new Error('autre chose'))).toBe('unknown');
    expect(classifySpeciesDetailFailure(undefined)).toBe('unknown');
  });

  it('porte la raison dans l’erreur remontée à l’écran', () => {
    const failure = new SpeciesDetailError('slow');
    expect(failure.reason).toBe('slow');
    expect(failure).toBeInstanceOf(Error);
  });

  it('laisse à la fiche, l’écran le plus lourd, plus de dix secondes', () => {
    expect(SPECIES_DETAIL_TIMEOUT_MS).toBeGreaterThan(10000);
  });
});
