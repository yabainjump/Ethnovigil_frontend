import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

export interface FrequencyBar { label: string; count: number; share?: number }

/**
 * Tableau de fréquence avec barres horizontales (design.md « Statistiques — J6 »). Chaque ligne se lit en texte
 * (libellé, effectif, part); la barre est décorative. Les premières lignes s'affichent, la suite sur demande.
 */
@Component({
  selector: 'app-frequency-bars',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="frequency" [attr.aria-label]="title()">
      <header><h3>{{ title() }}</h3>@if (caption()) {<p>{{ caption() }}</p>}</header>
      @if (!items().length) {
        <p class="empty">Aucune donnée pour ces filtres.</p>
      } @else {
        <ol>
          @for (item of visible(); track $index) {
            <li>
              <span class="row"><span class="label">{{ item.label }}</span>
                <span class="value"><strong>{{ count(item.count) }}</strong>@if (item.share !== undefined) {<small>{{ percent(item.share) }}</small>}</span></span>
              <span class="track" aria-hidden="true"><span class="bar" [class.vigilance]="tone() === 'vigilance'" [style.width.%]="width(item)"></span></span>
            </li>
          }
        </ol>
        @if (items().length > limit()) {
          <button type="button" class="more" (click)="expanded.set(!expanded())" [attr.aria-expanded]="expanded()">
            {{ expanded() ? 'Afficher moins' : 'Afficher les ' + items().length + ' lignes' }}</button>
        }
      }
    </section>
  `,
  styles: [`
    .frequency { min-width: 0; }
    header h3 { margin: 0; color: var(--ion-color-forest, #153f35); font-size: .95rem; }
    header p { margin: 2px 0 8px; color: var(--ion-color-medium); font-size: .75rem; }
    ol { margin: 0; padding: 0; list-style: none; display: grid; gap: 10px; }
    .row { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; font-size: .84rem; }
    .label { min-width: 0; overflow-wrap: anywhere; color: #1f2d28; }
    .value { display: flex; gap: 6px; align-items: baseline; flex-shrink: 0; }
    .value small { color: var(--ion-color-medium); }
    .track { display: block; height: 8px; margin-top: 4px; border-radius: 9999px; background: #eef4f1; overflow: hidden; }
    .bar { display: block; height: 100%; min-width: 2px; border-radius: 9999px; background: var(--ion-color-primary, #198368); }
    .bar.vigilance { background: var(--ion-color-warning, #d69a42); }
    .more { min-height: 44px; margin-top: 6px; padding: 0 4px; border: 0; background: transparent; color: var(--ion-color-primary); font: inherit; font-weight: 700; cursor: pointer; }
    .more:focus-visible { outline: 3px solid var(--ion-color-primary); outline-offset: 2px; }
    .empty { color: var(--ion-color-medium); font-size: .84rem; }
  `],
})
export class FrequencyBarsComponent {
  readonly title = input.required<string>();
  readonly caption = input('');
  readonly items = input.required<readonly FrequencyBar[]>();
  readonly limit = input(8);
  readonly tone = input<'primary' | 'vigilance'>('primary');
  readonly expanded = signal(false);
  readonly visible = computed(() => this.expanded() ? this.items() : this.items().slice(0, this.limit()));
  private readonly max = computed(() => Math.max(1, ...this.items().map((item) => item.count)));
  /** Nombres au format français (66,7 %), indépendamment de la locale Angular de l'application. */
  count(value: number): string { return value.toLocaleString('fr-FR'); }
  percent(share: number): string { return `${(share * 100).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`; }
  /** Longueur relative au plus grand effectif du tableau, lisible même quand les parts sont faibles. */
  width(item: FrequencyBar): number { return Math.round((item.count / this.max()) * 100); }
}
