import { Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonButton, IonIcon, IonInput, IonItem, IonLabel, IonSelect, IonSelectOption, IonSpinner, IonTextarea } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { flaskOutline, warningOutline } from 'ionicons/icons';
import {
  ANALYSIS_STATUS_LABELS, EVIDENCE_LEVEL_LABELS, MATCH_KIND_LABELS, type EvidenceLevel, type InsilicoAnalysis, type InsilicoOverview,
  type PhytochemistryMetabolite,
} from '../../core/models/insilico.model';
import type { BotanicalSpeciesDetail } from '../../core/models/science.model';
import { InsilicoService } from '../../core/services/insilico.service';
import { FieldLabelComponent } from '../../shared/components/field-label/field-label.component';
import { MoleculeCardComponent } from './molecule-card.component';

const PAGE = 12;
const POLL_MS = 4000;
const DOI_INPUT = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:)?10\.\d{4,9}\/\S{1,240}$/i;

/**
 * Rubrique « Analyse in silico — phytochimie » de la fiche plante (J7, ADR-0026). En ligne : lancement et suivi
 * d'une analyse, revue des molécules (réviseurs), saisie manuelle. Hors ligne : molécules acceptées mises en cache.
 */
@Component({
  selector: 'app-phytochemistry-panel',
  templateUrl: './phytochemistry-panel.component.html',
  styleUrl: './phytochemistry-panel.component.scss',
  imports: [ReactiveFormsModule, FieldLabelComponent, MoleculeCardComponent, IonButton, IonIcon, IonInput, IonItem, IonLabel, IonSelect,
    IonSelectOption, IonSpinner, IonTextarea],
})
export class PhytochemistryPanelComponent {
  readonly plant = input.required<BotanicalSpeciesDetail>();
  /** Émis après une décision de revue : la fiche est rechargée, ce qui met à jour son cache hors ligne. */
  readonly changed = output<void>();
  private readonly service = inject(InsilicoService);
  readonly overview = signal<InsilicoOverview | null>(null);
  readonly offline = signal(false);
  readonly busy = signal(false);
  readonly message = signal('');
  readonly error = signal('');
  readonly acceptedShown = signal(PAGE);
  readonly pendingShown = signal(PAGE);
  readonly selection = signal<ReadonlySet<string>>(new Set());
  readonly showManual = signal(false);
  readonly statusLabels = ANALYSIS_STATUS_LABELS;
  readonly levelOptions = Object.entries(EVIDENCE_LEVEL_LABELS) as Array<[EvidenceLevel, string]>;
  readonly reviewNote = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] });
  readonly manualForm = new FormGroup({
    pubchemCid: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{1,10}$/)] }),
    referenceDoi: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(280), Validators.pattern(DOI_INPUT)] }),
    evidenceLevel: new FormControl<EvidenceLevel>('reported', { nonNullable: true }),
    plantPart: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
    extractType: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
    method: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    note: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }),
  });
  private timer: ReturnType<typeof setTimeout> | null = null;

  /** En ligne : relations acceptées de l'API ; hors ligne : celles de la fiche ou du paquet mis en cache. */
  readonly accepted = computed<PhytochemistryMetabolite[]>(() => this.overview()?.accepted ?? this.plant().phytochemistry?.metabolites ?? []);
  readonly pending = computed(() => this.overview()?.pending ?? []);
  readonly latest = computed<InsilicoAnalysis | null>(() => this.overview()?.analyses.find((item) => item.kind === 'phytochemistry') ?? null);
  readonly active = computed(() => this.overview()?.analyses.some((item) => item.status === 'pending' || item.status === 'running') ?? false);
  readonly history = computed(() => (this.overview()?.analyses ?? []).filter((item) => item.id !== this.latest()?.id).slice(0, 8));
  readonly pendingEvidenceIds = computed(() => this.pending().filter((molecule) => this.selection().has(molecule.id))
    .flatMap((molecule) => molecule.evidence.map((evidence) => evidence.id)));
  readonly attribution = computed(() => this.overview()?.lotus?.attribution ?? this.plant().phytochemistry?.attribution ?? '');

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
      const keep = new Set(overview.pending.map((molecule) => molecule.id));
      this.selection.update((current) => new Set([...current].filter((id) => keep.has(id))));
      if (overview.analyses.some((item) => item.status === 'pending' || item.status === 'running')) this.timer = setTimeout(() => void this.load(speciesId), POLL_MS);
    } catch {
      this.overview.set(null);
      this.offline.set(true);
    }
  }

  async launch(): Promise<void> {
    await this.run(async () => { await this.service.start(this.plant().id); this.message.set('Analyse demandée. Le serveur de calcul la traite dans l’ordre d’arrivée.'); });
  }

  /**
   * Demande au serveur de vérifier les liens des références pas encore contrôlées (ADR-0033). Un lien introuvable
   * n'écarte aucune relation : il est signalé, et le réviseur décide.
   */
  async checkReferences(): Promise<void> {
    await this.run(async () => {
      await this.service.checkReferences(this.plant().id);
      this.message.set('Vérification demandée. Chaque référence dira ensuite si son lien s’ouvre ; aucune relation n’est supprimée.');
    });
  }

  async cancel(analysis: InsilicoAnalysis): Promise<void> {
    await this.run(async () => { await this.service.cancel(analysis.id); this.message.set('Annulation demandée ; aucun résultat partiel n’est conservé.'); });
  }

  async submitManual(): Promise<void> {
    if (this.manualForm.invalid) { this.manualForm.markAllAsTouched(); this.error.set('Vérifiez le CID PubChem (nombre) et le DOI (10.xxxx/…).'); return; }
    const value = this.manualForm.getRawValue();
    await this.run(async () => {
      await this.service.manual({ ...value, speciesId: this.plant().id, pubchemCid: Number(value.pubchemCid) });
      this.manualForm.reset({ evidenceLevel: 'reported', pubchemCid: '', referenceDoi: '', plantPart: '', extractType: '', method: '', note: '' });
      this.message.set('Saisie envoyée : le serveur vérifie le DOI et la structure, puis la molécule passe en revue.');
    });
  }

  toggle(id: string, checked: boolean): void {
    this.selection.update((current) => { const next = new Set(current); if (checked) next.add(id); else next.delete(id); return next; });
  }
  selectAll(checked: boolean): void { this.selection.set(checked ? new Set(this.pending().map((molecule) => molecule.id)) : new Set()); }

  async review(decision: 'accepted' | 'rejected'): Promise<void> {
    const ids = this.pendingEvidenceIds();
    if (!ids.length) { this.error.set('Sélectionnez au moins une molécule.'); return; }
    await this.run(async () => {
      for (let start = 0; start < ids.length; start += 500) await this.service.review(ids.slice(start, start + 500), decision, this.reviewNote.value.trim());
      const count = this.selection().size;
      this.selection.set(new Set());
      this.message.set(`${count} molécule(s) ${decision === 'accepted' ? 'acceptée(s)' : 'rejetée(s)'}.`);
    });
    this.changed.emit();
  }

  summary(analysis: InsilicoAnalysis): string[] { return analysisSummary(analysis); }
  versions(analysis: InsilicoAnalysis): string {
    const v = analysis.toolVersions ?? {};
    return [v['lotus'] && `LOTUS ${v['lotus']}`, v['rdkit'] && `RDKit ${v['rdkit']}`, v['ethnovigil_science'] && `programme ${v['ethnovigil_science']}`]
      .filter(Boolean).join(' · ');
  }
  date(value: string | null): string { return value ? new Date(value).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' }) : ''; }

  private async run(work: () => Promise<void>): Promise<void> {
    this.busy.set(true); this.error.set(''); this.message.set('');
    try { await work(); await this.load(); }
    catch (error) { this.error.set(errorMessage(error)); }
    finally { this.busy.set(false); }
  }
  private stopPolling(): void { if (this.timer) clearTimeout(this.timer); this.timer = null; }
}

