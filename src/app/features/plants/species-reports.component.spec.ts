import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { describe, expect, it, vi } from 'vitest';
import type { ReportSummary } from '../../core/models/report.model';
import type { BotanicalSpeciesDetail } from '../../core/models/science.model';
import { ReportsService, reportFileName } from '../../core/services/reports.service';
import { SpeciesReportsComponent, reportError } from './species-reports.component';

const report = (overrides: Partial<ReportSummary> = {}): ReportSummary => ({
  id: 'r1', version: 1, status: 'draft', format: 'ethnovigil-rapport-1', generatedAt: '2026-11-28T15:00:00.000Z', generatedBy: 'Réviseur',
  reviewedAt: null, reviewedBy: null, reviewNote: '', summary: { observations: 3, manifestations: 2, metabolites: 40, predictions: 5, references: 9 },
  dataSha256: 'a'.repeat(64), pdf: { bytes: 1, sha256: 'b'.repeat(64) }, csv: { bytes: 1, sha256: 'c'.repeat(64) }, ...overrides,
});
const plant = (validationStatus: BotanicalSpeciesDetail['validationStatus']) =>
  ({ id: 'species-1', scientificName: 'Psidium guajava', validationStatus }) as unknown as BotanicalSpeciesDetail;

async function render(status: BotanicalSpeciesDetail['validationStatus'], api: Partial<Record<keyof ReportsService, unknown>>) {
  const service = { list: vi.fn().mockResolvedValue([]), generate: vi.fn(), review: vi.fn(), download: vi.fn(), ...api };
  TestBed.configureTestingModule({ imports: [SpeciesReportsComponent], providers: [{ provide: ReportsService, useValue: service }] });
  const fixture = TestBed.createComponent(SpeciesReportsComponent);
  fixture.componentRef.setInput('plant', plant(status));
  fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
  return { fixture, component: fixture.componentInstance, service, text: () => (fixture.nativeElement as HTMLElement).textContent ?? '' };
}

describe('rapport scientifique de la fiche plante (J8.1)', () => {
  it('liste les versions archivées avec leur statut et leur contenu', async () => {
    const { text, service } = await render('validated', { list: vi.fn().mockResolvedValue([report({ version: 2 }), report({ id: 'r0', status: 'validated', reviewedAt: '2026-11-28T16:00:00.000Z', reviewedBy: 'Réviseuse', reviewNote: 'Conforme.' })]) });
    expect(service.list).toHaveBeenCalledWith('species-1');
    expect(text()).toContain('Version 2');
    expect(text()).toContain('Brouillon');
    expect(text()).toContain('Validé le');
    expect(text()).toContain('Conforme.');
    expect(text()).toContain('40 métabolite(s)');
  });

  it('ne permet de produire un rapport que pour une fiche validée', async () => {
    const { component, service, text } = await render('draft', {});
    expect(component.canGenerate()).toBe(false);
    expect(text()).toContain('La fiche doit d’abord être validée');
    await component.generate();
    expect(service.generate).not.toHaveBeenCalled();
  });

  it('produit une version, puis la valide avec un motif nettoyé', async () => {
    const produced = report({ version: 3 });
    const { component, service } = await render('validated', {
      generate: vi.fn().mockResolvedValue(produced),
      review: vi.fn().mockResolvedValue({ ...produced, status: 'validated', reviewedAt: '2026-11-28T17:00:00.000Z' }),
    });
    await component.generate();
    expect(component.reports()[0].version).toBe(3);
    component.note.setValue('  Relu.  ');
    await component.review(produced, 'validated');
    expect(service.review).toHaveBeenCalledWith(produced.id, 'validated', 'Relu.');
    expect(component.reports()[0].status).toBe('validated');
    expect(component.message()).toContain('ne changera plus');
  });

  it('explique chaque refus en français', () => {
    expect(reportError(new HttpErrorResponse({ status: 400 }))).toContain('validée');
    expect(reportError(new HttpErrorResponse({ status: 409 }))).toContain('nouvelle version');
    expect(reportError(new HttpErrorResponse({ status: 403 }))).toContain('réviseurs');
    expect(reportError(new HttpErrorResponse({ status: 0 }))).toContain('connexion');
    expect(reportError(new Error('storage_permission_denied'))).toContain('documents');
  });

  it('nomme le fichier comme le serveur', () => {
    expect(reportFileName('Psidium guajava L.', { version: 2, status: 'validated' }, 'pdf')).toBe('rapport-psidium-guajava-l-v2-valide.pdf');
    expect(reportFileName('Ébène ×  hybride', { version: 1, status: 'draft' }, 'csv')).toBe('rapport-ebene-hybride-v1-brouillon.csv');
  });
});
