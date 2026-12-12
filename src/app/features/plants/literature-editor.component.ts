import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { NgTemplateOutlet } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonButton, IonInput, IonItem, IonLabel, IonSelect, IonSelectOption, IonTextarea } from '@ionic/angular';
import type { AiExtractionOverview, AiProposedAssertion } from '../../core/models/ai-extraction.model';
import { SYNTHESIS_SECTION_TITLES, type AiSynthesisOverview, type AiSynthesisRun, type AiSynthesisSectionKey } from '../../core/models/ai-synthesis.model';
import type { BotanicalSpeciesDetail } from '../../core/models/science.model';
import { AiExtractionService } from '../../core/services/ai-extraction.service';
import { AiSynthesisService } from '../../core/services/ai-synthesis.service';
import { coverageNote, extractionNote, modelNote, synthesisBlocker, synthesisNote } from './ai-assistance-labels';
import { LiteratureService } from '../../core/services/literature.service';
import { TermDictionaryService } from '../../core/services/term-dictionary.service';
import { FieldLabelComponent } from '../../shared/components/field-label/field-label.component';

export const ASSERTION_CATEGORIES = [
  ['adverse_effect', 'Effet indésirable'], ['toxicity', 'Toxicité'], ['interaction', 'Interaction'], ['contraindication', 'Contre-indication'],
  ['risk_population', 'Population à risque'], ['traditional_use', 'Usage traditionnel'], ['therapeutic_indication', 'Indication thérapeutique'],
  ['preparation', 'Préparation'], ['administration', 'Administration'],
] as const;
export const EVIDENCE_NATURES = [
  ['clinical', 'Clinique'], ['experimental', 'Expérimental'], ['safety_authority', 'Autorité sanitaire'], ['field_observation', 'Observation de terrain'],
  ['traditional_report', 'Rapport traditionnel'],
] as const;
const COMPARABLE = ['adverse_effect', 'toxicity'];

/**
 * Saisie de la base bibliographique d'une espèce (§ 18–19, ADR-0025), réservée aux réviseurs et à l'administrateur :
 * valider une référence, ajouter une affirmation reliée à des références acceptées, valider une affirmation.
 */
