import { Injectable, type OnDestroy } from '@angular/core';
import { CapacitorSQLite, SQLiteConnection, type SQLiteDBConnection } from '@capacitor-community/sqlite';
import { normalizeAdverseEvent, normalizeObservationAggregate, normalizeSource, normalizeUse, observationFieldDefaults, pickDetails, EVENT_FICHE_KEYS, OBSERVATION_FICHE_KEYS, SOURCE_FICHE_KEYS, USE_FICHE_KEYS, type AdverseEvent, type BotanicalObservation, type BotanicalPhoto, type EthnobotanicalUse, type InformationSource, type ObservationLocation } from '../models/observation.model';
import type { LegacySurveyDraft } from '../models/survey-draft.model';
import type { DashboardStatistics, Survey, SurveyFilters, SurveyStatus } from '../models/survey.model';
import type { PushOperationResult, RemoteChange, SyncConflict, SyncOperation, SyncSummary } from '../models/sync.model';
import type { BotanicalSpecies } from '../models/science.model';
import type { EthnobotanyRepository } from './ethnobotany.repository';
import { DATABASE_NAME, STORES } from './indexed-db-ethnobotany.repository';
import { SQLITE_DATABASE_NAME, SQLITE_MIGRATIONS, SQLITE_SCHEMA_VERSION } from './sqlite-migrations';

type Row = Record<string, unknown>;

@Injectable()
export class SqliteEthnobotanyRepository implements EthnobotanyRepository, OnDestroy {
  private readonly sqlite = new SQLiteConnection(CapacitorSQLite);
  private databasePromise?: Promise<SQLiteDBConnection>;

  ngOnDestroy(): void { void this.close(); }

  async close(): Promise<void> {
    if (!this.databasePromise) return;
    const database = await this.databasePromise;
    await database.close();
    await this.sqlite.closeConnection(SQLITE_DATABASE_NAME, false);
    this.databasePromise = undefined;
  }

  async listSurveys(filters: SurveyFilters = {}): Promise<Survey[]> {
    const database = await this.database();
    const clauses: string[] = ['deleted_at IS NULL'];
    const values: unknown[] = [];
    const ownerId = await this.getSyncIdentity();
    if (ownerId) { clauses.push('sync_owner_id = ?'); values.push(ownerId); }
    else clauses.push('sync_owner_id IS NULL');
    if (filters.status && filters.status !== 'all') { clauses.push('status = ?'); values.push(filters.status); }
    if (filters.query?.trim()) {
      clauses.push(`(LOWER(code) LIKE ? OR LOWER(title) LIKE ? OR LOWER(investigator_name) LIKE ? OR LOWER(region) LIKE ? OR LOWER(department) LIKE ? OR LOWER(subdivision) LIKE ? OR LOWER(locality) LIKE ?)`);
      const query = `%${filters.query.trim().toLocaleLowerCase()}%`;
      values.push(...Array(7).fill(query));
    }
    const result = await database.query(`SELECT * FROM surveys WHERE ${clauses.join(' AND ')} ORDER BY updated_at DESC`, values);
    return (result.values ?? []).map((row) => this.mapSurvey(row as Row));
  }

  async findSurveyById(id: string): Promise<Survey | undefined> {
    const ownerId = await this.getSyncIdentity();
    const result = await (await this.database()).query(`SELECT * FROM surveys WHERE id = ? AND deleted_at IS NULL AND ${ownerId ? 'sync_owner_id = ?' : 'sync_owner_id IS NULL'} LIMIT 1`, ownerId ? [id, ownerId] : [id]);
    return result.values?.[0] ? this.mapSurvey(result.values[0] as Row) : undefined;
  }

  async createSurvey(survey: Survey): Promise<void> {
    const database = await this.database(); const ownerId = await this.getSyncIdentity();
    const stored = { ...survey, syncStatus: ownerId ? 'pending' as const : 'local-only' as const, syncOwnerId: ownerId };
    await this.transaction(database, async () => { await this.writeSurvey(stored, true, database, false); if (ownerId) await this.queueOperation(database, 'survey', stored, ownerId, 0); });
  }
  async updateSurvey(survey: Survey): Promise<void> {
    const database = await this.database(); const current = await this.findSurveyById(survey.id); const ownerId = await this.getSyncIdentity();
    const stored = { ...survey, syncStatus: ownerId ? 'pending' as const : survey.syncStatus, syncOwnerId: ownerId ?? survey.syncOwnerId };
    await this.transaction(database, async () => { await this.writeSurvey(stored, false, database, false); if (ownerId) await this.queueOperation(database, 'survey', stored, ownerId, current?.serverRevision ?? 0); });
  }

  async deleteSurvey(id: string, deletedAt: string): Promise<void> {
    const database = await this.database(); const survey = await this.findSurveyById(id); if (!survey) throw new Error('Survey not found');
    if ((await this.listObservations(id)).length) throw new Error('Survey contains observations');
    const ownerId = await this.getSyncIdentity();
    await this.transaction(database, async () => {
      await database.run(`UPDATE surveys SET deleted_at = ?, updated_at = ?, revision = revision + 1, sync_status = ? WHERE id = ?`, [deletedAt, deletedAt, ownerId ? 'pending' : 'local-only', id], false);
      if (ownerId) await this.queueDeleteOperation(database, 'survey', id, ownerId, survey.serverRevision ?? 0, deletedAt);
    });
  }

  async setSurveyStatus(id: string, status: SurveyStatus, updatedAt: string): Promise<void> {
    const survey = await this.findSurveyById(id); if (!survey) throw new Error('Survey not found');
    await this.updateSurvey({ ...survey, status, updatedAt, revision: survey.revision + 1 });
  }

  async listObservations(surveyId: string): Promise<BotanicalObservation[]> {
    const ownerId = await this.getSyncIdentity();
    const result = await (await this.database()).query(`SELECT * FROM observations WHERE survey_id = ? AND deleted_at IS NULL AND ${ownerId ? 'sync_owner_id = ?' : 'sync_owner_id IS NULL'} ORDER BY updated_at DESC`, ownerId ? [surveyId, ownerId] : [surveyId]);
    return Promise.all((result.values ?? []).map((row) => this.hydrateObservation(row as Row)));
  }

  async findObservationById(id: string): Promise<BotanicalObservation | undefined> {
    const ownerId = await this.getSyncIdentity();
    const result = await (await this.database()).query(`SELECT * FROM observations WHERE id = ? AND deleted_at IS NULL AND ${ownerId ? 'sync_owner_id = ?' : 'sync_owner_id IS NULL'} LIMIT 1`, ownerId ? [id, ownerId] : [id]);
    return result.values?.[0] ? this.hydrateObservation(result.values[0] as Row) : undefined;
  }

