import { describe, expect, it } from 'vitest';
import {
  actionLabel, entityLabel, formatDate, formatWaiting, plural, pluralWord, roleLabel, syncCodeLabel,
} from './console-format';

describe('libellés de la console', () => {
  it('traduit un changement de rôle encodé dans le journal', () => {
    expect(actionLabel('role_collector_to_reviewer')).toBe('Rôle : Enquêteur → Réviseur');
    expect(actionLabel('account_deactivated')).toBe('Compte désactivé');
  });

  it('laisse passer un code inconnu plutôt que de le masquer', () => {
    expect(actionLabel('action_future')).toBe('action_future');
    expect(entityLabel('table_future')).toBe('table_future');
    expect(syncCodeLabel('code_future')).toBe('code_future');
  });

  it('accorde le pluriel de l’attente', () => {
    expect(formatWaiting(0)).toBe("moins d'un jour");
    expect(formatWaiting(1)).toBe("1 jour d'attente");
    expect(formatWaiting(9)).toBe("9 jours d'attente");
    expect(formatWaiting(null)).toBe('—');
  });

  it('écrit les dates en toutes lettres et ne casse pas sur une valeur absente', () => {
    expect(formatDate('2026-12-03T10:00:00.000Z')).toContain('décembre 2026');
    expect(formatDate(null)).toBe('—');
    expect(formatDate('pas une date')).toBe('—');
  });

  it('nomme les rôles en français', () => {
    expect(roleLabel('admin')).toBe('Administrateur');
    expect(roleLabel('collector')).toBe('Enquêteur');
  });

  it('accorde les dénombrements, zéro resté au singulier', () => {
    expect(plural(0, 'conflit')).toBe('0 conflit');
    expect(plural(1, 'administrateur')).toBe('1 administrateur');
    expect(plural(3, 'administrateur')).toBe('3 administrateurs');
    expect(plural(2, 'espèce validée', 'espèces validées')).toBe('2 espèces validées');
    expect(pluralWord(1, 'observation')).toBe('observation');
    expect(pluralWord(17, 'observation')).toBe('observations');
  });

  it('explique les refus de synchronisation sans toucher au contenu de la fiche', () => {
    expect(syncCodeLabel('unknown_normalized_term')).toBe('Terme normalisé absent du dictionnaire');
    expect(syncCodeLabel('duplicate_form_number')).toBe('Numéro de fiche déjà utilisé dans cette enquête');
    expect(syncCodeLabel(null)).toBe('—');
  });

  it('nomme les éléments et les actions que le journal enregistre vraiment', () => {
    expect(entityLabel('species_metabolite_evidence')).toBe('Preuve molécule–plante');
    expect(entityLabel('toxicity_prediction')).toBe('Prédiction de toxicité');
    expect(actionLabel('results_uploaded')).toBe('Résultats déposés');
    expect(actionLabel('cancel_requested')).toBe('Annulation demandée');
  });
});
