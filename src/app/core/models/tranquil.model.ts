/** Types de la console d'administration (ADR-0032). Effectifs, statuts et métadonnées : aucun contenu de fiche. */

export type ManagedRole = 'collector' | 'reviewer' | 'admin';

export interface TranquilOverview {
  accounts: { collectors: number; reviewers: number; admins: number; inactive: number };
  collection: { surveys: number; observations: number; photoErrors: number; validatedSpecies: number };
  reviews: { total: number; oldestWaitingDays: number | null };
  compute: { running: number; failed: number };
  sync: { conflicts: number; rejected: number };
}

export interface ReviewQueue {
  key: string;
  label: string;
  route: string;
  total: number;
  oldest: string | null;
  waitingDays: number | null;
}

export interface ManagedAccount {
  id: string;
  displayName: string;
  email: string | null;
  phoneE164: string | null;
  role: ManagedRole;
  active: boolean;
  verified: boolean;
  createdAt: string;
}

export interface AccountPage {
  items: ManagedAccount[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ComputeAnalysis {
  id: string;
  kind: string;
  status: string;
  speciesName: string | null;
  requestedByName: string | null;
  errorCode: string | null;
  createdAt: string;
}

export interface ComputeSubmission {
  id: string;
  tool: string;
  status: string;
  speciesName: string | null;
  requestedByName: string | null;
  moleculeCount: number;
  createdAt: string;
}

export interface SyncConflict {
  id: string;
  entityType: string;
  accountName: string | null;
  createdAt: string;
}

export interface RejectedOperation {
  operationId: string;
  entityType: string;
  accountName: string | null;
  code: string | null;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  createdAt: string;
  action: string;
  entityType: string;
  entityId: string;
  actorName: string | null;
}

export interface AuditPage {
  items: AuditEvent[];
  total: number;
  page: number;
  pageSize: number;
  entityTypes: string[];
}

/** Quotas d'analyses de l'application (ADR-0022). Sans rapport avec un fournisseur d'IA. */
export interface AnalysisQuotas {
  maxActivePerUser: number;
  maxDailyPerUser: number;
}

/**
 * Quotas de l'aide documentaire (ADR-0034, point 9). Extractions documentaires et synthèses sont comptées
 * ensemble : ce qu'il faut borner est la dépense chez le fournisseur d'IA, non le type d'appel. Ces bornes vivent
 * dans la même table de réglages que les quotas d'analyses, sur d'autres colonnes, et ne les remplacent pas : une
 * analyse in silico dépense du CPU, un appel d'IA dépense de l'argent.
 */
export interface AiAssistanceQuotas {
  maxActivePerUser: number;
  maxDailyPerUser: number;
}

/** Paquet du catalogue téléchargé par les téléphones pour la consultation hors ligne (ADR-0023). */
export interface CatalogPackageSummary {
  id: string;
  slug: string;
  name: string;
  description: string;
  scopeType: 'region' | 'family' | 'custom';
  filters: { region?: string; family?: string; genus?: string };
  version: number;
  status: 'draft' | 'published';
  itemCount: number;
  estimatedBytes: number;
  publishedAt: string | null;
}

/** Création d'un paquet : la portée choisit le filtre qui l'accompagne. */
export interface CatalogPackageInput {
  slug: string;
  name: string;
  description?: string;
  scopeType: 'region' | 'family' | 'custom';
  filters: { region?: string; family?: string; genus?: string };
}
