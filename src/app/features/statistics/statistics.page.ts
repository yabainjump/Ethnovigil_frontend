import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonItem, IonLabel, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { BODY_SYSTEM_OPTIONS, PLANT_PART_OPTIONS, PREPARATION_OPTIONS, ROUTE_OPTIONS, optionLabel } from '../../core/models/field-vocabulary';
import type { FrequencyKey, StatFilters } from '../../core/statistics/field-statistics';
import type { SavedFile } from '../../core/services/data-export.service';
import {
  DENOMINATOR_LABELS, FREQUENCY_TITLES, StatisticsService, denominatorOf, frequencyLabel, type StatisticsResult, type StatisticsScope,
} from '../../core/services/statistics.service';
import { FrequencyBarsComponent, type FrequencyBar } from '../../shared/components/frequency-bars/frequency-bars.component';
import { LiteratureService } from '../../core/services/literature.service';
import { RouterLink } from '@angular/router';

const GROUPS: ReadonlyArray<{ title: string; keys: readonly FrequencyKey[]; tone?: 'vigilance' }> = [
  { title: 'Manifestations rapportées', keys: ['terms', 'normalizedTerms', 'bodySystems', 'severities', 'evolutions', 'onsetCategories', 'patientAgeGroups'], tone: 'vigilance' },
  { title: 'Usages', keys: ['plantParts', 'preparations', 'routes', 'mixtures'] },
  { title: 'Terrain et informateurs', keys: ['localities', 'informantProfiles', 'informantAgeGroups'] },
];

/** Statistiques descriptives J6 (ADR-0023, cahier des charges § 21, 25 et 31). */
@Component({
  selector: 'app-statistics',
  templateUrl: './statistics.page.html',
  styleUrl: './statistics.page.scss',
  imports: [ReactiveFormsModule, RouterLink, DatePipe, FrequencyBarsComponent, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent,
    IonSegment, IonSegmentButton, IonItem, IonLabel, IonSelect, IonSelectOption, IonButton, IonSpinner],
})
export class StatisticsPage {
  private readonly statistics = inject(StatisticsService);
  readonly groups = GROUPS;
  readonly vocab = { bodySystems: BODY_SYSTEM_OPTIONS, plantParts: PLANT_PART_OPTIONS, preparations: PREPARATION_OPTIONS, routes: ROUTE_OPTIONS };
  readonly scope = signal<StatisticsScope>('own');
  readonly result = signal<StatisticsResult | undefined>(undefined);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly exported = signal<SavedFile[]>([]);
  readonly exporting = signal(false);
  readonly canSeeStudy = computed(() => this.statistics.canSeeStudy());
  readonly filters = new FormGroup({
    plant: control(), locality: control(), term: control(), normalizedTerm: control(), bodySystem: control(), plantPart: control(), preparation: control(), route: control(),
  });
  readonly activeFilters = signal(0);
  /** Pistes à investiguer (§ 22, ADR-0025) : tableau de bord chercheur, toute l'étude seulement. */
  readonly signalCount = signal<number | null>(null);
  private readonly literature = inject(LiteratureService);

  async ionViewWillEnter(): Promise<void> { await this.load(); }

  async setScope(value: unknown): Promise<void> {
    const scope = value === 'study' && this.canSeeStudy() ? 'study' : 'own';
    if (scope === this.scope()) return;
    this.scope.set(scope); this.filters.reset(); await this.load();
  }

  async applyFilters(): Promise<void> { await this.load(); }
  async clearFilters(): Promise<void> { this.filters.reset(); await this.load(); }

  bars(key: FrequencyKey): FrequencyBar[] {
    const result = this.result();
    return (result?.frequencies[key] ?? []).map((item) => ({ label: frequencyLabel(key, item.value, item.label), count: item.count, share: item.share }));
  }
  /** Explication d'un signalement de doublon possible (§ 23) : on invite à vérifier, sans rien fusionner. */
  duplicateText(kind: string): string {
    switch (kind) {
      case 'local-names-same-scientific': return 'Noms locaux rattachés au même nom scientifique présumé.';
      case 'scientific-names-same-local': return 'Même nom local, noms scientifiques présumés différents : vérifier l’identification botanique.';
      case 'similar-local-names': return 'Noms locaux d’orthographe proche : peut-être la même plante.';
      default: return 'Noms scientifiques d’orthographe proche : vérifier la saisie ou l’identification.';
    }
  }
  /** Nombres au format français, la locale Angular de l'application restant celle par défaut. */
  n(value: number): string { return value.toLocaleString('fr-FR'); }
  title(key: FrequencyKey): string { return FREQUENCY_TITLES[key]; }
  caption(key: FrequencyKey): string {
    const base = denominatorOf(key); const total = this.result()?.denominators[base] ?? 0;
    return `Part de ${total} ${DENOMINATOR_LABELS[base]}${['bodySystems', 'plantParts', 'preparations', 'routes'].includes(key) ? ' · plusieurs choix possibles' : ''}`;
  }
  systemPairs(): FrequencyBar[] {
    return (this.result()?.systemAssociations ?? []).map((item) => ({ label: `${item.plantLabel} — ${optionLabel(BODY_SYSTEM_OPTIONS, item.value)}`, count: item.count }));
  }
  termPairs(): FrequencyBar[] {
    return (this.result()?.termAssociations ?? []).map((item) => ({ label: `${item.plantLabel} — ${item.label}`, count: item.count }));
  }

  async exportCsv(): Promise<void> {
    const result = this.result(); if (!result || this.exporting()) return;
    this.exporting.set(true); this.error.set('');
    try { this.exported.set(await this.statistics.exportCsv(result)); }
    catch { this.error.set('Export impossible. Vérifiez l’espace disponible et l’autorisation d’écriture.'); }
    finally { this.exporting.set(false); }
  }

  private async load(): Promise<void> {
    this.loading.set(true); this.error.set(''); this.exported.set([]);
    const raw = this.filters.getRawValue();
    const filters: StatFilters = Object.fromEntries(Object.entries(raw).filter(([, value]) => value));
    this.activeFilters.set(Object.keys(filters).length);
    try {
      this.result.set(await this.statistics.compute(this.scope(), filters));
      this.signalCount.set(this.scope() === 'study' ? (await this.literature.signals().catch(() => undefined))?.signals.length ?? null : null);
    }
    catch (error) {
      this.result.set(undefined);
      this.error.set(this.scope() === 'study'
        ? (error instanceof HttpErrorResponse && error.status === 403 ? 'Statistiques de l’étude réservées aux réviseurs et à l’administrateur.'
          : 'Statistiques de l’étude indisponibles : une connexion au serveur est nécessaire. « Mes fiches » reste disponible hors ligne.')
        : 'Calcul impossible sur cet appareil.');
    } finally { this.loading.set(false); }
  }
}

function control(): FormControl<string> { return new FormControl('', { nonNullable: true }); }