  async createObservation(observation: BotanicalObservation): Promise<void> {
    const database = await this.database(); const ownerId = await this.getSyncIdentity();
    const stored = { ...observation, syncStatus: ownerId ? 'pending' as const : 'local-only' as const, syncOwnerId: ownerId };
    await this.transaction(database, async () => {
      await this.insertObservation(database, stored);
      await database.run('UPDATE surveys SET observation_count = observation_count + 1, updated_at = ?, revision = revision + 1 WHERE id = ?', [observation.updatedAt, observation.surveyId], false);
      if (ownerId) await this.queueOperation(database, 'observation', stored, ownerId, 0);
    });
  }

  async updateObservation(observation: BotanicalObservation): Promise<void> {
    const database = await this.database(); const current = await this.findObservationById(observation.id); const ownerId = await this.getSyncIdentity();
    const stored = { ...observation, syncStatus: ownerId ? 'pending' as const : observation.syncStatus, syncOwnerId: ownerId ?? observation.syncOwnerId };
    await this.transaction(database, async () => {
      await database.run('DELETE FROM adverse_events WHERE observation_id = ?', [observation.id], false);
      await database.run('DELETE FROM ethnobotanical_uses WHERE observation_id = ?', [observation.id], false);
      await database.run('DELETE FROM information_sources WHERE observation_id = ?', [observation.id], false);
      await database.run('DELETE FROM observation_locations WHERE observation_id = ?', [observation.id], false);
      await this.updateObservationRow(database, stored);
      await this.insertObservationRelations(database, stored);
      await database.run('UPDATE surveys SET updated_at = ?, revision = revision + 1 WHERE id = ?', [observation.updatedAt, observation.surveyId], false);
      if (ownerId) await this.queueOperation(database, 'observation', stored, ownerId, current?.serverRevision ?? 0);
    });
  }

  async deleteObservation(id: string, deletedAt: string): Promise<void> {
    const database = await this.database(); const observation = await this.findObservationById(id); if (!observation) throw new Error('Observation not found');
    const ownerId = await this.getSyncIdentity();
    await this.transaction(database, async () => {
      await database.run(`UPDATE observations SET deleted_at = ?, updated_at = ?, revision = revision + 1, sync_status = ? WHERE id = ?`, [deletedAt, deletedAt, ownerId ? 'pending' : 'local-only', id], false);
      await database.run('UPDATE surveys SET observation_count = MAX(0, observation_count - 1), updated_at = ?, revision = revision + 1 WHERE id = ?', [deletedAt, observation.surveyId], false);
      if (ownerId) await this.queueDeleteOperation(database, 'observation', id, ownerId, observation.serverRevision ?? 0, deletedAt);
    });
  }

