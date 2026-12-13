import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonSpinner, IonTextarea, IonTitle, IonToolbar, ToastController } from '@ionic/angular';
import type { Survey } from '../../core/models/survey.model';
import { areaSuggestions, LocalityService, type AreaKind } from '../../core/services/locality.service';
import { SurveyStoreService } from '../../core/services/survey-store.service';
import type { SurveyCreationIdentity } from '../../core/services/survey-store.service';

@Component({ selector: 'app-survey-form', templateUrl: './survey-form.page.html', styleUrl: './survey-form.page.scss', imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonInput, IonTextarea, IonButton, IonSpinner, ReactiveFormsModule, RouterLink] })
export class SurveyFormPage {
  private readonly route = inject(ActivatedRoute); private readonly router = inject(Router); private readonly toast = inject(ToastController); private readonly store = inject(SurveyStoreService);
  readonly saving = signal(false); readonly loading = signal(false); readonly loadError = signal(false); existing?: Survey;
  private pendingCreation?: SurveyCreationIdentity;
  /** Localités proposées (ADR-0021), gérées par l'administrateur et gardées pour le hors-ligne; la saisie reste libre. */
  private readonly localities = inject(LocalityService);
  readonly suggestedLocalities = this.localities.names;
  /** Propositions du niveau demandé, filtrées par le lieu choisi juste au-dessus (ADR-0021 amendé). */
  suggestionsFor(kind: AreaKind): string[] {
    const parents: Record<AreaKind, string> = { region: '', department: this.form.controls.region.value,
      subdivision: this.form.controls.department.value, locality: this.form.controls.subdivision.value };
    const proposals = areaSuggestions(this.localities.areas(), kind, parents[kind]);
    // Avant toute réponse du serveur, le découpage est vide : les localités de la fiche restent proposées.
    return proposals.length || kind !== 'locality' ? proposals : this.suggestedLocalities();
  }
  /** Choisir un lieu vide les niveaux en dessous : ils ne se rapportent plus à rien. */
  chooseArea(kind: AreaKind, name: string): void {
    const below: Record<AreaKind, Array<'region' | 'department' | 'subdivision' | 'locality'>> = {
      region: ['department', 'subdivision', 'locality'], department: ['subdivision', 'locality'], subdivision: ['locality'], locality: [],
    };
    this.form.controls[kind].setValue(name);
    for (const field of below[kind]) this.form.controls[field].setValue('');
  }
  readonly form = new FormGroup({
    title: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(160)] }),
    investigatorName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)] }),
    region: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }), department: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
    subdivision: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }), locality: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(120)] }),
    objective: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] }), generalNotes: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(3000)] }),
  });
  async ionViewWillEnter(): Promise<void> {
    void this.localities.refresh();
    const id = this.route.snapshot.paramMap.get('id'); if (!id) return; this.loading.set(true); this.loadError.set(false);
    try { this.existing = await this.store.findById(id); if (!this.existing) { this.loadError.set(true); return; }
      const { title, investigatorName, region, department, subdivision, locality, objective, generalNotes } = this.existing;
      this.form.setValue({ title, investigatorName, region, department, subdivision, locality, objective, generalNotes });
    } catch { this.loadError.set(true); } finally { this.loading.set(false); }
  }
  async save(): Promise<void> {
    if (this.saving()) return; if (this.form.invalid) { this.form.markAllAsTouched(); return; } this.saving.set(true);
    if (!this.existing) this.pendingCreation ??= this.store.createIdentity();
    try {
      const saved = await this.store.saveSurvey(this.form.getRawValue(), this.existing, this.pendingCreation);
      this.existing = saved;
      this.pendingCreation = undefined;
      const notice = await this.toast.create({ message: 'Enquête enregistrée localement.', duration: 2000, color: 'primary' });
      await notice.present();
      const navigated = await this.router.navigate(['/surveys', saved.id], { replaceUrl: true });
      if (!navigated) throw new Error('Router navigation returned false');
    }
    catch { const notice = await this.toast.create({ message: 'Enregistrement local impossible.', duration: 3000, color: 'danger' }); await notice.present(); }
    finally { this.saving.set(false); }
  }
}
