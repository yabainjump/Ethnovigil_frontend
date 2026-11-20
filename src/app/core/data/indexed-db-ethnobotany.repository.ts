import { Injectable, type OnDestroy } from '@angular/core';
import { normalizeObservationAggregate, normalizeSource, observationFieldDefaults, type BotanicalObservation, type BotanicalPhoto, type EthnobotanicalUse, type InformationSource, type ObservationLocation } from '../models/observation.model';
import type { LegacySurveyDraft } from '../models/survey-draft.model';
import type { DashboardStatistics, Survey, SurveyFilters, SurveyStatus } from '../models/survey.model';
import type { EthnobotanyRepository } from './ethnobotany.repository';
import type { PushOperationResult, RemoteChange, SyncConflict, SyncOperation, SyncSummary } from '../models/sync.model';
import type { BotanicalSpecies } from '../models/science.model';

export const DATABASE_NAME = 'ethnovigil-local';
export const DATABASE_VERSION = 5;
export const STORES = {
  legacySurveys: 'survey-drafts',
  surveys: 'surveys',
  observations: 'observations',
  uses: 'ethnobotanical-uses',
  sources: 'information-sources',
  locations: 'observation-locations',
  photos: 'botanical-photos',
  photoBlobs: 'botanical-photo-blobs',
  migrationReceipts: 'migration-receipts',
  syncOutbox: 'sync-outbox',
  syncState: 'sync-state',
  syncConflicts: 'sync-conflicts',
  catalogPackages: 'catalog-packages',
  catalogSpecies: 'catalog-species',
} as const;

interface PhotoBlobRecord { id: string; content: Blob }
interface MigrationReceipt { id: string; surveyId: string; observationId: string; migratedAt: string }
interface ObservationRelationKeys { uses: Set<string>; sources: Set<string> }

@Injectable()
export class IndexedDbEthnobotanyRepository implements EthnobotanyRepository, OnDestroy {
  private databasePromise?: Promise<IDBDatabase>;

  async close(): Promise<void> {
    const promise = this.databasePromise;
    this.databasePromise = undefined;
    if (!promise) return;
    try { (await promise).close(); } catch { /* A failed open has no connection. */ }
  }

  async replaceCatalogPackage(packageId: string, version: number, species: BotanicalSpecies[]): Promise<void> {
    const database = await this.openDatabase();
    const all = await this.getAll<BotanicalSpecies & { packageIds?: string[] }>(STORES.catalogSpecies);
    const incoming = new Map(species.map((item) => [item.id, item]));
    await this.runTransaction(database, [STORES.catalogPackages, STORES.catalogSpecies], (transaction) => {
      for (const item of all) {
        const packageIds = (item.packageIds ?? []).filter((id) => id !== packageId);
        if (!incoming.has(item.id)) {
          if (packageIds.length) transaction.objectStore(STORES.catalogSpecies).put({ ...item, packageIds });
          else transaction.objectStore(STORES.catalogSpecies).delete(item.id);
        }
      }
      transaction.objectStore(STORES.catalogPackages).put({ id: packageId, version, downloadedAt: new Date().toISOString() });
      for (const item of species) {
        const previous = all.find((row) => row.id === item.id);
        transaction.objectStore(STORES.catalogSpecies).put({ ...item, packageIds: [...new Set([...(previous?.packageIds ?? []), packageId])] });
      }
    });
  }

  async listCachedCatalogSpecies(search = ''): Promise<BotanicalSpecies[]> {
    const query = search.trim().toLowerCase();
    return (await this.getAll<BotanicalSpecies>(STORES.catalogSpecies)).filter((x) => !query || `${x.scientificName} ${x.genus} ${x.family}`.toLowerCase().includes(query)).slice(0, 500);
  }

  ngOnDestroy(): void { void this.close(); }

