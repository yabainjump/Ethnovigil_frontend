import {
  PHOTO_LEVEL_LABELS, photoIdentificationBlocker, photoIdentificationError, photoQuotaLabel,
} from './ai-photo.model';

/**
 * J11 (ADR-0035). Ce que ces tests gardent : l'écran ne propose la fonction que là où le serveur l'accepterait, et
 * il ne la propose jamais sans l'accord du répondant — sans accord, le panneau n'existe pas, ce qui se vérifie dans
 * le gabarit par un `@if (consent())` et ici par l'absence de toute raison de refus liée au consentement.
 */
const overview = (patch: Partial<{ available: boolean; botanicalViews: string[]; quota: { maxActivePerUser: number; maxDailyPerUser: number; active: number; daily: number } }> = {}) => ({
  available: true,
  botanicalViews: ['whole-plant', 'leaf', 'flower', 'fruit', 'bark', 'root'],
  quota: { maxActivePerUser: 1, maxDailyPerUser: 10, active: 0, daily: 2 },
  ...patch,
});
const photo = (patch: Partial<{ type: string; transferStatus: string }> = {}) =>
  ({ type: 'leaf', transferStatus: 'uploaded', ...patch });

describe('ce qui empêche une analyse de photographie', () => {
  it('ne trouve rien à redire quand tout est en place', () => {
    expect(photoIdentificationBlocker({ online: true, overview: overview(), photo: photo(), saved: true, confirmedNoPerson: true })).toBe('');
  });

  it('demande d’abord que l’observation soit enregistrée', () => {
    const reason = photoIdentificationBlocker({ online: true, overview: overview(), photo: photo(), saved: false, confirmedNoPerson: true });
    expect(reason).toContain('Enregistrez');
  });

  it('dit que la fonction n’existe pas hors ligne, au lieu de laisser espérer', () => {
    const reason = photoIdentificationBlocker({ online: false, overview: overview(), photo: photo(), saved: true, confirmedNoPerson: true });
    expect(reason).toContain('hors ligne');
  });

  it('se tait tant que l’état du serveur n’est pas connu', () => {
    // Ni lancement ni empêchement définitif : l'écran demande un rechargement, il n'invente pas un refus.
    expect(photoIdentificationBlocker({ online: true, overview: null, photo: photo(), saved: true, confirmedNoPerson: true }))
      .toContain('rechargez');
  });

  it('refuse une vue qui n’est pas botanique, et le dit en nommant celles qui le sont', () => {
    const reason = photoIdentificationBlocker({ online: true, overview: overview(), photo: photo({ type: 'other' }), saved: true, confirmedNoPerson: true });
    expect(reason).toContain('écorce');
    expect(reason).toContain('racine');
  });

  it('accepte la racine, ajoutée aux vues le 13 décembre 2026', () => {
    // Les vues envoyables viennent du serveur : l'écran n'en code aucune liste en dur, il lit celle qu'on lui donne.
    const views = ['whole-plant', 'leaf', 'flower', 'fruit', 'bark', 'root'];
    expect(photoIdentificationBlocker({
      online: true, overview: overview({ botanicalViews: views }), photo: photo({ type: 'root' }), saved: true,
      confirmedNoPerson: true,
    })).toBe('');
  });

  it('attend que la photographie soit transférée', () => {
    expect(photoIdentificationBlocker({
      online: true, overview: overview(), photo: photo({ transferStatus: 'pending' }), saved: true, confirmedNoPerson: true,
    })).toContain('transférée');
  });

  it('annonce les deux bornes du quota avant que le serveur ne les oppose', () => {
    expect(photoIdentificationBlocker({
      online: true, overview: overview({ quota: { maxActivePerUser: 1, maxDailyPerUser: 10, active: 1, daily: 2 } }),
      photo: photo(), saved: true, confirmedNoPerson: true,
    })).toContain('déjà en cours');
    expect(photoIdentificationBlocker({
      online: true, overview: overview({ quota: { maxActivePerUser: 1, maxDailyPerUser: 10, active: 0, daily: 10 } }),
      photo: photo(), saved: true, confirmedNoPerson: true,
    })).toContain('10 analyse(s) par 24 heures');
  });

  it('demande la confirmation du point 6 avant d’envoyer, mais après les refus techniques', () => {
    // Faire confirmer une photographie qui ne partira pas de toute façon n'apprendrait rien à personne.
    expect(photoIdentificationBlocker({ online: true, overview: overview(), photo: photo(), saved: true, confirmedNoPerson: false }))
      .toContain('aucune personne');
    expect(photoIdentificationBlocker({
      online: true, overview: overview(), photo: photo({ type: 'other' }), saved: true, confirmedNoPerson: false,
    })).toContain('vues botaniques');
  });

  it('se tait aussi quand aucun service n’est configuré', () => {
    expect(photoIdentificationBlocker({ online: true, overview: overview({ available: false }), photo: photo(), saved: true, confirmedNoPerson: true }))
      .toContain('configuré');
  });
});

describe('ce que l’écran dit du quota et des échecs', () => {
  it('compte ce qui reste, sans jamais descendre sous zéro', () => {
    expect(photoQuotaLabel({ maxActivePerUser: 1, maxDailyPerUser: 10, active: 0, daily: 3 }))
      .toBe('7 analyse(s) restante(s) sur 10 par 24 heures');
    expect(photoQuotaLabel({ maxActivePerUser: 1, maxDailyPerUser: 10, active: 0, daily: 12 }))
      .toBe('0 analyse(s) restante(s) sur 10 par 24 heures');
  });

  it('reprend le message du serveur quand il en écrit un, et le traduit quand c’est un code', () => {
    expect(photoIdentificationError({ status: 429, error: { message: 'Limite de 10 analyse(s) de photo par 24 heures atteinte.' } }))
      .toBe('Limite de 10 analyse(s) de photo par 24 heures atteinte.');
    expect(photoIdentificationError({ status: 400, error: { message: 'photo_not_botanical_view' } }))
      .toBe('Seules les vues botaniques peuvent être analysées.');
    expect(photoIdentificationError({ status: 400, error: { message: 'photo_not_uploaded' } }))
      .toContain('transférée');
  });

  it('parle de l’accord du répondant quand le serveur refuse l’envoi', () => {
    expect(photoIdentificationError({ status: 403, error: {} })).toContain('accord du répondant');
  });

  it('ne laisse remonter aucun détail technique quand le serveur ne dit rien d’utile', () => {
    for (const status of [0, 404, 500, 503, undefined]) {
      const message = photoIdentificationError({ status, error: { message: 'Error: ECONNREFUSED 127.0.0.1:3000' } });
      expect(message).not.toContain('ECONNREFUSED');
      expect(message.length).toBeGreaterThan(10);
    }
  });
});

describe('vocabulaire rendu à l’écran', () => {
  it('traduit les trois niveaux, et n’en promet aucun quatrième', () => {
    expect(PHOTO_LEVEL_LABELS['hypothese_a_verifier']).toBe('Hypothèse à vérifier');
    expect(PHOTO_LEVEL_LABELS['photo_insuffisante']).toBe('Photo insuffisante');
    // Un niveau vide — analyse non terminée — n'affiche rien plutôt qu'un mot inventé.
    expect(PHOTO_LEVEL_LABELS['']).toBe('');
    for (const label of Object.values(PHOTO_LEVEL_LABELS)) expect(label).not.toMatch(/certain|confirm|identifi/i);
  });
});
