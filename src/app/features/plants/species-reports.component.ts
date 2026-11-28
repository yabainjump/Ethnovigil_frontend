import { Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonButton, IonIcon, IonInput, IonSpinner } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { documentTextOutline, downloadOutline } from 'ionicons/icons';
import { REPORT_STATUS_LABELS, type ReportSummary } from '../../core/models/report.model';
import type { BotanicalSpeciesDetail } from '../../core/models/science.model';
import { ReportsService } from '../../core/services/reports.service';
import { FieldLabelComponent } from '../../shared/components/field-label/field-label.component';

/**
 * Rubrique « Rapport scientifique » de la fiche plante (J8.1, ADR-0030), pour les réviseurs et l'administrateur, en
 * ligne. Chaque rapport produit est archivé ; un brouillon se valide ou se rejette, avec un motif facultatif.
 */
@Component({
  selector: 'app-species-reports',
  templateUrl: './species-reports.component.html',
  styleUrl: './species-reports.component.scss',
  imports: [ReactiveFormsModule, FieldLabelComponent, IonButton, IonIcon, IonInput, IonSpinner],
})
export class SpeciesReportsComponent {
  readonly plant = input.required<BotanicalSpeciesDetail>();
  private readonly service = inject(ReportsService);
  readonly labels = REPORT_STATUS_LABELS;
  readonly reports = signal<ReportSummary[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly note = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] });
  readonly canGenerate = computed(() => this.plant().validationStatus === 'validated');

  constructor() {
    addIcons({ documentTextOutline, downloadOutline });
    effect(() => { const id = this.plant().id; untracked(() => void this.load(id)); });
  }

  async load(speciesId = this.plant().id): Promise<void> {
    this.loading.set(true);
    try { this.reports.set(await this.service.list(speciesId)); this.error.set(''); }
    catch (error) { this.error.set(reportError(error)); }
    finally { this.loading.set(false); }
  }

  async generate(): Promise<void> {
    if (this.busy() || !this.canGenerate()) return;
    await this.run(async () => {
      const report = await this.service.generate(this.plant().id);
      this.reports.update((items) => [report, ...items]);
      this.message.set(`Rapport version ${report.version} produit. Il reste à le faire valider par un réviseur.`);
    });
  }

  async review(report: ReportSummary, decision: 'validated' | 'rejected'): Promise<void> {
    if (this.busy() || this.note.invalid) return;
    await this.run(async () => {
      const updated = await this.service.review(report.id, decision, this.note.value.trim());
      this.reports.update((items) => items.map((item) => item.id === updated.id ? updated : item));
      this.note.reset('');
      this.message.set(decision === 'validated' ? `Version ${updated.version} validée : elle ne changera plus.` : `Version ${updated.version} rejetée.`);
    });
  }

  async download(report: ReportSummary, kind: 'pdf' | 'csv'): Promise<void> {
    await this.run(async () => {
      const saved = await this.service.download(report, kind, this.plant().scientificName);
      this.message.set(`${saved.filename} enregistré (${saved.location}).`);
    });
  }

  summaryText(report: ReportSummary): string {
    const s = report.summary;
    return [`${s.observations ?? 0} observation(s)`, `${s.manifestations ?? 0} manifestation(s)`, `${s.metabolites ?? 0} métabolite(s)`,
      `${s.predictions ?? 0} prédiction(s)`, `${s.references ?? 0} référence(s)`].join(' · ');
  }

  date(value: string | null): string {
    return value ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : '';
  }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true); this.message.set(''); this.error.set('');
    try { await work(); } catch (error) { this.error.set(reportError(error)); } finally { this.busy.set(false); }
  }
}

export function reportError(error: unknown): string {
  if (error instanceof Error && error.message === 'storage_permission_denied') return 'Enregistrement refusé : autorisez l’accès aux documents.';
  if (!(error instanceof HttpErrorResponse) || error.status === 0) return 'Action impossible : vérifiez la connexion.';
  if (error.status === 400) return 'La fiche doit d’abord être validée pour produire un rapport.';
  if (error.status === 403) return 'Les rapports sont réservés aux réviseurs et à l’administrateur.';
  if (error.status === 404) return 'Ce rapport ou cette fiche n’existe plus.';
  if (error.status === 409) return 'Cette version a déjà été examinée : produisez une nouvelle version.';
  return 'Le serveur n’a pas pu traiter la demande.';
}
