import {
  BODY_SYSTEM_OPTIONS, CONCOMITANT_STATUS_OPTIONS, CONCOMITANT_TYPE_OPTIONS, CONSEQUENCE_OPTIONS, CONTINUATION_OPTIONS, DOSE_STATUS_OPTIONS,
  EVOLUTION_OPTIONS, type Option, PLANT_ORIGIN_OPTIONS, PLANT_PART_OPTIONS, PREPARATION_OPTIONS, RECHALLENGE_OPTIONS, ROUTE_OPTIONS,
  SEVERITY_OPTIONS, optionLabel,
} from '../models/field-vocabulary';
import type { BotanicalObservation, EthnobotanicalUse } from '../models/observation.model';
import type { Survey } from '../models/survey.model';
import { type CsvValue, toCsv } from './csv';

export type CoordinatePrecision = 'excluded' | 'rounded' | 'exact';
export type DatasetKey = 'surveys' | 'observations' | 'uses' | 'adverse-events' | 'sources';

export interface ExportOptions {
  coordinates: CoordinatePrecision;
  includeRespondentAliases: boolean;
}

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
      'Origine de la plante', 'Habitat observé', 'État de la plante', 'Latitude', 'Longitude', 'Précision GPS (m)', 'Usages', 'Manifestations rapportées', 'Photographies', 'Notes'],
    bundles.flatMap(({ survey, observations }) => observations.map((item) => [survey.code, item.id, item.createdAt, item.localName, item.localNameLanguage,
      item.otherLocalNames.join(' | '), item.presumedScientificName, item.botanicalFamily, CERTAINTY[item.identificationCertainty] ?? item.identificationCertainty,
      IDENTIFICATION[item.identificationStatus] ?? item.identificationStatus, labels(PLANT_ORIGIN_OPTIONS, item.plantOrigins), item.observedHabitat, item.plantCondition,
      coordinate(item.location?.latitude, options.coordinates), coordinate(item.location?.longitude, options.coordinates),
      options.coordinates === 'exact' ? item.location?.accuracy ?? null : null, item.uses.length, item.adverseEvents.length, item.photos.length, item.additionalNotes])),
  ],
  uses: (bundles) => [
    ['Code enquête', 'Identifiant observation', 'Nom local', 'Nom scientifique présumé', 'Identifiant usage', 'Catégorie', 'Indication rapportée', 'Parties utilisées',
      'Partie (texte libre)', 'Modes de préparation', 'Préparation déclarée', 'Voies d’administration', 'Administration déclarée', 'Information sur la dose',
      'Quantité de plante', 'Quantité préparée', 'Quantité administrée', 'Fréquence', 'Durée d’utilisation', 'Précautions', 'Notes'],
    bundles.flatMap(({ survey, observations }) => observations.flatMap((item) => item.uses.map((use) => [survey.code, item.id, item.localName, item.presumedScientificName,
      use.id, use.category, use.reportedIndication, labels(PLANT_PART_OPTIONS, use.plantParts), use.plantPart, labels(PREPARATION_OPTIONS, use.preparationMethods),
      use.reportedPreparation, labels(ROUTE_OPTIONS, use.administrationRoutes), use.reportedAdministration, optionLabel(DOSE_STATUS_OPTIONS, use.doseStatus),
      use.plantQuantity, use.preparedQuantity, use.administeredQuantity, use.reportedFrequency, use.useDuration, use.reportedPrecautions, use.notes]))),
  ],
  'adverse-events': (bundles) => [
    ['Code enquête', 'Région', 'Localité', 'Identifiant observation', 'Nom local', 'Nom scientifique présumé', 'Famille', 'Statut identification',
      'Identifiant usage lié', 'Indication de l’usage lié', 'Préparation de l’usage lié', 'Voie de l’usage lié',
      'Terme rapporté (verbatim)', 'Système / appareil', 'Date ou période', 'Délai après la prise', 'Durée', 'Intensité perçue', 'Évolution',
      'Arrêt ou poursuite', 'Nouvelle prise', 'Gravité rapportée', 'Conséquences', 'Précisions conséquences', 'Produits concomitants',
      'Détail des produits concomitants', 'Autres facteurs', 'Notes'],
    bundles.flatMap(({ survey, observations }) => observations.flatMap((item) => item.adverseEvents.map((event) => {
      const use: EthnobotanicalUse | undefined = item.uses.find((candidate) => candidate.id === event.relatedUseId);
      return [survey.code, survey.region, survey.locality, item.id, item.localName, item.presumedScientificName, item.botanicalFamily,
        IDENTIFICATION[item.identificationStatus] ?? item.identificationStatus, use?.id ?? '', use?.reportedIndication ?? '',
        use ? labels(PREPARATION_OPTIONS, use.preparationMethods) : '', use ? labels(ROUTE_OPTIONS, use.administrationRoutes) : '',
        event.reportedTerm, optionLabel(BODY_SYSTEM_OPTIONS, event.bodySystem), event.onsetPeriod, event.onsetDelay, event.duration, event.perceivedIntensity,
        optionLabel(EVOLUTION_OPTIONS, event.evolution), optionLabel(CONTINUATION_OPTIONS, event.plantContinuation), optionLabel(RECHALLENGE_OPTIONS, event.rechallenge),
        optionLabel(SEVERITY_OPTIONS, event.severity), labels(CONSEQUENCE_OPTIONS, event.consequences), event.consequenceNotes,
        optionLabel(CONCOMITANT_STATUS_OPTIONS, event.concomitantStatus),
        event.concomitantProducts.map((product) => `${optionLabel(CONCOMITANT_TYPE_OPTIONS, product.type)} : ${product.name}${product.notes ? ` (${product.notes})` : ''}`).join(' | '),
        event.otherFactors, event.notes];
    }))),
  ],
  sources: (bundles, options) => [
    ['Code enquête', 'Identifiant observation', 'Nom local', 'Type de source', 'Pseudonyme du répondant', 'Date de collecte', 'Consentement', 'Provenance'],
    bundles.flatMap(({ survey, observations }) => observations.flatMap((item) => item.sources.map((source) => [survey.code, item.id, item.localName,
      SOURCE_TYPE[source.type] ?? source.type, options.includeRespondentAliases ? source.respondentAlias : '', source.collectedAt, CONSENT[source.consent] ?? source.consent,
      source.provenanceNotes]))),
  ],
};
