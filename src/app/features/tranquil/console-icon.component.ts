import { ChangeDetectionStrategy, Component, input } from '@angular/core';

export type ConsoleIconName =
  | 'grid' | 'people' | 'list' | 'flask' | 'sync' | 'time' | 'location' | 'book' | 'leaf' | 'exit';

/**
 * Icônes de la console (ADR-0032). Elles sont dessinées ici, au trait, plutôt qu'empruntées à la bibliothèque
 * d'Ionic : la console est écrite en Angular seul, sans composant Ionic, et n'a que dix icônes à porter.
 *
 * Chaque dessin tient dans une grille de 24, hérite la couleur du texte et reste caché des lecteurs d'écran : le
 * libellé qui accompagne l'icône dit déjà ce qu'elle montre.
 */
@Component({
  selector: 'app-console-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg class="console-icon" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
         stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">
      @switch (name()) {
        @case ('grid') {
          <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="3.5" width="7" height="7" rx="1.5" />
          <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
          <rect x="13.5" y="13.5" width="7" height="7" rx="1.5" />
        }
        @case ('people') {
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3.5 19.6c0-3 2.5-4.9 5.5-4.9s5.5 1.9 5.5 4.9" />
          <path d="M16.2 5.3a3.2 3.2 0 0 1 0 5.4" />
          <path d="M17.7 15c2 .6 3.2 2.1 3.2 4.6" />
        }
        @case ('list') {
          <path d="M8.5 6.5h12M8.5 12h12M8.5 17.5h12" />
          <circle cx="4.6" cy="6.5" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="4.6" cy="12" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="4.6" cy="17.5" r="1.1" fill="currentColor" stroke="none" />
        }
        @case ('flask') {
          <path d="M9.5 3.5h5" />
          <path d="M10.6 3.5v5.3L5.7 17.4a2 2 0 0 0 1.7 3.1h9.2a2 2 0 0 0 1.7-3.1l-4.9-8.6V3.5" />
          <path d="M8.1 14.6h7.8" />
        }
        @case ('sync') {
          <path d="M4.6 12a7.4 7.4 0 0 1 12.6-5.2l2.3 2.2" />
          <path d="M19.5 4.6v4.9h-4.9" />
          <path d="M19.4 12a7.4 7.4 0 0 1-12.6 5.2l-2.3-2.2" />
          <path d="M4.5 19.4v-4.9h4.9" />
        }
        @case ('time') {
          <circle cx="12" cy="12" r="8.4" />
          <path d="M12 7v5.3l3.3 2" />
        }
        @case ('location') {
          <path d="M12 20.8s6.4-6 6.4-10.4a6.4 6.4 0 1 0-12.8 0C5.6 14.8 12 20.8 12 20.8Z" />
          <circle cx="12" cy="10.3" r="2.4" />
        }
        @case ('book') {
          <path d="M12 6.9C10.6 5.5 8.6 4.9 4.6 5.1v13c4-.2 6 .4 7.4 1.8 1.4-1.4 3.4-2 7.4-1.8v-13c-4-.2-6 .4-7.4 1.8Z" />
          <path d="M12 6.9v13" />
        }
        @case ('leaf') {
          <path d="M19.8 4.6c0 8.8-4.9 12.8-9.8 12.8a4.9 4.9 0 0 1-4.9-4.9c0-4.9 4.9-7.9 14.7-7.9Z" />
          <path d="M4.6 20.4c2.4-4.4 6.3-7.8 10.7-9.7" />
        }
        @case ('exit') {
          <path d="M14.4 4.6H7.6a2 2 0 0 0-2 2v10.8a2 2 0 0 0 2 2h6.8" />
          <path d="m17 8.6 3.4 3.4L17 15.4" />
          <path d="M20.1 12h-8.9" />
        }
      }
    </svg>
  `,
})
export class ConsoleIconComponent {
  readonly name = input.required<ConsoleIconName>();
}