  async listSurveys(filters: SurveyFilters = {}): Promise<Survey[]> {
    const surveys = await this.getAll<Survey>(STORES.surveys);
    const ownerId = await this.getSyncIdentity();
    const query = filters.query?.trim().toLocaleLowerCase() ?? '';
    return surveys
      .filter((survey) => (filters.status === undefined || filters.status === 'all' || survey.status === filters.status))
      .filter((survey) => !survey.deletedAt && (ownerId ? survey.syncOwnerId === ownerId : !survey.syncOwnerId))
      .filter((survey) => !query || [survey.code, survey.title, survey.investigatorName, survey.region, survey.department, survey.subdivision, survey.locality]
        .some((value) => value.toLocaleLowerCase().includes(query)))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async findSurveyById(id: string): Promise<Survey | undefined> {
    const [survey, ownerId] = await Promise.all([this.getByKey<Survey>(STORES.surveys, id), this.getSyncIdentity()]);
    if (!survey || survey.deletedAt || (ownerId ? survey.syncOwnerId !== ownerId : !!survey.syncOwnerId)) return undefined;
    return survey;
  }

  async createSurvey(survey: Survey): Promise<void> {
    const database = await this.openDatabase(); const ownerId = await this.getSyncIdentity();
    const stored = { ...survey, syncStatus: ownerId ? 'pending' as const : 'local-only' as const, syncOwnerId: ownerId };
    await this.runTransaction(database, [STORES.surveys, STORES.syncOutbox], (transaction) => {
      transaction.objectStore(STORES.surveys).add(stored); if (ownerId) this.queueOperation(transaction, 'survey', stored, ownerId, 0);
    });
  }

  async updateSurvey(survey: Survey): Promise<void> {
    const current = await this.findSurveyById(survey.id); if (!current) throw new Error('Survey not found');
    const database = await this.openDatabase(); const ownerId = await this.getSyncIdentity();
    const stored = { ...survey, syncStatus: ownerId ? 'pending' as const : survey.syncStatus, syncOwnerId: ownerId ?? survey.syncOwnerId };
    await this.runTransaction(database, [STORES.surveys, STORES.syncOutbox], (transaction) => {
      transaction.objectStore(STORES.surveys).put(stored); if (ownerId) this.queueOperation(transaction, 'survey', stored, ownerId, current.serverRevision ?? 0);
    });
  }

  async deleteSurvey(id: string, deletedAt: string): Promise<void> {
    const survey = await this.findSurveyById(id); if (!survey) throw new Error('Survey not found');
    if ((await this.listObservations(id)).length) throw new Error('Survey contains observations');
    const database = await this.openDatabase(); const ownerId = await this.getSyncIdentity();
    const stored = { ...survey, deletedAt, updatedAt: deletedAt, revision: survey.revision + 1,
      syncStatus: ownerId ? 'pending' as const : 'local-only' as const };
    await this.runTransaction(database, [STORES.surveys, STORES.syncOutbox], (transaction) => {
      transaction.objectStore(STORES.surveys).put(stored);
      if (ownerId) this.queueDeleteOperation(transaction, 'survey', id, ownerId, survey.serverRevision ?? 0, deletedAt);
    });
  }

  async setSurveyStatus(id: string, status: SurveyStatus, updatedAt: string): Promise<void> {
    const survey = await this.findSurveyById(id);
    if (!survey) throw new Error('Survey not found');
    await this.updateSurvey({ ...survey, status, updatedAt, revision: survey.revision + 1, syncStatus: 'pending' });
  }

  async listObservations(surveyId: string): Promise<BotanicalObservation[]> {
    const rows = await this.getAllByIndex<BotanicalObservation>(STORES.observations, 'surveyId', surveyId);
    const observations = await Promise.all(rows.map((row) => this.hydrateObservation(row)));
    const ownerId = await this.getSyncIdentity();
    return observations.filter((item) => !item.deletedAt && (ownerId ? item.syncOwnerId === ownerId : !item.syncOwnerId)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async findObservationById(id: string): Promise<BotanicalObservation | undefined> {
    const [row, ownerId] = await Promise.all([this.getByKey<BotanicalObservation>(STORES.observations, id), this.getSyncIdentity()]);
    if (!row || row.deletedAt || (ownerId ? row.syncOwnerId !== ownerId : !!row.syncOwnerId)) return undefined;
    return this.hydrateObservation(row);
  }

  async createObservation(observation: BotanicalObservation): Promise<void> {
    const database = await this.openDatabase();
    const survey = await this.findSurveyById(observation.surveyId);
    if (!survey) throw new Error('Parent survey not found');
    const ownerId = await this.getSyncIdentity(); const stored = { ...observation, syncStatus: ownerId ? 'pending' as const : 'local-only' as const, syncOwnerId: ownerId };
    await this.runTransaction(database, [STORES.surveys, STORES.observations, STORES.uses, STORES.sources, STORES.locations, STORES.syncOutbox], (transaction) => {
      transaction.objectStore(STORES.observations).add(this.observationRow(stored));
      this.writeObservationRelations(transaction, stored);
      transaction.objectStore(STORES.surveys).put({ ...survey, observationCount: survey.observationCount + 1, updatedAt: observation.updatedAt, revision: survey.revision + 1 });
      if (ownerId) this.queueOperation(transaction, 'observation', stored, ownerId, 0);
    });
  }

  async updateObservation(observation: BotanicalObservation): Promise<void> {
    const [current, survey, oldUses, oldSources] = await Promise.all([
      this.findObservationById(observation.id),
      this.findSurveyById(observation.surveyId),
      this.getAllByIndex<EthnobotanicalUse>(STORES.uses, 'observationId', observation.id),
      this.getAllByIndex<InformationSource>(STORES.sources, 'observationId', observation.id),
    ]);
    if (!current) throw new Error('Observation not found');
    if (!survey) throw new Error('Parent survey not found');
    const database = await this.openDatabase();
    const ownerId = await this.getSyncIdentity(); const stored = { ...observation, syncStatus: ownerId ? 'pending' as const : observation.syncStatus, syncOwnerId: ownerId ?? observation.syncOwnerId };
    await this.runTransaction(database, [STORES.surveys, STORES.observations, STORES.uses, STORES.sources, STORES.locations, STORES.syncOutbox], (transaction) => {
      transaction.objectStore(STORES.observations).put(this.observationRow(stored));
      for (const item of oldUses) transaction.objectStore(STORES.uses).delete(item.id);
      for (const item of oldSources) transaction.objectStore(STORES.sources).delete(item.id);
      transaction.objectStore(STORES.locations).delete(observation.id);
      this.writeObservationRelations(transaction, stored);
      transaction.objectStore(STORES.surveys).put({ ...survey, updatedAt: observation.updatedAt, revision: survey.revision + 1 });
      if (ownerId) this.queueOperation(transaction, 'observation', stored, ownerId, current.serverRevision ?? 0);
    });
  }

  async deleteObservation(id: string, deletedAt: string): Promise<void> {
    const observation = await this.findObservationById(id); if (!observation) throw new Error('Observation not found');
    const survey = await this.findSurveyById(observation.surveyId); if (!survey) throw new Error('Parent survey not found');
    const database = await this.openDatabase(); const ownerId = await this.getSyncIdentity();
    const stored = { ...observation, deletedAt, updatedAt: deletedAt, revision: observation.revision + 1,
      syncStatus: ownerId ? 'pending' as const : 'local-only' as const };
    await this.runTransaction(database, [STORES.surveys, STORES.observations, STORES.syncOutbox], (transaction) => {
      transaction.objectStore(STORES.observations).put(this.observationRow(stored));
      transaction.objectStore(STORES.surveys).put({ ...survey, observationCount: Math.max(0, survey.observationCount - 1), updatedAt: deletedAt, revision: survey.revision + 1 });
      if (ownerId) this.queueDeleteOperation(transaction, 'observation', id, ownerId, observation.serverRevision ?? 0, deletedAt);
    });
  }

  async addPhoto(photo: BotanicalPhoto, content?: Blob): Promise<void> {
    if (!content) throw new Error('Browser photo content is required');
    const database = await this.openDatabase();
    await this.runTransaction(database, [STORES.photos, STORES.photoBlobs], (transaction) => {
      transaction.objectStore(STORES.photos).add(photo);
      transaction.objectStore(STORES.photoBlobs).add({ id: photo.id, content } satisfies PhotoBlobRecord);
    });
  }

  async readPhoto(id: string): Promise<Blob | undefined> {
    return (await this.getByKey<PhotoBlobRecord>(STORES.photoBlobs, id))?.content;
  }

  async markPhotoForDeletion(id: string): Promise<BotanicalPhoto | undefined> {
    const photo = await this.getByKey<BotanicalPhoto>(STORES.photos, id);
    if (!photo) return undefined;
    const updated = { ...photo, deletionState: 'pending-deletion' as const };
    await this.writeSingle(STORES.photos, updated, 'put');
    return updated;
  }

  async deletePhotoMetadata(id: string): Promise<void> {
    const database = await this.openDatabase();
    await this.runTransaction(database, [STORES.photos, STORES.photoBlobs], (transaction) => {
      transaction.objectStore(STORES.photos).delete(id);
      transaction.objectStore(STORES.photoBlobs).delete(id);
    });
  }

  async listReadyPhotoTransfers(ownerId: string, now: string, limit: number): Promise<BotanicalPhoto[]> {
    const observations = (await this.getAll<BotanicalObservation>(STORES.observations))
      .filter((item) => item.syncOwnerId === ownerId && item.syncStatus === 'synced' && !item.deletedAt);
    const observationIds = new Set(observations.map((item) => item.id));
    return (await this.getAll<BotanicalPhoto>(STORES.photos)).map(normalizePhoto)
      .filter((item) => observationIds.has(item.observationId) && item.deletionState === 'active' && ['pending', 'error'].includes(item.transferStatus) && item.nextTransferAt <= now)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, limit);
  }

  async markPhotoTransferUploading(id: string, now: string): Promise<void> { await this.updatePhotoTransfer(id, { transferStatus: 'uploading', nextTransferAt: now, lastTransferError: undefined }); }
  async markPhotoTransferUploaded(id: string, now: string): Promise<void> { await this.updatePhotoTransfer(id, { transferStatus: 'uploaded', nextTransferAt: now, lastTransferError: undefined }); }
  async markPhotoTransferFailed(id: string, errorCode: string, now: string): Promise<void> {
    const photo = await this.getByKey<BotanicalPhoto>(STORES.photos, id); if (!photo) return; const normalized = normalizePhoto(photo); const attempts = normalized.transferAttempts + 1;
    await this.updatePhotoTransfer(id, { transferStatus: 'error', transferAttempts: attempts, nextTransferAt: nextAttempt(now, attempts), lastTransferError: errorCode });
  }
  async retryFailedPhotoTransfers(ownerId: string, now: string): Promise<void> {
    const observationIds = new Set((await this.getAll<BotanicalObservation>(STORES.observations)).filter((item) => item.syncOwnerId === ownerId).map((item) => item.id));
    for (const photo of (await this.getAll<BotanicalPhoto>(STORES.photos)).map(normalizePhoto).filter((item) => observationIds.has(item.observationId) && item.transferStatus === 'error')) {
      await this.updatePhotoTransfer(photo.id, { nextTransferAt: now });
    }
  }
  async listPendingPhotoDeletions(ownerId: string, limit: number): Promise<BotanicalPhoto[]> {
    const observationIds = new Set((await this.getAll<BotanicalObservation>(STORES.observations)).filter((item) => item.syncOwnerId === ownerId).map((item) => item.id));
    return (await this.getAll<BotanicalPhoto>(STORES.photos)).map(normalizePhoto)
      .filter((item) => observationIds.has(item.observationId) && item.deletionState === 'pending-deletion')
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, limit);
  }

  async getDashboardStatistics(): Promise<DashboardStatistics> {
    const [surveys, allObservations, ownerId] = await Promise.all([this.listSurveys(), this.getAll<BotanicalObservation>(STORES.observations), this.getSyncIdentity()]);
    const observations = allObservations.filter((item) => !item.deletedAt && (ownerId ? item.syncOwnerId === ownerId : !item.syncOwnerId));
    const identifiedPlants = new Set(observations
      .filter((item) => item.identificationStatus === 'confirmed' && item.presumedScientificName.trim())
      .map((item) => item.presumedScientificName.trim().toLocaleLowerCase()));
    return {
      surveyCount: surveys.length,
      completedSurveyCount: surveys.filter((item) => item.status === 'completed').length,
      draftSurveyCount: surveys.filter((item) => item.status === 'draft').length,
      observationCount: observations.length,
      distinctPlantCount: identifiedPlants.size,
      adverseEventCount: observations.reduce((total, item) => total + (Array.isArray(item.adverseEvents) ? item.adverseEvents.length : 0), 0),
    };
  }

  async setSyncIdentity(userId: string | null): Promise<void> {
    if (userId) await this.writeSingle(STORES.syncState, { key: 'active-user', value: userId }, 'put');
    else { const database = await this.openDatabase(); await this.runTransaction(database, [STORES.syncState], (transaction) => transaction.objectStore(STORES.syncState).delete('active-user')); }
  }

  async getSyncIdentity(): Promise<string | undefined> {
    return (await this.getByKey<{ key: string; value: string }>(STORES.syncState, 'active-user'))?.value;
  }

  async listReadySyncOperations(now: string, limit: number): Promise<SyncOperation[]> {
    const ownerId = await this.getSyncIdentity(); if (!ownerId) return [];
    return (await this.getAll<SyncOperation>(STORES.syncOutbox)).filter((item) => item.ownerId === ownerId && ['pending', 'failed'].includes(item.state) && item.nextAttemptAt <= now)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(0, limit);
  }

  async retryFailedSyncOperations(ownerId: string, now: string): Promise<void> {
    const operations = (await this.getAll<SyncOperation>(STORES.syncOutbox)).filter((item) => item.ownerId === ownerId && item.state === 'failed');
    for (const item of operations) await this.writeSingle(STORES.syncOutbox, { ...item, nextAttemptAt: now, updatedAt: now }, 'put');
  }

  async markSyncOperationsSyncing(ids: string[]): Promise<void> {
    const database = await this.openDatabase(); const operations = await Promise.all(ids.map((id) => this.getByKey<SyncOperation>(STORES.syncOutbox, id)));
    await this.runTransaction(database, [STORES.syncOutbox], (transaction) => { for (const item of operations) if (item && ['pending', 'failed'].includes(item.state)) transaction.objectStore(STORES.syncOutbox).put({ ...item, state: 'syncing', updatedAt: new Date().toISOString() }); });
  }

  async markSyncOperationsFailed(ids: string[], errorCode: string, now: string): Promise<void> {
    const database = await this.openDatabase(); const operations = await Promise.all(ids.map((id) => this.getByKey<SyncOperation>(STORES.syncOutbox, id)));
    await this.runTransaction(database, [STORES.syncOutbox], (transaction) => { for (const item of operations) if (item) { const attempts = item.attempts + 1; transaction.objectStore(STORES.syncOutbox).put({ ...item, state: 'failed', attempts, nextAttemptAt: nextAttempt(now, attempts), lastErrorCode: errorCode, updatedAt: now }); } });
  }

  async completeSyncOperations(results: PushOperationResult[], ownerId: string): Promise<void> {
    const database = await this.openDatabase();
    for (const result of results) {
      const operation = await this.getByKey<SyncOperation>(STORES.syncOutbox, result.operationId); if (!operation || operation.ownerId !== ownerId) continue;
      const now = new Date().toISOString();
      if (result.status === 'accepted' && result.serverRevision !== undefined) {
        await this.runTransaction(database, [STORES.syncOutbox, result.entityType === 'survey' ? STORES.surveys : STORES.observations], (transaction) => {
          transaction.objectStore(STORES.syncOutbox).put({ ...operation, state: 'synced', lastErrorCode: undefined, updatedAt: now });
          const store = transaction.objectStore(result.entityType === 'survey' ? STORES.surveys : STORES.observations);
          const request = store.get(result.entityId); request.onsuccess = () => { if (request.result) store.put({ ...request.result, serverRevision: result.serverRevision, syncStatus: 'synced' }); };
        });
        const later = (await this.getAll<SyncOperation>(STORES.syncOutbox)).filter((item) => item.entityKey === operation.entityKey && ['pending', 'failed'].includes(item.state));
        for (const item of later) await this.writeSingle(STORES.syncOutbox, { ...item, baseRevision: result.serverRevision }, 'put');
      } else if (result.status === 'conflict') {
        const conflict: SyncConflict = { id: crypto.randomUUID(), ownerId, operationId: operation.id, entityType: operation.entityType, entityId: operation.entityId, localSnapshot: operation.payload as Record<string, unknown>, serverSnapshot: result.serverSnapshot ?? {}, createdAt: now };
        await this.runTransaction(database, [STORES.syncOutbox, STORES.syncConflicts, result.entityType === 'survey' ? STORES.surveys : STORES.observations], (transaction) => {
          transaction.objectStore(STORES.syncOutbox).put({ ...operation, state: 'conflict', lastErrorCode: result.code ?? 'revision_conflict', updatedAt: now });
          transaction.objectStore(STORES.syncConflicts).put(conflict); const store = transaction.objectStore(result.entityType === 'survey' ? STORES.surveys : STORES.observations);
          const request = store.get(result.entityId); request.onsuccess = () => { if (request.result) store.put({ ...request.result, syncStatus: 'conflict' }); };
        });
      } else {
        const attempts = operation.attempts + 1; await this.writeSingle(STORES.syncOutbox, { ...operation, state: 'failed', attempts, nextAttemptAt: nextAttempt(now, attempts), lastErrorCode: result.code ?? 'rejected', updatedAt: now }, 'put');
      }
    }
  }

  async getSyncCursor(ownerId: string): Promise<string> { return (await this.getByKey<{ key: string; value: string }>(STORES.syncState, `cursor:${ownerId}`))?.value ?? '0'; }

  async applyRemoteChanges(changes: RemoteChange[], ownerId: string, nextCursorValue: string): Promise<void> {
    const database = await this.openDatabase(); const outbox = await this.getAll<SyncOperation>(STORES.syncOutbox);
    const relationKeys = new Map<string, ObservationRelationKeys>();
    for (const entityId of new Set(changes.filter((item) => item.entityType === 'observation').map((item) => item.entityId))) {
      const [uses, sources] = await Promise.all([
        this.getAllByIndex<EthnobotanicalUse>(STORES.uses, 'observationId', entityId),
        this.getAllByIndex<InformationSource>(STORES.sources, 'observationId', entityId),
      ]);
      relationKeys.set(entityId, { uses: new Set(uses.map((item) => item.id)), sources: new Set(sources.map((item) => item.id)) });
    }
    await this.runTransaction(database, [STORES.surveys, STORES.observations, STORES.uses, STORES.sources, STORES.locations, STORES.syncOutbox, STORES.syncConflicts, STORES.syncState], (transaction) => {
      for (const change of changes) this.applyRemoteChange(transaction, change, ownerId, outbox, relationKeys);
      transaction.objectStore(STORES.syncState).put({ key: `cursor:${ownerId}`, value: nextCursorValue });
    });
  }

  async getSyncSummary(ownerId: string): Promise<SyncSummary> {
    const operations = (await this.getAll<SyncOperation>(STORES.syncOutbox)).filter((item) => item.ownerId === ownerId && item.state !== 'synced');
    const observationIds = new Set((await this.getAll<BotanicalObservation>(STORES.observations)).filter((item) => item.syncOwnerId === ownerId).map((item) => item.id));
    const photos = (await this.getAll<BotanicalPhoto>(STORES.photos)).map(normalizePhoto).filter((item) => observationIds.has(item.observationId) && item.deletionState === 'active');
    return { pending: operations.filter((item) => item.state === 'pending').length, syncing: operations.filter((item) => item.state === 'syncing').length,
      failed: operations.filter((item) => item.state === 'failed').length, conflicts: operations.filter((item) => item.state === 'conflict').length,
      photosPending: photos.filter((item) => item.transferStatus === 'pending').length, photosUploading: photos.filter((item) => item.transferStatus === 'uploading').length,
      photosUploaded: photos.filter((item) => item.transferStatus === 'uploaded').length, photosFailed: photos.filter((item) => item.transferStatus === 'error').length };
  }

  private async hydrateObservation(row: BotanicalObservation): Promise<BotanicalObservation> {
    const [uses, sources, location, photos] = await Promise.all([
      this.getAllByIndex<EthnobotanicalUse>(STORES.uses, 'observationId', row.id),
      this.getAllByIndex<InformationSource>(STORES.sources, 'observationId', row.id),
      this.getByKey<ObservationLocation>(STORES.locations, row.id),
      this.getAllByIndex<BotanicalPhoto>(STORES.photos, 'observationId', row.id),
    ]);
    return normalizeObservationAggregate({ ...row, uses, sources, location, photos: photos.map(normalizePhoto).filter((photo) => photo.deletionState === 'active') });
  }

  private async updatePhotoTransfer(id: string, changes: Partial<BotanicalPhoto>): Promise<void> {
    const photo = await this.getByKey<BotanicalPhoto>(STORES.photos, id); if (photo) await this.writeSingle(STORES.photos, { ...normalizePhoto(photo), ...changes }, 'put');
  }

  private observationRow(observation: BotanicalObservation): BotanicalObservation {
    return { ...observation, uses: [], sources: [], location: undefined, photos: [] };
  }

  private writeObservationRelations(transaction: IDBTransaction, observation: BotanicalObservation): void {
    for (const item of observation.uses) transaction.objectStore(STORES.uses).put(item);
    for (const item of observation.sources) transaction.objectStore(STORES.sources).put(item);
    if (observation.location) transaction.objectStore(STORES.locations).put(observation.location);
  }

  private queueOperation(transaction: IDBTransaction, entityType: 'survey' | 'observation', entity: Survey | BotanicalObservation, ownerId: string, baseRevision: number): void {
    const store = transaction.objectStore(STORES.syncOutbox); const entityKey = `${ownerId}:${entityType}:${entity.id}`; const now = new Date().toISOString();
    const cursor = store.index('entityKey').openCursor(IDBKeyRange.only(entityKey));
    cursor.onsuccess = () => {
      const current = cursor.result;
      if (current) { const item = current.value as SyncOperation; if (['pending', 'failed'].includes(item.state)) { current.update({ ...item, action: 'upsert', payload: syncPayload(entityType, entity), state: 'pending', nextAttemptAt: now, lastErrorCode: undefined, updatedAt: now }); return; } current.continue(); return; }
      store.add({ id: crypto.randomUUID(), ownerId, entityType, entityId: entity.id, entityKey, action: 'upsert', baseRevision,
        payload: syncPayload(entityType, entity), state: 'pending', attempts: 0, nextAttemptAt: now, createdAt: now, updatedAt: now } satisfies SyncOperation);
    };
  }

  private queueDeleteOperation(transaction: IDBTransaction, entityType: 'survey' | 'observation', entityId: string, ownerId: string, baseRevision: number, now: string): void {
    const store = transaction.objectStore(STORES.syncOutbox); const entityKey = `${ownerId}:${entityType}:${entityId}`;
    const cursor = store.index('entityKey').openCursor(IDBKeyRange.only(entityKey));
    cursor.onsuccess = () => {
      const current = cursor.result;
      if (current) { const item = current.value as SyncOperation; if (['pending', 'failed'].includes(item.state)) { current.update({ ...item, action: 'delete', payload: {}, state: 'pending', nextAttemptAt: now, lastErrorCode: undefined, updatedAt: now }); return; } current.continue(); return; }
      store.add({ id: crypto.randomUUID(), ownerId, entityType, entityId, entityKey, action: 'delete', baseRevision, payload: {}, state: 'pending', attempts: 0, nextAttemptAt: now, createdAt: now, updatedAt: now } satisfies SyncOperation);
    };
  }

  private applyRemoteChange(transaction: IDBTransaction, change: RemoteChange, ownerId: string, outbox: SyncOperation[], relationKeys: Map<string, ObservationRelationKeys>): void {
    const pending = outbox.find((item) => item.entityKey === `${ownerId}:${change.entityType}:${change.entityId}` && ['pending', 'failed', 'syncing'].includes(item.state));
    const businessStore = transaction.objectStore(change.entityType === 'survey' ? STORES.surveys : STORES.observations);
    if (pending) {
      transaction.objectStore(STORES.syncOutbox).put({ ...pending, state: 'conflict', lastErrorCode: 'remote_change_conflict' });
      transaction.objectStore(STORES.syncConflicts).put({ id: crypto.randomUUID(), ownerId, operationId: pending.id, entityType: change.entityType, entityId: change.entityId, localSnapshot: pending.payload, serverSnapshot: change.snapshot ?? {}, createdAt: change.changedAt } satisfies SyncConflict);
      const read = businessStore.get(change.entityId); read.onsuccess = () => { if (read.result) businessStore.put({ ...read.result, syncStatus: 'conflict' }); }; return;
    }
    if (change.action === 'delete') { const read = businessStore.get(change.entityId); read.onsuccess = () => { if (read.result) businessStore.put({ ...read.result, deletedAt: change.changedAt, serverRevision: change.revision, syncStatus: 'synced', syncOwnerId: ownerId }); }; return; }
    if (!change.snapshot) return;
    if (change.entityType === 'survey') { const read = businessStore.get(change.entityId); read.onsuccess = () => businessStore.put({ ...change.snapshot, observationCount: read.result?.observationCount ?? 0, revision: change.revision, serverRevision: change.revision, syncStatus: 'synced', syncOwnerId: ownerId }); return; }
    const previous = relationKeys.get(change.entityId) ?? { uses: new Set<string>(), sources: new Set<string>() };
    for (const id of previous.uses) transaction.objectStore(STORES.uses).delete(id);
    for (const id of previous.sources) transaction.objectStore(STORES.sources).delete(id);
    transaction.objectStore(STORES.locations).delete(change.entityId);
    const observation = normalizeRemoteObservation(change.snapshot, change.entityId, change.revision, ownerId);
    businessStore.put(this.observationRow(observation));
    this.writeObservationRelations(transaction, observation);
    relationKeys.set(change.entityId, { uses: new Set(observation.uses.map((item) => item.id)), sources: new Set(observation.sources.map((item) => item.id)) });
  }

  private async getAll<T>(storeName: string): Promise<T[]> {
    const database = await this.openDatabase();
    const request = database.transaction(storeName, 'readonly').objectStore(storeName).getAll();
    return this.requestResult<T[]>(request, `Unable to list ${storeName}`);
  }

  private async getAllByIndex<T>(storeName: string, indexName: string, value: IDBValidKey): Promise<T[]> {
    const database = await this.openDatabase();
    const request = database.transaction(storeName, 'readonly').objectStore(storeName).index(indexName).getAll(value);
    return this.requestResult<T[]>(request, `Unable to query ${storeName}`);
  }

  private async getByKey<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
    const database = await this.openDatabase();
    const request = database.transaction(storeName, 'readonly').objectStore(storeName).get(key);
    return this.requestResult<T | undefined>(request, `Unable to read ${storeName}`);
  }

