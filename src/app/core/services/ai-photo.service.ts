import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import type { PhotoIdentificationOverview } from '../models/ai-photo.model';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';

/**
 * J11 (ADR-0035) : identification assistée par photographie. Serveur requis, et c'est volontaire — hors ligne, la
 * fonction n'existe pas, parce qu'il n'y a aucun modèle embarqué et qu'il n'en est pas prévu.
 */
@Injectable({ providedIn: 'root' })
export class AiPhotoService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  private get options() { return { headers: this.auth.authorizationHeaders }; }
  private url(path: string): string { return `${this.config.apiUrl()}/v1/ai/photo-identifications${path}`; }

  overview(observationId: string) {
    return firstValueFrom(this.http
      .get<PhotoIdentificationOverview>(this.url(`/observations/${observationId}`), this.options)
      .pipe(timeout(20_000)));
  }

  /** Met l'analyse en file. La réponse arrive plus tard : l'écran se recharge, il n'attend pas. */
  start(observationId: string, photoId: string) {
    return firstValueFrom(this.http
      .post<{ id: string; status: string }>(this.url(''), { observationId, photoId }, this.options)
      .pipe(timeout(15_000)));
  }
}
