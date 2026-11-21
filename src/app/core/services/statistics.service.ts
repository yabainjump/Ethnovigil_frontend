import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { AGE_GROUP_OPTIONS } from '../models/age-groups';
import {
  BODY_SYSTEM_OPTIONS, EVOLUTION_OPTIONS, INFORMANT_PROFILE_OPTIONS, MIXTURE_STATUS_OPTIONS, ONSET_CATEGORY_OPTIONS, type Option,
  PLANT_PART_OPTIONS, PREPARATION_OPTIONS, ROUTE_OPTIONS, SEVERITY_OPTIONS, optionLabel,
} from '../models/field-vocabulary';
import type { BotanicalObservation } from '../models/observation.model';
import { toCsv } from '../export/csv';
import { computeFieldStatistics, type FieldStatistics, type FrequencyKey, type StatFilters, type StatObservation } from '../statistics/field-statistics';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';
import { DataExportService, timestamp, type SavedFile } from './data-export.service';

export type StatisticsScope = 'own' | 'study';
export interface StatisticsResult extends FieldStatistics { scope: StatisticsScope; generatedAt: string; offline: boolean }

/** Libellés des listes contrôlées par tableau; `null` : texte libre déjà libellé (termes, localités). */
export const FREQUENCY_LABELS: Record<FrequencyKey, readonly Option[] | null> = {
  terms: null, normalizedTerms: null, localities: null, bodySystems: BODY_SYSTEM_OPTIONS, plantParts: PLANT_PART_OPTIONS, preparations: PREPARATION_OPTIONS,
  routes: ROUTE_OPTIONS, mixtures: MIXTURE_STATUS_OPTIONS, informantProfiles: INFORMANT_PROFILE_OPTIONS, informantAgeGroups: AGE_GROUP_OPTIONS,
  patientAgeGroups: AGE_GROUP_OPTIONS, severities: SEVERITY_OPTIONS, evolutions: EVOLUTION_OPTIONS, onsetCategories: ONSET_CATEGORY_OPTIONS,
};

export const FREQUENCY_TITLES: Record<FrequencyKey, string> = {
  terms: 'Manifestations rapportées (termes)', normalizedTerms: 'Termes normalisés', bodySystems: 'Systèmes ou appareils', plantParts: 'Parties utilisées', preparations: 'Modes de préparation',
  routes: 'Voies d’administration', mixtures: 'Plante seule ou en mélange', localities: 'Localités', informantProfiles: 'Profil des informateurs',
  informantAgeGroups: 'Tranche d’âge des informateurs', patientAgeGroups: 'Tranche d’âge des personnes touchées', severities: 'Gravité rapportée',
  evolutions: 'Évolution', onsetCategories: 'Délai d’apparition',
};

const DENOMINATOR_OF: Record<FrequencyKey, 'manifestations' | 'uses' | 'sources' | 'observations'> = {
  terms: 'manifestations', normalizedTerms: 'manifestations', bodySystems: 'manifestations', severities: 'manifestations', evolutions: 'manifestations', onsetCategories: 'manifestations',
  patientAgeGroups: 'manifestations', plantParts: 'uses', preparations: 'uses', routes: 'uses', mixtures: 'uses', localities: 'observations',
  informantProfiles: 'sources', informantAgeGroups: 'sources',
};
export const DENOMINATOR_LABELS = { manifestations: 'manifestations', uses: 'usages', sources: 'sources', observations: 'observations' } as const;
export function denominatorOf(key: FrequencyKey): keyof typeof DENOMINATOR_LABELS { return DENOMINATOR_OF[key]; }

/** Libellé lisible d'une valeur de tableau de fréquence. */
export function frequencyLabel(key: FrequencyKey, value: string, label: string): string {
  const options = FREQUENCY_LABELS[key];
  if (options) return optionLabel(options, value);
  return label || (key === 'localities' ? 'Non renseignée' : key === 'normalizedTerms' ? 'Non normalisé' : value);
}

/**
 * Statistiques descriptives J6 (ADR-0023). « Mes fiches » est calculé sur l'appareil, hors ligne, avec les fiches de
 * l'identité connectée; « Toute l'étude » est demandé au serveur, réservé aux réviseurs et à l'administrateur.
 */
