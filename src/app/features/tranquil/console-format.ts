/**
 * Libellés et formats de la console (ADR-0032). Un code inconnu n'est jamais masqué : il s'affiche tel quel, pour
 * qu'une nouvelle action du journal reste lisible sans attendre une mise à jour de cette table.
 */

const LONG_DATE = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
const LONG_DATE_TIME = new Intl.DateTimeFormat('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : LONG_DATE.format(date);
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '—' : LONG_DATE_TIME.format(date);
}

/** « 9 jours d'attente », avec l'accord du pluriel. */
export function formatWaiting(days: number | null): string {
  if (days === null) return '—';
  if (days === 0) return "moins d'un jour";
  return days === 1 ? "1 jour d'attente" : `${days} jours d'attente`;
}

/** Mot accordé : en français, zéro reste au singulier (« 0 conflit », « 2 conflits »). */
export function pluralWord(count: number, singular: string, many?: string): string {
  return count >= 2 ? many ?? `${singular}s` : singular;
}

/** Nombre et mot accordés ensemble : « 1 administrateur », « 3 administrateurs ». */
export function plural(count: number, singular: string, many?: string): string {
  return `${count} ${pluralWord(count, singular, many)}`;
}

const ROLES: Record<string, string> = { collector: 'Enquêteur', reviewer: 'Réviseur', admin: 'Administrateur' };
export function roleLabel(role: string): string { return ROLES[role] ?? role; }

const STATUSES: Record<string, string> = {
  pending: 'En attente', running: 'En cours', failed: 'En échec', cancelled: 'Annulée',
  completed: 'Terminée', awaiting_validation: 'À valider', awaiting_results: 'Attente de résultats',
  importing: 'Lecture du fichier', draft: 'Brouillon', validated: 'Validée', retired: 'Retirée',
  published: 'Publié',
};
export function statusLabel(status: string): string { return STATUSES[status] ?? status; }

const ENTITIES: Record<string, string> = {
  user: 'Compte', user_profile: 'Profil', survey: 'Enquête', observation: 'Observation',
  species: "Fiche d'espèce", botanical_species: "Fiche d'espèce", accreditation: 'Accréditation',
  locality: 'Localité', normalized_term: 'Terme normalisé', insilico_settings: "Quotas d'analyses",
  insilico_analysis: 'Analyse in silico', toxicity_submission: 'Lot de prédictions',
  toxicity_prediction: 'Prédiction de toxicité', species_metabolite_evidence: 'Preuve molécule–plante',
  species_report: 'Rapport', identification: 'Identification', identification_proposal: 'Identification',
  catalog_package: 'Paquet de catalogue', catalog_review: 'Revue du catalogue',
  scientific_import: 'Import scientifique', scientific_enrichment: 'Enrichissement scientifique',
  botanical_photo: 'Photographie', ai_dataset_asset: 'Jeu de données IA',
};
export function entityLabel(type: string): string { return ENTITIES[type] ?? type; }

const ACTIONS: Record<string, string> = {
  update: 'Modification', updated: 'Modification', password_change: 'Changement de mot de passe',
  account_deactivated: 'Compte désactivé', account_reactivated: 'Compte réactivé', register: 'Inscription',
  sync_upsert: 'Fiche synchronisée', sync_delete: 'Fiche supprimée', delete: 'Suppression',
  validation_validated: 'Fiche validée', validation_draft: 'Remise en brouillon', validation_retired: 'Fiche retirée',
  created: 'Création', added: 'Ajout', proposed: 'Proposition', submitted: 'Dépôt',
  requested: 'Demande', cancel_requested: 'Annulation demandée',
  accepted: 'Accepté', validated: 'Validé', confirmed: 'Confirmé', verified: 'Vérifié',
  batch_accepted: 'Lot accepté', assertion_accepted: 'Affirmation acceptée',
  source_accepted: 'Référence acceptée', enrichment_accepted: 'Enrichissement accepté',
  normalization_harmonized: 'Terme harmonisé', results_uploaded: 'Résultats déposés',
  report_generated: 'Rapport produit', report_validated: 'Rapport validé',
  upload: 'Dépôt de fichier', document_upload: 'Document déposé', photo_update: 'Photographie modifiée',
};

/** Les changements de rôle sont encodés `role_<avant>_to_<après>` : la table ne peut pas les énumérer. */
export function actionLabel(action: string): string {
  const roleChange = /^role_(\w+)_to_(\w+)$/.exec(action);
  if (roleChange) return `Rôle : ${roleLabel(roleChange[1])} → ${roleLabel(roleChange[2])}`;
  return ACTIONS[action] ?? action;
}

/**
 * Motifs de refus renvoyés par la synchronisation. Ils décrivent l'incohérence relevée dans la fiche, jamais son
 * contenu. Un code absent de cette table s'affiche tel quel.
 */
const SYNC_CODES: Record<string, string> = {
  forbidden: 'Fiche appartenant à un autre compte',
  invalid_payload: 'Fiche incomplète ou mal formée',
  server_missing: 'Fiche absente du serveur',
  conflict: 'Modifiée des deux côtés',
  revision_conflict: 'Modifiée des deux côtés',
  duplicate_form_number: 'Numéro de fiche déjà utilisé dans cette enquête',
  duplicate_use_id: 'Deux usages portent le même identifiant',
  duplicate_adverse_event_id: 'Deux manifestations portent le même identifiant',
  duplicate_concomitant_product_id: 'Deux produits concomitants portent le même identifiant',
  unknown_related_use: 'Manifestation rattachée à un usage absent de la fiche',
  unknown_normalized_term: 'Terme normalisé absent du dictionnaire',
  inconsistent_normalization: "État de normalisation incompatible avec le terme saisi",
  concomitant_products_without_report: 'Produits concomitants sans déclaration correspondante',
  contradictory_consequences: 'Conséquences contradictoires',
  mixture_details_without_mixture: 'Détails de mélange sans mélange déclaré',
  advice_plants_without_yes: 'Plantes conseillées sans conseil déclaré',
  contradictory_body_systems: 'Systèmes du corps contradictoires',
  inconsistent_body_system: 'Système du corps incompatible avec la liste',
  inconsistent_age_group: "Tranche d'âge incompatible avec l'âge saisi",
  invalid_patient_age: "Âge hors des limites admises",
  pregnancy_month_without_pregnancy: 'Mois de grossesse sans grossesse déclarée',
};
export function syncCodeLabel(code: string | null): string { return code ? SYNC_CODES[code] ?? code : '—'; }

export function entityTypeLabel(type: string): string {
  return type === 'survey' ? 'Enquête' : type === 'observation' ? 'Observation' : entityLabel(type);
}
