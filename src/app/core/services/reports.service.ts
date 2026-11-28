import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import type { ReportSummary } from '../models/report.model';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';
import { DataExportService, type SavedFile } from './data-export.service';

/** Rapports scientifiques par plante (J8.1, ADR-0030) : réviseurs et administrateur, en ligne. */
@Injectable({ providedIn: 'root' })
export class ReportsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  private readonly files = inject(DataExportService);

  list(speciesId: string): Promise<ReportSummary[]> {
    return firstValueFrom(this.http.get<ReportSummary[]>(`${this.config.apiUrl()}/v1/species/${speciesId}/reports`, { headers: this.auth.authorizationHeaders }).pipe(timeout(10_000)));
  }

  /** La production lit toute l'étude et rend le PDF : elle peut prendre quelques secondes. */
  generate(speciesId: string): Promise<ReportSummary> {
    return firstValueFrom(this.http.post<ReportSummary>(`${this.config.apiUrl()}/v1/species/${speciesId}/reports`, {}, { headers: this.auth.authorizationHeaders }).pipe(timeout(60_000)));
  }

  review(reportId: string, decision: 'validated' | 'rejected', note: string): Promise<ReportSummary> {
    return firstValueFrom(this.http.patch<ReportSummary>(`${this.config.apiUrl()}/v1/reports/${reportId}/review`, { decision, note }, { headers: this.auth.authorizationHeaders }).pipe(timeout(60_000)));
  }

  async download(report: ReportSummary, kind: 'pdf' | 'csv', scientificName: string): Promise<SavedFile> {
    const blob = await firstValueFrom(this.http.get(`${this.config.apiUrl()}/v1/reports/${report.id}/${kind}`, { headers: this.auth.authorizationHeaders, responseType: 'blob' }).pipe(timeout(60_000)));
    return this.files.saveBlob(reportFileName(scientificName, report, kind), blob);
  }
}

/** Même nom que celui que donne le serveur : l'en-tête Content-Disposition n'est pas lisible depuis une autre origine. */
export function reportFileName(scientificName: string, report: Pick<ReportSummary, 'version' | 'status'>, kind: 'pdf' | 'csv'): string {
  const slug = scientificName.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase() || 'plante';
  const state = report.status === 'draft' ? 'brouillon' : report.status === 'validated' ? 'valide' : 'rejete';
  return `rapport-${slug}-v${report.version}-${state}.${kind}`;
}
