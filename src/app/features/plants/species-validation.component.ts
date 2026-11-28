import { Component, computed, inject, input, output, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonButton, IonIcon, IonInput } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { shieldCheckmarkOutline } from 'ionicons/icons';
import type { BotanicalSpeciesDetail, BotanicalSpecies } from '../../core/models/science.model';
import { ScienceApiService } from '../../core/services/science-api.service';
import { FieldLabelComponent } from '../../shared/components/field-label/field-label.component';

type ValidationStatus = BotanicalSpecies['validationStatus'];
interface ValidationAction { status: ValidationStatus; label: string; primary: boolean }

export const VALIDATION_LABELS: Record<ValidationStatus, string> = { draft: 'Brouillon', validated: 'Validée', retired: 'Retirée' };
const EXPLANATIONS: Record<ValidationStatus, string> = {
  draft: 'Visible des seuls réviseurs et de l’administrateur. Les collecteurs, les paquets hors ligne et les analyses in silico n’y ont pas accès.',
  validated: 'Visible des collecteurs, incluse dans les prochains paquets hors ligne ; les analyses in silico sont possibles.',
  retired: 'Sortie du catalogue des collecteurs et des prochains paquets hors ligne. Elle reste consultable par les réviseurs.',
};
const DONE: Record<ValidationStatus, string> = { draft: 'Fiche remise en brouillon.', validated: 'Fiche validée.', retired: 'Fiche retirée.' };
const ACTIONS: Record<ValidationStatus, ValidationAction[]> = {
  draft: [{ status: 'validated', label: 'Valider la fiche', primary: true }, { status: 'retired', label: 'Retirer', primary: false }],
  validated: [{ status: 'draft', label: 'Remettre en brouillon', primary: false }, { status: 'retired', label: 'Retirer', primary: false }],
  retired: [{ status: 'validated', label: 'Valider de nouveau', primary: true }, { status: 'draft', label: 'Remettre en brouillon', primary: false }],
};

/**
 * Bloc « Validation de la fiche » (ADR-0029), réservé aux réviseurs et à l'administrateur, en ligne. Une décision
 * change ce que voient les collecteurs : elle est auditée côté serveur, avec un motif facultatif.
 */
@Component({
  selector: 'app-species-validation',
  templateUrl: './species-validation.component.html',
  styleUrl: './species-validation.component.scss',
  imports: [ReactiveFormsModule, FieldLabelComponent, IonButton, IonIcon, IonInput],
})
export class SpeciesValidationComponent {
  readonly plant = input.required<BotanicalSpeciesDetail>();
  /** Émis après une décision : la fiche est rechargée. */
  readonly changed = output<void>();
  private readonly api = inject(ScienceApiService);
  readonly labels = VALIDATION_LABELS;
  readonly note = new FormControl('', { nonNullable: true, validators: [Validators.maxLength(1000)] });
  readonly busy = signal(false);
  readonly message = signal('');
  readonly error = signal('');

  readonly status = computed(() => this.plant().validationStatus);
  readonly explanation = computed(() => EXPLANATIONS[this.status()]);
  readonly actions = computed(() => ACTIONS[this.status()]);
  readonly recordedNote = computed(() => String(this.raw()['validation_note'] ?? '').trim());
  readonly decidedOn = computed(() => {
    const value = this.raw()['validated_at'];
    const date = typeof value === 'string' ? new Date(value) : null;
    return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
  });

  constructor() { addIcons({ shieldCheckmarkOutline }); }

  async decide(status: ValidationStatus): Promise<void> {
    if (this.busy() || this.note.invalid) return;
    this.busy.set(true); this.message.set(''); this.error.set('');
    try {
      await this.api.setSpeciesValidation(this.plant().id, status, this.note.value.trim());
      this.note.reset('');
      this.message.set(DONE[status]);
      this.changed.emit();
    } catch (error) {
      this.error.set(validationError(error));
    } finally {
      this.busy.set(false);
    }
  }

  private raw(): Record<string, unknown> { return this.plant() as unknown as Record<string, unknown>; }
}

export function validationError(error: unknown): string {
  if (!(error instanceof HttpErrorResponse) || error.status === 0) return 'Décision non enregistrée : vérifiez la connexion.';
  if (error.status === 403) return 'Votre rôle ne permet pas de valider une fiche.';
  if (error.status === 404) return 'Cette fiche n’existe plus.';
  if (error.status === 400) return 'Décision refusée : le motif dépasse 1 000 caractères.';
  return 'Le serveur n’a pas pu enregistrer la décision.';
}
