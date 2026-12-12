import { Component, inject, signal } from '@angular/core';
import type { RejectedOperation, SyncConflict } from '../../core/models/tranquil.model';
import { TranquilApiService } from '../../core/services/tranquil-api.service';
import { entityTypeLabel, formatDateTime, syncCodeLabel } from './console-format';

/**
 * Synchronisation (ADR-0032) : conflits et envois refusés, en **métadonnées seulement**. Le contenu des fiches et
 * les instantanés conservés pour résoudre un conflit ne remontent pas jusqu'ici, et ne doivent jamais y remonter.
 */
@Component({
  selector: 'app-tranquil-sync',
  template: `
    <section class="console-section">
      <h1>Synchronisation</h1>
      <p class="console-lead">
        Les envois que le serveur a refusés et les fiches modifiées des deux côtés. Seuls le compte, le type, la date
        et le motif sont affichés : jamais le contenu d'une fiche.
      </p>

      @if (error()) { <p class="console-error">{{ error() }}</p> }

      <h2>Conflits</h2>
      @if (conflicts(); as list) {
        @if (list.length) {
          <div class="console-table-wrap">
            <table>
              <thead><tr><th>Compte</th><th>Type</th><th>Détecté le</th></tr></thead>
              <tbody>
                @for (row of list; track row.id) {
                  <tr>
                    <td>{{ row.accountName ?? '—' }}</td>
                    <td class="muted">{{ type(row.entityType) }}</td>
                    <td class="muted">{{ dateTime(row.createdAt) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="muted">
            Un conflit se résout sur l'appareil : la personne rouvre la fiche, vérifie son contenu et l'enregistre de
            nouveau.
          </p>
        } @else {
          <div class="console-empty"><p>Aucun conflit enregistré.</p></div>
        }
      }

      <h2>Envois refusés</h2>
      @if (rejected(); as list) {
        @if (list.length) {
          <div class="console-table-wrap">
            <table>
              <thead><tr><th>Compte</th><th>Type</th><th>Motif du refus</th><th>Le</th></tr></thead>
              <tbody>
                @for (row of list; track row.operationId) {
                  <tr>
                    <td>{{ row.accountName ?? '—' }}</td>
                    <td class="muted">{{ type(row.entityType) }}</td>
                    <td>{{ code(row.code) }}</td>
                    <td class="muted">{{ dateTime(row.createdAt) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="console-empty"><p>Aucun envoi refusé.</p></div>
        }
      }
    </section>
  `,
})
export class TranquilSyncComponent {
  private readonly api = inject(TranquilApiService);
  readonly conflicts = signal<SyncConflict[] | null>(null);
  readonly rejected = signal<RejectedOperation[] | null>(null);
  readonly error = signal('');

  readonly dateTime = formatDateTime;
  readonly type = entityTypeLabel;
  readonly code = syncCodeLabel;

  constructor() { void this.load(); }

  private async load(): Promise<void> {
    try {
      const state = await this.api.sync();
      this.conflicts.set(state.conflicts);
      this.rejected.set(state.rejected);
    } catch {
      this.error.set('Données indisponibles : vérifiez la connexion au serveur.');
    }
  }
}
