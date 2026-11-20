import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { SUGGESTED_LOCALITIES } from '../models/field-vocabulary';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';

export interface Locality { id: string; name: string; position: number; active: boolean }

/** Noms de lieux publics, sans donnée d'enquête : un cache `localStorage` suffit pour les proposer hors ligne. */
const CACHE_KEY = 'ethnovigil-localities';
const MAX_CACHED = 200;

/**
 * Localités proposées à la saisie d'une enquête (ADR-0021). La liste vient de l'API, reste disponible hors ligne
 * par son dernier état connu, et retombe sur les quatre localités de la fiche si elle n'a jamais été chargée.
 */
@Injectable({ providedIn: 'root' })
export class LocalityService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  readonly names = signal<string[]>(readCache() ?? [...SUGGESTED_LOCALITIES]);

  /** Met à jour les suggestions si le serveur répond; un échec réseau conserve silencieusement la liste connue. */
  async refresh(): Promise<void> {
    if (!this.auth.accessToken) return;
    try {
      const items = await firstValueFrom(this.http.get<Locality[]>(`${this.config.apiUrl()}/v1/localities`, { headers: this.auth.authorizationHeaders }).pipe(timeout(5000)));
      this.remember(items.filter((item) => item.active).map((item) => item.name));
    } catch { /* hors ligne : la liste connue reste proposée */ }
  }

  listAll(): Promise<Locality[]> {
    return firstValueFrom(this.http.get<Locality[]>(`${this.config.apiUrl()}/v1/localities/all`, { headers: this.auth.authorizationHeaders }).pipe(timeout(8000)));
  }

  create(name: string, position: number): Promise<Locality> {
    return firstValueFrom(this.http.post<Locality>(`${this.config.apiUrl()}/v1/localities`, { name, position }, { headers: this.auth.authorizationHeaders }).pipe(timeout(8000)));
  }

  update(id: string, changes: Partial<Pick<Locality, 'name' | 'position' | 'active'>>): Promise<Locality> {
    return firstValueFrom(this.http.patch<Locality>(`${this.config.apiUrl()}/v1/localities/${id}`, changes, { headers: this.auth.authorizationHeaders }).pipe(timeout(8000)));
  }

  remember(names: string[]): void {
    const clean = names.map((name) => name.trim()).filter(Boolean).slice(0, MAX_CACHED);
    this.names.set(clean);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(clean)); } catch { /* stockage indisponible : liste en mémoire seulement */ }
  }
}

function readCache(): string[] | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, MAX_CACHED) : undefined;
  } catch { return undefined; }
}
