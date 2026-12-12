import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';

export interface LiteratureSource { title: string; authors: string; year: number | null; journal: string; doi: string | null; url: string; passage: string; page: string }
export interface LiteratureAssertion { id: string; category: string; evidenceNature: string; statement: string; population: string; normalizedTerm: string; bodySystem: string; sources: LiteratureSource[] }
export interface TermComparison { termId: string; term: string; bodySystem: string; fieldCount: number; confirmedCount: number; observations: number; assertions: LiteratureAssertion[] }
export interface SpeciesComparison {
  notice: string; speciesId: string; scientificName: string; validationStatus: string;
  both: TermComparison[]; fieldOnly: TermComparison[]; literatureOnly: TermComparison[]; literatureUnlinked: LiteratureAssertion[];
  field: { observations: number; confirmedObservations: number; presumedObservations: number; manifestations: number; notNormalized: number };
}
export interface SpeciesOverview {
  speciesId: string; scientificName: string; validationStatus: string; confirmedObservations: number; presumedObservations: number;
  manifestations: number; documented: number; both: number; fieldOnly: number; literatureOnly: number;
}
export interface InvestigationSignal { kind: 'frequent-system' | 'undocumented-term' | 'serious-outcome'; plantLabel: string; speciesId: string | null; detail: string; count: number; observations: number; message: string }
export interface AssertionInput {
  category: string; evidenceNature: string; statement: string; population?: string; normalizedTermId?: string; sourceIds: string[];
  relevantPassage?: string; relevantPage?: string;
}

/** Base bibliographique (J4), comparaison terrain/littérature et pistes à investiguer (ADR-0025). Serveur requis. */
@Injectable({ providedIn: 'root' })
export class LiteratureService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  private get options() { return { headers: this.auth.authorizationHeaders }; }
  private url(path: string): string { return `${this.config.apiUrl()}/v1/${path}`; }

  overview() { return firstValueFrom(this.http.get<{ notice: string; species: SpeciesOverview[] }>(this.url('literature/species'), this.options).pipe(timeout(20_000))); }
  comparison(speciesId: string) { return firstValueFrom(this.http.get<SpeciesComparison>(this.url(`literature/species/${speciesId}`), this.options).pipe(timeout(20_000))); }
  signals() { return firstValueFrom(this.http.get<{ notice: string; signals: InvestigationSignal[] }>(this.url('literature/signals'), this.options).pipe(timeout(20_000))); }

  reviewSource(sourceId: string, status: 'accepted' | 'rejected', note: string) {
    return firstValueFrom(this.http.patch(this.url(`species/sources/${sourceId}/review`), { status, note }, this.options).pipe(timeout(10_000)));
  }
  /**
   * J10 (ADR-0034) : le résumé autorisé d'une source, saisi par un réviseur. Aucun import ne le remplit, et
   * l'aide documentaire ne lit rien d'autre. Un résumé vide efface le champ.
   */
  setAbstract(sourceId: string, abstract: string, rights?: string) {
    return firstValueFrom(this.http.put<{ id: string; length: number }>(
      this.url(`species/sources/${sourceId}/abstract`), { abstract, rights }, this.options).pipe(timeout(15_000)));
  }
  createAssertion(speciesId: string, input: AssertionInput) {
    return firstValueFrom(this.http.post<{ id: string; status: string }>(this.url(`species/${speciesId}/assertions`), input, this.options).pipe(timeout(10_000)));
  }
  reviewAssertion(speciesId: string, assertionId: string, status: 'accepted' | 'rejected', note: string) {
    return firstValueFrom(this.http.patch(this.url(`species/${speciesId}/assertions/${assertionId}`), { status, note }, this.options).pipe(timeout(10_000)));
  }
}
