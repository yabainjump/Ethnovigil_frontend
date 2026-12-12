import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import type { AiSynthesisOverview } from '../models/ai-synthesis.model';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';

/**
 * J10, second livrable (ADR-0034) : synthèse par plante, réservée aux réviseurs et à l'administrateur. Serveur
 * requis — rien de cette couche n'est disponible hors ligne, et aucune donnée du terrain ne la traverse.
 */
@Injectable({ providedIn: 'root' })
export class AiSynthesisService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  private get options() { return { headers: this.auth.authorizationHeaders }; }
  private url(path: string): string { return `${this.config.apiUrl()}/v1/ai/syntheses${path}`; }

  overview(speciesId: string) {
    return firstValueFrom(this.http.get<AiSynthesisOverview>(this.url(`/species/${speciesId}`), this.options).pipe(timeout(20_000)));
  }

  /** Met la synthèse en file. Le résultat arrive plus tard : l'écran se recharge, il n'attend pas. */
  start(speciesId: string) {
    return firstValueFrom(this.http.post<{ id: string; status: string }>(this.url(''), { speciesId }, this.options).pipe(timeout(15_000)));
  }

  /** La décision du réviseur. Une synthèse acceptée entrera dans le prochain rapport produit, et y restera figée. */
  review(id: string, decision: 'accepted' | 'rejected', note: string) {
    return firstValueFrom(this.http.put<{ id: string; reviewStatus: string }>(this.url(`/${id}/review`), { decision, note }, this.options).pipe(timeout(15_000)));
  }
}
