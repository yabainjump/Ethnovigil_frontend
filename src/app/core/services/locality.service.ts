import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { SUGGESTED_LOCALITIES } from '../models/field-vocabulary';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';

export const AREA_KINDS = ['region', 'department', 'subdivision', 'locality'] as const;
export type AreaKind = (typeof AREA_KINDS)[number];
export interface Locality { id: string; name: string; position: number; active: boolean; kind?: AreaKind; parentId?: string | null }

/** Noms de lieux publics, sans donnée d'enquête : un cache `localStorage` suffit pour les proposer hors ligne. */
const CACHE_KEY = 'ethnovigil-localities';
const AREA_CACHE_KEY = 'ethnovigil-areas';
const MAX_CACHED = 200;
const MAX_AREAS = 2000;

/**
 * Lieux proposés à la saisie d'une enquête (ADR-0021, amendé le 13 décembre 2026). La liste vient de l'API, reste
 * disponible hors ligne par son dernier état connu, et retombe sur les localités de la fiche si elle n'a jamais
 * été chargée. Depuis l'amendement, elle porte le découpage entier — région, département, arrondissement,
 * localité — ce qui permet de ne proposer que les enfants du lieu choisi au-dessus.
 */
@Injectable({ providedIn: 'root' })
export class LocalityService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  readonly names = signal<string[]>(readCache(CACHE_KEY) ?? [...SUGGESTED_LOCALITIES]);
  readonly areas = signal<Locality[]>(readAreas() ?? []);

  /** Met à jour les suggestions si le serveur répond; un échec réseau conserve silencieusement la liste connue. */
  async refresh(): Promise<void> {
    if (!this.auth.accessToken) return;
    try {
      const items = await firstValueFrom(this.http.get<Locality[]>(`${this.config.apiUrl()}/v1/localities`, { headers: this.auth.authorizationHeaders }).pipe(timeout(5000)));
      const active = items.filter((item) => item.active);
      this.remember(active.filter((item) => kindOf(item) === 'locality').map((item) => item.name));
      this.rememberAreas(active);
    } catch { /* hors ligne : la liste connue reste proposée */ }
  }

  listAll(): Promise<Locality[]> {
    return firstValueFrom(this.http.get<Locality[]>(`${this.config.apiUrl()}/v1/localities/all`, { headers: this.auth.authorizationHeaders }).pipe(timeout(8000)));
  }

  create(name: string, position: number, kind: AreaKind = 'locality', parentId: string | null = null): Promise<Locality> {
    return firstValueFrom(this.http.post<Locality>(`${this.config.apiUrl()}/v1/localities`, { name, position, kind, parentId },
      { headers: this.auth.authorizationHeaders }).pipe(timeout(8000)));
  }

  update(id: string, changes: Partial<Pick<Locality, 'name' | 'position' | 'active' | 'parentId'>>): Promise<Locality> {
    return firstValueFrom(this.http.patch<Locality>(`${this.config.apiUrl()}/v1/localities/${id}`, changes, { headers: this.auth.authorizationHeaders }).pipe(timeout(8000)));
  }

  remember(names: string[]): void {
    const clean = names.map((name) => name.trim()).filter(Boolean).slice(0, MAX_CACHED);
    this.names.set(clean);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(clean)); } catch { /* stockage indisponible : liste en mémoire seulement */ }
  }

  rememberAreas(items: Locality[]): void {
    const clean = items.slice(0, MAX_AREAS).map((item) => ({ id: item.id, name: item.name.trim(), position: item.position,
      active: item.active, kind: kindOf(item), parentId: item.parentId ?? null }));
    this.areas.set(clean);
    try { localStorage.setItem(AREA_CACHE_KEY, JSON.stringify(clean)); } catch { /* stockage indisponible */ }
  }
}

function kindOf(item: Pick<Locality, 'kind'>): AreaKind {
  return AREA_KINDS.includes(item.kind as AreaKind) ? item.kind as AreaKind : 'locality';
}

/**
 * Noms proposés pour un niveau, sous le lieu choisi au-dessus. Un niveau supérieur laissé vide ou inconnu de la
 * liste ne filtre rien : mieux vaut tout proposer que de bloquer une saisie parce qu'un découpage est incomplet.
 * Les lieux sans parent restent proposés à leur niveau, pour ne pas faire disparaître les localités historiques.
 */
export function areaSuggestions(areas: readonly Locality[], kind: AreaKind, parentName: string): string[] {
  const own = areas.filter((area) => kindOf(area) === kind);
  const parentKind = AREA_KINDS[AREA_KINDS.indexOf(kind) - 1];
  const parent = parentKind && parentName.trim()
    ? areas.find((area) => kindOf(area) === parentKind && sameName(area.name, parentName))
    : undefined;
  const matching = parent ? own.filter((area) => area.parentId === parent.id || !area.parentId) : own;
  const names = (matching.length ? matching : own).map((area) => area.name.trim()).filter(Boolean);
  return [...new Set(names)];
}

const sameName = (left: string, right: string): boolean =>
  left.trim().localeCompare(right.trim(), 'fr', { sensitivity: 'base' }) === 0;

function readCache(key: string): string[] | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null');
    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string').slice(0, MAX_CACHED) : undefined;
  } catch { return undefined; }
}

function readAreas(): Locality[] | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(AREA_CACHE_KEY) ?? 'null');
    if (!Array.isArray(value)) return undefined;
    return value.filter((item): item is Locality => typeof item === 'object' && item !== null
      && typeof (item as Locality).id === 'string' && typeof (item as Locality).name === 'string').slice(0, MAX_AREAS);
  } catch { return undefined; }
}