@Injectable({ providedIn: 'root' })
export class StatisticsService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  private readonly exporter = inject(DataExportService);

  canSeeStudy(): boolean { const role = this.auth.user()?.role; return role === 'reviewer' || role === 'admin'; }

  async compute(scope: StatisticsScope, filters: StatFilters): Promise<StatisticsResult> {
    if (scope === 'study') {
      let params = new HttpParams();
      for (const [key, value] of Object.entries(filters)) if (value) params = params.set(key, value);
      const result = await firstValueFrom(this.http.get<FieldStatistics & { scope: StatisticsScope; generatedAt: string }>(`${this.config.apiUrl()}/v1/statistics`,
        { headers: this.auth.authorizationHeaders, params }).pipe(timeout(20_000)));
      return { ...result, offline: false };
    }
    const bundles = await this.exporter.collectBundles();
    const statistics = computeFieldStatistics(bundles.map(({ survey }) => ({ id: survey.id, locality: survey.locality })),
      bundles.flatMap(({ observations }) => observations.map(statObservation)), filters);
    return { ...statistics, scope, generatedAt: new Date().toISOString(), offline: true };
  }

  /** Trois CSV au format long, prêts pour un logiciel statistique : fréquences, plantes, associations. */
  async exportCsv(result: StatisticsResult): Promise<SavedFile[]> {
    const stamp = timestamp(); const scope = result.scope === 'study' ? 'etude' : 'mes-fiches';
    const frequencies = toCsv(['Tableau', 'Valeur', 'Code', 'Effectif', 'Part', 'Dénominateur', 'Base'],
      (Object.keys(FREQUENCY_TITLES) as FrequencyKey[]).flatMap((key) => result.frequencies[key].map((item) => [FREQUENCY_TITLES[key],
        frequencyLabel(key, item.value, item.label), item.value, item.count, item.share, result.denominators[DENOMINATOR_OF[key]], DENOMINATOR_LABELS[DENOMINATOR_OF[key]]])));
    const plants = toCsv(['Plante', 'Base du nom', 'Observations', 'Observations avec manifestation', 'Manifestations rapportées'],
      result.plants.map((plant) => [plant.label, plant.basis === 'scientific' ? 'Nom scientifique présumé' : 'Nom local', plant.observations, plant.observationsWithManifestation, plant.manifestations]));
    const associations = toCsv(['Plante', 'Type', 'Valeur', 'Effectif'], [
      ...result.systemAssociations.map((item) => [item.plantLabel, 'Système ou appareil', optionLabel(BODY_SYSTEM_OPTIONS, item.value), item.count]),
      ...result.termAssociations.map((item) => [item.plantLabel, 'Terme rapporté', item.label, item.count]),
    ]);
    const files: Array<[string, string]> = [[`ethnovigil-statistiques-frequences-${scope}-${stamp}.csv`, frequencies],
      [`ethnovigil-statistiques-plantes-${scope}-${stamp}.csv`, plants], [`ethnovigil-statistiques-associations-${scope}-${stamp}.csv`, associations]];
    const saved: SavedFile[] = [];
    for (const [filename, content] of files) saved.push(await this.exporter.saveCsv(filename, content));
    return saved;
  }
}

function statObservation(item: BotanicalObservation): StatObservation {
  return {
    id: item.id, surveyId: item.surveyId, localName: item.localName, presumedScientificName: item.presumedScientificName,
    identificationStatus: item.identificationStatus,
    uses: item.uses.map((use) => ({ plantParts: use.plantParts, preparationMethods: use.preparationMethods, administrationRoutes: use.administrationRoutes, mixtureStatus: use.mixtureStatus })),
    sources: item.sources.map((source) => ({ respondentAlias: source.respondentAlias, informantProfile: source.informantProfile, informantAgeGroup: source.informantAgeGroup })),
    adverseEvents: item.adverseEvents.map((event) => ({ reportedTerm: event.reportedTerm, normalizedTerm: event.normalizedTerm, normalizationStatus: event.normalizationStatus, bodySystems: event.bodySystems, severity: event.severity,
      evolution: event.evolution, onsetCategory: event.onsetCategory, patientAgeGroup: event.patientAgeGroup })),
  };
}
