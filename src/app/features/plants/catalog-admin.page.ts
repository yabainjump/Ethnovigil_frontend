import { Component, inject, type OnDestroy, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonSpinner,
  IonTextarea,
  IonToolbar,
} from '@ionic/angular';
import type {
  ScientificConnectorStatus,
  ScientificImportItem,
  ScientificImportItemPage,
  ScientificImportJob,
  ScientificImportReviewFilter,
} from '../../core/models/science.model';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { ScienceApiService } from '../../core/services/science-api.service';
import { ScientificEnrichmentAdminComponent } from './scientific-enrichment-admin.component';

@Component({
  selector: 'app-catalog-admin',
  templateUrl: './catalog-admin.page.html',
  styleUrl: './catalog-admin.page.scss',
  imports: [
    FormsModule,
    IonHeader,
    IonToolbar,
    IonBackButton,
    IonContent,
    IonTextarea,
    IonInput,
    IonButton,
    IonSpinner,
    ScientificEnrichmentAdminComponent,
  ],
})
export class CatalogAdminPage implements OnDestroy {
  private readonly api = inject(ScienceApiService);
  readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly alerts = inject(AlertController);
  readonly items = signal<ScientificImportItem[]>([]);
  readonly jobs = signal<ScientificImportJob[]>([]);
  readonly connectors = signal<ScientificConnectorStatus[]>([]);
  readonly preview = signal<Record<string, unknown> | null>(null);
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  readonly importedFileName = signal('');
  readonly importedCount = signal(0);
  readonly selectedImportId = signal('');
  readonly reviewFilter = signal<ScientificImportReviewFilter>('reviewable');
  readonly reviewPage = signal(1);
  readonly reviewPages = signal(0);
  readonly reviewTotal = signal(0);
  readonly reviewCounts = signal({ total: 0, pending: 0, ambiguous: 0, accepted: 0, rejected: 0, error: 0 });
  private progressTimer?: ReturnType<typeof setTimeout>;
  private viewActive = false;
  names =
    'Prunus africana\nGarcinia kola\nAlstonia boonei\nVoacanga africana\nRauvolfia vomitoria';
  notes: Record<string, string> = {};
  source = 'federated';
  async ionViewWillEnter() {
    this.viewActive = true;
    if (!['admin', 'reviewer'].includes(this.auth.user()?.role ?? '')) {
      await this.router.navigateByUrl('/plants');
      return;
    }
    await this.reload();
  }
  ionViewDidLeave() { this.viewActive = false; this.clearProgressTimer(); }
  ngOnDestroy() { this.viewActive = false; this.clearProgressTimer(); }
  async reload() {
    this.busy.set(true);
    try {
      const [jobs, connectors] = await Promise.all([this.api.scientificImports(), this.api.scientificConnectors()]);
      this.jobs.set(jobs);
      this.connectors.set(connectors);
      if (!jobs.some((job) => job.id === this.selectedImportId())) this.selectedImportId.set(jobs[0]?.id ?? '');
      await this.loadReviewItems(this.reviewPage());
      this.scheduleProgressRefresh(jobs);
    } catch (error) {
      if (!(await this.handleUnauthorized(error))) this.message.set('File de revue indisponible.');
    } finally {
      this.busy.set(false);
    }
  }
  async start() {
    if (this.auth.user()?.role !== 'admin') return;
    const names = [
      ...new Set(
        this.names
          .split(/[\n;,]+/)
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ];
    if (!names.length) {
      this.message.set('Saisissez au moins un nom scientifique.');
      return;
    }
    this.busy.set(true);
    try {
      this.preview.set(await this.api.previewScientificImport(names, this.source));
      await this.api.startScientificImport(names, this.source);
      this.selectedImportId.set('');
      this.reviewPage.set(1);
      this.message.set('Lot placé en file. Il peut être interrompu et repris; chaque candidat restera soumis à validation humaine.');
      await this.reload();
    } catch (error) {
      if (!(await this.handleUnauthorized(error))) this.message.set('Import impossible. Vérifiez la connexion et les fournisseurs.');
    } finally {
      this.busy.set(false);
    }
  }
  async loadFile(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || file.size > 5_000_000) { this.message.set('Fichier absent ou supérieur à 5 Mo.'); return; }
    try {
      const text = await file.text();
      const parsed = file.name.toLowerCase().endsWith('.json')
        ? parseScientificNamesJson(text)
        : { names: parseScientificNamesCsv(text), recovered: false };
      if (!parsed.names.length) throw new Error('no_names');
      this.names = parsed.names.join('\n');
      this.importedFileName.set(file.name);
      this.importedCount.set(parsed.names.length);
      this.message.set(parsed.recovered
        ? `${parsed.names.length} nom(s) récupéré(s) dans un fragment JSON incomplet. Vérifiez la liste avant de continuer.`
        : `${parsed.names.length} nom(s) chargé(s). Vérifiez la liste puis cliquez sur « Collecter les candidats ».`);
    } catch {
      this.importedFileName.set('');
      this.importedCount.set(0);
      this.message.set('Fichier invalide : utilisez le modèle JSON/CSV et vérifiez la présence du champ scientificName.');
    }
  }
  downloadTemplate(format: 'json' | 'csv') {
    const content = format === 'json'
      ? JSON.stringify({ format: 'ethnovigil-scientific-names-v1', plants: [{ scientificName: 'Prunus africana' }, { scientificName: 'Garcinia kola' }] }, null, 2)
      : 'scientificName\r\nPrunus africana\r\nGarcinia kola\r\n';
    const blob = new Blob([content], { type: format === 'json' ? 'application/json' : 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `ethnovigil-modele-import.${format}`;
    link.click();
    URL.revokeObjectURL(url);
  }
  async pause(job: ScientificImportJob) { try { await this.api.pauseScientificImport(job.id); await this.reload(); } catch (error) { if (!(await this.handleUnauthorized(error))) this.message.set('Mise en pause impossible.'); } }
  async resume(job: ScientificImportJob) { try { await this.api.resumeScientificImport(job.id); await this.reload(); } catch (error) { if (!(await this.handleUnauthorized(error))) this.message.set('Reprise impossible.'); } }
  completedCount(job: ScientificImportJob) { return Math.min(job.total_count, job.processed_count + job.error_count); }
  progressPercent(job: ScientificImportJob) { return scientificImportProgress(job); }
  jobStatusLabel(status: ScientificImportJob['status']) { return ({ queued: 'en attente', running: 'en cours', paused: 'en pause', review_pending: 'à réviser', completed: 'terminé', partial: 'partiel', failed: 'échoué', cancelled: 'annulé' } satisfies Record<ScientificImportJob['status'], string>)[status]; }
  selectedJob() { return this.jobs().find((job) => job.id === this.selectedImportId()); }
  canBatchAccept() {
    const job = this.selectedJob();
    return this.reviewCounts().pending > 0 && !!job && !['queued', 'running'].includes(job.status);
  }
  async selectImport(importId: string) {
    this.selectedImportId.set(importId);
    await this.changeReviewPage(1);
  }
  async setReviewFilter(filter: ScientificImportReviewFilter) {
    if (filter === this.reviewFilter()) return;
    this.reviewFilter.set(filter);
    await this.changeReviewPage(1);
  }
  async changeReviewPage(page: number) {
    if (page < 1 || (this.reviewPages() > 0 && page > this.reviewPages())) return;
    this.busy.set(true);
    try { await this.loadReviewItems(page); }
    catch (error) {
      if (!(await this.handleUnauthorized(error))) this.message.set('Page de revue indisponible.');
    } finally { this.busy.set(false); }
  }
  async acceptAllPending() {
    const importId = this.selectedImportId();
    const count = this.reviewCounts().pending;
    if (!importId || !this.canBatchAccept()) return;
    const alert = await this.alerts.create({
      header: `Accepter ${count} candidat(s) ?`,
      message: 'Seules les correspondances exactes seront ajoutées comme brouillons. Aucune espèce ne sera publiée.',
      inputs: [{ name: 'note', type: 'text', placeholder: 'Justification commune obligatoire' }],
      buttons: [{ text: 'Annuler', role: 'cancel' }, { text: 'Accepter', role: 'confirm' }],
    });
    await alert.present();
    const result = await alert.onDidDismiss();
    if (result.role !== 'confirm') return;
    const note = String((result.data as { values?: Record<string, string> } | undefined)?.values?.['note'] ?? '').trim();
    if (note.length < 3) {
      this.message.set('Une justification commune est obligatoire.');
      return;
    }
    this.busy.set(true);
    try {
      const outcome = await this.api.batchAcceptImportItems(importId, note);
      this.message.set(outcome.remaining
        ? `${outcome.accepted} candidat(s) accepté(s) en brouillon; ${outcome.remaining} reste(nt) à traiter.`
        : `${outcome.accepted} candidat(s) accepté(s) en brouillon. Aucun taxon n’a été publié.`);
      await this.loadReviewItems(1);
    } catch (error) {
      if (!(await this.handleUnauthorized(error))) this.message.set('Acceptation groupée impossible. Aucun changement partiel n’a été conservé.');
    } finally { this.busy.set(false); }
  }
  async review(item: ScientificImportItem, decision: 'accepted' | 'rejected') {
    const note = (this.notes[item.id] ?? '').trim();
    if (note.length < 3) {
      this.message.set('Une justification de revue est obligatoire.');
      return;
    }
    this.busy.set(true);
    try {
      await this.api.reviewImportItem(item.id, decision, note);
      this.message.set(
        decision === 'accepted'
          ? 'Candidat intégré comme brouillon.'
          : 'Candidat rejeté.',
      );
      await this.reload();
    } catch (error) {
      if (!(await this.handleUnauthorized(error))) this.message.set('Revue impossible ou déjà effectuée.');
    } finally {
      this.busy.set(false);
    }
  }
  value(item: ScientificImportItem, key: string) {
    const gbif = item.candidate_payload['gbif'] as
      Record<string, unknown> | undefined;
    return String(gbif?.[key] ?? '');
  }
  count(item: ScientificImportItem, key: string) {
    const value = item.candidate_payload[key];
    return Array.isArray(value) ? value.length : 0;
  }
  private scheduleProgressRefresh(jobs = this.jobs()) {
    this.clearProgressTimer();
    if (!this.viewActive || !jobs.some((job) => job.status === 'queued' || job.status === 'running')) return;
    this.progressTimer = setTimeout(() => void this.refreshProgress(), 1500);
  }
  private async refreshProgress() {
    if (!this.viewActive) return;
    const hadActiveJob = this.jobs().some((job) => job.status === 'queued' || job.status === 'running');
    try {
      const jobs = await this.api.scientificImports();
      this.jobs.set(jobs);
      const hasActiveJob = jobs.some((job) => job.status === 'queued' || job.status === 'running');
      if (hadActiveJob && !hasActiveJob) await this.loadReviewItems(1);
      this.scheduleProgressRefresh(jobs);
    } catch (error) {
      if (!(await this.handleUnauthorized(error))) this.scheduleProgressRefresh();
    }
  }
  private async loadReviewItems(page: number) {
    const result = await this.api.importItems({
      importId: this.selectedImportId() || undefined,
      status: this.reviewFilter(),
      page,
      pageSize: 20,
    });
    this.applyReviewPage(result);
    if (result.pages > 0 && page > result.pages) {
      this.applyReviewPage(await this.api.importItems({
        importId: this.selectedImportId() || undefined,
        status: this.reviewFilter(),
        page: result.pages,
        pageSize: 20,
      }));
    }
  }
  private applyReviewPage(result: ScientificImportItemPage) {
    this.items.set(result.items);
    this.reviewPage.set(result.page);
    this.reviewPages.set(result.pages);
    this.reviewTotal.set(result.total);
    this.reviewCounts.set(result.counts);
  }
  private async handleUnauthorized(error: unknown): Promise<boolean> {
    if (!isUnauthorizedError(error)) return false;
    this.viewActive = false;
    this.clearProgressTimer();
    await this.auth.expire();
    await this.router.navigateByUrl('/auth/login', { replaceUrl: true });
    return true;
  }
  private clearProgressTimer() { if (this.progressTimer) clearTimeout(this.progressTimer); this.progressTimer = undefined; }
}

export function scientificImportProgress(job: Pick<ScientificImportJob, 'total_count' | 'processed_count' | 'error_count'>): number {
  if (job.total_count <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round(((job.processed_count + job.error_count) / job.total_count) * 100)));
}

export function isUnauthorizedError(error: unknown): boolean {
  return error instanceof HttpErrorResponse && error.status === 401;
}

export function parseScientificNamesJson(text: string): { names: string[]; recovered: boolean } {
  try {
    return { names: collectScientificNames(JSON.parse(text) as unknown), recovered: false };
  } catch {
    const names: string[] = [];
    const pattern = /"scientificName"\s*:\s*"((?:\\.|[^"\\])*)"/g;
    for (const match of text.matchAll(pattern)) {
      try { names.push(JSON.parse(`"${match[1]}"`) as string); } catch { /* valeur JSON incorrecte ignorée */ }
    }
    return { names: uniqueNames(names), recovered: names.length > 0 };
  }
}

