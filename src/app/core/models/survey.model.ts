export type SurveyStatus = 'draft' | 'completed' | 'archived';
export type SyncStatus = 'local-only' | 'pending' | 'syncing' | 'synced' | 'failed' | 'conflict';

export interface Survey {
  id: string;
  code: string;
  title: string;
  investigatorName: string;
  createdAt: string;
  updatedAt: string;
  region: string;
  department: string;
  subdivision: string;
  locality: string;
  objective: string;
  generalNotes: string;
  status: SurveyStatus;
  observationCount: number;
  revision: number;
  syncStatus: SyncStatus;
  serverRevision?: number;
  syncOwnerId?: string;
  deletedAt?: string;
  legacyId?: string;
}

export type SurveyInput = Pick<Survey,
  'title' | 'investigatorName' | 'region' | 'department' | 'subdivision' |
  'locality' | 'objective' | 'generalNotes'>;

export interface SurveyFilters {
  query?: string;
  status?: SurveyStatus | 'all';
}

export interface DashboardStatistics {
  surveyCount: number;
  completedSurveyCount: number;
  draftSurveyCount: number;
  observationCount: number;
  distinctPlantCount: number;
  adverseEventCount: number;
}
