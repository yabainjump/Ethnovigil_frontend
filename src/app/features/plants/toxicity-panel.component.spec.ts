import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ApiConfigService } from '../../core/services/api-config.service';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { DataExportService } from '../../core/services/data-export.service';
import { MAX_RESULTS_BYTES, safeFileName, ToxicityService } from '../../core/services/toxicity.service';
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

/**
 * Dépôt par molécule (amendement de l'ADR-0027 du 22 décembre 2026). L'interface de ProTox n'accepte qu'une
 * molécule à la fois et son export ne la nomme pas : c'est l'adresse du dépôt qui la désigne. Ces tests gardent
 * que la molécule voyage bien dans l'URL, et que le fichier part tel quel.
 */
describe('dépôt par molécule', () => {
  /** jsdom ne donne pas `arrayBuffer()` aux `File` : on le fournit, le reste du fichier restant inchangé. */
  function fileOf(content: string, name: string): File {
    const file = new File([content], name, { type: 'text/csv' });
    const bytes = new TextEncoder().encode(content);
    Object.defineProperty(file, 'arrayBuffer', { value: async () => bytes.buffer });
    Object.defineProperty(file, 'size', { value: bytes.byteLength });
    return file;
  }

  function service() {
    const calls: Array<{ url: string; body: unknown; params: Record<string, string> }> = [];
    const http = {
      put: (url: string, body: unknown, options: { params: { keys(): string[]; get(key: string): string } }) => {
        const params: Record<string, string> = {};
        for (const key of options.params.keys()) params[key] = options.params.get(key);
        calls.push({ url, body, params });
        return { pipe: () => ({ subscribe: (observer: { next(value: unknown): void; complete(): void }) => { observer.next({ status: 'importing' }); observer.complete(); } }) };
      },
    };
    TestBed.configureTestingModule({
      providers: [ToxicityService, { provide: HttpClient, useValue: http },
        { provide: ApiConfigService, useValue: { apiUrl: () => 'https://api.test/api' } },
        { provide: AuthSessionService, useValue: { authorizationHeaders: new HttpHeaders() } },
        { provide: DataExportService, useValue: {} }],
    });
    return { api: TestBed.inject(ToxicityService), calls };
  }

  it('désigne la molécule dans l’adresse, et envoie le fichier sans le modifier', async () => {
    const { api, calls } = service();
    const file = fileOf('"Classification","Target","Shorthand","Prediction","Probability"\n', 'ProTox 3.0.csv');
    await api.uploadMoleculeResults('sub-1', 'mol-7', file);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('https://api.test/api/v1/insilico/toxicity/submissions/sub-1/molecules/mol-7/results');
    expect(calls[0].params['fileName']).toBe('ProTox 3.0.csv');
    expect(new TextDecoder().decode(calls[0].body as ArrayBuffer)).toContain('Classification');
  });

  it('garde le dépôt de lot sur son adresse d’origine', async () => {
    const { api, calls } = service();
    await api.uploadResults('sub-1', fileOf('input,Target,Prediction\n', 'lot.csv'));
    expect(calls[0].url).toBe('https://api.test/api/v1/insilico/toxicity/submissions/sub-1/results');
  });

  it('refuse un fichier vide ou trop gros avant tout envoi', async () => {
    const { api, calls } = service();
    await expect(api.uploadMoleculeResults('sub-1', 'mol-7', fileOf('', 'vide.csv'))).rejects.toThrow('empty_file');
    await expect(api.uploadMoleculeResults('sub-1', 'mol-7', fileOf('x'.repeat(MAX_RESULTS_BYTES + 1), 'gros.csv')))
      .rejects.toThrow('file_too_large');
    expect(calls).toHaveLength(0);
  });
});
