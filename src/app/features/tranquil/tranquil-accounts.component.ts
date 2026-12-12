import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import type { AccountPage, ManagedAccount, ManagedRole } from '../../core/models/tranquil.model';
import { ConsoleConfirmComponent } from './console-confirm.component';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { TranquilApiService } from '../../core/services/tranquil-api.service';
import { formatDate, plural, roleLabel } from './console-format';

const ROLES: ManagedRole[] = ['collector', 'reviewer', 'admin'];

/**
 * Comptes et rôles (ADR-0032). Les deux actions interdites — agir sur son propre compte, retirer le dernier
 * administrateur actif — ne montrent pas de bouton désactivé : le bouton est absent et la raison est écrite. Le
 * serveur refuse de toute façon ces actions ; l'interface se contente de ne pas les proposer.
 */
@Component({
  selector: 'app-tranquil-accounts',
  imports: [FormsModule, ConsoleConfirmComponent],
  template: `
    <section class="console-section">
      <h1>Comptes et rôles</h1>
      <p class="console-lead">
        Changer un rôle ou désactiver un compte prend effet dès la requête suivante de la personne. Chaque action est
        inscrite au journal.
      </p>

      <div class="console-filters">
        <input class="console-field" type="search" placeholder="Nom, téléphone ou e-mail"
               [(ngModel)]="query" (keyup.enter)="search()" aria-label="Rechercher un compte">
        <select class="console-field" [(ngModel)]="role" (ngModelChange)="search()" aria-label="Filtrer par rôle">
          <option value="">Tous les rôles</option>
          @for (value of roles; track value) { <option [value]="value">{{ label(value) }}</option> }
        </select>
        <select class="console-field" [(ngModel)]="active" (ngModelChange)="search()" aria-label="Filtrer par état">
          <option value="">Actifs et désactivés</option>
          <option value="true">Actifs</option>
          <option value="false">Désactivés</option>
        </select>
        <button type="button" class="console-button" (click)="search()">Rechercher</button>
      </div>

      @if (error()) { <p class="console-error">{{ error() }}</p> }

      @if (page(); as data) {
        @if (data.items.length) {
          <div class="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nom</th><th>Contact</th><th>Rôle</th><th>État</th><th>Inscrit le</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (account of data.items; track account.id) {
                  <tr [class.inactive]="!account.active">
                    <td>
                      {{ account.displayName }}
                      @if (account.verified) { <span class="pill verified">vérifié</span> }
                    </td>
                    <td class="muted">{{ account.phoneE164 ?? account.email ?? '—' }}</td>
                    <td><span class="pill" [class]="'pill ' + account.role">{{ label(account.role) }}</span></td>
                    <td>
                      @if (account.active) { <span class="muted">Actif</span> }
                      @else { <span class="pill off">désactivé</span> }
                    </td>
                    <td class="muted">{{ date(account.createdAt) }}</td>
                    <td>
                      @if (isSelf(account)) {
                        <span class="muted">Votre compte</span>
                      } @else {
                        <div class="row-actions">
                          <!-- L'attribut selected sur l'option, et non value sur le select : les options naissent après lui. -->
                          <select class="console-field" [disabled]="busy()"
                                  (change)="promptRole(account, $any($event.target).value)"
                                  [attr.aria-label]="'Rôle de ' + account.displayName">
                            @for (value of roles; track value) {
                              <option [value]="value" [selected]="value === account.role">{{ label(value) }}</option>
                            }
                          </select>
                          @if (canDeactivate(account)) {
                            <button type="button" class="console-button" [class.danger]="account.active" [disabled]="busy()"
                                    (click)="promptActivation(account)">
                              {{ account.active ? 'Désactiver' : 'Réactiver' }}
                            </button>
                          } @else {
                            <span class="muted">Dernier administrateur actif</span>
                          }
                        </div>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>

          <div class="console-pager">
            <button type="button" class="console-button" [disabled]="data.page <= 1 || busy()" (click)="goTo(data.page - 1)">Précédent</button>
            <span>{{ n(data.total, 'compte') }} · page {{ data.page }} sur {{ pageCount() }}</span>
            <button type="button" class="console-button" [disabled]="data.page >= pageCount() || busy()" (click)="goTo(data.page + 1)">Suivant</button>
          </div>
        } @else {
          <div class="console-empty"><p>Aucun compte ne correspond à cette recherche.</p></div>
        }
      } @else if (!error()) {
        <p class="muted">Chargement…</p>
      }
    </section>

    <app-console-confirm />
  `,
})
export class TranquilAccountsComponent {
  private readonly api = inject(TranquilApiService);
  private readonly auth = inject(AuthSessionService);
  private readonly dialog = viewChild.required(ConsoleConfirmComponent);

  readonly page = signal<AccountPage | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly roles = ROLES;
  query = '';
  role = '';
  active = '';

  readonly pageCount = computed(() => {
    const data = this.page();
    return data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  });

  readonly label = roleLabel;
  readonly n = plural;
  readonly date = formatDate;

  constructor() { void this.load(1); }

  isSelf(account: ManagedAccount): boolean { return account.id === this.auth.user()?.id; }

  /**
   * Le dernier administrateur actif ne peut pas être désactivé. La console le déduit de ce qu'elle affiche : si la
   * page courante est filtrée, elle peut se tromper par excès de prudence, et le serveur tranche en dernier ressort.
   */
  canDeactivate(account: ManagedAccount): boolean {
    if (!account.active || account.role !== 'admin') return true;
    const activeAdmins = (this.page()?.items ?? []).filter((item) => item.active && item.role === 'admin').length;
    return activeAdmins > 1;
  }

  search(): void { void this.load(1); }
  goTo(page: number): void { void this.load(page); }

  async promptRole(account: ManagedAccount, nextRole: ManagedRole): Promise<void> {
    if (nextRole === account.role) return;
    const confirmed = await this.confirm('Changer le rôle ?',
      `${account.displayName} deviendra ${roleLabel(nextRole).toLowerCase()} dès sa prochaine requête.`);
    if (!confirmed) { await this.load(this.page()?.page ?? 1); return; }
    await this.run(() => this.api.changeRole(account.id, nextRole));
  }

  async promptActivation(account: ManagedAccount): Promise<void> {
    const message = account.active
      ? `${account.displayName} perdra l'accès à la plateforme dès sa prochaine requête. Ses fiches sont conservées.`
      : `${account.displayName} retrouvera l'accès à la plateforme avec son rôle actuel.`;
    if (!await this.confirm(account.active ? 'Désactiver ce compte ?' : 'Réactiver ce compte ?', message)) return;
    await this.run(() => this.api.changeActivation(account.id, !account.active));
  }

  private confirm(header: string, message: string): Promise<boolean> {
    return this.dialog().ask(header, message);
  }

  private async run(work: () => Promise<unknown>): Promise<void> {
    this.busy.set(true); this.error.set('');
    try { await work(); }
    catch (error) {
      // 409 : un garde-fou du serveur a refusé, et son message dit lequel.
      this.error.set(error instanceof HttpErrorResponse && error.status === 409
        ? String((error.error as { message?: string } | null)?.message ?? 'Action refusée.')
        : 'Action impossible : vérifiez la connexion au serveur.');
    } finally {
      this.busy.set(false);
      await this.load(this.page()?.page ?? 1);
    }
  }

  private async load(page: number): Promise<void> {
    try {
      this.page.set(await this.api.accounts({
        page, query: this.query.trim(), role: this.role || undefined, active: this.active || undefined,
      }));
    } catch {
      this.error.set('Liste indisponible : vérifiez la connexion au serveur.');
    }
  }
}
