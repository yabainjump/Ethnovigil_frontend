import { ChangeDetectionStrategy, Component, forwardRef, input, signal } from '@angular/core';
import { type ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import type { Option } from '../../../core/models/field-vocabulary';

/**
 * Sélecteur à pastilles (design.md § 5.4). Les valeurs « exclusives » (ex. « inconnu », « aucune »)
 * désélectionnent les autres choix, et inversement.
 */
@Component({
  selector: 'app-choice-chips',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => ChoiceChipsComponent), multi: true }],
  template: `
    <fieldset class="chips" [disabled]="disabled()">
      <legend>{{ label() }}</legend>
      <div class="chip-list">
        @for (option of options(); track option[0]) {
          <button type="button" class="chip" [class.selected]="selected().includes(option[0])"
            [attr.aria-pressed]="selected().includes(option[0])" (click)="toggle(option[0])">
            @if (selected().includes(option[0])) { <span aria-hidden="true">✓</span> }
            {{ option[1] }}
          </button>
        }
      </div>
    </fieldset>
  `,
  styles: [`
    .chips { border: 0; margin: 10px 0 14px; padding: 0; min-width: 0; }
    legend { margin-bottom: 8px; color: var(--ion-color-forest, #153f35); font-size: .82rem; font-weight: 700; }
    .chip-list { display: flex; flex-wrap: wrap; gap: 8px; }
    .chip { min-height: 44px; padding: 8px 14px; border: 1px solid #e1ebe6; border-radius: 9999px; background: #f8f9f5;
      color: #586b64; font: inherit; font-size: .82rem; line-height: 1.2; text-align: left; cursor: pointer; }
    .chip.selected { border-color: #198368; background: #ddebe1; color: #153f35; font-weight: 600; }
    .chip:focus-visible { outline: 3px solid var(--ion-color-primary); outline-offset: 2px; }
    fieldset:disabled .chip { opacity: .6; cursor: not-allowed; }
  `],
})
export class ChoiceChipsComponent implements ControlValueAccessor {
  readonly label = input.required<string>();
  readonly options = input.required<readonly Option[]>();
  readonly exclusive = input<readonly string[]>([]);
  readonly selected = signal<string[]>([]);
  readonly disabled = signal(false);
  private onChange: (value: string[]) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  toggle(value: string): void {
    const current = this.selected();
    const exclusive = this.exclusive();
    let next: string[];
    if (current.includes(value)) next = current.filter((item) => item !== value);
    else if (exclusive.includes(value)) next = [value];
    else next = [...current.filter((item) => !exclusive.includes(item)), value];
    this.selected.set(next);
    this.onChange(next);
    this.onTouched();
  }

  writeValue(value: unknown): void { this.selected.set(Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []); }
  registerOnChange(fn: (value: string[]) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(disabled: boolean): void { this.disabled.set(disabled); }
}
