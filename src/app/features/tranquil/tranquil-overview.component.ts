import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranquilApiService } from '../../core/services/tranquil-api.service';
import type { TranquilOverview } from '../../core/models/tranquil.model';
import { formatWaiting, plural, pluralWord } from './console-format';

/** Vue d'ensemble (ADR-0032) : une tuile par domaine, chacune menant à sa section. */
@Component({
  selector: 'app-tranquil-overview',
  imports: [RouterLink],
  template: `
    <section class="console-section">
      <h1>Vue d'ensemble</h1>
      <p class="console-lead">L'état de la plateforme en un coup d'œil. Chaque tuile mène à sa section.</p>

      @if (error()) { <p class="console-error">{{ error() }}</p> }

      @if (data(); as state) {
        <div class="console-tiles">
          <a class="console-tile" routerLink="/tranquil/comptes">
            <span class="tile-label">Comptes actifs</span>
            <span class="tile-value">{{ state.accounts.collectors + state.accounts.reviewers + state.accounts.admins }}</span>
            <span class="tile-detail">
              {{ n(state.accounts.collectors, 'enquêteur') }} · {{ n(state.accounts.reviewers, 'réviseur') }} · {{ n(state.accounts.admins, 'administrateur') }}
            </span>
          </a>

          <a class="console-tile" routerLink="/tranquil/comptes">
            <span class="tile-label">Comptes désactivés</span>
            <span class="tile-value">{{ state.accounts.inactive }}</span>
            <span class="tile-detail">Sans accès à la plateforme</span>
          </a>

          <a class="console-tile" routerLink="/tranquil/revues">
            <span class="tile-label">Revues en attente</span>
            <span class="tile-value" [class.attention]="state.reviews.total > 0">{{ state.reviews.total }}</span>
            <span class="tile-detail">
              @if (state.reviews.oldestWaitingDays !== null) { La plus ancienne : {{ waiting(state.reviews.oldestWaitingDays) }} }
              @else { Aucune demande en attente }
            </span>
          </a>

          <div class="console-tile">
            <span class="tile-label">Collecte</span>
            <span class="tile-value">{{ state.collection.observations }}</span>
            <span class="tile-detail">
              {{ w(state.collection.observations, 'observation') }} · {{ n(state.collection.surveys, 'enquête') }} · {{ n(state.collection.validatedSpecies, 'espèce validée', 'espèces validées') }}
            </span>
          </div>

          <a class="console-tile" routerLink="/tranquil/calcul">
            <span class="tile-label">Calcul</span>
            <span class="tile-value" [class.attention]="state.compute.failed > 0">{{ state.compute.failed }}</span>
            <span class="tile-detail">en échec sur 7 jours · {{ state.compute.running }} en cours</span>
          </a>

          <a class="console-tile" routerLink="/tranquil/synchronisation">
            <span class="tile-label">Synchronisation</span>
            <span class="tile-value" [class.attention]="state.sync.conflicts > 0">{{ state.sync.conflicts }}</span>
            <span class="tile-detail">
              {{ w(state.sync.conflicts, 'conflit') }} · {{ n(state.sync.rejected, 'envoi refusé', 'envois refusés') }} sur 7 jours
              @if (state.collection.photoErrors > 0) { · {{ n(state.collection.photoErrors, 'photo en erreur', 'photos en erreur') }} }
            </span>
          </a>
        </div>
      } @else if (!error()) {
        <p class="muted">Chargement…</p>
      }
    </section>
  `,
})
export class TranquilOverviewComponent {
  private readonly api = inject(TranquilApiService);
  readonly data = signal<TranquilOverview | null>(null);
  readonly error = signal('');

  constructor() { void this.load(); }

  readonly waiting = formatWaiting;
  readonly n = plural;
  readonly w = pluralWord;

  private async load(): Promise<void> {
    try { this.data.set(await this.api.overview()); }
    catch { this.error.set('Vue d’ensemble indisponible : vérifiez la connexion au serveur.'); }
  }
}
