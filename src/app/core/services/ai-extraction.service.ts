import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import type { AiExtractionOverview } from '../models/ai-extraction.model';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';

/**
 * J10 (ADR-0034) : aide documentaire, réservée aux réviseurs et à l'administrateur. Serveur requis — rien de cette
 * couche n'est disponible hors ligne, et aucune donnée du terrain ne la traverse.
 */
@Injectable({ providedIn: 'root' })
export class AiExtractionService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  private get options() { return { headers: this.auth.authorizationHeaders }; }
  private url(path: string): string { return `${this.config.apiUrl()}/v1/ai/extractions${path}`; }

  overview(speciesId: string) {
    return firstValueFrom(this.http.get<AiExtractionOverview>(this.url(`/species/${speciesId}`), this.options).pipe(timeout(20_000)));
  }

  /** Met l'extraction en file. Le résultat arrive plus tard : l'écran se recharge, il n'attend pas. */
  start(speciesId: string, sourceId: string) {
    return firstValueFrom(this.http.post<{ id: string; status: string }>(this.url(''), { speciesId, sourceId }, this.options).pipe(timeout(15_000)));
  }
}
