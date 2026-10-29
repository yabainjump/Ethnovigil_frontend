import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { throwError } from 'rxjs';
import { vi } from 'vitest';
import { ETHNOBOTANY_REPOSITORY, type EthnobotanyRepository } from '../data/ethnobotany.repository';
import type { SyncOperation } from '../models/sync.model';
import { ApiConfigService } from './api-config.service';
import { ApiHealthService } from './api-health.service';
import { AuthSessionService, type SessionUser } from './auth-session.service';
import { ConnectivityService } from './connectivity.service';
import { SyncEngineService, SyncTriggerService, syncWirePayload } from './sync-engine.service';

describe('SyncEngineService', () => {
  afterEach(() => TestBed.resetTestingModule());

  it.each([
    { status: 0, expectedState: 'failed', code: 'network_error', expires: false },
    { status: 401, expectedState: 'auth-required', code: 'session_expired', expires: true },
  ] as const)('keeps the operation retryable after HTTP $status', async ({ status, expectedState, code, expires }) => {
    const user: SessionUser = { id: 'user-1', email: 'collector@example.test', displayName: 'Collector', role: 'collector' };
    const userState = signal<SessionUser | null>(null); const healthState = signal<'available' | 'checking' | 'unavailable'>('available');
    const operation = makeOperation();
    const repository = {
      getSyncIdentity: vi.fn().mockResolvedValue('user-1'), getSyncSummary: vi.fn().mockResolvedValue({ pending: 0, syncing: 0, failed: 1, conflicts: 0 }),
      listReadySyncOperations: vi.fn().mockResolvedValueOnce([operation]).mockResolvedValue([]), markSyncOperationsSyncing: vi.fn().mockResolvedValue(undefined),
      markSyncOperationsFailed: vi.fn().mockResolvedValue(undefined),
    } as unknown as EthnobotanyRepository;
    const auth = { user: userState, accessToken: 'token', authorizationHeaders: new HttpHeaders({ Authorization: 'Bearer token' }), expire: vi.fn().mockImplementation(async () => userState.set(null)) };
    const http = { post: vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status }))), get: vi.fn() };
    TestBed.configureTestingModule({ providers: [SyncEngineService,
      { provide: HttpClient, useValue: http }, { provide: ETHNOBOTANY_REPOSITORY, useValue: repository },
      { provide: AuthSessionService, useValue: auth }, { provide: ConnectivityService, useValue: { online: signal(true) } },
      { provide: ApiHealthService, useValue: { state: healthState, check: vi.fn().mockResolvedValue(undefined) } },
      { provide: ApiConfigService, useValue: { apiUrl: signal('https://api.example.test/api') } }, SyncTriggerService,
    ] });
    const service = TestBed.inject(SyncEngineService); userState.set(user);
    await service.syncNow();
    expect(repository.markSyncOperationsFailed).toHaveBeenCalledWith([operation.id], code, expect.any(String));
    expect(service.state()).toBe(expectedState);
    expect(auth.expire).toHaveBeenCalledTimes(expires ? 1 : 0);
  });

  it('removes local relation keys from the Android observation payload', () => {
    const observationId = crypto.randomUUID();
    const payload = syncWirePayload('observation', {
      id: observationId,
      uses: [{ id: crypto.randomUUID(), observationId, category: 'medicinal' }],
      sources: [{ id: crypto.randomUUID(), observationId, type: 'direct-observation' }],
      location: { observationId, latitude: 3.8, longitude: 11.5 },
    });
    expect(payload['uses']).toEqual([expect.not.objectContaining({ observationId })]);
    expect(payload['sources']).toEqual([expect.not.objectContaining({ observationId })]);
    expect(payload['location']).toEqual(expect.not.objectContaining({ observationId }));
  });
});

function makeOperation(): SyncOperation {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), ownerId: 'user-1', entityType: 'survey', entityId: crypto.randomUUID(), entityKey: 'user-1:survey:test', action: 'upsert', baseRevision: 0, payload: {}, state: 'pending', attempts: 0, nextAttemptAt: now, createdAt: now, updatedAt: now };
}