export function errorMessage(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return 'Action impossible ; vérifiez la connexion.';
  if (error.status === 429) return typeof error.error?.message === 'string' ? error.error.message : 'Quota d’analyses atteint.';
  if (error.status === 409) return 'Une analyse est déjà en file ou en cours pour cette plante.';
  if (error.status === 400) return 'Demande refusée : l’espèce doit être validée et les champs bien remplis.';
  if (error.status === 403) return 'Action réservée à un autre rôle.';
  return 'Le serveur n’a pas pu traiter la demande.';
}

/** Résumé lisible d'une analyse, tiré de sa sortie archivée (aucune valeur recalculée côté téléphone). */
export function analysisSummary(analysis: InsilicoAnalysis): string[] {
  const s = analysis.resultSummary as Record<string, unknown>;
  const n = (key: string) => Number(s[key] ?? 0).toLocaleString('fr-FR');
  if (analysis.kind === 'manual_metabolite')
    return s['inchikey'] ? [`${String(s['name'] || s['inchikey'])} : ${Number(s['evidenceCreated']) ? 'relation créée, à valider' : 'relation déjà enregistrée'}`] : [];
  if (!('occurrences' in s)) return [];
  const lines = [`${n('occurrences')} occurrence(s) LOTUS, ${n('structures')} structure(s) contrôlée(s) par RDKit`,
    `${n('evidenceCreated')} nouvelle(s) relation(s) à valider, ${n('evidenceAlreadyKnown')} déjà connue(s)`];
  if (Number(s['invalidStructures'])) lines.push(`${n('invalidStructures')} structure(s) écartée(s) car illisibles ou incohérentes`);
  if (Number(s['withoutReference'])) lines.push(`${n('withoutReference')} occurrence(s) sans référence, non retenue(s)`);
  const names = (s['matchedNames'] as Array<{ name: string; kind: string; occurrences: number }> | undefined) ?? [];
  if (names.length) lines.push(`Trouvé sous : ${names.map((item) => `${item.name} (${MATCH_KIND_LABELS[item.kind] ?? item.kind})`).join(', ')}`);
  if ((s['warnings'] as string[] | undefined)?.includes('gbif_unavailable')) lines.push('GBIF indisponible : synonymes GBIF non utilisés');
  return lines;
}