  async addPhoto(photo: BotanicalPhoto): Promise<void> {
    await (await this.database()).run(`INSERT INTO botanical_photos
      (id, observation_id, type, local_path, mime_type, size, sha256, created_at, caption, deletion_state, transfer_status, transfer_attempts, next_transfer_at, last_transfer_error)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [photo.id, photo.observationId, photo.type, photo.localPath, photo.mimeType, photo.size, photo.sha256, photo.createdAt, photo.caption, photo.deletionState,
      photo.transferStatus, photo.transferAttempts, photo.nextTransferAt, photo.lastTransferError ?? null]);
  }

  async readPhoto(id: string): Promise<string | undefined> {
    const result = await (await this.database()).query('SELECT local_path FROM botanical_photos WHERE id = ? AND deletion_state = ?', [id, 'active']);
    return result.values?.[0]?.['local_path'] as string | undefined;
  }

  async markPhotoForDeletion(id: string): Promise<BotanicalPhoto | undefined> {
    await (await this.database()).run('UPDATE botanical_photos SET deletion_state = ? WHERE id = ?', ['pending-deletion', id]);
    return this.findPhoto(id);
  }

  async deletePhotoMetadata(id: string): Promise<void> { await (await this.database()).run('DELETE FROM botanical_photos WHERE id = ?', [id]); }

  async listReadyPhotoTransfers(ownerId: string, now: string, limit: number): Promise<BotanicalPhoto[]> {
    const result = await (await this.database()).query(`SELECT p.* FROM botanical_photos p JOIN observations o ON o.id = p.observation_id
      WHERE o.sync_owner_id = ? AND o.sync_status = 'synced' AND o.deleted_at IS NULL AND p.deletion_state = 'active'
      AND p.transfer_status IN ('pending','error') AND p.next_transfer_at <= ? ORDER BY p.created_at LIMIT ?`, [ownerId, now, limit]);
    return (result.values ?? []).map((row) => mapPhoto(row as Row));
  }

  async markPhotoTransferUploading(id: string, now: string): Promise<void> {
    await (await this.database()).run(`UPDATE botanical_photos SET transfer_status = 'uploading', last_transfer_error = NULL, next_transfer_at = ? WHERE id = ?`, [now, id]);
  }

  async markPhotoTransferUploaded(id: string, now: string): Promise<void> {
    await (await this.database()).run(`UPDATE botanical_photos SET transfer_status = 'uploaded', last_transfer_error = NULL, next_transfer_at = ? WHERE id = ?`, [now, id]);
  }

  async markPhotoTransferFailed(id: string, errorCode: string, now: string): Promise<void> {
    const photo = await this.findPhoto(id); if (!photo) return; const attempts = photo.transferAttempts + 1;
    await (await this.database()).run(`UPDATE botanical_photos SET transfer_status = 'error', transfer_attempts = ?, next_transfer_at = ?, last_transfer_error = ? WHERE id = ?`,
      [attempts, nextAttempt(now, attempts), errorCode, id]);
  }

  async retryFailedPhotoTransfers(ownerId: string, now: string): Promise<void> {
    await (await this.database()).run(`UPDATE botanical_photos SET next_transfer_at = ? WHERE transfer_status = 'error' AND observation_id IN
      (SELECT id FROM observations WHERE sync_owner_id = ?)`, [now, ownerId]);
  }

  async listPendingPhotoDeletions(ownerId: string, limit: number): Promise<BotanicalPhoto[]> {
    const result = await (await this.database()).query(`SELECT p.* FROM botanical_photos p JOIN observations o ON o.id = p.observation_id
      WHERE o.sync_owner_id = ? AND p.deletion_state = 'pending-deletion' ORDER BY p.created_at LIMIT ?`, [ownerId, limit]);
    return (result.values ?? []).map((row) => mapPhoto(row as Row));
  }

  async getDashboardStatistics(): Promise<DashboardStatistics> {
    const database = await this.database(); const ownerId = await this.getSyncIdentity();
    const ownerClause = ownerId ? 'sync_owner_id = ?' : 'sync_owner_id IS NULL'; const parameters = ownerId ? [ownerId] : [];
    const [surveyResult, observationResult, eventResult] = await Promise.all([
      database.query(`SELECT COUNT(*) AS survey_count, SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS completed_count,
        SUM(CASE WHEN status = 'draft' THEN 1 ELSE 0 END) AS draft_count FROM surveys WHERE deleted_at IS NULL AND ${ownerClause}`, parameters),
      database.query(`SELECT COUNT(*) AS observation_count,
        COUNT(DISTINCT CASE WHEN identification_status = 'confirmed' AND TRIM(presumed_scientific_name) <> '' THEN LOWER(TRIM(presumed_scientific_name)) END) AS plant_count
        FROM observations WHERE deleted_at IS NULL AND ${ownerClause}`, parameters),
      database.query(`SELECT COUNT(*) AS event_count FROM adverse_events a JOIN observations o ON o.id = a.observation_id
        WHERE o.deleted_at IS NULL AND ${ownerId ? 'o.sync_owner_id = ?' : 'o.sync_owner_id IS NULL'}`, parameters),
    ]);
    const surveys = (surveyResult.values?.[0] ?? {}) as Row; const observations = (observationResult.values?.[0] ?? {}) as Row;
    return { surveyCount: number(surveys['survey_count']), completedSurveyCount: number(surveys['completed_count']), draftSurveyCount: number(surveys['draft_count']),
      observationCount: number(observations['observation_count']), distinctPlantCount: number(observations['plant_count']),
      adverseEventCount: number((eventResult.values?.[0] as Row | undefined)?.['event_count']) };
  }

  async setSyncIdentity(userId: string | null): Promise<void> {
    const database = await this.database();
    if (userId) await database.run('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', ['active-user', userId]);
    else await database.run('DELETE FROM sync_state WHERE key = ?', ['active-user']);
  }

  async getSyncIdentity(): Promise<string | undefined> {
    const result = await (await this.database()).query('SELECT value FROM sync_state WHERE key = ? LIMIT 1', ['active-user']);
    return optionalString(result.values?.[0]?.['value']);
  }

  async listReadySyncOperations(now: string, limit: number): Promise<SyncOperation[]> {
    const ownerId = await this.getSyncIdentity(); if (!ownerId) return [];
    const result = await (await this.database()).query(`SELECT * FROM sync_outbox
      WHERE owner_id = ? AND state IN ('pending','failed') AND next_attempt_at <= ? ORDER BY created_at LIMIT ?`, [ownerId, now, limit]);
    return (result.values ?? []).map((row) => mapSyncOperation(row as Row));
  }

  async retryFailedSyncOperations(ownerId: string, now: string): Promise<void> {
    await (await this.database()).run(`UPDATE sync_outbox SET next_attempt_at = ?, updated_at = ? WHERE owner_id = ? AND state = 'failed'`, [now, now, ownerId]);
  }

  async markSyncOperationsSyncing(ids: string[]): Promise<void> {
    const database = await this.database(); const now = new Date().toISOString();
    for (const id of ids) await database.run(`UPDATE sync_outbox SET state = 'syncing', updated_at = ? WHERE id = ? AND state IN ('pending','failed')`, [now, id]);
  }

  async markSyncOperationsFailed(ids: string[], errorCode: string, now: string): Promise<void> {
    const database = await this.database();
    for (const id of ids) {
      const row = await database.query('SELECT attempts FROM sync_outbox WHERE id = ? LIMIT 1', [id]);
      const attempts = number(row.values?.[0]?.['attempts']) + 1;
      await database.run(`UPDATE sync_outbox SET state = 'failed', attempts = ?, next_attempt_at = ?, last_error_code = ?, updated_at = ? WHERE id = ?`,
        [attempts, nextAttempt(now, attempts), errorCode, now, id]);
    }
  }

  async completeSyncOperations(results: PushOperationResult[], ownerId: string): Promise<void> {
    const database = await this.database();
    for (const result of results) await this.transaction(database, async () => {
      const operationResult = await database.query('SELECT * FROM sync_outbox WHERE id = ? AND owner_id = ? LIMIT 1', [result.operationId, ownerId]);
      const operationRow = operationResult.values?.[0] as Row | undefined; if (!operationRow) return;
      const now = new Date().toISOString();
      if (result.status === 'accepted' && result.serverRevision !== undefined) {
        await database.run(`UPDATE sync_outbox SET state = 'synced', last_error_code = NULL, updated_at = ? WHERE id = ?`, [now, result.operationId], false);
        const table = result.entityType === 'survey' ? 'surveys' : 'observations';
        await database.run(`UPDATE ${table} SET server_revision = ?, sync_status = 'synced' WHERE id = ?`, [result.serverRevision, result.entityId], false);
        await database.run(`UPDATE sync_outbox SET base_revision = ? WHERE entity_key = ? AND state IN ('pending','failed')`, [result.serverRevision, string(operationRow['entity_key'])], false);
        const remaining = await database.query(`SELECT id FROM sync_outbox WHERE entity_key = ? AND state IN ('pending','failed','syncing') LIMIT 1`, [string(operationRow['entity_key'])]);
        if (remaining.values?.length) await database.run(`UPDATE ${table} SET sync_status = 'pending' WHERE id = ?`, [result.entityId], false);
      } else if (result.status === 'conflict') {
        await database.run(`UPDATE sync_outbox SET state = 'conflict', last_error_code = ?, updated_at = ? WHERE id = ?`, [result.code ?? 'revision_conflict', now, result.operationId], false);
        const table = result.entityType === 'survey' ? 'surveys' : 'observations';
        await database.run(`UPDATE ${table} SET sync_status = 'conflict' WHERE id = ?`, [result.entityId], false);
        await this.insertConflict(database, { id: crypto.randomUUID(), ownerId, operationId: result.operationId, entityType: result.entityType,
          entityId: result.entityId, localSnapshot: parseObject(operationRow['payload']), serverSnapshot: result.serverSnapshot ?? {}, createdAt: now });
      } else {
        await database.run(`UPDATE sync_outbox SET state = 'failed', attempts = attempts + 1, next_attempt_at = ?, last_error_code = ?, updated_at = ? WHERE id = ?`,
          [nextAttempt(now, number(operationRow['attempts']) + 1), result.code ?? 'rejected', now, result.operationId], false);
      }
    });
  }

  async getSyncCursor(ownerId: string): Promise<string> {
    const result = await (await this.database()).query('SELECT value FROM sync_state WHERE key = ? LIMIT 1', [`cursor:${ownerId}`]);
    return optionalString(result.values?.[0]?.['value']) ?? '0';
  }

  async applyRemoteChanges(changes: RemoteChange[], ownerId: string, nextCursorValue: string): Promise<void> {
    const database = await this.database();
    await this.transaction(database, async () => {
      for (const change of changes) {
        const key = `${ownerId}:${change.entityType}:${change.entityId}`;
        const pending = await database.query(`SELECT * FROM sync_outbox WHERE entity_key = ? AND state IN ('pending','failed','syncing') LIMIT 1`, [key]);
        if (pending.values?.length) {
          const operation = pending.values[0] as Row;
          await database.run(`UPDATE sync_outbox SET state = 'conflict', last_error_code = 'remote_change_conflict' WHERE id = ?`, [string(operation['id'])], false);
          await this.insertConflict(database, { id: crypto.randomUUID(), ownerId, operationId: string(operation['id']), entityType: change.entityType,
            entityId: change.entityId, localSnapshot: parseObject(operation['payload']), serverSnapshot: change.snapshot ?? {}, createdAt: change.changedAt });
          const table = change.entityType === 'survey' ? 'surveys' : 'observations';
          await database.run(`UPDATE ${table} SET sync_status = 'conflict' WHERE id = ?`, [change.entityId], false);
          continue;
        }
        await this.applyRemoteChange(database, change, ownerId);
      }
      await database.run('INSERT OR REPLACE INTO sync_state (key, value) VALUES (?, ?)', [`cursor:${ownerId}`, nextCursorValue], false);
    });
  }

  async getSyncSummary(ownerId: string): Promise<SyncSummary> {
    const database = await this.database();
    const result = await database.query(`SELECT state, COUNT(*) AS count FROM sync_outbox WHERE owner_id = ? AND state <> 'synced' GROUP BY state`, [ownerId]);
    const photoResult = await database.query(`SELECT p.transfer_status, COUNT(*) AS count FROM botanical_photos p JOIN observations o ON o.id = p.observation_id
      WHERE o.sync_owner_id = ? AND p.deletion_state = 'active' GROUP BY p.transfer_status`, [ownerId]);
    const summary: SyncSummary = { pending: 0, syncing: 0, failed: 0, conflicts: 0, photosPending: 0, photosUploading: 0, photosUploaded: 0, photosFailed: 0 };
    for (const row of result.values ?? []) { const count = number(row['count']); const state = string(row['state']); if (state === 'conflict') summary.conflicts = count; else if (state in summary) summary[state as 'pending'|'syncing'|'failed'] = count; }
    for (const row of photoResult.values ?? []) { const count = number(row['count']); const state = string(row['transfer_status']); if (state === 'pending') summary.photosPending = count; else if (state === 'uploading') summary.photosUploading = count; else if (state === 'uploaded') summary.photosUploaded = count; else if (state === 'error') summary.photosFailed = count; }
    return summary;
  }

  async replaceCatalogPackage(packageId: string, version: number, species: BotanicalSpecies[]): Promise<void> {
    const database = await this.database();
    await this.transaction(database, async () => {
      await database.run('DELETE FROM catalog_package_species WHERE package_id = ?', [packageId], false);
      await database.run('INSERT OR REPLACE INTO catalog_packages(id,version,downloaded_at) VALUES(?,?,?)', [packageId, version, new Date().toISOString()], false);
      for (const item of species) {
        await database.run(`INSERT OR REPLACE INTO catalog_species(id,scientific_name,genus,family,taxonomic_author,validation_status,version,payload) VALUES(?,?,?,?,?,?,?,?)`,
          [item.id, item.scientificName, item.genus, item.family, item.taxonomicAuthor, item.validationStatus, item.version, JSON.stringify(item)], false);
        await database.run('INSERT OR IGNORE INTO catalog_package_species(package_id,species_id) VALUES(?,?)', [packageId, item.id], false);
      }
      await database.run('DELETE FROM catalog_species WHERE NOT EXISTS(SELECT 1 FROM catalog_package_species p WHERE p.species_id=catalog_species.id)', [], false);
    });
  }

  async listCachedCatalogSpecies(search = ''): Promise<BotanicalSpecies[]> {
    const query = search.trim().toLowerCase();
    const result = await (await this.database()).query(`SELECT DISTINCT s.payload FROM catalog_species s JOIN catalog_package_species p ON p.species_id=s.id WHERE (? = '' OR lower(s.scientific_name) LIKE ? OR lower(s.genus) LIKE ? OR lower(s.family) LIKE ?) ORDER BY s.scientific_name LIMIT 500`, [query, `%${query}%`, `%${query}%`, `%${query}%`]);
    return (result.values ?? []).map((row) => JSON.parse(String(row['payload'])) as BotanicalSpecies);
  }

  private database(): Promise<SQLiteDBConnection> {
    this.databasePromise ??= this.initialize().catch((error: unknown) => {
      this.databasePromise = undefined;
      throw error;
    });
    return this.databasePromise;
  }

  private async initialize(): Promise<SQLiteDBConnection> {
    const secretStored = (await this.sqlite.isSecretStored()).result ?? false;
    if (!secretStored) await this.sqlite.setEncryptionSecret(randomSecret());
    await this.sqlite.addUpgradeStatement(SQLITE_DATABASE_NAME, SQLITE_MIGRATIONS);
    const database = await openSqliteConnection(this.sqlite);
    await database.execute('PRAGMA foreign_keys = ON;');
    await this.importLegacyDrafts(database);
    return database;
  }

  private async importLegacyDrafts(database: SQLiteDBConnection): Promise<void> {
    const legacyDrafts = await readLegacyDrafts();
    for (const legacy of legacyDrafts) {
      const receipt = await database.query('SELECT id FROM migration_receipts WHERE id = ? LIMIT 1', [legacy.id]);
      if (receipt.values?.length) continue;
      const surveyId = crypto.randomUUID();
      const observationId = crypto.randomUUID();
      const sourceId = crypto.randomUUID();
      const createdAt = validIsoDate(legacy.createdAt);
      const updatedAt = validIsoDate(legacy.updatedAt, createdAt);
      const localName = clean(legacy.localPlantName) || 'Nom local non renseigné';
      await this.transaction(database, async () => {
        await this.writeSurvey({ id: surveyId, code: legacy.id, title: `Enquête importée — ${localName}`, investigatorName: '', createdAt, updatedAt, region: '', department: '', subdivision: '', locality: clean(legacy.locality), objective: '', generalNotes: '', status: 'draft', observationCount: 1, revision: 1, syncStatus: 'local-only', legacyId: legacy.id }, true, database, false);
        const observation = emptyObservation(observationId, surveyId, createdAt, updatedAt, localName, legacy);
        observation.sources = [normalizeSource({ id: sourceId, observationId, type: 'other', respondentAlias: '', collectedAt: createdAt, consent: 'not-documented', provenanceNotes: 'Import automatique depuis le format local des jalons 1/1.5.' })];
        await this.insertObservation(database, observation);
        await database.run('INSERT INTO migration_receipts (id, survey_id, observation_id, migrated_at) VALUES (?, ?, ?, ?)', [legacy.id, surveyId, observationId, new Date().toISOString()], false);
      });
    }
  }

  private async writeSurvey(survey: Survey, create: boolean, connection?: SQLiteDBConnection, transaction = true): Promise<void> {
    const database = connection ?? await this.database();
    if (create) {
      await database.run('INSERT INTO surveys (id, code, title, investigator_name, created_at, updated_at, region, department, subdivision, locality, objective, general_notes, status, observation_count, revision, sync_status, legacy_id, server_revision, sync_owner_id, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [survey.id, survey.code, survey.title, survey.investigatorName, survey.createdAt, survey.updatedAt, survey.region, survey.department, survey.subdivision, survey.locality, survey.objective, survey.generalNotes, survey.status, survey.observationCount, survey.revision, survey.syncStatus, survey.legacyId ?? null, survey.serverRevision ?? 0, survey.syncOwnerId ?? null, survey.deletedAt ?? null], transaction);
      return;
    }
    const result = await database.run('UPDATE surveys SET code = ?, title = ?, investigator_name = ?, updated_at = ?, region = ?, department = ?, subdivision = ?, locality = ?, objective = ?, general_notes = ?, status = ?, observation_count = ?, revision = ?, sync_status = ?, legacy_id = ?, server_revision = ?, sync_owner_id = ?, deleted_at = ? WHERE id = ?',
      [survey.code, survey.title, survey.investigatorName, survey.updatedAt, survey.region, survey.department, survey.subdivision, survey.locality, survey.objective, survey.generalNotes, survey.status, survey.observationCount, survey.revision, survey.syncStatus, survey.legacyId ?? null, survey.serverRevision ?? 0, survey.syncOwnerId ?? null, survey.deletedAt ?? null, survey.id], transaction);
    if ((result.changes?.changes ?? 0) !== 1) throw new Error('Survey not found');
  }

  private async insertObservation(database: SQLiteDBConnection, observation: BotanicalObservation): Promise<void> {
    await database.run(`INSERT INTO observations (id, survey_id, created_at, updated_at, local_name, local_name_language, presumed_scientific_name, botanical_family, other_local_names, identification_certainty, identification_status, identification_notes, life_form, general_description, leaves_description, flowers_description, fruits_description, bark_or_stem_description, roots_description, observed_habitat, plant_condition, additional_notes, revision, sync_status, legacy_id, server_revision, sync_owner_id, deleted_at, plant_origins, fiche_details) VALUES (${Array(30).fill('?').join(',')})`,
      [observation.id, observation.surveyId, observation.createdAt, observation.updatedAt, observation.localName, observation.localNameLanguage, observation.presumedScientificName, observation.botanicalFamily, JSON.stringify(observation.otherLocalNames), observation.identificationCertainty, observation.identificationStatus, observation.identificationNotes, observation.lifeForm, observation.generalDescription, observation.leavesDescription, observation.flowersDescription, observation.fruitsDescription, observation.barkOrStemDescription, observation.rootsDescription, observation.observedHabitat, observation.plantCondition, observation.additionalNotes, observation.revision, observation.syncStatus, observation.legacyId ?? null, observation.serverRevision ?? 0, observation.syncOwnerId ?? null, observation.deletedAt ?? null, JSON.stringify(observation.plantOrigins ?? []), details(observation, OBSERVATION_FICHE_KEYS)], false);
    await this.insertObservationRelations(database, observation);
  }

  private async updateObservationRow(database: SQLiteDBConnection, observation: BotanicalObservation): Promise<void> {
    const result = await database.run(`UPDATE observations SET
      survey_id = ?, created_at = ?, updated_at = ?, local_name = ?, local_name_language = ?, presumed_scientific_name = ?,
      botanical_family = ?, other_local_names = ?, identification_certainty = ?, identification_status = ?, identification_notes = ?,
      life_form = ?, general_description = ?, leaves_description = ?, flowers_description = ?, fruits_description = ?,
      bark_or_stem_description = ?, roots_description = ?, observed_habitat = ?, plant_condition = ?, additional_notes = ?,
      revision = ?, sync_status = ?, legacy_id = ?, server_revision = ?, sync_owner_id = ?, deleted_at = ?, plant_origins = ?, fiche_details = ? WHERE id = ?`,
    [observation.surveyId, observation.createdAt, observation.updatedAt, observation.localName, observation.localNameLanguage, observation.presumedScientificName, observation.botanicalFamily, JSON.stringify(observation.otherLocalNames), observation.identificationCertainty, observation.identificationStatus, observation.identificationNotes, observation.lifeForm, observation.generalDescription, observation.leavesDescription, observation.flowersDescription, observation.fruitsDescription, observation.barkOrStemDescription, observation.rootsDescription, observation.observedHabitat, observation.plantCondition, observation.additionalNotes, observation.revision, observation.syncStatus, observation.legacyId ?? null, observation.serverRevision ?? 0, observation.syncOwnerId ?? null, observation.deletedAt ?? null, JSON.stringify(observation.plantOrigins ?? []), details(observation, OBSERVATION_FICHE_KEYS), observation.id], false);
    if ((result.changes?.changes ?? 0) !== 1) throw new Error('Observation not found');
  }

  private async insertObservationRelations(database: SQLiteDBConnection, observation: BotanicalObservation): Promise<void> {
    for (const use of observation.uses) await database.run(`INSERT INTO ethnobotanical_uses (id, observation_id, category, reported_indication, plant_part, reported_preparation, reported_administration, reported_frequency, reported_precautions, notes,
      plant_parts, preparation_methods, administration_routes, plant_quantity, prepared_quantity, administered_quantity, use_duration, dose_status, fiche_details) VALUES (${Array(19).fill('?').join(',')})`,
    [use.id, use.observationId, use.category, use.reportedIndication, use.plantPart, use.reportedPreparation, use.reportedAdministration, use.reportedFrequency, use.reportedPrecautions, use.notes,
      JSON.stringify(use.plantParts ?? []), JSON.stringify(use.preparationMethods ?? []), JSON.stringify(use.administrationRoutes ?? []), use.plantQuantity ?? '', use.preparedQuantity ?? '', use.administeredQuantity ?? '', use.useDuration ?? '', use.doseStatus ?? 'not-asked', details(use, USE_FICHE_KEYS)], false);
    for (const [position, event] of (observation.adverseEvents ?? []).entries()) await database.run(`INSERT INTO adverse_events (id, observation_id, related_use_id, reported_term, body_system, onset_period, onset_delay, duration, perceived_intensity,
      evolution, plant_continuation, rechallenge, severity, consequences, consequence_notes, concomitant_status, concomitant_products, other_factors, notes, position, fiche_details) VALUES (${Array(21).fill('?').join(',')})`,
    [event.id, observation.id, event.relatedUseId, event.reportedTerm, event.bodySystem, event.onsetPeriod, event.onsetDelay, event.duration, event.perceivedIntensity,
      event.evolution, event.plantContinuation, event.rechallenge, event.severity, JSON.stringify(event.consequences), event.consequenceNotes, event.concomitantStatus,
      JSON.stringify(event.concomitantProducts), event.otherFactors, event.notes, position, details(event, EVENT_FICHE_KEYS)], false);
    for (const source of observation.sources) await database.run('INSERT INTO information_sources (id, observation_id, type, respondent_alias, collected_at, consent, provenance_notes, fiche_details) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [source.id, source.observationId, source.type, source.respondentAlias, source.collectedAt, source.consent, source.provenanceNotes, details(source, SOURCE_FICHE_KEYS)], false);
    if (observation.location) { const location = observation.location; await database.run('INSERT INTO observation_locations VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [location.observationId, location.latitude, location.longitude, location.accuracy ?? null, location.altitude ?? null, location.capturedAt, location.acquisitionMode, location.notes], false); }
  }

  private async hydrateObservation(row: Row): Promise<BotanicalObservation> {
    const database = await this.database();
    const id = string(row['id']);
    const [uses, sources, location, photos, events] = await Promise.all([
      database.query('SELECT * FROM ethnobotanical_uses WHERE observation_id = ?', [id]),
      database.query('SELECT * FROM information_sources WHERE observation_id = ?', [id]),
      database.query('SELECT * FROM observation_locations WHERE observation_id = ? LIMIT 1', [id]),
      database.query('SELECT * FROM botanical_photos WHERE observation_id = ? AND deletion_state = ?', [id, 'active']),
      database.query('SELECT * FROM adverse_events WHERE observation_id = ? ORDER BY position', [id]),
    ]);
    return this.mapObservation(row, (uses.values ?? []).map((item) => mapUse(item as Row)), (sources.values ?? []).map((item) => mapSource(item as Row)), location.values?.[0] ? mapLocation(location.values[0] as Row) : undefined, (photos.values ?? []).map((item) => mapPhoto(item as Row)), (events.values ?? []).map((item) => mapAdverseEvent(item as Row)));
  }

  private mapSurvey(row: Row): Survey { return { id: string(row['id']), code: string(row['code']), title: string(row['title']), investigatorName: string(row['investigator_name']), createdAt: string(row['created_at']), updatedAt: string(row['updated_at']), region: string(row['region']), department: string(row['department']), subdivision: string(row['subdivision']), locality: string(row['locality']), objective: string(row['objective']), generalNotes: string(row['general_notes']), status: string(row['status']) as SurveyStatus, observationCount: number(row['observation_count']), revision: number(row['revision']), syncStatus: string(row['sync_status']) as Survey['syncStatus'], legacyId: optionalString(row['legacy_id']), serverRevision: number(row['server_revision']), syncOwnerId: optionalString(row['sync_owner_id']), deletedAt: optionalString(row['deleted_at']) }; }
  private mapObservation(row: Row, uses: EthnobotanicalUse[], sources: InformationSource[], location: ObservationLocation | undefined, photos: BotanicalPhoto[], adverseEvents: AdverseEvent[]): BotanicalObservation { return normalizeObservationAggregate({ ...emptyObservation(string(row['id']), string(row['survey_id']), string(row['created_at']), string(row['updated_at']), string(row['local_name'])), localNameLanguage: string(row['local_name_language']), presumedScientificName: string(row['presumed_scientific_name']), botanicalFamily: string(row['botanical_family']), otherLocalNames: parseStringArray(row['other_local_names']), identificationCertainty: string(row['identification_certainty']) as BotanicalObservation['identificationCertainty'], identificationStatus: string(row['identification_status']) as BotanicalObservation['identificationStatus'], identificationNotes: string(row['identification_notes']), lifeForm: string(row['life_form']) as BotanicalObservation['lifeForm'], generalDescription: string(row['general_description']), leavesDescription: string(row['leaves_description']), flowersDescription: string(row['flowers_description']), fruitsDescription: string(row['fruits_description']), barkOrStemDescription: string(row['bark_or_stem_description']), rootsDescription: string(row['roots_description']), observedHabitat: string(row['observed_habitat']), plantCondition: string(row['plant_condition']), additionalNotes: string(row['additional_notes']), revision: number(row['revision']), syncStatus: string(row['sync_status']) as BotanicalObservation['syncStatus'], uses, sources, location, photos, adverseEvents, plantOrigins: parseStringArray(row['plant_origins']) as BotanicalObservation['plantOrigins'], legacyId: optionalString(row['legacy_id']), serverRevision: number(row['server_revision']), syncOwnerId: optionalString(row['sync_owner_id']), deletedAt: optionalString(row['deleted_at']), ...parseDetails(row['fiche_details']) }); }

  private async queueOperation(database: SQLiteDBConnection, entityType: 'survey' | 'observation', entity: Survey | BotanicalObservation, ownerId: string, baseRevision: number): Promise<void> {
    const entityKey = `${ownerId}:${entityType}:${entity.id}`; const now = new Date().toISOString();
    const existing = await database.query(`SELECT id FROM sync_outbox WHERE entity_key = ? AND state IN ('pending','failed') ORDER BY created_at DESC LIMIT 1`, [entityKey]);
    const payload = JSON.stringify(syncPayload(entityType, entity));
    if (existing.values?.length) {
      await database.run(`UPDATE sync_outbox SET payload = ?, action = 'upsert', state = 'pending', next_attempt_at = ?, last_error_code = NULL, updated_at = ? WHERE id = ?`,
        [payload, now, now, string(existing.values[0]['id'])], false);
      return;
    }
    await database.run(`INSERT INTO sync_outbox (id, owner_id, entity_type, entity_id, entity_key, action, base_revision, payload, state, attempts, next_attempt_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'upsert', ?, ?, 'pending', 0, ?, ?, ?)`,
    [crypto.randomUUID(), ownerId, entityType, entity.id, entityKey, baseRevision, payload, now, now, now], false);
  }

  private async queueDeleteOperation(database: SQLiteDBConnection, entityType: 'survey' | 'observation', entityId: string, ownerId: string, baseRevision: number, now: string): Promise<void> {
    const entityKey = `${ownerId}:${entityType}:${entityId}`;
    const existing = await database.query(`SELECT id FROM sync_outbox WHERE entity_key = ? AND state IN ('pending','failed') ORDER BY created_at DESC LIMIT 1`, [entityKey]);
    if (existing.values?.length) {
      await database.run(`UPDATE sync_outbox SET payload = '{}', action = 'delete', state = 'pending', next_attempt_at = ?, last_error_code = NULL, updated_at = ? WHERE id = ?`, [now, now, string(existing.values[0]['id'])], false);
      return;
    }
    await database.run(`INSERT INTO sync_outbox (id, owner_id, entity_type, entity_id, entity_key, action, base_revision, payload, state, attempts, next_attempt_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'delete', ?, '{}', 'pending', 0, ?, ?, ?)`, [crypto.randomUUID(), ownerId, entityType, entityId, entityKey, baseRevision, now, now, now], false);
  }

  private async insertConflict(database: SQLiteDBConnection, conflict: SyncConflict): Promise<void> {
    await database.run(`INSERT OR REPLACE INTO sync_conflicts (id, owner_id, operation_id, entity_type, entity_id, local_snapshot, server_snapshot, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, [conflict.id, conflict.ownerId, conflict.operationId ?? null, conflict.entityType, conflict.entityId,
      JSON.stringify(conflict.localSnapshot), JSON.stringify(conflict.serverSnapshot), conflict.createdAt], false);
  }

  private async applyRemoteChange(database: SQLiteDBConnection, change: RemoteChange, ownerId: string): Promise<void> {
    const table = change.entityType === 'survey' ? 'surveys' : 'observations';
    if (change.action === 'delete') {
      await database.run(`UPDATE ${table} SET deleted_at = ?, server_revision = ?, sync_status = 'synced', sync_owner_id = ? WHERE id = ?`,
        [change.changedAt, change.revision, ownerId, change.entityId], false);
      return;
    }
    if (!change.snapshot) return;
    if (change.entityType === 'survey') {
      const current = await database.query('SELECT observation_count FROM surveys WHERE id = ? LIMIT 1', [change.entityId]);
      const snapshot = change.snapshot as unknown as Survey;
      await this.writeSurvey({ ...snapshot, observationCount: number(current.values?.[0]?.['observation_count']), revision: change.revision,
        serverRevision: change.revision, syncStatus: 'synced', syncOwnerId: ownerId }, !current.values?.length, database, false);
      return;
    }
    const snapshot = normalizeRemoteObservation(change.snapshot, change.entityId, change.revision, ownerId);
    const current = await database.query('SELECT id FROM observations WHERE id = ? LIMIT 1', [change.entityId]);
    await database.run('DELETE FROM adverse_events WHERE observation_id = ?', [change.entityId], false);
    await database.run('DELETE FROM ethnobotanical_uses WHERE observation_id = ?', [change.entityId], false);
    await database.run('DELETE FROM information_sources WHERE observation_id = ?', [change.entityId], false);
    await database.run('DELETE FROM observation_locations WHERE observation_id = ?', [change.entityId], false);
    const observation = snapshot;
    if (current.values?.length) await this.updateObservationRow(database, observation); else {
      await this.insertObservation(database, observation);
      await database.run('UPDATE surveys SET observation_count = observation_count + 1 WHERE id = ?', [observation.surveyId], false);
      return;
    }
    await this.insertObservationRelations(database, observation);
  }

  private async findPhoto(id: string): Promise<BotanicalPhoto | undefined> { const result = await (await this.database()).query('SELECT * FROM botanical_photos WHERE id = ? LIMIT 1', [id]); return result.values?.[0] ? mapPhoto(result.values[0] as Row) : undefined; }
  private async transaction(database: SQLiteDBConnection, work: () => Promise<void>): Promise<void> { await database.beginTransaction(); try { await work(); await database.commitTransaction(); } catch (error) { await database.rollbackTransaction(); throw error; } }
}

async function readLegacyDrafts(): Promise<LegacySurveyDraft[]> {
  if (!globalThis.indexedDB) return [];
  return new Promise((resolve, reject) => {
    const request = globalThis.indexedDB.open(DATABASE_NAME);
    request.onerror = () => reject(request.error ?? new Error('Unable to inspect legacy data'));
    request.onsuccess = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORES.legacySurveys)) { database.close(); resolve([]); return; }
      const read = database.transaction(STORES.legacySurveys, 'readonly').objectStore(STORES.legacySurveys).getAll();
      read.onsuccess = () => { database.close(); resolve(read.result as LegacySurveyDraft[]); };
      read.onerror = () => { database.close(); reject(read.error ?? new Error('Unable to read legacy data')); };
    };
  });
}

