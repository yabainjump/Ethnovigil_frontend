import { computed, inject, Injectable, signal } from '@angular/core';
import { ETHNOBOTANY_REPOSITORY } from '../data/ethnobotany.repository';
import { normalizeAdverseEvent, normalizeObservationAggregate, normalizeSource, normalizeUse, type AdverseEvent, type BotanicalObservation, type ObservationInput } from '../models/observation.model';
import type { DashboardStatistics, Survey, SurveyFilters, SurveyInput, SurveyStatus } from '../models/survey.model';
import { SyncTriggerService } from './sync-engine.service';

export interface SurveyCreationIdentity { id: string; code: string }

@Injectable({ providedIn: 'root' })
export class SurveyStoreService {
  readonly repository = inject(ETHNOBOTANY_REPOSITORY);
  private readonly syncTrigger = inject(SyncTriggerService);
  private readonly surveysState = signal<Survey[]>([]);
  private readonly statisticsState = signal<DashboardStatistics>({ surveyCount: 0, completedSurveyCount: 0, draftSurveyCount: 0, observationCount: 0, distinctPlantCount: 0, adverseEventCount: 0 });
  private readonly loadingState = signal(false);
  private readonly errorState = signal<string | null>(null);
  readonly surveys = this.surveysState.asReadonly();
  readonly statistics = this.statisticsState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly recentSurveys = computed(() => this.surveysState().slice(0, 3));

  async refresh(filters: SurveyFilters = {}): Promise<void> {
    this.loadingState.set(true);
    this.errorState.set(null);
    try {
      const [surveys, statistics] = await Promise.all([this.repository.listSurveys(filters), this.repository.getDashboardStatistics()]);
      this.surveysState.set(surveys);
      this.statisticsState.set(statistics);
    } catch {
      this.errorState.set('Les données locales ne sont pas accessibles.');
    } finally {
      this.loadingState.set(false);
    }
  }

  findById(id: string): Promise<Survey | undefined> { return this.repository.findSurveyById(id); }
  listObservations(surveyId: string): Promise<BotanicalObservation[]> { return this.repository.listObservations(surveyId); }
  findObservation(id: string): Promise<BotanicalObservation | undefined> { return this.repository.findObservationById(id); }

  async saveSurvey(input: SurveyInput, existing?: Survey, creationIdentity?: SurveyCreationIdentity): Promise<Survey> {
    const now = new Date().toISOString();
    const identity = creationIdentity ?? this.createIdentity();
    const survey: Survey = {
      id: existing?.id ?? identity.id, code: existing?.code ?? identity.code, createdAt: existing?.createdAt ?? now,
      updatedAt: now, status: existing?.status ?? 'draft', observationCount: existing?.observationCount ?? 0,
      revision: (existing?.revision ?? 0) + 1, syncStatus: existing?.syncStatus ?? 'local-only', legacyId: existing?.legacyId,
      ...cleanSurveyInput(input),
    };
    if (existing) {
      await this.repository.updateSurvey(survey);
    } else {
      const previouslyInserted = await this.repository.findSurveyById(survey.id);
      if (previouslyInserted) await this.repository.updateSurvey({ ...survey, createdAt: previouslyInserted.createdAt, code: previouslyInserted.code });
      else await this.repository.createSurvey(survey);
    }
    const inserted = await this.repository.findSurveyById(survey.id);
    if (!inserted) throw new Error('Survey insert verification failed');
    await this.refresh();
    if (this.errorState()) throw new Error('Survey refresh failed after persistence');
    this.syncTrigger.request();
    return inserted;
  }

  async setStatus(id: string, status: SurveyStatus): Promise<void> {
    await this.repository.setSurveyStatus(id, status, new Date().toISOString());
    await this.refresh();
    this.syncTrigger.request();
  }

  async saveObservation(input: ObservationInput, existing?: BotanicalObservation): Promise<BotanicalObservation> {
    const now = new Date().toISOString();
    const id = existing?.id ?? crypto.randomUUID();
    await this.assertUniqueFormNumber(input.surveyId, input.formNumber, id);
    // Un identifiant porté par le formulaire reste stable même si un usage précédent est retiré.
    const uses = input.uses.map((item, index) => normalizeUse({ ...item, id: item.id ?? existing?.uses[index]?.id ?? crypto.randomUUID(), observationId: id }));
    const observation: BotanicalObservation = normalizeObservationAggregate({
      ...input, id, createdAt: existing?.createdAt ?? now, updatedAt: now, revision: (existing?.revision ?? 0) + 1,
      syncStatus: existing?.syncStatus ?? 'local-only', photos: existing?.photos ?? [],
      location: input.location ? { ...input.location, observationId: id } : undefined,
      uses,
      adverseEvents: consistentAdverseEvents(input.adverseEvents, new Set(uses.map((item) => item.id)), id),
      sources: input.sources.map((item, index) => normalizeSource({ ...item, id: existing?.sources[index]?.id ?? crypto.randomUUID(), observationId: id })),
    });
    existing ? await this.repository.updateObservation(observation) : await this.repository.createObservation(observation);
    await this.refresh();
    this.syncTrigger.request();
    return observation;
  }

  /** Le numéro de fiche papier est facultatif, mais unique dans une enquête (ADR-0021). */
  private async assertUniqueFormNumber(surveyId: string, formNumber: string, observationId: string): Promise<void> {
    const wanted = formNumber.trim().toLocaleLowerCase('fr');
    if (!wanted) return;
    const siblings = await this.repository.listObservations(surveyId);
    if (siblings.some((item) => item.id !== observationId && !item.deletedAt && item.formNumber.trim().toLocaleLowerCase('fr') === wanted)) {
      throw new DuplicateFormNumberError();
    }
  }

  createCode(): string { return `ENQ-${new Date().getFullYear()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}`; }
  createIdentity(): SurveyCreationIdentity { return { id: crypto.randomUUID(), code: this.createCode() }; }
}

function cleanSurveyInput(input: SurveyInput): SurveyInput {
  return {
    title: input.title.trim(), investigatorName: input.investigatorName.trim(), region: input.region.trim(), department: input.department.trim(),
    subdivision: input.subdivision.trim(), locality: input.locality.trim(), objective: input.objective.trim(), generalNotes: input.generalNotes.trim(),
  };
}

/**
 * Applique localement les règles de cohérence vérifiées par l'API (ADR-0019), afin qu'une
 * opération d'outbox ne soit jamais rejetée pour une référence ou une combinaison impossible.
 */
export function consistentAdverseEvents(events: ObservationInput['adverseEvents'], useIds: Set<string>, observationId: string): AdverseEvent[] {
  return events.filter((item) => item.reportedTerm.trim()).map((item) => {
    const consequences = item.consequences.includes('none') && item.consequences.length > 1 ? item.consequences.filter((value) => value !== 'none') : item.consequences;
    return normalizeAdverseEvent({
      ...item, id: item.id ?? crypto.randomUUID(), observationId, reportedTerm: item.reportedTerm.trim(), consequences,
      relatedUseId: item.relatedUseId && useIds.has(item.relatedUseId) ? item.relatedUseId : null,
      concomitantProducts: item.concomitantStatus === 'reported' ? item.concomitantProducts.filter((product) => product.name.trim()) : [],
    });
  });
}

export class DuplicateFormNumberError extends Error {
  constructor() { super('Ce numéro de fiche est déjà utilisé dans cette enquête.'); }
}
