import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { safeFileName } from '../../core/services/toxicity.service';
import { toxicityError } from './toxicity-panel.component';

describe('dépôt du fichier de résultats', () => {
  it('nettoie le nom du fichier en gardant son extension', () => {
    expect(safeFileName('ProTox résultats (2026).CSV')).toBe('ProTox r-sultats (2026).csv');
    expect(safeFileName('résultats.tsv')).toBe('r-sultats.tsv');
    expect(safeFileName('sans-extension')).toBe('sans-extension.csv');
    expect(safeFileName('   ')).toBe('resultats.csv');
    // Seul le dernier segment est gardé : aucun chemin ne part vers le serveur.
    expect(safeFileName('../../etc/passwd')).toBe('passwd.csv');
    expect(safeFileName(String.raw`C:\Users\test\protox.csv`)).toBe('protox.csv');
  });

  it('explique chaque refus en français', () => {
    expect(toxicityError(new Error('file_too_large'))).toContain('4 Mo');
    expect(toxicityError(new Error('empty_file'))).toContain('vide');
    expect(toxicityError(new HttpErrorResponse({ status: 409 }))).toContain('attend déjà');
    expect(toxicityError(new HttpErrorResponse({ status: 400 }))).toContain('phytochimie');
    expect(toxicityError(new HttpErrorResponse({ status: 403 }))).toContain('demandeur');
    expect(toxicityError(new Error('offline'))).toContain('connexion');
  });
});