function emptyObservation(id: string, surveyId: string, createdAt: string, updatedAt: string, localName: string, legacy?: LegacySurveyDraft): BotanicalObservation { return { id, surveyId, createdAt, updatedAt, localName, localNameLanguage: '', presumedScientificName: '', botanicalFamily: '', otherLocalNames: [], identificationCertainty: 'unknown', identificationStatus: 'unknown', identificationNotes: '', lifeForm: 'unknown', generalDescription: '', leavesDescription: '', flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '', rootsDescription: '', observedHabitat: '', plantCondition: '', additionalNotes: clean(legacy?.notes), revision: 1, syncStatus: 'local-only', uses: [], sources: [], photos: [], plantOrigins: [], adverseEvents: [], legacyId: legacy?.id, ...observationFieldDefaults() }; }
function mapUse(r: Row): EthnobotanicalUse { return normalizeUse({ id: string(r['id']), observationId: string(r['observation_id']), category: string(r['category']), reportedIndication: string(r['reported_indication']), plantPart: string(r['plant_part']), reportedPreparation: string(r['reported_preparation']), reportedAdministration: string(r['reported_administration']), reportedFrequency: string(r['reported_frequency']), reportedPrecautions: string(r['reported_precautions']), notes: string(r['notes']),
  plantParts: parseStringArray(r['plant_parts']) as EthnobotanicalUse['plantParts'], preparationMethods: parseStringArray(r['preparation_methods']) as EthnobotanicalUse['preparationMethods'], administrationRoutes: parseStringArray(r['administration_routes']) as EthnobotanicalUse['administrationRoutes'],
  plantQuantity: string(r['plant_quantity']), preparedQuantity: string(r['prepared_quantity']), administeredQuantity: string(r['administered_quantity']), useDuration: string(r['use_duration']), doseStatus: string(r['dose_status']) as EthnobotanicalUse['doseStatus'], ...parseDetails(r['fiche_details']) }); }
