import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { replacePackagePhytochemistry } from '../data/phytochemistry-cache';
import type { InsilicoOverview, ManualMetaboliteInput, PhytochemistryMetabolite } from '../models/insilico.model';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';

/** Analyse in silico (J7) : le calcul est fait par le serveur de calcul ; le téléphone lance, suit et consulte. */
@Injectable({ providedIn: 'root' })
export class InsilicoService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);

  private get base() { return `${this.config.apiUrl()}/v1/insilico`; }
  private get headers() { return this.auth.authorizationHeaders; }

  overview(speciesId: string) {
    return firstValueFrom(this.http.get<InsilicoOverview>(`${this.base}/species/${speciesId}`, { headers: this.headers }).pipe(timeout(15000)));
  }
  start(speciesId: string) {
    return firstValueFrom(this.http.post<{ id: string; status: string }>(`${this.base}/analyses`, { speciesId }, { headers: this.headers }).pipe(timeout(15000)));
  }
  manual(input: ManualMetaboliteInput) {
    return firstValueFrom(this.http.post<{ id: string; status: string }>(`${this.base}/manual-metabolites`, input, { headers: this.headers }).pipe(timeout(15000)));
  }
  cancel(id: string) {
    return firstValueFrom(this.http.patch<{ status: string }>(`${this.base}/analyses/${id}/cancel`, {}, { headers: this.headers }).pipe(timeout(15000)));
  }
  /** Demande au serveur de vérifier, auprès de doi.org, les références pas encore contrôlées (ADR-0033). */
  checkReferences(speciesId: string) {
    return firstValueFrom(this.http.post<{ id: string; status: string }>(`${this.base}/reference-checks`, { speciesId },
      { headers: this.headers }).pipe(timeout(15000)));
  }

  review(ids: string[], decision: 'accepted' | 'rejected', note: string) {
    return firstValueFrom(this.http.patch<{ updated: number; completedAnalyses: number }>(`${this.base}/evidence/review`, { ids, decision, note },
      { headers: this.headers }).pipe(timeout(30000)));
  }

  /** Télécharge les molécules acceptées d'un paquet catalogue pour la consultation hors ligne ; renvoie le nombre d'espèces. */
  async downloadPackage(packageId: string): Promise<number> {
    type Page = { attribution: string; items: Array<{ speciesId: string; metabolites: PhytochemistryMetabolite[] }>; page: number; pages: number };
    const items: Page['items'] = [];
    let page = 1, pages = 1, attribution = '';
    do {
      const result = await firstValueFrom(this.http.get<Page>(`${this.config.apiUrl()}/v1/catalog-packages/${packageId}/phytochemistry`,
        { headers: this.headers, params: { page } }).pipe(timeout(30000)));
      items.push(...result.items);
      attribution = result.attribution;
      pages = result.pages; page++;
    } while (page <= pages);
    await replacePackagePhytochemistry(packageId, attribution, items);
    return items.length;
  }
}
