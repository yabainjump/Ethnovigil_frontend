import { Injectable, signal } from '@angular/core';
import { environment } from '../../../environments/environment';

const STORAGE_KEY = 'ethnovigil-api-url';

@Injectable({ providedIn: 'root' })
export class ApiConfigService {
  readonly apiUrl = signal(readConfiguredUrl());

  setApiUrl(value: string): void {
    const normalized = normalizeApiUrl(value);
    localStorage.setItem(STORAGE_KEY, normalized);
    this.apiUrl.set(normalized);
  }
}

function readConfiguredUrl(): string {
  try { return normalizeApiUrl(localStorage.getItem(STORAGE_KEY) ?? environment.apiUrl); }
  catch { return environment.apiUrl; }
}

function normalizeApiUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, '');
  if (trimmed.startsWith('/')) return trimmed;
  const url = new URL(trimmed);
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Adresse API invalide');
  return `${url.origin}${url.pathname.replace(/\/+$/, '')}`;
}