export function parseScientificNamesCsv(text: string): string[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((line) => line.trim());
  if (!lines.length) return [];
  const delimiters: string[] = [',', ';', '\t'];
  const delimiter = delimiters.sort((a, b) => countDelimiter(lines[0], b) - countDelimiter(lines[0], a))[0];
  const rows = lines.map((line) => parseDelimitedLine(line, delimiter));
  const headerIndex = rows[0].findIndex((value) => /^(scientific\s*name|scientific_name|nom\s*scientifique)$/i.test(value.trim()));
  const column = headerIndex >= 0 ? headerIndex : 0;
  return uniqueNames(rows.slice(headerIndex >= 0 ? 1 : 0).map((row) => row[column] ?? ''));
}

function collectScientificNames(root: unknown): string[] {
  const names: string[] = [];
  const containers = new Set(['plants', 'species', 'items', 'data', 'results', 'taxa']);
  const visit = (node: unknown, allowStrings: boolean): void => {
    if (typeof node === 'string') { if (allowStrings) names.push(node); return; }
    if (Array.isArray(node)) { for (const item of node) visit(item, allowStrings); return; }
    if (!node || typeof node !== 'object') return;
    const record = node as Record<string, unknown>;
    for (const key of ['scientificName', 'scientific_name', 'canonicalName']) {
      if (typeof record[key] === 'string') names.push(record[key]);
    }
    for (const [key, value] of Object.entries(record)) {
      if (value && typeof value === 'object') visit(value, containers.has(key));
    }
  };
  visit(root, Array.isArray(root));
  return uniqueNames(names);
}

function uniqueNames(values: string[]): string[] {
  const seen = new Set<string>();
  return values.map((value) => value.trim()).filter((value) => {
    if (!value || value.length > 240) return false;
    const key = value.toLocaleLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function countDelimiter(line: string, delimiter: string): number {
  return [...line].filter((character) => character === delimiter).length;
}

function parseDelimitedLine(line: string, delimiter: string): string[] {
  const values: string[] = [];
  let value = '', quoted = false;
  for (let index = 0; index < line.length; index++) {
    const character = line[index];
    if (character === '"' && quoted && line[index + 1] === '"') { value += '"'; index++; }
    else if (character === '"') quoted = !quoted;
    else if (character === delimiter && !quoted) { values.push(value.trim()); value = ''; }
    else value += character;
  }
  values.push(value.trim());
  return values;
}
