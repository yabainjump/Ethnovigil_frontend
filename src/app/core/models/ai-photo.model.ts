/**
 * J11 (ADR-0035) : identification assistée par photographie.
 *
 * Ce que le serveur rend n'est jamais une identification : c'est une liste de pistes, et l'écran doit la montrer
 * comme telle. Les fonctions pures de ce fichier décident de ce que l'écran affiche — y compris la raison pour
 * laquelle il n'affiche rien — et elles sont testées, parce que c'est là que se tiennent les garanties de l'ADR.
 */
export type PhotoIdentificationStatus = 'pending' | 'running' | 'completed' | 'failed';
export type PhotoIdentificationLevel = '' | 'hypothese_a_verifier' | 'plusieurs_genres_possibles' | 'photo_insuffisante';

export interface PhotoCandidate {
  name: string;
  supports: string;
  contradicts: string;
}

export interface PhotoIdentificationRun {
  id: string;
  photoId: string;
  status: PhotoIdentificationStatus;
  provider: string;
  model: string;
  modelVersion: string;
  level: PhotoIdentificationLevel;
  note: string;
  candidates: PhotoCandidate[];
  /** Candidats écartés par le serveur : un chiffre de confiance, un doublon, un nom sans appui. */
  discardedCount: number;
  /** Les segments de métadonnées retirés avant l'envoi, par leur nom. Jamais leur contenu. */
  removedMetadata: string[];
  sentBytes: number;
  safeMessage: string;
  createdAt: string;
  finishedAt: string | null;
}

export interface PhotoIdentificationOverview {
  provider: string;
  model: string;
  /** Faux quand aucune clé n'est configurée côté serveur : la fonction est alors absente de l'écran. */
  available: boolean;
  maxCandidates: number;
  /** Les types de photographie que le serveur accepte d'envoyer (point 1 de l'ADR). */
  botanicalViews: string[];
  /** L'avertissement du point 9. Il vient du serveur pour qu'on ne puisse pas afficher une réponse sans lui. */
  warning: string;
  quota: { maxActivePerUser: number; maxDailyPerUser: number; active: number; daily: number };
  runs: PhotoIdentificationRun[];
}

export const PHOTO_LEVEL_LABELS: Record<PhotoIdentificationLevel, string> = {
  '': '',
  hypothese_a_verifier: 'Hypothèse à vérifier',
  plusieurs_genres_possibles: 'Plusieurs genres possibles',
  photo_insuffisante: 'Photo insuffisante',
};

/** Les vues, en français. Même vocabulaire que le formulaire d'observation, qui les propose à la prise de vue. */
export const PHOTO_VIEW_LABELS: Record<string, string> = {
  'whole-plant': 'Plante entière', leaf: 'Feuille', flower: 'Fleur', fruit: 'Fruit', bark: 'Écorce',
  root: 'Racine', other: 'Autre',
};

export const PHOTO_STATUS_LABELS: Record<PhotoIdentificationStatus, string> = {
  pending: 'En file',
  running: 'En cours',
  completed: 'Terminée',
  failed: 'Échouée',
};

/**
 * Pourquoi la fonction n'est pas proposée, ou chaîne vide si elle l'est. L'ordre des raisons est celui que le
 * serveur applique, pour que l'écran n'annonce jamais un refus que le serveur ne rendrait pas.
 *
 * Le consentement n'y figure pas : sans lui, la fonction est **absente** de l'écran (point 14), et non refusée avec
 * une explication. Un bouton grisé serait une invitation à aller chercher l'accord après coup.
 */
export function photoIdentificationBlocker(context: {
  online: boolean;
  overview: Pick<PhotoIdentificationOverview, 'available' | 'botanicalViews' | 'quota'> | null;
  photo: { type: string; transferStatus: string } | null;
  saved: boolean;
  /** Point 6 : la confirmation qu'aucune personne n'apparaît sur la photographie, donnée une fois par session. */
  confirmedNoPerson: boolean;
}): string {
  if (!context.saved) return 'Enregistrez l’observation avant de demander une analyse.';
  if (!context.online) return 'Cette fonction demande une connexion : elle n’existe pas hors ligne.';
  if (!context.overview) return 'État de la fonction inconnu : rechargez l’écran.';
  if (!context.overview.available) return 'Aucun service d’identification n’est configuré sur le serveur.';
  if (!context.photo) return 'Choisissez une photographie.';
  if (!context.overview.botanicalViews.includes(context.photo.type))
    return 'Seules les vues botaniques peuvent être analysées : plante entière, feuille, fleur, fruit, écorce ou racine.';
  if (context.photo.transferStatus !== 'uploaded')
    return 'Cette photographie n’est pas encore transférée au serveur.';
  // Point 6 : vient après les refus techniques, pour ne pas faire confirmer quelque chose qui ne partira pas.
  if (!context.confirmedNoPerson)
    return 'Confirmez qu’aucune personne n’apparaît sur cette photographie avant de l’envoyer.';
  const { quota } = context.overview;
  if (quota.active >= quota.maxActivePerUser)
    return `Une analyse est déjà en cours (limite : ${quota.maxActivePerUser}).`;
  if (quota.daily >= quota.maxDailyPerUser)
    return `Limite de ${quota.maxDailyPerUser} analyse(s) par 24 heures atteinte.`;
  return '';
}

/** Ce qui reste de l'enveloppe quotidienne, tel que l'écran l'annonce avant toute demande. */
export function photoQuotaLabel(quota: PhotoIdentificationOverview['quota']): string {
  const left = Math.max(0, quota.maxDailyPerUser - quota.daily);
  return `${left} analyse(s) restante(s) sur ${quota.maxDailyPerUser} par 24 heures`;
}

/**
 * Le message d'erreur montré après une demande refusée. Les codes du serveur ne sont pas faits pour être lus par un
 * enquêteur ; les messages écrits en français par le serveur, eux, le sont et sont repris tels quels.
 */
export function photoIdentificationError(failure: { status?: number; error?: { message?: unknown } }): string {
  const fromServer = typeof failure.error?.message === 'string' ? failure.error.message : '';
  switch (failure.status) {
    case 0: return 'Serveur injoignable : réessayez une fois la connexion revenue.';
    case 400: return fromServer === 'photo_not_botanical_view'
      ? 'Seules les vues botaniques peuvent être analysées.'
      : fromServer === 'photo_not_uploaded'
        ? 'Cette photographie n’est pas encore transférée au serveur.'
        : 'Cette demande n’est pas recevable.';
    case 403: return fromServer || 'L’accord du répondant est nécessaire pour envoyer une photographie.';
    case 404: return 'Cette photographie n’existe plus.';
    case 409: return fromServer || 'Une analyse est déjà en cours pour cette photographie.';
    case 429: return fromServer || 'Limite d’analyses atteinte : réessayez plus tard.';
    case 503: return 'Le service d’identification n’est pas configuré sur le serveur.';
    default: return 'La demande d’analyse a échoué.';
  }
}
