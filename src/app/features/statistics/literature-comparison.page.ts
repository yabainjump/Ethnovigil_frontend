import { Component, inject, signal } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { BODY_SYSTEM_OPTIONS, optionLabel } from '../../core/models/field-vocabulary';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { LiteratureService, type InvestigationSignal, type LiteratureSource, type SpeciesComparison, type SpeciesOverview } from '../../core/services/literature.service';

/** Comparaison terrain/littérature (§ 20) et pistes à investiguer (§ 22), ADR-0025. Réviseurs et administrateur. */
@Component({
  selector: 'app-literature-comparison',
  templateUrl: './literature-comparison.page.html',
  styleUrl: './literature-comparison.page.scss',
  imports: [RouterLink, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonButton, IonSpinner],
})
export class LiteratureComparisonPage {
  readonly auth = inject(AuthSessionService);
  private readonly literature = inject(LiteratureService);
  readonly signals = signal<InvestigationSignal[]>([]);
  readonly species = signal<SpeciesOverview[]>([]);
  readonly comparison = signal<SpeciesComparison | undefined>(undefined);
  readonly notice = signal('');
  readonly loading = signal(false);
  readonly error = signal('');

  get canReview(): boolean { const role = this.auth.user()?.role; return role === 'reviewer' || role === 'admin'; }
  async ionViewWillEnter(): Promise<void> { if (this.canReview) await this.load(); }
  systemLabel(value: string): string { return optionLabel(BODY_SYSTEM_OPTIONS, value); }
  signalTitle(kind: InvestigationSignal['kind']): string {
    return kind === 'serious-outcome' ? 'Cas sévères' : kind === 'frequent-system' ? 'Association fréquente' : 'Rapporté, non documenté';
  }
  reference(source: LiteratureSource): string {
    return [source.authors, source.year ?? 's. d.', source.title, source.journal, source.page].filter((part) => part !== '' && part !== null).join(' · ');
  }

  async open(speciesId: string): Promise<void> {
    this.error.set('');
    try { this.comparison.set(await this.literature.comparison(speciesId)); }
    catch { this.error.set('Comparaison indisponible pour cette espèce.'); }
  }

  private async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try {
      const [overview, signals] = await Promise.all([this.literature.overview(), this.literature.signals()]);
      this.species.set(overview.species); this.notice.set(overview.notice); this.signals.set(signals.signals);
    } catch (error) {
      this.error.set(error instanceof HttpErrorResponse && error.status === 403 ? 'Écran réservé aux réviseurs et à l’administrateur.'
        : 'Comparaison indisponible : une connexion au serveur est nécessaire.');
    } finally { this.loading.set(false); }
  }
}