@Component({
  selector: 'app-literature-editor',
  templateUrl: './literature-editor.component.html',
  styleUrl: './literature-editor.component.scss',
  imports: [NgTemplateOutlet, ReactiveFormsModule, FieldLabelComponent, IonButton, IonInput, IonItem, IonLabel, IonSelect, IonSelectOption, IonTextarea],
})
export class LiteratureEditorComponent {
  readonly plant = input.required<BotanicalSpeciesDetail>();
  readonly changed = output<void>();
  private readonly literature = inject(LiteratureService);
  private readonly extraction = inject(AiExtractionService);
  private readonly synthesisApi = inject(AiSynthesisService);
  readonly dictionary = inject(TermDictionaryService);
  readonly categories = ASSERTION_CATEGORIES;
  readonly evidence = EVIDENCE_NATURES;
  readonly busy = signal(false);
  readonly error = signal('');
  readonly message = signal('');
  readonly reviewNote = new FormControl('', { nonNullable: true });
  /** Droits sous lesquels le réviseur conserve le résumé qu'il recopie (ADR-0034). */
  readonly abstractRights = new FormControl('', { nonNullable: true });
  readonly form = new FormGroup({
    category: new FormControl('adverse_effect', { nonNullable: true }), evidenceNature: new FormControl('clinical', { nonNullable: true }),
    statement: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(3), Validators.maxLength(5000)] }),
    normalizedTermId: new FormControl('', { nonNullable: true }), population: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
    sourceIds: new FormControl<string[]>([], { nonNullable: true }), relevantPage: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(80)] }),
    relevantPassage: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(2000)] }),
  });
  readonly pendingSources = computed(() => this.plant().bibliography.filter((row) => row['review_status'] === 'pending').slice(0, 15));
  readonly acceptedSources = computed(() => this.plant().bibliography.filter((row) => row['review_status'] === 'accepted'));
  readonly pendingAssertions = computed(() => this.plant().assertions.filter((row) => row['verification_status'] === 'pending'));
  /** J10 (ADR-0034) : ce que l'aide documentaire a proposé, et dont le réviseur reste juge. */
  readonly assistance = signal<AiExtractionOverview | null>(null);
  readonly proposals = computed(() => new Map(this.assistance()?.pending.map((row) => [row.id, row]) ?? []));
  readonly lastRun = computed(() => this.assistance()?.runs[0] ?? null);
  /** J10, second livrable : la synthèse par plante, et la décision qu'elle attend. */
  readonly synthesis = signal<AiSynthesisOverview | null>(null);
  readonly lastSynthesis = computed(() => this.synthesis()?.runs[0] ?? null);
  /** Une synthèse terminée que personne n'a encore tranchée : c'est elle que le réviseur doit lire. */
  readonly synthesisToReview = computed<AiSynthesisRun | null>(() => {
    const run = this.lastSynthesis();
    return run && run.status === 'completed' && run.reviewStatus === 'pending' ? run : null;
  });
  readonly acceptedAssertions = computed(() => this.plant().assertions.filter((row) => row['verification_status'] === 'accepted').length);

  constructor() {
    // L'aperçu suit la plante affichée. Un échec reste muet : l'aide est un confort, pas une condition.
    effect(() => { const id = this.plant().id; void this.loadAssistance(id); void this.loadSynthesis(id); });
  }

  text(row: Record<string, unknown>, key: string): string { return String(row[key] ?? ''); }

  /** Rédaction proposée par un modèle, ou saisie humaine ? La réponse change ce que le réviseur doit vérifier. */
  proposal(id: string): AiProposedAssertion | undefined { return this.proposals().get(id); }

  modelNote(proposal: AiProposedAssertion): string { return modelNote(proposal); }
  runNote(): string { return extractionNote(this.lastRun()); }
  synthesisNote(): string { return synthesisNote(this.lastSynthesis()); }
  coverageNote(): string { return coverageNote(this.lastSynthesis()?.coverage); }
  sectionTitle(key: string): string { return SYNTHESIS_SECTION_TITLES[key as AiSynthesisSectionKey] ?? key; }

  /** Pourquoi la synthèse n'est pas proposée, quand elle ne l'est pas : un bouton inerte n'explique rien. */
  synthesisBlocker(): string {
    const overview = this.synthesis();
    if (!overview) return '';
    return synthesisBlocker(overview.available, this.acceptedAssertions(), overview.minAssertions);
  }

  async startSynthesis(): Promise<void> {
    await this.run(() => this.synthesisApi.start(this.plant().id),
      'Synthèse demandée : elle apparaîtra ici dans un instant, et attendra votre décision.');
    await this.loadSynthesis(this.plant().id);
  }

  /** La décision qui fait — ou non — entrer la synthèse dans les prochains rapports. */
  async decideSynthesis(id: string, decision: 'accepted' | 'rejected'): Promise<void> {
    await this.run(() => this.synthesisApi.review(id, decision, this.note()),
      decision === 'accepted'
        ? 'Synthèse acceptée : le prochain rapport produit la contiendra, figée telle quelle.'
        : 'Synthèse rejetée : aucun rapport ne la reprendra.');
    await this.loadSynthesis(this.plant().id);
  }

  private async loadSynthesis(speciesId: string): Promise<void> {
    try { this.synthesis.set(await this.synthesisApi.overview(speciesId)); }
    catch { this.synthesis.set(null); }
  }

  /** Le résumé déjà saisi pour une source, pour le pré-remplir et pour dire si l'extraction est possible. */
  abstractOf(source: Record<string, unknown>): string { return this.text(source, 'authorized_abstract'); }

  extractable(source: Record<string, unknown>): boolean { return this.abstractOf(source).trim().length >= 200; }

  async saveAbstract(sourceId: string, value: string): Promise<void> {
    const abstract = value.trim();
    if (abstract && abstract.length < 200) {
      this.error.set('Un résumé de moins de 200 caractères ne permet pas d’extraction. Laissez le champ vide pour l’effacer.');
      return;
    }
    await this.run(() => this.literature.setAbstract(sourceId, abstract, abstract ? this.abstractRights.value.trim() || undefined : undefined),
      abstract ? 'Résumé enregistré : cette référence peut maintenant servir à l’aide documentaire.' : 'Résumé effacé.');
  }

  async extractFrom(sourceId: string): Promise<void> {
    await this.run(() => this.extraction.start(this.plant().id, sourceId),
      'Extraction demandée : les propositions apparaîtront dans « Affirmations à valider ».');
    await this.loadAssistance(this.plant().id);
  }

  private async loadAssistance(speciesId: string): Promise<void> {
    try { this.assistance.set(await this.extraction.overview(speciesId)); }
    catch { this.assistance.set(null); }
  }
  comparable(): boolean { return COMPARABLE.includes(this.form.controls.category.value); }
  toggleSource(id: string, checked: boolean): void {
    const current = this.form.controls.sourceIds.value;
    this.form.controls.sourceIds.setValue(checked ? [...new Set([...current, id])] : current.filter((item) => item !== id));
  }

  async reviewSource(id: string, status: 'accepted' | 'rejected'): Promise<void> {
    await this.run(() => this.literature.reviewSource(id, status, this.note()), status === 'accepted' ? 'Référence acceptée.' : 'Référence rejetée.');
  }
  async reviewAssertion(id: string, status: 'accepted' | 'rejected'): Promise<void> {
    await this.run(() => this.literature.reviewAssertion(this.plant().id, id, status, this.note()), status === 'accepted' ? 'Affirmation validée.' : 'Affirmation rejetée.');
  }
  async addAssertion(): Promise<void> {
    const value = this.form.getRawValue();
    if (this.form.invalid || !value.sourceIds.length) { this.form.markAllAsTouched(); this.error.set('Rédigez l’affirmation et cochez au moins une référence acceptée.'); return; }
    await this.run(() => this.literature.createAssertion(this.plant().id, {
      category: value.category, evidenceNature: value.evidenceNature, statement: value.statement.trim(), population: value.population.trim() || undefined,
      normalizedTermId: this.comparable() && value.normalizedTermId ? value.normalizedTermId : undefined, sourceIds: value.sourceIds,
      relevantPage: value.relevantPage.trim() || undefined, relevantPassage: value.relevantPassage.trim() || undefined,
    }), 'Affirmation enregistrée : elle attend la validation d’un réviseur.');
    if (!this.error()) this.form.reset({ category: 'adverse_effect', evidenceNature: 'clinical', sourceIds: [] });
  }

  /** Un motif est exigé par l'API pour toute décision de revue. */
  private note(): string {
    const note = this.reviewNote.value.trim();
    if (note.length < 3) throw new Error('note');
    return note;
  }

  private async run(work: () => Promise<unknown>, success: string): Promise<void> {
    this.busy.set(true); this.error.set(''); this.message.set('');
    try { await work(); this.message.set(success); this.changed.emit(); }
    catch (error) {
      this.error.set(error instanceof Error && error.message === 'note' ? 'Indiquez un motif de décision (3 caractères au moins).'
        : error instanceof HttpErrorResponse && error.status === 403 ? 'Action réservée aux réviseurs et à l’administrateur.'
          : error instanceof HttpErrorResponse && error.status === 409 ? 'Une extraction est déjà en cours pour cette référence.'
            : error instanceof HttpErrorResponse && error.status === 503 ? 'L’aide documentaire n’est pas configurée sur ce serveur.'
              : error instanceof HttpErrorResponse && error.status === 400 ? 'Saisie refusée : références acceptées, résumé autorisé et terme du dictionnaire requis.'
                : 'Action impossible : vérifiez la connexion au serveur.');
    } finally { this.busy.set(false); }
  }
}
