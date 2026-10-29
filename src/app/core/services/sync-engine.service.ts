import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { effect, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { ETHNOBOTANY_REPOSITORY } from '../data/ethnobotany.repository';
import type { PushOperationResult, RemoteChange, SyncSummary } from '../models/sync.model';
import { ApiConfigService } from './api-config.service';
import { ApiHealthService } from './api-health.service';
import { AuthSessionService } from './auth-session.service';
import { ConnectivityService } from './connectivity.service';

export type SyncEngineState = 'idle' | 'offline' | 'auth-required' | 'checking' | 'syncing' | 'synced' | 'failed' | 'conflict';
interface PushResponse { results: PushOperationResult[] }
interface PullResponse { changes: RemoteChange[]; nextCursor: string; hasMore: boolean }

@Injectable({ providedIn: 'root' })
export class SyncTriggerService {
  readonly revision = signal(0);
  request(): void { this.revision.update((value) => value + 1); }
}

@Injectable({ providedIn: 'root' })
export class SyncEngineService {
  private readonly http = inject(HttpClient); private readonly repository = inject(ETHNOBOTANY_REPOSITORY);
  private readonly auth = inject(AuthSessionService); private readonly connectivity = inject(ConnectivityService);
  private readonly health = inject(ApiHealthService); private readonly config = inject(ApiConfigService);
  private readonly trigger = inject(SyncTriggerService);
  private running?: Promise<void>;
  readonly state = signal<SyncEngineState>('idle');
  readonly summary = signal<SyncSummary>({ pending: 0, syncing: 0, failed: 0, conflicts: 0 });
  readonly lastError = signal<string | null>(null);

  constructor() {
    effect(() => { this.trigger.revision(); if (this.connectivity.online() && this.auth.user()) void this.syncNow(); else if (!this.connectivity.online()) this.state.set('offline'); });
    void this.refreshSummary();
  }

  syncNow(): Promise<void> { this.running ??= this.run().finally(() => { this.running = undefined; }); return this.running; }

  async retryNow(): Promise<void> {
    const user = this.auth.user();
    if (user) await this.repository.retryFailedSyncOperations(user.id, new Date().toISOString());
    await this.syncNow();
  }

  async refreshSummary(): Promise<void> {
    const ownerId = this.auth.user()?.id ?? await this.repository.getSyncIdentity();
    if (ownerId) this.summary.set(await this.repository.getSyncSummary(ownerId));
  }

  private async run(): Promise<void> {
    const user = this.auth.user(); const token = this.auth.accessToken;
    if (!user || !token) { this.state.set('auth-required'); await this.refreshSummary(); return; }
    if (!this.connectivity.online()) { this.state.set('offline'); return; }
    this.state.set('checking'); this.lastError.set(null); await this.health.check();
    if (this.health.state() !== 'available') { this.state.set('failed'); this.lastError.set('API indisponible.'); return; }
    this.state.set('syncing');
    try {
      while (true) {
        const operations = await this.repository.listReadySyncOperations(new Date().toISOString(), 50);
        if (!operations.length) break;
        await this.repository.markSyncOperationsSyncing(operations.map((item) => item.id));
        try {
          const response = await firstValueFrom(this.http.post<PushResponse>(`${this.config.apiUrl()}/v1/sync/push`, { operations: operations.map((item) => ({ operationId: item.id, entityType: item.entityType, entityId: item.entityId, action: item.action, baseRevision: item.baseRevision, payload: syncWirePayload(item.entityType, item.payload) })) }, { headers: this.auth.authorizationHeaders }).pipe(timeout(15_000)));
          await this.repository.completeSyncOperations(response.results, user.id);
        } catch (error) {
          await this.repository.markSyncOperationsFailed(operations.map((item) => item.id), error instanceof HttpErrorResponse && error.status === 401 ? 'session_expired' : 'network_error', new Date().toISOString());
          throw error;
        }
      }
      let cursor = await this.repository.getSyncCursor(user.id); let hasMore = true;
      while (hasMore) {
        const response = await firstValueFrom(this.http.get<PullResponse>(`${this.config.apiUrl()}/v1/sync/pull`, { headers: this.auth.authorizationHeaders, params: { cursor, limit: 100 } }).pipe(timeout(15_000)));
        await this.repository.applyRemoteChanges(response.changes, user.id, response.nextCursor); cursor = response.nextCursor; hasMore = response.hasMore;
      }
      await this.refreshSummary(); this.state.set(this.summary().conflicts ? 'conflict' : 'synced');
    } catch (error) {
      if (error instanceof HttpErrorResponse && error.status === 401) { await this.auth.expire(); this.state.set('auth-required'); }
      else { this.state.set('failed'); this.lastError.set('Synchronisation interrompue. Une nouvelle tentative sera effectuée.'); }
      await this.refreshSummary();
    }
  }
}

export function syncWirePayload(entityType: 'survey' | 'observation', payload: Record<string, unknown>): Record<string, unknown> {
  if (entityType === 'survey') return payload;
  return {
    ...payload,
    uses: withoutObservationIds(payload['uses']),
    sources: withoutObservationIds(payload['sources']),
    ...(isRecord(payload['location']) ? { location: withoutObservationId(payload['location']) } : {}),
  };
}

function withoutObservationIds(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord).map(withoutObservationId) : [];
}

function withoutObservationId(value: Record<string, unknown>): Record<string, unknown> {
  const { observationId: _observationId, ...wireValue } = value;
  return wireValue;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
