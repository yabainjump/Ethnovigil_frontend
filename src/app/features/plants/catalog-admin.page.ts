import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonSpinner,
  IonTextarea,
  IonToolbar,
} from '@ionic/angular';
import type { ScientificConnectorStatus, ScientificImportItem, ScientificImportJob } from '../../core/models/science.model';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { ScienceApiService } from '../../core/services/science-api.service';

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
  ],
})
export class CatalogAdminPage {
  private readonly api = inject(ScienceApiService);
  readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  readonly items = signal<ScientificImportItem[]>([]);
  readonly jobs = signal<ScientificImportJob[]>([]);
  readonly connectors = signal<ScientificConnectorStatus[]>([]);
  readonly preview = signal<Record<string, unknown> | null>(null);
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  names =
    'Prunus africana\nGarcinia kola\nAlstonia boonei\nVoacanga africana\nRauvolfia vomitoria';
  notes: Record<string, string> = {};
  source = 'federated';
  async ionViewWillEnter() {
    if (!['admin', 'reviewer'].includes(this.auth.user()?.role ?? '')) {
      await this.router.navigateByUrl('/plants');
      return;
    }
    await this.reload();
  }
  async reload() {
    this.busy.set(true);
    try {
      const [items, jobs, connectors] = await Promise.all([this.api.importItems(), this.api.scientificImports(), this.api.scientificConnectors()]);
      this.items.set(items); this.jobs.set(jobs); this.connectors.set(connectors);
    } catch {
      this.message.set('File de revue indisponible.');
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
      this.message.set('Lot placé en file. Il peut être interrompu et repris; chaque candidat restera soumis à validation humaine.');
      await this.reload();
    } catch {
      this.message.set(
        'Import impossible. Vérifiez la connexion et les fournisseurs.',
      );
    } finally {
      this.busy.set(false);
    }
  }
  async loadFile(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file || file.size > 5_000_000) { this.message.set('Fichier absent ou supérieur à 5 Mo.'); return; }
    try {
      const text = await file.text();
      if (file.name.toLowerCase().endsWith('.json')) {
        const parsed = JSON.parse(text) as unknown;
        const values = Array.isArray(parsed) ? parsed.map((x) => typeof x === 'string' ? x : String((x as Record<string, unknown>)['scientificName'] ?? '')) : [];
        this.names = values.filter(Boolean).join('\n');
      } else this.names = text.split(/\r?\n/).map((line) => line.split(/[;,\t]/)[0].trim()).filter((line, i) => Boolean(line) && !(i === 0 && /scientific/i.test(line))).join('\n');
      this.message.set('Fichier chargé localement. Vérifiez la prévisualisation avant lancement.');
    } catch { this.message.set('CSV/JSON invalide.'); }
  }
  async pause(job: ScientificImportJob) { await this.api.pauseScientificImport(job.id); await this.reload(); }
  async resume(job: ScientificImportJob) { await this.api.resumeScientificImport(job.id); await this.reload(); }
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
    } catch {
      this.message.set('Revue impossible ou déjà effectuée.');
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
}
