import { Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonButton, IonIcon, IonInput, IonItem, IonLabel, IonSelect, IonSelectOption, IonSpinner, IonTextarea } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { flaskOutline, warningOutline } from 'ionicons/icons';
import {
  CATEGORY_LABELS, CATEGORY_ORDER, SUBMISSION_STATUS_LABELS, TOOL_LABELS, type MoleculeToxicity, type PredictionCategory,
  type ToxicityMoleculeFile, type ToxicityOverview, type ToxicityPrediction, type ToxicitySubmission, type ToxicityTool,
} from '../../core/models/toxicity.model';
import type { BotanicalSpeciesDetail } from '../../core/models/science.model';
import { ToxicityService } from '../../core/services/toxicity.service';
import { FieldLabelComponent } from '../../shared/components/field-label/field-label.component';

const POLL_MS = 4000;

/**
 * Rubrique « Toxicologie prédictive » de la fiche plante (J8, ADR-0027). L'application n'exécute aucun modèle :
 * elle prépare la liste des molécules acceptées, reçoit le fichier produit par l'outil, puis affiche ce que ce
 * fichier contient, avec le modèle, sa version, la date et les limites. Réservée aux rôles connectés en ligne.
 */
@Component({
  selector: 'app-toxicity-panel',
  templateUrl: './toxicity-panel.component.html',
  styleUrl: './toxicity-panel.component.scss',
  imports: [NgTemplateOutlet, ReactiveFormsModule, FieldLabelComponent, IonButton, IonIcon, IonInput, IonItem, IonLabel, IonSelect, IonSelectOption,
    IonSpinner, IonTextarea],
})
export class ToxicityPanelComponent {
  readonly plant = input.required<BotanicalSpeciesDetail>();
  private readonly service = inject(ToxicityService);
  readonly overview = signal<ToxicityOverview | null>(null);
  readonly offline = signal(false);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly selection = signal<ReadonlySet<string>>(new Set());
  readonly showForm = signal(false);
  readonly statusLabels = SUBMISSION_STATUS_LABELS;
  readonly toolOptions = Object.entries(TOOL_LABELS) as Array<[ToxicityTool, string]>;
  readonly categoryLabels = CATEGORY_LABELS;
  readonly reviewNote = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] });
  readonly form = new FormGroup({
    tool: new FormControl<ToxicityTool>('protox3', { nonNullable: true }),
    toolVersion: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(60), Validators.pattern(/^[\w .+-]+$/)] }),
    predictedOn: new FormControl('', { nonNullable: true }),
    note: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
  });
  private timer: ReturnType<typeof setTimeout> | null = null;

  readonly accepted = computed(() => this.overview()?.accepted ?? []);
  readonly pending = computed(() => this.overview()?.pending ?? []);
  /**
   * Le lot qui attend encore des fichiers. Depuis l'amendement de l'ADR-0027, « à valider » en fait partie : un lot
   * dont une molécule est lue accepte toujours les fichiers des autres.
   */
  readonly openSubmission = computed<ToxicitySubmission | null>(() =>
    this.overview()?.submissions.find((item) => ['awaiting_results', 'importing', 'awaiting_validation', 'failed'].includes(item.status)) ?? null);
  /** Molécules du lot ouvert, chacune avec l'état de son propre fichier. */
  readonly moleculeFiles = signal<ToxicityMoleculeFile[]>([]);
  readonly depositedCount = computed(() => this.moleculeFiles().filter((molecule) => molecule.importedAt).length);
  readonly history = computed(() => (this.overview()?.submissions ?? []).filter((item) => item.id !== this.openSubmission()?.id).slice(0, 8));
  readonly pendingIds = computed(() => this.pending().filter((molecule) => this.selection().has(molecule.metaboliteId))
    .flatMap((molecule) => molecule.predictions.map((prediction) => prediction.id)));

  constructor() {
    addIcons({ flaskOutline, warningOutline });
    inject(DestroyRef).onDestroy(() => this.stopPolling());
    effect(() => { const id = this.plant().id; untracked(() => void this.load(id)); });
  }

  async load(speciesId = this.plant().id): Promise<void> {
    this.stopPolling();
    try {
      const overview = await this.service.overview(speciesId);
      this.overview.set(overview);
      this.offline.set(false);
      const keep = new Set(overview.pending.map((molecule) => molecule.metaboliteId));
      this.selection.update((current) => new Set([...current].filter((id) => keep.has(id))));
      await this.loadMoleculeFiles();
      if (overview.submissions.some((item) => item.status === 'importing')) this.timer = setTimeout(() => void this.load(speciesId), POLL_MS);
    } catch {
      this.overview.set(null);
      this.moleculeFiles.set([]);
      this.offline.set(true);
    }
  }

  /** L'état des fichiers du lot ouvert. Un échec reste muet : la rubrique reste lisible sans ce détail. */
  private async loadMoleculeFiles(): Promise<void> {
    const submission = this.openSubmission();
    if (!submission) { this.moleculeFiles.set([]); return; }
    try { this.moleculeFiles.set((await this.service.moleculeFiles(submission.id)).molecules); }
    catch { this.moleculeFiles.set([]); }
  }

  async createSubmission(): Promise<void> {
    if (this.form.invalid) { this.form.markAllAsTouched(); this.error.set('Indiquez la version exacte de l’outil utilisé.'); return; }
    const value = this.form.getRawValue();
    await this.run(async () => {
      const created = await this.service.create({ speciesId: this.plant().id, tool: value.tool, toolVersion: value.toolVersion.trim(),
        predictedOn: value.predictedOn || undefined, note: value.note.trim() || undefined });
      this.showForm.set(false);
      this.message.set(`Lot créé avec ${created.moleculeCount} molécule(s). Téléchargez la liste, soumettez-la à l’outil, puis déposez son fichier de résultats.`);
    });
  }

  async downloadMolecules(submission: ToxicitySubmission): Promise<void> {
    await this.run(async () => {
      const saved = await this.service.downloadMolecules(submission.id);
      this.message.set(`Liste enregistrée : ${saved.filename} (${saved.location}).`);
    }, false);
  }

  async upload(submission: ToxicitySubmission, input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    await this.run(async () => {
      await this.service.uploadResults(submission.id, file);
      this.message.set('Fichier déposé. Le serveur de calcul le lit, puis les prédictions passent en revue.');
    });
  }

  /** Dépose le fichier d'une molécule du lot : c'est ici, et non dans le fichier, que la molécule est désignée. */
  async uploadForMolecule(submission: ToxicitySubmission, molecule: ToxicityMoleculeFile, input: HTMLInputElement): Promise<void> {
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    await this.run(async () => {
      await this.service.uploadMoleculeResults(submission.id, molecule.id, file);
      this.message.set(`Fichier déposé pour ${molecule.name}. Le serveur de calcul le lit, puis ses prédictions passent en revue.`);
    });
  }

  /** Le SMILES à coller dans l'outil. Sans presse-papiers, il reste lisible et sélectionnable à l'écran. */
  async copySmiles(molecule: ToxicityMoleculeFile): Promise<void> {
    try {
      await navigator.clipboard.writeText(molecule.smiles);
      this.message.set(`Structure de ${molecule.name} copiée : collez-la dans l’outil.`);
    } catch {
      this.error.set('Copie impossible dans ce navigateur : sélectionnez la structure affichée à la main.');
    }
  }

  async cancel(submission: ToxicitySubmission): Promise<void> {
    await this.run(async () => { await this.service.cancel(submission.id); this.message.set('Lot annulé.'); });
  }

  toggle(id: string, checked: boolean): void {
    this.selection.update((current) => { const next = new Set(current); if (checked) next.add(id); else next.delete(id); return next; });
  }
  selectAll(checked: boolean): void { this.selection.set(checked ? new Set(this.pending().map((item) => item.metaboliteId)) : new Set()); }

  async review(decision: 'accepted' | 'rejected'): Promise<void> {
    const ids = this.pendingIds();
    if (!ids.length) { this.error.set('Sélectionnez au moins une molécule.'); return; }
    await this.run(async () => {
      for (let start = 0; start < ids.length; start += 1000) await this.service.review(ids.slice(start, start + 1000), decision, this.reviewNote.value.trim());
      const count = this.selection().size;
      this.selection.set(new Set());
      this.message.set(`${count} molécule(s) ${decision === 'accepted' ? 'acceptée(s)' : 'rejetée(s)'}.`);
    });
  }

  /** Regroupe les points d'une molécule par famille, dans l'ordre d'affichage retenu. */
  groups(molecule: MoleculeToxicity): Array<{ category: PredictionCategory; label: string; predictions: ToxicityPrediction[] }> {
    return CATEGORY_ORDER
      .map((category) => ({ category, label: CATEGORY_LABELS[category], predictions: molecule.predictions.filter((item) => item.category === category) }))
      .filter((group) => group.predictions.length);
  }

  /** Texte de la prédiction, strictement d'après le fichier : rien n'est déduit d'une valeur absente. */
  value(prediction: ToxicityPrediction): string {
    if (prediction.outcome === 'value' && prediction.numericValue !== null)
      return `${prediction.numericValue.toLocaleString('fr-FR', { maximumFractionDigits: 4 })}${prediction.unit ? ` ${prediction.unit}` : ''}`;
    if (prediction.outcome === 'class') return prediction.classLabel ?? 'classe non lue';
    if (prediction.outcome === 'active') return 'Actif';
    if (prediction.outcome === 'inactive') return 'Inactif';
    return 'Non renseigné par le modèle';
  }
  confidence(prediction: ToxicityPrediction): string {
    return prediction.probability === null ? 'confiance non fournie'
      : `confiance ${(prediction.probability * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
  }
  provenance(prediction: ToxicityPrediction): string {
    return [prediction.modelName, prediction.modelVersion && `version ${prediction.modelVersion}`,
      prediction.predictedOn && `calculé le ${this.date(prediction.predictedOn)}`].filter(Boolean).join(' · ');
  }
  summary(submission: ToxicitySubmission): string[] {
    const s = submission.resultSummary as Record<string, unknown>;
    if (!('predictions' in s)) return [];
    const n = (key: string) => Number(s[key] ?? 0).toLocaleString('fr-FR');
    const lines = [`${n('predictions')} prédiction(s) lue(s) pour ${n('molecules')} molécule(s) sur ${n('submittedMolecules')} soumise(s)`];
    if (Number(s['skippedRows'])) lines.push(`${n('skippedRows')} ligne(s) écartée(s), faute de correspondance`);
    if (Number(s['duplicateRows'])) lines.push(`${n('duplicateRows')} ligne(s) en double, la première retenue`);
    const unmatched = (s['unmatchedInputs'] as string[] | undefined) ?? [];
    if (unmatched.length) lines.push(`Entrées non reconnues : ${unmatched.slice(0, 3).join(', ')}${unmatched.length > 3 ? '…' : ''}`);
    return lines;
  }
  date(value: string | null): string { return value ? new Date(value).toLocaleDateString('fr-FR', { dateStyle: 'short' }) : ''; }
  dateTime(value: string | null): string { return value ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : ''; }

  private async run(work: () => Promise<void>, reload = true): Promise<void> {
    this.busy.set(true); this.error.set(''); this.message.set('');
    try { await work(); if (reload) await this.load(); }
    catch (error) { this.error.set(toxicityError(error)); }
    finally { this.busy.set(false); }
  }
  private stopPolling(): void { if (this.timer) clearTimeout(this.timer); this.timer = null; }
}

export function toxicityError(error: unknown): string {
  if (error instanceof Error && error.message === 'file_too_large') return 'Fichier trop volumineux (4 Mo au plus).';
  if (error instanceof Error && error.message === 'empty_file') return 'Le fichier est vide.';
  if (!(error instanceof HttpErrorResponse)) return 'Action impossible ; vérifiez la connexion.';
  if (error.status === 409) return 'Un lot attend déjà son fichier de résultats pour cette plante et cet outil.';
  if (error.status === 413) return 'Fichier trop volumineux pour le serveur.';
  if (error.status === 400) return 'Demande refusée : vérifiez que la phytochimie a été validée et que le fichier est bien un CSV de résultats.';
  if (error.status === 403) return 'Action réservée au demandeur du lot ou à un autre rôle.';
  return 'Le serveur n’a pas pu traiter la demande.';
}