  private async writeSingle(storeName: string, value: unknown, operation: 'add' | 'put'): Promise<void> {
    const database = await this.openDatabase();
    await this.runTransaction(database, [storeName], (transaction) => { transaction.objectStore(storeName)[operation](value); });
  }

  private requestResult<T>(request: IDBRequest<T>, message: string): Promise<T> {
    return new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error ?? new Error(message));
    });
  }

  private runTransaction(database: IDBDatabase, stores: string[], work: (transaction: IDBTransaction) => void): Promise<void> {
    return new Promise((resolve, reject) => {
      const transaction = database.transaction(stores, 'readwrite');
      work(transaction);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Local transaction failed'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Local transaction was aborted'));
    });
  }

  private openDatabase(): Promise<IDBDatabase> {
    if (!this.databasePromise) {
      const opening = new Promise<IDBDatabase>((resolve, reject) => {
        if (!globalThis.indexedDB) { reject(new Error('IndexedDB is not available on this platform')); return; }
        const request = globalThis.indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
        request.onupgradeneeded = (event) => this.upgradeDatabase(request.result, request.transaction, event.oldVersion);
        request.onsuccess = () => {
          request.result.onversionchange = () => { request.result.close(); this.databasePromise = undefined; };
          resolve(request.result);
        };
        request.onerror = () => reject(request.error ?? new Error('Unable to open the local database'));
        request.onblocked = () => reject(new Error('The local database upgrade is blocked by another open tab'));
      });
      this.databasePromise = opening.catch((error: unknown) => { this.databasePromise = undefined; throw error; });
    }
    return this.databasePromise;
  }

  private upgradeDatabase(database: IDBDatabase, transaction: IDBTransaction | null, oldVersion: number): void {
    if (!database.objectStoreNames.contains(STORES.legacySurveys)) {
      const legacyStore = database.createObjectStore(STORES.legacySurveys, { keyPath: 'id' });
      legacyStore.createIndex('updatedAt', 'updatedAt');
    }
    if (oldVersion < 2) {
      this.createVersionTwoStores(database);
      if (transaction) this.migrateLegacySurveys(transaction);
    }
    if (oldVersion < 3) this.createVersionThreeStores(database);
    if (oldVersion < 5) this.createVersionFiveStores(database);
  }

  private createVersionTwoStores(database: IDBDatabase): void {
    const surveys = database.createObjectStore(STORES.surveys, { keyPath: 'id' });
    surveys.createIndex('code', 'code', { unique: true });
    surveys.createIndex('status', 'status');
    surveys.createIndex('updatedAt', 'updatedAt');
    const observations = database.createObjectStore(STORES.observations, { keyPath: 'id' });
    observations.createIndex('surveyId', 'surveyId');
    observations.createIndex('localName', 'localName');
    const uses = database.createObjectStore(STORES.uses, { keyPath: 'id' });
    uses.createIndex('observationId', 'observationId');
    const sources = database.createObjectStore(STORES.sources, { keyPath: 'id' });
    sources.createIndex('observationId', 'observationId');
    database.createObjectStore(STORES.locations, { keyPath: 'observationId' });
    const photos = database.createObjectStore(STORES.photos, { keyPath: 'id' });
    photos.createIndex('observationId', 'observationId');
    database.createObjectStore(STORES.photoBlobs, { keyPath: 'id' });
    database.createObjectStore(STORES.migrationReceipts, { keyPath: 'id' });
  }

  private createVersionThreeStores(database: IDBDatabase): void {
    const outbox = database.createObjectStore(STORES.syncOutbox, { keyPath: 'id' });
    outbox.createIndex('entityKey', 'entityKey'); outbox.createIndex('ownerId', 'ownerId'); outbox.createIndex('state', 'state');
    database.createObjectStore(STORES.syncState, { keyPath: 'key' });
    database.createObjectStore(STORES.syncConflicts, { keyPath: 'id' });
  }

  private createVersionFiveStores(database: IDBDatabase): void {
    if (!database.objectStoreNames.contains(STORES.catalogPackages)) database.createObjectStore(STORES.catalogPackages, { keyPath: 'id' });
    if (!database.objectStoreNames.contains(STORES.catalogSpecies)) {
      const species = database.createObjectStore(STORES.catalogSpecies, { keyPath: 'id' });
      species.createIndex('packageId', 'packageId');
    }
  }

  private migrateLegacySurveys(transaction: IDBTransaction): void {
    const cursorRequest = transaction.objectStore(STORES.legacySurveys).openCursor();
    cursorRequest.onsuccess = () => {
      const cursor = cursorRequest.result;
      if (!cursor) return;
      const legacy = cursor.value as LegacySurveyDraft;
      const surveyId = crypto.randomUUID();
      const observationId = crypto.randomUUID();
      const sourceId = crypto.randomUUID();
      const timestamp = validIsoDate(legacy.createdAt);
      const updatedAt = validIsoDate(legacy.updatedAt, timestamp);
      const localName = cleanText(legacy.localPlantName) || 'Nom local non renseigné';
      const survey: Survey = {
        id: surveyId, code: legacy.id, title: `Enquête importée — ${localName}`, investigatorName: '',
        createdAt: timestamp, updatedAt, region: '', department: '', subdivision: '', locality: cleanText(legacy.locality),
        objective: '', generalNotes: '', status: 'draft', observationCount: 1, revision: 1, syncStatus: 'local-only', legacyId: legacy.id,
      };
      const observation: BotanicalObservation = {
        id: observationId, surveyId, createdAt: timestamp, updatedAt, localName, localNameLanguage: '', presumedScientificName: '',
        botanicalFamily: '', otherLocalNames: [], identificationCertainty: 'unknown', identificationStatus: 'unknown', identificationNotes: '',
        lifeForm: 'unknown', generalDescription: '', leavesDescription: '', flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '',
        rootsDescription: '', observedHabitat: '', plantCondition: '', additionalNotes: cleanText(legacy.notes), revision: 1,
        syncStatus: 'local-only', uses: [], sources: [], photos: [], plantOrigins: [], adverseEvents: [], legacyId: legacy.id,
        ...observationFieldDefaults(),
      };
      const source: InformationSource = normalizeSource({
        id: sourceId, observationId, type: 'other', respondentAlias: '', collectedAt: timestamp,
        consent: 'not-documented', provenanceNotes: 'Import automatique depuis le format local des jalons 1/1.5.',
      });
      transaction.objectStore(STORES.surveys).add(survey);
      transaction.objectStore(STORES.observations).add(observation);
      transaction.objectStore(STORES.sources).add(source);
      transaction.objectStore(STORES.migrationReceipts).add({ id: legacy.id, surveyId, observationId, migratedAt: new Date().toISOString() } satisfies MigrationReceipt);
      cursor.continue();
    };
  }
}

