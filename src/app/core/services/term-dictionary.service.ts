import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { SEED_NORMALIZED_TERMS } from '../normalization/normalized-term-seed';
import type { DictionaryTerm } from '../normalization/term-normalization';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';

/** Dictionnaire de référence, sans donnée d'enquête : un cache `localStorage` suffit pour proposer hors ligne. */
const CACHE_KEY = 'ethnovigil-normalized-terms';
const MAX_TERMS = 2000;

export type TermInput = Pick<DictionaryTerm, 'label' | 'bodySystem' | 'synonyms'>;
export interface HarmonizationRow {
  termKey: string; label: string; manifestations: number; pending: number; refused: number;
  decisions: Array<{ normalizedTerm: string; count: number }>; proposal: { id: string; label: string; bodySystem: string; score: number } | null;
}

/**
 * Dictionnaire des termes normalisés (ADR-0024) : chargé depuis l'API, gardé pour le hors-ligne, et remplacé par la
 * liste de départ embarquée tant qu'aucune liste n'a été reçue. Les propositions sont calculées sur l'appareil.
 */
@Injectable({ providedIn: 'root' })
export class TermDictionaryService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  readonly terms = signal<DictionaryTerm[]>(readCache() ?? SEED_NORMALIZED_TERMS.map((term) => ({ ...term, active: true, reviewed: false })));
  readonly active = computed(() => this.terms().filter((term) => term.active).sort((a, b) => a.label.localeCompare(b.label, 'fr')));

  async refresh(): Promise<void> {
    if (!this.auth.accessToken) return;
    try { this.remember(await firstValueFrom(this.http.get<DictionaryTerm[]>(`${this.config.apiUrl()}/v1/normalized-terms`, { headers: this.auth.authorizationHeaders }).pipe(timeout(8000)))); }
    catch { /* hors ligne : le dictionnaire connu reste utilisé */ }
  }

  byId(id: string | null): DictionaryTerm | undefined { return id ? this.terms().find((term) => term.id === id) : undefined; }

  listAll(): Promise<DictionaryTerm[]> {
    return firstValueFrom(this.http.get<DictionaryTerm[]>(`${this.config.apiUrl()}/v1/normalized-terms/all`, { headers: this.auth.authorizationHeaders }).pipe(timeout(8000)));
  }

  create(input: TermInput): Promise<DictionaryTerm> {
    return firstValueFrom(this.http.post<DictionaryTerm>(`${this.config.apiUrl()}/v1/normalized-terms`, input, { headers: this.auth.authorizationHeaders }).pipe(timeout(8000)));
  }

  update(id: string, changes: Partial<TermInput & Pick<DictionaryTerm, 'active' | 'reviewed'>>): Promise<DictionaryTerm> {
    return firstValueFrom(this.http.patch<DictionaryTerm>(`${this.config.apiUrl()}/v1/normalized-terms/${id}`, changes, { headers: this.auth.authorizationHeaders }).pipe(timeout(8000)));
  }

  /** Termes rapportés de toute l'étude, pour l'harmonisation par un réviseur (serveur requis). */
  harmonizationRows(): Promise<HarmonizationRow[]> {
    return firstValueFrom(this.http.get<HarmonizationRow[]>(`${this.config.apiUrl()}/v1/normalization/terms`, { headers: this.auth.authorizationHeaders }).pipe(timeout(20_000)));
  }

  /** Applique un terme du dictionnaire (ou aucun) à toutes les manifestations de ce terme rapporté. */
  applyHarmonization(termKey: string, normalizedTermId: string | null): Promise<{ observations: number; manifestations: number }> {
    return firstValueFrom(this.http.post<{ observations: number; manifestations: number }>(`${this.config.apiUrl()}/v1/normalization/apply`,
      { termKey, normalizedTermId }, { headers: this.auth.authorizationHeaders }).pipe(timeout(20_000)));
  }

  remember(terms: DictionaryTerm[]): void {
    const clean = terms.slice(0, MAX_TERMS);
    this.terms.set(clean);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(clean)); } catch { /* stockage indisponible : dictionnaire en mémoire seulement */ }
  }
}

function readCache(): DictionaryTerm[] | undefined {
  try {
    const value: unknown = JSON.parse(localStorage.getItem(CACHE_KEY) ?? 'null');
    if (!Array.isArray(value)) return undefined;
    return value.filter((item): item is DictionaryTerm => typeof item?.id === 'string' && typeof item?.label === 'string' && Array.isArray(item?.synonyms))
      .map((item) => ({ id: item.id, label: item.label, bodySystem: String(item.bodySystem ?? 'other'), synonyms: item.synonyms.filter((s) => typeof s === 'string'), active: item.active !== false, reviewed: item.reviewed === true }))
      .slice(0, MAX_TERMS);
  } catch { return undefined; }
}
