import {
  AGE_UNIT_OPTIONS, BODY_SYSTEM_OPTIONS, CONCOMITANT_STATUS_OPTIONS, CONCOMITANT_TYPE_OPTIONS, CONSEQUENCE_OPTIONS, CONTINUATION_OPTIONS,
  DOSE_COMPARISON_OPTIONS, DOSE_STATUS_OPTIONS, DOSE_UNIT_OPTIONS, EVOLUTION_OPTIONS, HARVEST_PLACE_OPTIONS, HARVEST_SEASON_OPTIONS, INFORMANT_PROFILE_OPTIONS,
  KNOWLEDGE_ANSWER_OPTIONS, MIXTURE_FREQUENCY_OPTIONS, NORMALIZATION_ACTOR_OPTIONS, NORMALIZATION_STATUS_OPTIONS, MIXTURE_STATUS_OPTIONS, MIXTURE_SUBSTANCE_OPTIONS, ONSET_CATEGORY_OPTIONS, type Option,
  PLANT_ORIGIN_OPTIONS, PLANT_PART_OPTIONS, PREPARATION_OPTIONS, RECHALLENGE_OPTIONS, ROUTE_OPTIONS, SEVERITY_OPTIONS, SEX_OPTIONS,
  YES_NO_UNKNOWN_OPTIONS, optionLabel,
} from '../models/field-vocabulary';
import { AGE_GROUP_OPTIONS } from '../models/age-groups';
import type { BotanicalObservation, EthnobotanicalUse } from '../models/observation.model';
import type { Survey } from '../models/survey.model';
import { type CsvValue, toCsv } from './csv';

export type CoordinatePrecision = 'excluded' | 'rounded' | 'exact';
export type DatasetKey = 'surveys' | 'observations' | 'uses' | 'adverse-events' | 'sources';
/** Âges (ADR-0021) : la tranche par défaut, l’âge réel seulement sur choix explicite. */
export type AgeExport = 'group' | 'exact' | 'excluded';

export interface ExportOptions {
  coordinates: CoordinatePrecision;
  includeRespondentAliases: boolean;
  ages: AgeExport;
  /** Sexe, grossesse et allaitement : exclus par défaut des jeux partagés. */
  includeSensitiveHealth: boolean;
}

export const DEFAULT_EXPORT_OPTIONS: ExportOptions = { coordinates: 'excluded', includeRespondentAliases: true, ages: 'group', includeSensitiveHealth: false };

export interface SurveyBundle { survey: Survey; observations: BotanicalObservation[] }
export interface ExportedDataset { key: DatasetKey; filename: string; rowCount: number; content: string }

export const DATASETS: ReadonlyArray<readonly [DatasetKey, string]> = [
  ['adverse-events', 'Manifestations rapportées'], ['uses', 'Usages'], ['observations', 'Observations'], ['surveys', 'Enquêtes'], ['sources', 'Sources'],
];

const STATUS: Record<string, string> = { draft: 'Brouillon', completed: 'Terminée', archived: 'Archivée' };
const IDENTIFICATION: Record<string, string> = { unknown: 'Inconnue', provisional: 'Provisoire', confirmed: 'Confirmée' };
const CERTAINTY: Record<string, string> = { unknown: 'Inconnue', low: 'Faible', medium: 'Moyenne', high: 'Élevée' };
const CONSENT: Record<string, string> = { 'not-applicable': 'Non applicable', obtained: 'Obtenu', refused: 'Refusé', 'not-documented': 'Non documenté' };
const SOURCE_TYPE: Record<string, string> = { 'direct-observation': 'Observation directe', interview: 'Entretien', literature: 'Littérature', other: 'Autre' };

const labels = (options: readonly Option[], values: readonly string[]) => values.map((value) => optionLabel(options, value)).join(' | ');
const MONTHS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** Colonnes facultatives : absentes de l’en-tête et des lignes quand l’option est désactivée. */
const when = <T>(enabled: boolean, ...values: T[]): T[] => enabled ? values : [];

export function buildDataset(key: DatasetKey, bundles: readonly SurveyBundle[], options: ExportOptions, stamp: string): ExportedDataset {
  const [headers, rows] = BUILDERS[key](bundles, options);
  return { key, filename: `ethnovigil-${key}-${stamp}.csv`, rowCount: rows.length, content: toCsv(headers, rows) };
}

export function coordinate(value: number | undefined, precision: CoordinatePrecision): number | null {
  if (value === undefined || precision === 'excluded') return null;
  return precision === 'rounded' ? Math.round(value * 100) / 100 : value;
}

type Builder = (bundles: readonly SurveyBundle[], options: ExportOptions) => [string[], CsvValue[][]];

