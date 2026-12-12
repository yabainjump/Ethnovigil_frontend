import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, inject, signal, viewChild } from '@angular/core';

/**
 * Demande de confirmation de la console (ADR-0032), sur l'élément `dialog` du navigateur plutôt que sur une boîte
 * d'Ionic : la console est écrite en Angular seul. `showModal()` apporte lui-même le fond assombri, le piège au
 * clavier et la fermeture par Échap.
 *
 * Toute fermeture qui n'est pas « Confirmer » — Échap, clic hors du cadre, bouton Annuler — vaut refus : une action
 * de la console ne part jamais sur un geste ambigu.
 */
@Component({
  selector: 'app-console-confirm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="console-dialog" (close)="settle()">
      <h2>{{ header() }}</h2>
      <p>{{ message() }}</p>
      <div class="console-dialog-actions">
        <button type="button" class="console-button" (click)="answer(false)">Annuler</button>
        <button type="button" class="console-button primary" (click)="answer(true)">Confirmer</button>
      </div>
    </dialog>
  `,
})
export class ConsoleConfirmComponent {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly changes = inject(ChangeDetectorRef);
  readonly header = signal('');
  readonly message = signal('');

  private pending: ((confirmed: boolean) => void) | null = null;
  private confirmed = false;

  /** Ouvre la demande et rend la réponse. Le texte est peint avant l'ouverture, jamais après. */
  ask(header: string, message: string): Promise<boolean> {
    this.header.set(header);
    this.message.set(message);
    this.confirmed = false;
    this.changes.detectChanges();
    this.dialog().nativeElement.showModal();
    return new Promise((resolve) => { this.pending = resolve; });
  }

  answer(confirmed: boolean): void {
    this.confirmed = confirmed;
    this.dialog().nativeElement.close();
  }

  /** Appelé à chaque fermeture, quelle qu'en soit la cause. */
  settle(): void {
    const resolve = this.pending;
    this.pending = null;
    resolve?.(this.confirmed);
  }
}
