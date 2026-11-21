import { Component, computed, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonSelect, IonSelectOption, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { BODY_SYSTEM_OPTIONS, optionLabel } from '../../core/models/field-vocabulary';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { TermDictionaryService, type HarmonizationRow } from '../../core/services/term-dictionary.service';

/**
 * Harmonisation des termes rapportés de toute l'étude (ADR-0024, cahier des charges § 9 et 23). Le réviseur choisit
 * un terme du dictionnaire pour toutes les manifestations d'un même terme rapporté; les paroles restent inchangées.
 */
@Component({
  selector: 'app-normalization-review',
  templateUrl: './normalization-review.page.html',
  styleUrl: './localities-admin.page.scss',
  imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonItem, IonLabel, IonSelect, IonSelectOption, IonButton, IonSpinner],
})
export class NormalizationReviewPage {
  readonly auth = inject(AuthSessionService);
  readonly dictionary = inject(TermDictionaryService);
  readonly rows = signal<HarmonizationRow[]>([]);
  readonly loading = signal(false);
  readonly busy = signal('');
  readonly error = signal('');
  readonly message = signal('');
  readonly onlyPending = signal(true);
  readonly choices = new Map<string, string>();
  readonly visible = computed(() => this.onlyPending() ? this.rows().filter((row) => row.pending > 0) : this.rows());

  get canReview(): boolean { const role = this.auth.user()?.role; return role === 'reviewer' || role === 'admin'; }
  async ionViewWillEnter(): Promise<void> { if (this.canReview) { void this.dictionary.refresh(); await this.load(); } }
  systemLabel(value: string): string { return optionLabel(BODY_SYSTEM_OPTIONS, value); }
  choose(row: HarmonizationRow, value: string): void { this.choices.set(row.termKey, value); }
  chosen(row: HarmonizationRow): string { return this.choices.get(row.termKey) ?? row.proposal?.id ?? ''; }

  async apply(row: HarmonizationRow, refuse = false): Promise<void> {
    const termId = refuse ? null : this.chosen(row) || null;
    if (!refuse && !termId) { this.error.set('Choisissez un terme du dictionnaire, ou « Aucun terme ».'); return; }
    this.busy.set(row.termKey); this.error.set(''); this.message.set('');
    try {
      const result = await this.dictionary.applyHarmonization(row.termKey, termId);
      this.message.set(`« ${row.label} » : ${result.manifestations} manifestation(s) dans ${result.observations} observation(s) mises à jour. Les téléphones les recevront à la prochaine synchronisation.`);
      await this.load();
    } catch (error) {
      this.error.set(error instanceof HttpErrorResponse && error.status === 403 ? 'Action réservée aux réviseurs et à l’administrateur.' : 'Harmonisation impossible : vérifiez la connexion au serveur.');
    } finally { this.busy.set(''); }
  }

  private async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try { this.rows.set(await this.dictionary.harmonizationRows()); }
    catch { this.error.set('Termes de l’étude indisponibles : une connexion au serveur est nécessaire.'); }
    finally { this.loading.set(false); }
  }
}
