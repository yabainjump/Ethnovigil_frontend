import type { BotanicalObservation } from './observation.model';
import type { Survey } from './survey.model';

export type SyncEntityType = 'survey' | 'observation';
export type SyncOperationState = 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';
export type SyncAction = 'upsert' | 'delete';

export type SyncPayload = Omit<Survey, 'observationCount' | 'syncStatus' | 'photos' | 'serverRevision' | 'syncOwnerId' | 'deletedAt'> |
  Omit<BotanicalObservation, 'photos' | 'syncStatus' | 'serverRevision' | 'syncOwnerId' | 'deletedAt'> | Record<string, never>;

export interface SyncOperation {
  id: string;
  ownerId: string;
  entityType: SyncEntityType;
  entityId: string;
  entityKey: string;
  action: SyncAction;
  baseRevision: number;
  payload: SyncPayload;
  state: SyncOperationState;
  attempts: number;
  nextAttemptAt: string;
  lastErrorCode?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PushOperationResult {
  operationId: string;
  entityType: SyncEntityType;
  entityId: string;
  status: 'accepted' | 'rejected' | 'conflict';
  serverRevision?: number;
  code?: string;
  serverSnapshot?: Record<string, unknown>;
}

export interface RemoteChange {
  sequence: string;
  entityType: SyncEntityType;
  entityId: string;
  action: SyncAction;
  revision: number;
  snapshot: Record<string, unknown> | null;
  changedAt: string;
}

export interface SyncConflict {
  id: string;
  ownerId: string;
  operationId?: string;
  entityType: SyncEntityType;
  entityId: string;
  localSnapshot: Record<string, unknown>;
  serverSnapshot: Record<string, unknown>;
  createdAt: string;
}

export interface SyncSummary {
  pending: number;
  syncing: number;
  failed: number;
  conflicts: number;
  photosPending: number;
  photosUploading: number;
  photosUploaded: number;
  photosFailed: number;
}
