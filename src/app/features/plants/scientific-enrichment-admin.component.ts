import { Component, inject, signal, type OnInit } from '@angular/core';
import { SlicePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import type {
  BotanicalSpecies,
  ScientificEnrichmentDashboard,
  ScientificEnrichmentJob,
  ScientificEnrichmentPreview,
  ScientificEnrichmentResult,
  ScientificEnrichmentResultStatus,
} from '../../core/models/science.model';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { ScienceApiService } from '../../core/services/science-api.service';

@Component({
  selector: 'app-scientific-enrichment-admin',
  templateUrl: './scientific-enrichment-admin.component.html',
  styleUrl: './scientific-enrichment-admin.component.scss',
  imports: [FormsModule, SlicePipe],
})
export class ScientificEnrichmentAdminComponent implements OnInit {
  private readonly api = inject(ScienceApiService);
  readonly auth = inject(AuthSessionService);
  readonly dashboard = signal<ScientificEnrichmentDashboard | null>(null);
  readonly species = signal<BotanicalSpecies[]>([]);
  readonly selectedIds = signal<string[]>([]);
  readonly preview = signal<ScientificEnrichmentPreview | null>(null);
  readonly jobs = signal<ScientificEnrichmentJob[]>([]);
  readonly results = signal<ScientificEnrichmentResult[]>([]);
  readonly resultPage = signal(1);
  readonly resultPages = signal(0);
  readonly busy = signal(false);
  readonly message = signal('');
  resultStatus: ScientificEnrichmentResultStatus|'all' = 'review_pending';
  resultJobId = '';
  notes: Record<string, string> = {};

  ngOnInit() { void this.reload(); }

  async reload() {
    try {
      const [dashboard, jobs, page] = await Promise.all([
        this.api.scientificEnrichmentDashboard(), this.api.scientificEnrichmentJobs(),
        this.api.speciesPage({ status: 'draft', page: 1, pageSize: 20 }),
      ]);
      this.dashboard.set(dashboard); this.jobs.set(jobs); this.species.set(page.items);
      if (this.resultJobId && !jobs.some((job) => job.id === this.resultJobId)) this.resultJobId = '';
      await this.loadResults(1);
    } catch { this.message.set('Tableau d’enrichissement indisponible.'); }
  }

  toggleSpecies(id: string, checked: boolean) {
    const ids = new Set(this.selectedIds());
    if (checked) ids.add(id); else ids.delete(id);
    this.selectedIds.set([...ids].slice(0, 10));
    this.preview.set(null);
  }

  async prepare() {
    if (!this.selectedIds().length) { this.message.set('Sélectionnez au moins une plante.'); return; }
    this.busy.set(true);
    try { this.preview.set(await this.api.previewScientificEnrichment(this.selectedIds())); this.message.set('Prévisualisation prête. Aucun changement n’a encore été appliqué.'); }
    catch { this.message.set('Prévisualisation impossible.'); }
    finally { this.busy.set(false); }
  }

  async start() {
    const preview = this.preview();
    if (!preview || !this.selectedIds().length) return;
    this.busy.set(true);
    try {
      await this.api.startScientificEnrichment(this.selectedIds(), preview.providers, idempotencyKey(this.selectedIds()));
      this.selectedIds.set([]); this.preview.set(null); this.message.set('Lot lancé. Les propositions devront être relues avant application.');
      await this.reload();
    } catch { this.message.set('Lancement impossible. Aucun changement scientifique n’a été appliqué.'); }
    finally { this.busy.set(false); }
  }

  async pause(job: ScientificEnrichmentJob) { await this.jobAction(() => this.api.pauseScientificEnrichment(job.id)); }
  async resume(job: ScientificEnrichmentJob) { await this.jobAction(() => this.api.resumeScientificEnrichment(job.id)); }
  async retry(job: ScientificEnrichmentJob) { await this.jobAction(() => this.api.retryScientificEnrichmentErrors(job.id)); }
  progress(job: ScientificEnrichmentJob) { return job.total_count ? Math.min(100, Math.round(((job.processed_count + job.error_count) / job.total_count) * 100)) : 0; }

  async loadResults(page = 1) {
    const response = await this.api.scientificEnrichmentResults({ jobId: this.resultJobId || undefined, status: this.resultStatus, page, pageSize: 10 });
    this.results.set(response.items); this.resultPage.set(response.page); this.resultPages.set(response.pages);
  }

  async filterResults() { try { await this.loadResults(1); } catch { this.message.set('File de propositions indisponible.'); } }

  async review(result: ScientificEnrichmentResult, decision: 'accepted'|'rejected') {
    const note = String(this.notes[result.id] ?? '').trim();
    if (note.length < 3) { this.message.set('Ajoutez une justification de trois caractères minimum.'); return; }
    this.busy.set(true);
    try { await this.api.reviewScientificEnrichment(result.id, decision, note); this.message.set(decision === 'accepted' ? 'Proposition appliquée et tracée.' : 'Proposition rejetée.'); await this.reload(); }
    catch { this.message.set('Revue impossible : proposition déjà traitée ou devenue obsolète.'); }
    finally { this.busy.set(false); }
  }

  changes(result: ScientificEnrichmentResult) {
    const value = result.proposed_changes['differences'];
    return Array.isArray(value) ? value as Array<Record<string, unknown>> : [];
  }
  count(result: ScientificEnrichmentResult, field: string) { const value = result.proposed_changes[field]; return Array.isArray(value) ? value.length : 0; }

  private async jobAction(action: () => Promise<unknown>) {
    this.busy.set(true);
    try { await action(); await this.reload(); }
    catch { this.message.set('Action impossible pour ce lot.'); }
    finally { this.busy.set(false); }
  }
}

function idempotencyKey(ids: string[]) {
  const nonce = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `ui:${[...ids].sort().join(',').slice(0, 70)}:${nonce}`.slice(0, 120);
}
