import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import type {
  AccountPage, AiAssistanceQuotas, AnalysisQuotas, AuditPage, CatalogPackageInput, CatalogPackageSummary,
  ComputeAnalysis, ComputeSubmission, ManagedRole, RejectedOperation, ReviewQueue,
  SyncConflict, TranquilOverview,
} from '../models/tranquil.model';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';

const REQUEST_TIMEOUT = 15_000;

/**
 * Appels de la console d'administration (ADR-0032), tous sous `/api/v1/tranquil`. Le serveur répond 404 à toute
 * requête qui ne vient pas d'un administrateur : la console ne distingue pas ce cas d'une panne, et dit simplement
 * que la donnée est indisponible.
 */
@Injectable({ providedIn: 'root' })
export class TranquilApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);

  private get base(): string { return `${this.config.apiUrl()}/v1/tranquil`; }

  private get<T>(path: string, params?: HttpParams): Promise<T> {
    return firstValueFrom(this.http.get<T>(`${this.base}${path}`, { headers: this.auth.authorizationHeaders, params }).pipe(timeout(REQUEST_TIMEOUT)));
  }

  private patch<T>(path: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.patch<T>(`${this.base}${path}`, body, { headers: this.auth.authorizationHeaders }).pipe(timeout(REQUEST_TIMEOUT)));
  }

  private post<T>(path: string, body: unknown): Promise<T> {
    return firstValueFrom(this.http.post<T>(`${this.base}${path}`, body, { headers: this.auth.authorizationHeaders }).pipe(timeout(REQUEST_TIMEOUT)));
  }

  overview(): Promise<TranquilOverview> { return this.get<TranquilOverview>('/overview'); }

  reviews(): Promise<{ queues: ReviewQueue[] }> { return this.get<{ queues: ReviewQueue[] }>('/reviews'); }

  accounts(filters: { page?: number; pageSize?: number; query?: string; role?: string; active?: string }): Promise<AccountPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    }
    return this.get<AccountPage>('/users', params);
  }

  changeRole(id: string, role: ManagedRole): Promise<{ id: string; role: ManagedRole; changed: boolean }> {
    return this.patch(`/users/${id}/role`, { role });
  }

  changeActivation(id: string, active: boolean): Promise<{ id: string; active: boolean; changed: boolean }> {
    return this.patch(`/users/${id}/activation`, { active });
  }

  compute(): Promise<{ analyses: ComputeAnalysis[]; submissions: ComputeSubmission[] }> {
    return this.get<{ analyses: ComputeAnalysis[]; submissions: ComputeSubmission[] }>('/compute');
  }

  sync(): Promise<{ conflicts: SyncConflict[]; rejected: RejectedOperation[] }> {
    return this.get<{ conflicts: SyncConflict[]; rejected: RejectedOperation[] }>('/sync');
  }

  audit(filters: { page?: number; pageSize?: number; entityType?: string; from?: string; to?: string }): Promise<AuditPage> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    }
    return this.get<AuditPage>('/audit', params);
  }

  quotas(): Promise<AnalysisQuotas> { return this.get<AnalysisQuotas>('/insilico/settings'); }

  /** Quotas de l'aide documentaire (ADR-0034, point 9) : d'autres réglages que ceux des analyses in silico. */
  aiQuotas(): Promise<AiAssistanceQuotas> { return this.get<AiAssistanceQuotas>('/ai/settings'); }

  /**
   * La liste des paquets reste sur sa route d'origine, lisible par tout compte connecté ; seules la création et la
   * publication ont déménagé sous la console (ADR-0032, point 5).
   */
  catalogPackages(): Promise<CatalogPackageSummary[]> {
    return firstValueFrom(this.http.get<CatalogPackageSummary[]>(`${this.config.apiUrl()}/v1/catalog-packages`,
      { headers: this.auth.authorizationHeaders }).pipe(timeout(REQUEST_TIMEOUT)));
  }

  createCatalogPackage(input: CatalogPackageInput): Promise<{ id: string; status: string }> {
    return this.post('/catalog-packages', input);
  }

  publishCatalogPackage(id: string): Promise<CatalogPackageSummary> {
    return this.patch<CatalogPackageSummary>(`/catalog-packages/${id}/publish`, {});
  }

  updateQuotas(input: AnalysisQuotas): Promise<AnalysisQuotas> { return this.patch<AnalysisQuotas>('/insilico/settings', input); }

  updateAiQuotas(input: AiAssistanceQuotas): Promise<AiAssistanceQuotas> { return this.patch<AiAssistanceQuotas>('/ai/settings', input); }
}
