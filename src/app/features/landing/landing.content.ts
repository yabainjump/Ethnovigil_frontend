// Contenu éditorial de la page d'accueil publique (web). Chaque affirmation décrit une fonction livrée et documentée
// dans docs/project-status.md : aucun chiffre d'étude, aucun résultat ni témoignage n'est inventé ici.

export type PhoneScreen = 'dashboard' | 'survey' | 'sync' | 'normalize' | 'analysis';

export interface LandingStep { id: string; label: string; title: string; text: string; points: readonly string[]; screen: PhoneScreen }
export interface LandingFact { value: number; label: string; detail: string }
export interface LandingCard { icon: string; title: string; text: string; points?: readonly string[] }

export const LANDING_SECTIONS = [
  { id: 'parcours', label: 'Parcours' },
  { id: 'rigueur', label: 'Rigueur scientifique' },
  { id: 'roles', label: 'Rôles' },
  { id: 'acces', label: 'Accès' },
] as const;

/** Espèces citées à titre d'exemple de la pharmacopée camerounaise ; ce n'est pas l'état du catalogue validé. */
export const LANDING_PLANTS: ReadonlyArray<{ latin: string; local: string }> = [
  { latin: 'Vernonia amygdalina', local: 'Ndolé' },
  { latin: 'Ocimum gratissimum', local: 'Massep' },
  { latin: 'Prunus africana', local: 'Prunier d’Afrique' },
  { latin: 'Garcinia kola', local: 'Cola amère' },
  { latin: 'Annickia chlorantha', local: 'Moambé jaune' },
  { latin: 'Moringa oleifera', local: 'Moringa' },
  { latin: 'Cymbopogon citratus', local: 'Citronnelle' },
  { latin: 'Zingiber officinale', local: 'Gingembre' },
  { latin: 'Carica papaya', local: 'Papayer' },
  { latin: 'Psidium guajava', local: 'Goyavier' },
  { latin: 'Azadirachta indica', local: 'Neem' },
  { latin: 'Voacanga africana', local: 'Voacanga' },
];

export const LANDING_FACTS: readonly LandingFact[] = [
  { value: 7, label: 'étapes de fiche', detail: 'De l’identification de la plante aux sources, alignées sur la fiche d’enquête terrain.' },
  { value: 40, label: 'termes de départ', detail: 'Un dictionnaire local pour harmoniser les manifestations rapportées.' },
  { value: 6, label: 'sources ouvertes', detail: 'GBIF, iNaturalist, Wikimedia Commons, Europe PMC, PubMed et LOTUS, avec leur provenance.' },
  { value: 0, label: 'publication automatique', detail: 'Espèces, métabolites et prédictions attendent la décision d’un réviseur.' },
];

export const LANDING_STEPS: readonly LandingStep[] = [
  {
    id: 'collecter', label: 'Collecter', screen: 'survey',
    title: 'Une fiche de terrain qui tient dans la poche',
    text: 'L’enquêteur suit la fiche pas à pas : identification, description, usages, manifestations, photos, localisation et sources. Tout s’enregistre sur l’appareil, même sans réseau.',
    points: ['Les paroles du répondant sont conservées mot pour mot', 'Photographies et position GPS rattachées à l’observation', 'Listes contrôlées pour la partie utilisée, la préparation, la voie et la dose'],
  },
  {
    id: 'synchroniser', label: 'Synchroniser', screen: 'sync',
    title: 'Une synchronisation qui ne perd rien',
    text: 'Dès que le réseau revient, les fiches et leurs photographies rejoignent le serveur de l’étude. Une coupure en plein transfert ? L’envoi reprend là où il s’était arrêté, sans doublon.',
    points: ['Transfert en HTTPS, photographies stockées en privé', 'Base locale chiffrée sur Android', 'Export CSV et sauvegarde chiffrée restaurable'],
  },
  {
    id: 'harmoniser', label: 'Harmoniser', screen: 'normalize',
    title: 'Des mots du terrain aux termes de l’étude',
    text: '« Mal au ventre », « douleur au ventre », « douleurs abdominales » : le dictionnaire propose un terme commun. L’enquêteur l’accepte, le corrige ou le refuse, et la parole d’origine reste intacte.',
    points: ['Proposition calculée sur l’appareil, sans IA ni envoi', 'Harmonisation de toute l’étude par un réviseur', 'Repérage des doublons possibles'],
  },
  {
    id: 'analyser', label: 'Analyser', screen: 'analysis',
    title: 'Du signal descriptif à la piste de recherche',
    text: 'Statistiques de terrain, comparaison avec la littérature, phytochimie et toxicologie prédictive : chaque résultat porte sa source et sa date, et attend la validation d’un réviseur.',
    points: ['Fréquences et associations plante–manifestation, sans conclusion de causalité', 'Métabolites recherchés dans LOTUS et dessinés par RDKit', 'Rapports scientifiques par plante, archivés par version'],
  },
];

