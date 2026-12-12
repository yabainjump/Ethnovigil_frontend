import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type { AuditPage } from '../../core/models/tranquil.model';
import { TranquilApiService } from '../../core/services/tranquil-api.service';
import { actionLabel, entityLabel, formatDateTime, plural } from './console-format';

/** Journal d'audit (ADR-0032) : qui a fait quoi, et quand. Aucune donnée de fiche n'y figure. */
@Component({
  selector: 'app-tranquil-audit',
  imports: [FormsModule],
  template: `
    <section class="console-section">
      <h1>Journal d'audit</h1>
      <p class="console-lead">Les décisions et les modifications enregistrées par la plateforme, de la plus récente à la plus ancienne.</p>

      <div class="console-filters">
        <select class="console-field" [(ngModel)]="entityType" (ngModelChange)="search()" aria-label="Filtrer par type d'élément">
          <option value="">Tous les éléments</option>
          @for (type of entityTypes(); track type) { <option [value]="type">{{ entity(type) }}</option> }
        </select>
        <span class="field-pair">
          <label for="audit-from">Du</label>
          <input id="audit-from" class="console-field" type="date" [(ngModel)]="from" (ngModelChange)="search()">
        </span>
        <span class="field-pair">
          <label for="audit-to">au</label>
          <input id="audit-to" class="console-field" type="date" [(ngModel)]="to" (ngModelChange)="search()">
        </span>
      </div>

      @if (error()) { <p class="console-error">{{ error() }}</p> }

      @if (page(); as data) {
        @if (data.items.length) {
          <div class="console-table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Auteur</th><th>Action</th><th>Élément</th></tr></thead>
              <tbody>
                @for (event of data.items; track event.id) {
                  <tr>
                    <td class="muted">{{ dateTime(event.createdAt) }}</td>
                    <td>{{ event.actorName ?? 'Compte supprimé' }}</td>
                    <td>{{ action(event.action) }}</td>
                    <td class="muted">{{ entity(event.entityType) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <div class="console-pager">
            <button type="button" class="console-button" [disabled]="data.page <= 1" (click)="goTo(data.page - 1)">Précédent</button>
            <span>{{ n(data.total, 'événement') }} · page {{ data.page }} sur {{ pageCount() }}</span>
            <button type="button" class="console-button" [disabled]="data.page >= pageCount()" (click)="goTo(data.page + 1)">Suivant</button>
          </div>
        } @else {
          <div class="console-empty"><p>Aucun événement pour ces critères.</p></div>
        }
      } @else if (!error()) {
        <p class="muted">Chargement…</p>
      }
    </section>
  `,
})
export class TranquilAuditComponent {
  private readonly api = inject(TranquilApiService);
  readonly page = signal<AuditPage | null>(null);
  readonly error = signal('');
  entityType = '';
  from = '';
  to = '';

  readonly entityTypes = computed(() => this.page()?.entityTypes ?? []);
  readonly pageCount = computed(() => {
    const data = this.page();
    return data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  });

  readonly dateTime = formatDateTime;
  readonly action = actionLabel;
  readonly entity = entityLabel;
  readonly n = plural;

  constructor() { void this.load(1); }

  search(): void { void this.load(1); }
  goTo(page: number): void { void this.load(page); }

  private async load(page: number): Promise<void> {
    this.error.set('');
    try {
      this.page.set(await this.api.audit({
        page, entityType: this.entityType || undefined,
        // Les bornes du champ `date` couvrent la journée entière, de son premier à son dernier instant.
        from: this.from ? `${this.from}T00:00:00.000Z` : undefined,
        to: this.to ? `${this.to}T23:59:59.999Z` : undefined,
      }));
    } catch {
      this.error.set('Journal indisponible : vérifiez la connexion au serveur.');
    }
  }
}
