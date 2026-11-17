import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it } from 'vitest';
import { isUnauthorizedError, parseScientificNamesCsv, parseScientificNamesJson, scientificImportProgress } from './catalog-admin.page';

describe('catalog import parsing', () => {
  it('reads the downloadable JSON structure and removes duplicates', () => {
    const result = parseScientificNamesJson(JSON.stringify({ plants: [
      { scientificName: 'Prunus africana' },
      { scientificName: 'prunus africana' },
      { scientificName: 'Garcinia kola' },
    ] }));
    expect(result).toEqual({ names: ['Prunus africana', 'Garcinia kola'], recovered: false });
  });

  it('recovers scientific names from an incomplete JSON fragment', () => {
    const result = parseScientificNamesJson('}, { "scientificName": "Piliostigma thonningii" }, { "scientificName": "Senna italica"');
    expect(result).toEqual({ names: ['Piliostigma thonningii', 'Senna italica'], recovered: true });
  });

  it('finds the scientific-name column in a semicolon CSV', () => {
    expect(parseScientificNamesCsv('id;scientificName;category\n1;Prunus africana;forest\n2;Garcinia kola;forest')).toEqual(['Prunus africana', 'Garcinia kola']);
  });

  it('reports completed and failed import steps in the percentage', () => {
    expect(scientificImportProgress({ total_count: 300, processed_count: 0, error_count: 0 })).toBe(0);
    expect(scientificImportProgress({ total_count: 300, processed_count: 149, error_count: 1 })).toBe(50);
    expect(scientificImportProgress({ total_count: 300, processed_count: 300, error_count: 0 })).toBe(100);
  });

  it('recognizes an expired API session without treating network failures as authentication errors', () => {
    expect(isUnauthorizedError(new HttpErrorResponse({ status: 401 }))).toBe(true);
    expect(isUnauthorizedError(new HttpErrorResponse({ status: 0 }))).toBe(false);
  });
});
