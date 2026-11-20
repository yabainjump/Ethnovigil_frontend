import { normalizeObservationAggregate, type BotanicalObservation, type InformationSource, type ObservationLocation } from '../models/observation.model';
import type { Survey, SurveyStatus } from '../models/survey.model';
import type { SurveyBundle } from './survey-datasets';

/** Contenu en clair d’une sauvegarde, avant chiffrement (ADR-0020). */
export const BACKUP_DATA_FORMAT = 'ethnovigil-data';
/** Version 2 : champs de la fiche terrain J5.3 (ADR-0021). La version 1 (J5.2) reste restaurable. */
export const BACKUP_DATA_VERSION = 2;
const READABLE_DATA_VERSIONS: readonly number[] = [1, 2];
const MAX_SURVEYS = 10_000;
const MAX_OBSERVATIONS = 100_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface BackupData {
  format: typeof BACKUP_DATA_FORMAT;
  version: typeof BACKUP_DATA_VERSION;
  exportedAt: string;
  surveys: Survey[];
  observations: BotanicalObservation[];
}

export class BackupDataError extends Error {}

export function buildBackupData(bundles: readonly SurveyBundle[]): BackupData {
  return {
    format: BACKUP_DATA_FORMAT, version: BACKUP_DATA_VERSION, exportedAt: new Date().toISOString(),
    surveys: bundles.map(({ survey }) => detachSurvey(survey)),
    // Les octets des photographies ne sont pas sauvegardés : seules les fiches le sont.
    observations: bundles.flatMap(({ observations }) => observations.map((item) => detachObservation(item))),
  };
}

/** Valide et normalise un contenu déchiffré; rien n’est écrit tant que l’ensemble n’est pas valide. */
export function parseBackupData(value: unknown): BackupData {
  const data = value as Partial<BackupData> | null;
  if (!data || data.format !== BACKUP_DATA_FORMAT || !READABLE_DATA_VERSIONS.includes(Number(data.version))) throw new BackupDataError('Contenu de sauvegarde non reconnu.');
  if (!Array.isArray(data.surveys) || !Array.isArray(data.observations)) throw new BackupDataError('Contenu de sauvegarde incomplet.');
  if (data.surveys.length > MAX_SURVEYS || data.observations.length > MAX_OBSERVATIONS) throw new BackupDataError('Sauvegarde trop volumineuse.');
  const surveys = data.surveys.map(parseSurvey);
  const surveyIds = new Set(surveys.map((item) => item.id));
  if (surveyIds.size !== surveys.length) throw new BackupDataError('Identifiants d’enquête dupliqués.');
  const observations = data.observations.map(parseObservation);
  if (new Set(observations.map((item) => item.id)).size !== observations.length) throw new BackupDataError('Identifiants d’observation dupliqués.');
  if (observations.some((item) => !surveyIds.has(item.surveyId))) throw new BackupDataError('Une observation référence une enquête absente de la sauvegarde.');
  return { format: BACKUP_DATA_FORMAT, version: BACKUP_DATA_VERSION, exportedAt: str(data.exportedAt, 40), surveys, observations };
}

function detachSurvey(survey: Survey): Survey {
  return { ...survey, observationCount: 0, syncStatus: 'local-only', serverRevision: undefined, syncOwnerId: undefined, deletedAt: undefined };
}

function detachObservation(observation: BotanicalObservation): BotanicalObservation {
  return { ...observation, photos: [], syncStatus: 'local-only', serverRevision: undefined, syncOwnerId: undefined, deletedAt: undefined };
}

function parseSurvey(raw: unknown): Survey {
  const item = record(raw);
  const status: SurveyStatus = item['status'] === 'completed' || item['status'] === 'archived' ? item['status'] : 'draft';
  const survey: Survey = {
    id: uuid(item['id']), code: required(item['code'], 64), title: required(item['title'], 200), investigatorName: str(item['investigatorName'], 160),
    createdAt: date(item['createdAt']), updatedAt: date(item['updatedAt']), region: str(item['region'], 120), department: str(item['department'], 120),
    subdivision: str(item['subdivision'], 120), locality: str(item['locality'], 160), objective: str(item['objective'], 4000), generalNotes: str(item['generalNotes'], 10_000),
    status, observationCount: 0, revision: positive(item['revision']), syncStatus: 'local-only',
  };
  const legacyId = str(item['legacyId'], 64);
  return legacyId ? { ...survey, legacyId } : survey;
}

