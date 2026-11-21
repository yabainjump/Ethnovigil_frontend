import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonSelect, IonSelectOption, IonSpinner, IonTextarea, IonTitle, IonToggle, IonToolbar } from '@ionic/angular';
import { BODY_SYSTEM_OPTIONS, optionLabel } from '../../core/models/field-vocabulary';
import type { DictionaryTerm } from '../../core/normalization/term-normalization';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { TermDictionaryService } from '../../core/services/term-dictionary.service';
import { FieldLabelComponent } from '../../shared/components/field-label/field-label.component';

/** Administration du dictionnaire des termes normalisés (ADR-0024) : ajout, modification, validation, désactivation. */
@Component({
  selector: 'app-terms-admin',
  templateUrl: './terms-admin.page.html',
  styleUrl: './localities-admin.page.scss',
  imports: [ReactiveFormsModule, FieldLabelComponent, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonInput, IonTextarea, IonItem, IonLabel,
    IonSelect, IonSelectOption, IonButton, IonToggle, IonSpinner],
})
export class TermsAdminPage {
  readonly auth = inject(AuthSessionService);
  private readonly dictionary = inject(TermDictionaryService);
  readonly systems = BODY_SYSTEM_OPTIONS.filter(([value]) => value !== 'unclassified');
  readonly items = signal<DictionaryTerm[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly editing = signal<string | null>(null);
  readonly form = new FormGroup({
    label: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(160)] }),
    bodySystem: new FormControl('general', { nonNullable: true }),
    synonyms: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(6000)] }),
  });

  get isAdmin(): boolean { return this.auth.user()?.role === 'admin'; }
  async ionViewWillEnter(): Promise<void> { if (this.isAdmin) await this.load(); }
  systemLabel(value: string): string { return optionLabel(BODY_SYSTEM_OPTIONS, value); }

  edit(term: DictionaryTerm | null): void {
    this.editing.set(term?.id ?? 'new');
    this.form.reset({ label: term?.label ?? '', bodySystem: term?.bodySystem ?? 'general', synonyms: term?.synonyms.join('\n') ?? '' });
  }
  cancel(): void { this.editing.set(null); }

  async save(): Promise<void> {
    if (this.form.invalid || this.busy()) { this.form.markAllAsTouched(); return; }
    const value = this.form.getRawValue();
    const input = { label: value.label.trim(), bodySystem: value.bodySystem, synonyms: value.synonyms.split(/[\n;,]/).map((item) => item.trim()).filter(Boolean).slice(0, 50) };
    const id = this.editing();
    await this.run(() => id && id !== 'new' ? this.dictionary.update(id, input) : this.dictionary.create(input));
    if (!this.error()) this.editing.set(null);
  }

  async toggle(term: DictionaryTerm, field: 'active' | 'reviewed', value: boolean): Promise<void> { await this.run(() => this.dictionary.update(term.id, { [field]: value })); }

  private async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try { this.apply(await this.dictionary.listAll()); } catch { this.error.set('Dictionnaire indisponible : vérifiez la connexion au serveur.'); } finally { this.loading.set(false); }
  }

  private async run(work: () => Promise<unknown>): Promise<void> {
    this.busy.set(true); this.error.set('');
    try { await work(); this.apply(await this.dictionary.listAll()); }
    catch (error) {
      this.error.set(error instanceof HttpErrorResponse && error.status === 409 ? 'Ce terme existe déjà.'
        : error instanceof HttpErrorResponse && error.status === 400 ? 'Saisie refusée : vérifiez le terme et ses synonymes (120 caractères au plus chacun).'
          : 'Modification impossible : vérifiez la connexion au serveur.');
    } finally { this.busy.set(false); }
  }

  private apply(items: DictionaryTerm[]): void {
    const sorted = [...items].sort((a, b) => a.label.localeCompare(b.label, 'fr'));
    this.items.set(sorted);
    this.dictionary.remember(sorted);
  }
}