function mapAdverseEvent(r: Row): AdverseEvent { return normalizeAdverseEvent({ id: string(r['id']), observationId: string(r['observation_id']), relatedUseId: optionalString(r['related_use_id']) ?? null, reportedTerm: string(r['reported_term']),
  bodySystem: string(r['body_system']) as AdverseEvent['bodySystem'], onsetPeriod: string(r['onset_period']), onsetDelay: string(r['onset_delay']), duration: string(r['duration']), perceivedIntensity: string(r['perceived_intensity']),
  evolution: string(r['evolution']) as AdverseEvent['evolution'], plantContinuation: string(r['plant_continuation']) as AdverseEvent['plantContinuation'], rechallenge: string(r['rechallenge']) as AdverseEvent['rechallenge'], severity: string(r['severity']) as AdverseEvent['severity'],
  consequences: parseStringArray(r['consequences']) as AdverseEvent['consequences'], consequenceNotes: string(r['consequence_notes']), concomitantStatus: string(r['concomitant_status']) as AdverseEvent['concomitantStatus'],
  concomitantProducts: parseArray(r['concomitant_products']) as AdverseEvent['concomitantProducts'], otherFactors: string(r['other_factors']), notes: string(r['notes']), ...parseDetails(r['fiche_details']) }); }
function mapSource(r: Row): InformationSource { return normalizeSource({ ...parseDetails(r['fiche_details']), id: string(r['id']), observationId: string(r['observation_id']), type: string(r['type']) as InformationSource['type'], respondentAlias: string(r['respondent_alias']), collectedAt: string(r['collected_at']), consent: string(r['consent']) as InformationSource['consent'], provenanceNotes: string(r['provenance_notes']) }); }
/** Colonne JSON J5.3 : un contenu illisible ou absent (ligne antérieure à v6) donne des valeurs neutres. */
function parseDetails(value: unknown): Record<string, unknown> {
  if (typeof value !== 'string' || !value) return {};
  try { const parsed: unknown = JSON.parse(value); return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}; } catch { return {}; }
}
function details(value: object, keys: readonly string[]): string { return JSON.stringify(pickDetails(value, keys)); }
function mapLocation(r: Row): ObservationLocation { return { observationId: string(r['observation_id']), latitude: number(r['latitude']), longitude: number(r['longitude']), accuracy: optionalNumber(r['accuracy']), altitude: optionalNumber(r['altitude']), capturedAt: string(r['captured_at']), acquisitionMode: string(r['acquisition_mode']) as ObservationLocation['acquisitionMode'], notes: string(r['notes']) }; }
function mapPhoto(r: Row): BotanicalPhoto { return { id: string(r['id']), observationId: string(r['observation_id']), type: string(r['type']) as BotanicalPhoto['type'], localPath: string(r['local_path']), mimeType: string(r['mime_type']), size: number(r['size']), sha256: string(r['sha256']), createdAt: string(r['created_at']), caption: string(r['caption']), deletionState: string(r['deletion_state']) as BotanicalPhoto['deletionState'], transferStatus: (string(r['transfer_status']) || 'pending') as BotanicalPhoto['transferStatus'], transferAttempts: number(r['transfer_attempts']), nextTransferAt: string(r['next_transfer_at']) || string(r['created_at']), lastTransferError: optionalString(r['last_transfer_error']) }; }
/**
 * Un rechargement de la WebView réinitialise le contexte JavaScript, mais la connexion native reste ouverte :
 * un `createConnection` direct échoue alors (« Connection ethnovigil already exists ») et bloque le démarrage.
 * La vérification de cohérence ferme les connexions natives orphelines ; une connexion cohérente est réutilisée.
 */
