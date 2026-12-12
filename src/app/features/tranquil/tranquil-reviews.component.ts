import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ReviewQueue } from '../../core/models/tranquil.model';
import { TranquilApiService } from '../../core/services/tranquil-api.service';
import { formatDate, formatWaiting } from './console-format';

/** Au-delà de ce nombre de jours, l'attente s'affiche en ambre : une charge à regarder, pas une alerte. */
const NOTICEABLE_WAIT = 7;

/**
 * Files de revue (ADR-0032), en lecture seule. La console compte ; les réviseurs décident dans leur écran. Aucun
 * bouton d'acceptation ou de rejet n'existe ici.
 */
@Component({
  selector: 'app-tranquil-reviews',
  imports: [RouterLink],
  template: `
    <section class="console-section">
      <h1>Revues en attente</h1>
      <p class="console-lead">
        Ce que les réviseurs ont à traiter. La console ne décide rien : chaque ligne ouvre l'écran où la décision se
        prend, par la personne habilitée.
      </p>

      @if (error()) { <p class="console-error">{{ error() }}</p> }

      @if (queues(); as list) {
        <div class="console-table-wrap">
          <table>
            <thead>
              <tr><th>File</th><th class="numeric">En attente</th><th>Plus ancienne demande</th><th>Attente</th><th></th></tr>
            </thead>
            <tbody>
              @for (queue of list; track queue.key) {
                <tr>
                  <td>{{ queue.label }}</td>
                  <td class="numeric">{{ queue.total }}</td>
                  <td class="muted">{{ date(queue.oldest) }}</td>
                  <td [class.attention]="isNoticeable(queue)" [class.muted]="!isNoticeable(queue)">
                    {{ waiting(queue.waitingDays) }}
                  </td>
                  <td>
                    @if (queue.total > 0) {
                      <a class="console-button" [routerLink]="queue.route">Ouvrir</a>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      } @else if (!error()) {
        <p class="muted">Chargement…</p>
      }
    </section>
  `,
})
export class TranquilReviewsComponent {
  private readonly api = inject(TranquilApiService);
  readonly queues = signal<ReviewQueue[] | null>(null);
  readonly error = signal('');

  readonly date = formatDate;
  readonly waiting = formatWaiting;

  constructor() { void this.load(); }

  isNoticeable(queue: ReviewQueue): boolean { return (queue.waitingDays ?? 0) >= NOTICEABLE_WAIT; }

  private async load(): Promise<void> {
    try { this.queues.set((await this.api.reviews()).queues); }
    catch { this.error.set('Files indisponibles : vérifiez la connexion au serveur.'); }
  }
}