const BUILDERS: Record<DatasetKey, Builder> = {
  surveys: (bundles) => [
    ['Code enquête', 'Titre', 'Enquêteur', 'Région', 'Département', 'Arrondissement', 'Localité', 'Objectif', 'Statut', 'Observations', 'Créée le', 'Modifiée le', 'Notes'],
    bundles.map(({ survey, observations }) => [survey.code, survey.title, survey.investigatorName, survey.region, survey.department, survey.subdivision,
      survey.locality, survey.objective, STATUS[survey.status] ?? survey.status, observations.length, survey.createdAt, survey.updatedAt, survey.generalNotes]),
  ],
  observations: (bundles, options) => [
    ['Code enquête', 'Identifiant observation', 'Créée le', 'Nom local', 'Langue', 'Autres noms', 'Nom scientifique présumé', 'Famille', 'Certitude', 'Statut identification',
      'Origine de la plante', 'N° de fiche', 'Lieu de récolte', 'Village ou lieu-dit', 'Période de récolte', 'Mois de récolte', 'Habitat observé', 'État de la plante', 'Latitude', 'Longitude', 'Précision GPS (m)', 'Usages', 'Manifestations rapportées', 'Photographies', 'Notes'],
    bundles.flatMap(({ survey, observations }) => observations.map((item) => [survey.code, item.id, item.createdAt, item.localName, item.localNameLanguage,
      item.otherLocalNames.join(' | '), item.presumedScientificName, item.botanicalFamily, CERTAINTY[item.identificationCertainty] ?? item.identificationCertainty,
      IDENTIFICATION[item.identificationStatus] ?? item.identificationStatus, labels(PLANT_ORIGIN_OPTIONS, item.plantOrigins),
      item.formNumber, labels(HARVEST_PLACE_OPTIONS, item.harvestPlaces), item.harvestVillage, optionLabel(HARVEST_SEASON_OPTIONS, item.harvestSeason),
      item.harvestMonth ? MONTHS[item.harvestMonth - 1] : '', item.observedHabitat, item.plantCondition,
      coordinate(item.location?.latitude, options.coordinates), coordinate(item.location?.longitude, options.coordinates),
      options.coordinates === 'exact' ? item.location?.accuracy ?? null : null, item.uses.length, item.adverseEvents.length, item.photos.length, item.additionalNotes])),
  ],
  uses: (bundles) => [
    ['Code enquête', 'Identifiant observation', 'Nom local', 'Nom scientifique présumé', 'Identifiant usage', 'Catégorie', 'Indication rapportée', 'Parties utilisées',
      'Partie (texte libre)', 'Modes de préparation', 'Préparation déclarée', 'Voies d’administration', 'Administration déclarée', 'Plante seule ou en mélange', 'Plantes associées', 'Substances associées', 'Fréquence du mélange', 'Information sur la dose',
      'Quantité de plante', 'Quantité préparée', 'Quantité administrée', 'Unité', 'Quantité dans ses mots',
      'Fréquence', 'Durée d’utilisation', 'Précautions', 'Notes'],
    bundles.flatMap(({ survey, observations }) => observations.flatMap((item) => item.uses.map((use) => [survey.code, item.id, item.localName, item.presumedScientificName,
      use.id, use.category, use.reportedIndication, labels(PLANT_PART_OPTIONS, use.plantParts), use.plantPart, labels(PREPARATION_OPTIONS, use.preparationMethods),
      use.reportedPreparation, labels(ROUTE_OPTIONS, use.administrationRoutes), use.reportedAdministration, optionLabel(MIXTURE_STATUS_OPTIONS, use.mixtureStatus),
      use.mixturePlants, labels(MIXTURE_SUBSTANCE_OPTIONS, use.mixtureSubstances), use.mixtureStatus === 'mixture' ? optionLabel(MIXTURE_FREQUENCY_OPTIONS, use.mixtureFrequency) : '',
      optionLabel(DOSE_STATUS_OPTIONS, use.doseStatus),
      use.plantQuantity, use.preparedQuantity, use.administeredAmount, optionLabel(DOSE_UNIT_OPTIONS, use.administeredUnit),
      use.administeredQuantity, use.reportedFrequency, use.useDuration, use.reportedPrecautions, use.notes]))),
  ],
  'adverse-events': (bundles, options) => [
    ['Code enquête', 'Région', 'Localité', 'Identifiant observation', 'Nom local', 'Nom scientifique présumé', 'Famille', 'Statut identification',
      'Identifiant usage lié', 'Indication de l’usage lié', 'Préparation de l’usage lié', 'Voie de l’usage lié',
      'Terme rapporté (verbatim)', 'Terme normalisé', 'Normalisation', 'Normalisé par', 'Terme proposé', 'Systèmes / appareils', 'Date ou période', 'Délai d’apparition', 'Délai précisé', 'Durée', 'Intensité perçue',
      'Quantité prise à l’effet', 'Unité', 'Dose au moment de l’effet', 'Par rapport à la dose habituelle', 'Prises avant l’effet', 'Durée du traitement (jours)',
      ...when(options.ages !== 'excluded', 'Tranche d’âge du patient'), ...when(options.ages === 'exact', 'Âge réel du patient'),
      ...when(options.includeSensitiveHealth, 'Femme enceinte', 'Mois de grossesse', 'Femme allaitante'),
      'Évolution', 'Arrêt ou poursuite', 'Nouvelle prise', 'Gravité rapportée', 'Conséquences', 'Précisions conséquences', 'Produits concomitants',
      'Détail des produits concomitants', 'Autres facteurs', 'Notes'],
    bundles.flatMap(({ survey, observations }) => observations.flatMap((item) => item.adverseEvents.map((event) => {
      const use: EthnobotanicalUse | undefined = item.uses.find((candidate) => candidate.id === event.relatedUseId);
      return [survey.code, survey.region, survey.locality, item.id, item.localName, item.presumedScientificName, item.botanicalFamily,
        IDENTIFICATION[item.identificationStatus] ?? item.identificationStatus, use?.id ?? '', use?.reportedIndication ?? '',
        use ? labels(PREPARATION_OPTIONS, use.preparationMethods) : '', use ? labels(ROUTE_OPTIONS, use.administrationRoutes) : '',
        event.reportedTerm, event.normalizedTerm, optionLabel(NORMALIZATION_STATUS_OPTIONS, event.normalizationStatus),
        optionLabel(NORMALIZATION_ACTOR_OPTIONS, event.normalizationBy), event.proposedTerm, event.bodySystems.length ? labels(BODY_SYSTEM_OPTIONS, event.bodySystems) : optionLabel(BODY_SYSTEM_OPTIONS, 'unclassified'),
        event.onsetPeriod, optionLabel(ONSET_CATEGORY_OPTIONS, event.onsetCategory), event.onsetDelay, event.duration, event.perceivedIntensity,
        event.doseAtEventAmount, optionLabel(DOSE_UNIT_OPTIONS, event.doseAtEventUnit),
        event.doseAtEvent, optionLabel(DOSE_COMPARISON_OPTIONS, event.doseComparison), event.intakesBeforeEvent, event.treatmentDurationDays,
        ...when<CsvValue>(options.ages !== 'excluded', optionLabel(AGE_GROUP_OPTIONS, event.patientAgeGroup)),
        ...when<CsvValue>(options.ages === 'exact', event.patientAgeValue === null ? '' : `${event.patientAgeValue} ${optionLabel(AGE_UNIT_OPTIONS, event.patientAgeUnit)}`),
        ...when<CsvValue>(options.includeSensitiveHealth, optionLabel(YES_NO_UNKNOWN_OPTIONS, event.pregnancy), event.pregnancyMonth, optionLabel(YES_NO_UNKNOWN_OPTIONS, event.breastfeeding)),
        optionLabel(EVOLUTION_OPTIONS, event.evolution), optionLabel(CONTINUATION_OPTIONS, event.plantContinuation), optionLabel(RECHALLENGE_OPTIONS, event.rechallenge),
        optionLabel(SEVERITY_OPTIONS, event.severity), labels(CONSEQUENCE_OPTIONS, event.consequences), event.consequenceNotes,
        optionLabel(CONCOMITANT_STATUS_OPTIONS, event.concomitantStatus),
        event.concomitantProducts.map((product) => `${optionLabel(CONCOMITANT_TYPE_OPTIONS, product.type)} : ${product.name}${product.notes ? ` (${product.notes})` : ''}`).join(' | '),
        event.otherFactors, event.notes];
    }))),
  ],
  sources: (bundles, options) => [
    ['Code enquête', 'Identifiant observation', 'Nom local', 'Type de source', 'Pseudonyme du répondant', 'Date de collecte', 'Consentement',
      'Profil de l’informateur', ...when(options.ages !== 'excluded', 'Tranche d’âge'), ...when(options.ages === 'exact', 'Âge réel (ans)'),
      ...when(options.includeSensitiveHealth, 'Sexe'), 'Plantes déconseillées chez la femme enceinte', 'Plantes citées (femme enceinte)',
      'Plantes déconseillées chez l’enfant', 'Plantes citées (enfant)', 'Provenance'],
    bundles.flatMap(({ survey, observations }) => observations.flatMap((item) => item.sources.map((source) => [survey.code, item.id, item.localName,
      SOURCE_TYPE[source.type] ?? source.type, options.includeRespondentAliases ? source.respondentAlias : '', source.collectedAt, CONSENT[source.consent] ?? source.consent,
      optionLabel(INFORMANT_PROFILE_OPTIONS, source.informantProfile), ...when<CsvValue>(options.ages !== 'excluded', optionLabel(AGE_GROUP_OPTIONS, source.informantAgeGroup)),
      ...when<CsvValue>(options.ages === 'exact', source.informantAgeYears), ...when<CsvValue>(options.includeSensitiveHealth, optionLabel(SEX_OPTIONS, source.informantSex)),
      optionLabel(KNOWLEDGE_ANSWER_OPTIONS, source.pregnancyAdvice), source.pregnancyAdvicePlants, optionLabel(KNOWLEDGE_ANSWER_OPTIONS, source.childAdvice),
      source.childAdvicePlants, source.provenanceNotes]))),
  ],
};
