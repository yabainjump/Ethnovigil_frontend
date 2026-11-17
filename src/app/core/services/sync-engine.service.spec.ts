import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { vi } from 'vitest';
import { ETHNOBOTANY_REPOSITORY, type EthnobotanyRepository } from '../data/ethnobotany.repository';
import type { SyncOperation } from '../models/sync.model';
import type { BotanicalPhoto } from '../models/observation.model';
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
    const user: SessionUser = { id: 'user-1', email: 'collector@example.test', phoneE164: null, displayName: 'Collector', role: 'collector' };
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
      adverseEvents: [{ id: crypto.randomUUID(), observationId, reportedTerm: 'vertiges', concomitantProducts: [] }],
    });
    expect(payload['adverseEvents']).toEqual([expect.objectContaining({ reportedTerm: 'vertiges' })]);
    expect(payload['adverseEvents']).toEqual([expect.not.objectContaining({ observationId })]);
    expect(payload['uses']).toEqual([expect.not.objectContaining({ observationId })]);
    expect(payload['sources']).toEqual([expect.not.objectContaining({ observationId })]);
    expect(payload['location']).toEqual(expect.not.objectContaining({ observationId }));
  });

  it('registers and uploads a pending photo before marking it transferred', async () => {
    const user: SessionUser = { id: 'user-1', email: 'collector@example.test', phoneE164: null, displayName: 'Collector', role: 'collector' };
    const userState = signal<SessionUser | null>(null); const healthState = signal<'available' | 'checking' | 'unavailable'>('available');
    const photo = makePhoto(); const content = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    const repository = {
      getSyncIdentity: vi.fn().mockResolvedValue('user-1'), getSyncSummary: vi.fn().mockResolvedValue({ pending: 0, syncing: 0, failed: 0, conflicts: 0, photosPending: 0, photosUploading: 0, photosUploaded: 1, photosFailed: 0 }),
      listReadySyncOperations: vi.fn().mockResolvedValue([]), getSyncCursor: vi.fn().mockResolvedValue('0'), applyRemoteChanges: vi.fn().mockResolvedValue(undefined),
      listReadyPhotoTransfers: vi.fn().mockResolvedValueOnce([photo]).mockResolvedValue([]), markPhotoTransferUploading: vi.fn().mockResolvedValue(undefined),
      readPhoto: vi.fn().mockResolvedValue(content), markPhotoTransferUploaded: vi.fn().mockResolvedValue(undefined), markPhotoTransferFailed: vi.fn().mockResolvedValue(undefined),
      listPendingPhotoDeletions: vi.fn().mockResolvedValue([]),
    } as unknown as EthnobotanyRepository;
    const auth = { user: userState, accessToken: 'token', authorizationHeaders: new HttpHeaders({ Authorization: 'Bearer token' }), expire: vi.fn() };
    const http = { post: vi.fn().mockReturnValue(of({})), put: vi.fn().mockReturnValue(of({})), delete: vi.fn(),
      get: vi.fn().mockReturnValue(of({ changes: [], nextCursor: '0', hasMore: false })) };
    TestBed.configureTestingModule({ providers: [SyncEngineService,
      { provide: HttpClient, useValue: http }, { provide: ETHNOBOTANY_REPOSITORY, useValue: repository },
      { provide: AuthSessionService, useValue: auth }, { provide: ConnectivityService, useValue: { online: signal(true) } },
      { provide: ApiHealthService, useValue: { state: healthState, check: vi.fn().mockResolvedValue(undefined) } },
      { provide: ApiConfigService, useValue: { apiUrl: signal('https://api.example.test/api') } }, SyncTriggerService,
    ] });
    const service = TestBed.inject(SyncEngineService); userState.set(user); await service.syncNow();
    expect(http.post).toHaveBeenCalledWith(expect.stringContaining(`/observations/${photo.observationId}/photos`), expect.objectContaining({ id: photo.id }), expect.any(Object));
    expect(http.put).toHaveBeenCalledWith(expect.stringContaining(`/${photo.id}/content`), content, expect.any(Object));
    expect(repository.markPhotoTransferUploaded).toHaveBeenCalledWith(photo.id, expect.any(String));
    expect(service.state()).toBe('synced');
  });

  it('keeps the session and the photo retryable when its upload is interrupted', async () => {
    const user: SessionUser = { id: 'user-1', email: 'collector@example.test', phoneE164: null, displayName: 'Collector', role: 'collector' };
    const userState = signal<SessionUser | null>(null); const healthState = signal<'available' | 'checking' | 'unavailable'>('available');
    const photo = makePhoto(); const content = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: 'image/jpeg' });
    const repository = {
      getSyncIdentity: vi.fn().mockResolvedValue('user-1'), getSyncSummary: vi.fn().mockResolvedValue({ pending: 0, syncing: 0, failed: 0, conflicts: 0, photosPending: 0, photosUploading: 0, photosUploaded: 0, photosFailed: 1 }),
      listReadySyncOperations: vi.fn().mockResolvedValue([]), getSyncCursor: vi.fn().mockResolvedValue('0'), applyRemoteChanges: vi.fn().mockResolvedValue(undefined),
      listReadyPhotoTransfers: vi.fn().mockResolvedValueOnce([photo]).mockResolvedValue([]), markPhotoTransferUploading: vi.fn().mockResolvedValue(undefined),
      readPhoto: vi.fn().mockResolvedValue(content), markPhotoTransferUploaded: vi.fn(), markPhotoTransferFailed: vi.fn().mockResolvedValue(undefined),
      listPendingPhotoDeletions: vi.fn().mockResolvedValue([]),
    } as unknown as EthnobotanyRepository;
    const auth = { user: userState, accessToken: 'token', authorizationHeaders: new HttpHeaders({ Authorization: 'Bearer token' }), expire: vi.fn() };
    const http = { post: vi.fn().mockReturnValue(of({})), put: vi.fn().mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 }))), delete: vi.fn(),
      get: vi.fn().mockReturnValue(of({ changes: [], nextCursor: '0', hasMore: false })) };
    TestBed.configureTestingModule({ providers: [SyncEngineService,
      { provide: HttpClient, useValue: http }, { provide: ETHNOBOTANY_REPOSITORY, useValue: repository },
      { provide: AuthSessionService, useValue: auth }, { provide: ConnectivityService, useValue: { online: signal(true) } },
      { provide: ApiHealthService, useValue: { state: healthState, check: vi.fn().mockResolvedValue(undefined) } },
      { provide: ApiConfigService, useValue: { apiUrl: signal('https://api.example.test/api') } }, SyncTriggerService,
    ] });
    const service = TestBed.inject(SyncEngineService); userState.set(user); await service.syncNow();
    expect(repository.markPhotoTransferFailed).toHaveBeenCalledWith(photo.id, 'http_0', expect.any(String));
    expect(repository.markPhotoTransferUploaded).not.toHaveBeenCalled();
    expect(auth.expire).not.toHaveBeenCalled();
    expect(userState()).toEqual(user);
    expect(service.state()).toBe('failed');
  });
});

function makeOperation(): SyncOperation {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), ownerId: 'user-1', entityType: 'survey', entityId: crypto.randomUUID(), entityKey: 'user-1:survey:test', action: 'upsert', baseRevision: 0, payload: {}, state: 'pending', attempts: 0, nextAttemptAt: now, createdAt: now, updatedAt: now };
}

function makePhoto(): BotanicalPhoto {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), observationId: crypto.randomUUID(), type: 'leaf', localPath: 'indexeddb://photo/test', mimeType: 'image/jpeg',
    size: 3, sha256: 'a'.repeat(64), createdAt: now, caption: '', deletionState: 'active', transferStatus: 'pending', transferAttempts: 0, nextTransferAt: now };
}