function parseObservation(raw: unknown): BotanicalObservation {
  const item = record(raw);
  const id = uuid(item['id']);
  const sources = (Array.isArray(item['sources']) ? item['sources'] : []).slice(0, 100).map((value) => {
    const source = record(value);
    // Les champs J5.3 sont repris tels quels puis bornés par normalizeObservationAggregate.
    return { ...(source as Partial<InformationSource>), id: uuid(source['id']), observationId: id, type: str(source['type'], 24) as InformationSource['type'], respondentAlias: str(source['respondentAlias'], 120),
      collectedAt: date(source['collectedAt']), consent: str(source['consent'], 24) as InformationSource['consent'], provenanceNotes: str(source['provenanceNotes'], 4000) };
  });
  const rawLocation = item['location'] ? record(item['location']) : undefined;
  let location: ObservationLocation | undefined;
  if (rawLocation) {
    const latitude = Number(rawLocation['latitude']); const longitude = Number(rawLocation['longitude']);
    if (Number.isFinite(latitude) && Number.isFinite(longitude) && Math.abs(latitude) <= 90 && Math.abs(longitude) <= 180)
      location = { observationId: id, latitude, longitude, accuracy: optionalNumber(rawLocation['accuracy']), altitude: optionalNumber(rawLocation['altitude']),
        capturedAt: date(rawLocation['capturedAt']), acquisitionMode: rawLocation['acquisitionMode'] === 'automatic' ? 'automatic' : 'manual', notes: str(rawLocation['notes'], 2000) };
  }
  const uses = (Array.isArray(item['uses']) ? item['uses'] : []).slice(0, 100).map((value) => ({ ...record(value), id: uuid(record(value)['id']), observationId: id }));
  const adverseEvents = (Array.isArray(item['adverseEvents']) ? item['adverseEvents'] : []).map((value) => ({ ...record(value), id: uuid(record(value)['id']), observationId: id }));
  const observation = normalizeObservationAggregate({
    ...(item as unknown as BotanicalObservation), id, surveyId: uuid(item['surveyId']), createdAt: date(item['createdAt']), updatedAt: date(item['updatedAt']),
    localName: required(item['localName'], 160), localNameLanguage: str(item['localNameLanguage'], 80), presumedScientificName: str(item['presumedScientificName'], 200),
    botanicalFamily: str(item['botanicalFamily'], 160), otherLocalNames: (Array.isArray(item['otherLocalNames']) ? item['otherLocalNames'] : []).slice(0, 30).map((name) => str(name, 160)).filter(Boolean),
    identificationNotes: str(item['identificationNotes'], 4000), generalDescription: str(item['generalDescription'], 10_000), leavesDescription: str(item['leavesDescription'], 10_000),
    flowersDescription: str(item['flowersDescription'], 10_000), fruitsDescription: str(item['fruitsDescription'], 10_000), barkOrStemDescription: str(item['barkOrStemDescription'], 10_000),
    rootsDescription: str(item['rootsDescription'], 10_000), observedHabitat: str(item['observedHabitat'], 4000), plantCondition: str(item['plantCondition'], 2000),
    additionalNotes: str(item['additionalNotes'], 10_000), revision: positive(item['revision']), syncStatus: 'local-only', photos: [],
    sources: sources as InformationSource[], location,
    uses: uses as unknown as BotanicalObservation['uses'], adverseEvents: adverseEvents as unknown as BotanicalObservation['adverseEvents'],
    serverRevision: undefined, syncOwnerId: undefined, deletedAt: undefined,
  });
  return { ...observation, adverseEvents: observation.adverseEvents.filter((event) => event.reportedTerm.trim()) };
}

function record(value: unknown): Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new BackupDataError('Enregistrement de sauvegarde invalide.');
  return value as Record<string, unknown>;
}
function str(value: unknown, max: number): string { return typeof value === 'string' ? value.slice(0, max) : ''; }
function required(value: unknown, max: number): string { const text = str(value, max).trim(); if (!text) throw new BackupDataError('Champ obligatoire manquant dans la sauvegarde.'); return text; }
function uuid(value: unknown): string { if (typeof value !== 'string' || !UUID.test(value)) throw new BackupDataError('Identifiant invalide dans la sauvegarde.'); return value; }
function date(value: unknown): string { return typeof value === 'string' && !Number.isNaN(Date.parse(value)) ? new Date(value).toISOString() : new Date().toISOString(); }
function positive(value: unknown): number { const parsed = Number(value); return Number.isInteger(parsed) && parsed > 0 ? parsed : 1; }
function optionalNumber(value: unknown): number | undefined { const parsed = Number(value); return value === null || value === undefined || !Number.isFinite(parsed) ? undefined : parsed; }
