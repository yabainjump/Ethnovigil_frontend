import { Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

const STORAGE_KEY = 'ethnovigil-api-url';

/**
 * L'adresse de l'API est inscrite à la compilation (ADR-0028). Seule une version de développement permet d'en
 * changer, pour une recette contre un poste local. En production, le réglage est caché, et une adresse enregistrée
 * auparavant sur l'appareil est effacée : tous les appareils rejoignent la production.
 */
export const API_URL_OVERRIDE_ALLOWED = !environment.production;

@Injectable({ providedIn: 'root' })
export class ApiConfigService {
  readonly overrideAllowed = API_URL_OVERRIDE_ALLOWED;
  readonly apiUrl = signal(readConfiguredUrl());

  setApiUrl(value: string): void {
    if (!this.overrideAllowed) throw new Error('Adresse API fixée à la compilation');
    const normalized = normalizeApiUrl(value);
    localStorage.setItem(STORAGE_KEY, normalized);
    this.apiUrl.set(normalized);
  }
}

function readConfiguredUrl(): string {
  let stored: string | null = null;
  try {
    stored = localStorage.getItem(STORAGE_KEY);
    if (stored !== null && !API_URL_OVERRIDE_ALLOWED) localStorage.removeItem(STORAGE_KEY);
  } catch { /* stockage indisponible : adresse de compilation */ }
  return resolveApiUrl(stored, environment.apiUrl, API_URL_OVERRIDE_ALLOWED);
}

/** Adresse effective : celle de la compilation, sauf adresse enregistrée et valide dans une version de développement. */
export function resolveApiUrl(stored: string | null, compiled: string, overrideAllowed: boolean): string {
  if (!overrideAllowed || !stored) return compiled;
  try { return normalizeApiUrl(stored); } catch { return compiled; }
}

function normalizeApiUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (trimmed.startsWith('/')) return trimmed;
  const url = new URL(trimmed);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Adresse API invalide');
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}