export const LANDING_CHAPTERS: ReadonlyArray<{ kicker: string; title: string; text: string; art: 'field' | 'herbarium' | 'lab' }> = [
  { kicker: 'Terrain', art: 'field', title: 'Au marché, au village, chez le tradipraticien', text: 'La fiche suit l’entretien, pas l’inverse : récolte, mélanges, profil de l’informateur et du patient, tranche d’âge plutôt qu’âge exact.' },
  { kicker: 'Référentiel', art: 'herbarium', title: 'Un catalogue botanique sous contrôle', text: 'Les espèces viennent de sources ouvertes, avec leur provenance. Aucune fiche n’est publiée sans la décision d’un réviseur.' },
  { kicker: 'Laboratoire', art: 'lab', title: 'La chimie au service de la vigilance', text: 'Pour une espèce validée, les métabolites connus sont recherchés dans LOTUS, contrôlés, puis confrontés aux prédictions toxicologiques importées par le chercheur.' },
];

export const LANDING_PRINCIPLES: readonly LandingCard[] = [
  { icon: 'chatbubble-ellipses-outline', title: 'La parole reste intacte', text: 'Le terme rapporté par le répondant n’est jamais réécrit : la normalisation s’ajoute à côté, elle ne remplace rien.' },
  { icon: 'shield-checkmark-outline', title: 'Une décision humaine', text: 'Espèces, relations phytochimiques, prédictions et rapports passent par un réviseur avant d’être retenus.' },
  { icon: 'library-outline', title: 'Une provenance visible', text: 'Chaque donnée externe garde sa source, sa version et sa date. Une valeur absente reste « non fournie ».' },
  { icon: 'analytics-outline', title: 'Aucune causalité automatique', text: 'Les statistiques décrivent des déclarations. Un écart avec la littérature devient une piste à investiguer, jamais une conclusion.' },
];

export const LANDING_ROLES: readonly LandingCard[] = [
  { icon: 'clipboard-outline', title: 'Enquêteur', text: 'Mène les entretiens et remplit les fiches sur le terrain.', points: ['Collecte hors ligne, photographies et GPS', 'Décide des termes proposés sur ses fiches', 'Statistiques de ses propres fiches'] },
  { icon: 'ribbon-outline', title: 'Réviseur scientifique', text: 'Garantit la qualité scientifique de l’étude.', points: ['Valide espèces, métabolites et prédictions', 'Harmonise les termes de toute l’étude', 'Compare le terrain et la littérature'] },
  { icon: 'key-outline', title: 'Administrateur', text: 'Tient le référentiel et les accès.', points: ['Catalogue botanique et imports contrôlés', 'Dictionnaire des termes et localités', 'Rôles et accréditations des comptes'] },
];

/** Expressions de démonstration, toutes présentes dans le dictionnaire de départ (normalized-term-seed.ts). */
export const NORMALIZATION_SAMPLES = ['mal au ventre', 'la tête tourne', 'envie de vomir', 'bouche sèche'] as const;

export interface LeafMark { transform: string }

/**
 * Feuille composée dessinée en SVG : folioles alternées le long d'un rachis. La foliole de référence (voir les gabarits)
 * mesure 2 unités et pointe vers le haut ; chaque marque la place, l'oriente et la met à l'échelle.
 */
export function frond(x: number, y: number, angle: number, length: number, size: number, count = 9): LeafMark[] {
  const rad = (angle * Math.PI) / 180;
  const marks: LeafMark[] = [];
  for (let i = 0; i <= count; i++) {
    const t = (i + 1) / (count + 1);
    const terminal = i === count;
    const side = i % 2 === 0 ? 1 : -1;
    const rotation = angle + 90 + (terminal ? 0 : side * 52);
    const scale = size * (1 - t * 0.5);
    marks.push({ transform: `translate(${(x + Math.cos(rad) * length * t).toFixed(1)} ${(y + Math.sin(rad) * length * t).toFixed(1)}) rotate(${rotation.toFixed(1)}) scale(${scale.toFixed(1)})` });
  }
  return marks;
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Effets qui suivent la souris (inclinaison, halo) : pointeur précis seulement, et jamais si les animations sont limitées. */
export function pointerEffectsAllowed(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    && window.matchMedia('(pointer: fine)').matches && !prefersReducedMotion();
}
