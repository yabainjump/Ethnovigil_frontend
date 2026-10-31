import { InjectionToken } from '@angular/core';
import type { BotanicalObservation, BotanicalPhoto } from '../models/observation.model';
import type { DashboardStatistics, Survey, SurveyFilters, SurveyStatus } from '../models/survey.model';
import type { PushOperationResult, RemoteChange, SyncOperation, SyncSummary } from '../models/sync.model';
import type { BotanicalSpecies } from '../models/science.model';

export interface EthnobotanyRepository {
  listSurveys(filters?: SurveyFilters): Promise<Survey[]>;
  findSurveyById(id: string): Promise<Survey | undefined>;
  createSurvey(survey: Survey): Promise<void>;
  updateSurvey(survey: Survey): Promise<void>;
  deleteSurvey(id: string, deletedAt: string): Promise<void>;
  setSurveyStatus(id: string, status: SurveyStatus, updatedAt: string): Promise<void>;
  listObservations(surveyId: string): Promise<BotanicalObservation[]>;
  findObservationById(id: string): Promise<BotanicalObservation | undefined>;
  createObservation(observation: BotanicalObservation): Promise<void>;
  updateObservation(observation: BotanicalObservation): Promise<void>;
  deleteObservation(id: string, deletedAt: string): Promise<void>;
  addPhoto(photo: BotanicalPhoto, content?: Blob): Promise<void>;
  readPhoto(id: string): Promise<Blob | string | undefined>;
  markPhotoForDeletion(id: string): Promise<BotanicalPhoto | undefined>;
  deletePhotoMetadata(id: string): Promise<void>;
  listReadyPhotoTransfers(ownerId: string, now: string, limit: number): Promise<BotanicalPhoto[]>;
  markPhotoTransferUploading(id: string, now: string): Promise<void>;
  markPhotoTransferUploaded(id: string, now: string): Promise<void>;
  markPhotoTransferFailed(id: string, errorCode: string, now: string): Promise<void>;
  retryFailedPhotoTransfers(ownerId: string, now: string): Promise<void>;
  listPendingPhotoDeletions(ownerId: string, limit: number): Promise<BotanicalPhoto[]>;
  getDashboardStatistics(): Promise<DashboardStatistics>;
  setSyncIdentity(userId: string | null): Promise<void>;
  getSyncIdentity(): Promise<string | undefined>;
  listReadySyncOperations(now: string, limit: number): Promise<SyncOperation[]>;
  retryFailedSyncOperations(ownerId: string, now: string): Promise<void>;
  markSyncOperationsSyncing(ids: string[]): Promise<void>;
  markSyncOperationsFailed(ids: string[], errorCode: string, now: string): Promise<void>;
  completeSyncOperations(results: PushOperationResult[], ownerId: string): Promise<void>;
  getSyncCursor(ownerId: string): Promise<string>;
  applyRemoteChanges(changes: RemoteChange[], ownerId: string, nextCursor: string): Promise<void>;
  getSyncSummary(ownerId: string): Promise<SyncSummary>;
  replaceCatalogPackage(packageId: string, version: number, species: BotanicalSpecies[]): Promise<void>;
  listCachedCatalogSpecies(search?: string): Promise<BotanicalSpecies[]>;
}

export const ETHNOBOTANY_REPOSITORY = new InjectionToken<EthnobotanyRepository>('ETHNOBOTANY_REPOSITORY');