export async function openSqliteConnection(sqlite: SQLiteConnection): Promise<SQLiteDBConnection> {
  const consistent = (await sqlite.checkConnectionsConsistency()).result ?? false;
  const exists = consistent && ((await sqlite.isConnection(SQLITE_DATABASE_NAME, false)).result ?? false);
  const database = exists
    ? await sqlite.retrieveConnection(SQLITE_DATABASE_NAME, false)
    : await sqlite.createConnection(SQLITE_DATABASE_NAME, true, 'secret', SQLITE_SCHEMA_VERSION, false);
  if (!((await database.isDBOpen()).result ?? false)) await database.open();
  return database;
}

function randomSecret(): string { const bytes = crypto.getRandomValues(new Uint8Array(32)); return Array.from(bytes, (item) => item.toString(16).padStart(2, '0')).join(''); }
function clean(value: unknown): string { return typeof value === 'string' ? value.trim() : ''; }
function string(value: unknown): string { return typeof value === 'string' ? value : ''; }
function optionalString(value: unknown): string | undefined { return typeof value === 'string' && value ? value : undefined; }
function number(value: unknown): number { const parsed = Number(value); return Number.isFinite(parsed) ? parsed : 0; }
function optionalNumber(value: unknown): number | undefined { return value === null || value === undefined ? undefined : number(value); }
function parseArray(value: unknown): unknown[] { try { const parsed: unknown = JSON.parse(string(value)); return Array.isArray(parsed) ? parsed : []; } catch { return []; } }
function parseStringArray(value: unknown): string[] { try { const parsed = JSON.parse(string(value)); return Array.isArray(parsed) && parsed.every((item) => typeof item === 'string') ? parsed : []; } catch { return []; } }
function validIsoDate(value: unknown, fallback = new Date().toISOString()): string { return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? value : fallback; }
function parseObject(value: unknown): Record<string, unknown> { try { const parsed: unknown = JSON.parse(string(value)); return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed) ? parsed as Record<string, unknown> : {}; } catch { return {}; } }
function mapSyncOperation(row: Row): SyncOperation { return { id: string(row['id']), ownerId: string(row['owner_id']), entityType: string(row['entity_type']) as SyncOperation['entityType'], entityId: string(row['entity_id']), entityKey: string(row['entity_key']), action: string(row['action']) as SyncOperation['action'], baseRevision: number(row['base_revision']), payload: parseObject(row['payload']) as SyncOperation['payload'], state: string(row['state']) as SyncOperation['state'], attempts: number(row['attempts']), nextAttemptAt: string(row['next_attempt_at']), lastErrorCode: optionalString(row['last_error_code']), createdAt: string(row['created_at']), updatedAt: string(row['updated_at']) }; }
function syncPayload(entityType: 'survey' | 'observation', entity: Survey | BotanicalObservation): SyncOperation['payload'] {
  if (entityType === 'survey') { const { observationCount: _count, syncStatus: _status, serverRevision: _server, syncOwnerId: _owner, deletedAt: _deleted, ...payload } = entity as Survey; return payload; }
  const { photos: _photos, syncStatus: _status, serverRevision: _server, syncOwnerId: _owner, deletedAt: _deleted, ...payload } = entity as BotanicalObservation; return payload;
}
function nextAttempt(now: string, attempts: number): string { const base = Math.min(300_000, 1000 * (2 ** Math.min(attempts, 8))); const jitter = Math.floor(Math.random() * Math.max(1, Math.floor(base * 0.25))); return new Date(Date.parse(now) + base + jitter).toISOString(); }
function normalizeRemoteObservation(snapshot: Record<string, unknown>, id: string, revision: number, ownerId: string): BotanicalObservation {
  const raw = snapshot as unknown as BotanicalObservation;
  return normalizeObservationAggregate({ ...raw, id, revision, serverRevision: revision, syncStatus: 'synced', syncOwnerId: ownerId, photos: [],
    uses: (raw.uses ?? []).map((item) => ({ ...item, observationId: id })),
    sources: (raw.sources ?? []).map((item) => ({ ...item, observationId: id })),
    location: raw.location ? { ...raw.location, observationId: id } : undefined });
}