function cleanText(value: unknown): string { return typeof value === 'string' ? value.trim() : ''; }
function validIsoDate(value: unknown, fallback = new Date().toISOString()): string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : fallback;
}

function syncPayload(entityType: 'survey' | 'observation', entity: Survey | BotanicalObservation): SyncOperation['payload'] {
  if (entityType === 'survey') { const { observationCount: _count, syncStatus: _status, serverRevision: _server, syncOwnerId: _owner, deletedAt: _deleted, ...payload } = entity as Survey; return payload; }
  const { photos: _photos, syncStatus: _status, serverRevision: _server, syncOwnerId: _owner, deletedAt: _deleted, ...payload } = entity as BotanicalObservation; return payload;
}
function nextAttempt(now: string, attempts: number): string { const base = Math.min(300_000, 1000 * (2 ** Math.min(attempts, 8))); const jitter = Math.floor(Math.random() * Math.max(1, Math.floor(base * 0.25))); return new Date(Date.parse(now) + base + jitter).toISOString(); }
function normalizePhoto(photo: BotanicalPhoto): BotanicalPhoto {
  return { ...photo, transferStatus: photo.transferStatus ?? 'pending', transferAttempts: photo.transferAttempts ?? 0,
    nextTransferAt: photo.nextTransferAt ?? photo.createdAt, lastTransferError: photo.lastTransferError };
}
function normalizeRemoteObservation(snapshot: Record<string, unknown>, id: string, revision: number, ownerId: string): BotanicalObservation {
  const raw = snapshot as unknown as BotanicalObservation;
  return normalizeObservationAggregate({ ...raw, id, revision, serverRevision: revision, syncStatus: 'synced', syncOwnerId: ownerId, photos: [],
    uses: (raw.uses ?? []).map((item) => ({ ...item, observationId: id })),
    sources: (raw.sources ?? []).map((item) => ({ ...item, observationId: id })),
    location: raw.location ? { ...raw.location, observationId: id } : undefined });
}
