import { DatePipe } from '@angular/common';
import { Component, OnDestroy, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonSpinner } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addOutline,
  alertCircleOutline,
  arrowForwardOutline,
  checkmarkCircleOutline,
  cloudDoneOutline,
  cloudOfflineOutline,
  flaskOutline,
  leafOutline,
  locationOutline,
  sparklesOutline,
} from 'ionicons/icons';
import type { BotanicalObservation } from '../../core/models/observation.model';
import type { SyncStatus } from '../../core/models/survey.model';
import { ApiHealthService } from '../../core/services/api-health.service';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { PhotoStorageService } from '../../core/services/photo-storage.service';
import { SurveyStoreService } from '../../core/services/survey-store.service';
import { SyncEngineService } from '../../core/services/sync-engine.service';
import { AppHeaderComponent } from '../../shared/components/app-header/app-header.component';

interface DashboardPlant {
  observation: BotanicalObservation;
  surveyTitle: string;
  previewUrl: string | null;
}

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
  imports: [
    AppHeaderComponent,
    IonContent,
    IonButton,
    IonIcon,
    IonSpinner,
    RouterLink,
    DatePipe,
  ],
})
export class DashboardPage implements OnDestroy {
  readonly store = inject(SurveyStoreService);
  readonly apiHealth = inject(ApiHealthService);
  readonly auth = inject(AuthSessionService);
  readonly sync = inject(SyncEngineService);
  readonly connectivity = inject(ConnectivityService);
  private readonly photos = inject(PhotoStorageService);

  readonly recentPlants = signal<DashboardPlant[]>([]);
  readonly cachedTaxonCount = signal(0);
  readonly refreshedAt = signal<Date | null>(null);
  readonly greetingName = computed(() => {
    const profile = this.auth.profile();
    const fallback = this.auth.user()?.displayName?.trim() || 'collègue';
    if (!profile) return fallback;
    const identity = `${profile.givenName} ${profile.familyName}`.trim();
    // Un profil sans nom (compte créé par un administrateur) retombe sur le nom d’affichage.
    return identity ? [profile.academicTitle.trim(), identity].filter(Boolean).join(' ') : fallback;
  });
  readonly locationLabel = computed(
    () =>
      this.auth.profile()?.primaryRegion ||
      this.store.surveys()[0]?.region ||
      'Région non renseignée',
  );

  constructor() {
    addIcons({
      addOutline,
      alertCircleOutline,
      arrowForwardOutline,
      checkmarkCircleOutline,
      cloudDoneOutline,
      cloudOfflineOutline,
      flaskOutline,
      leafOutline,
      locationOutline,
      sparklesOutline,
    });
  }

  async ionViewWillEnter(): Promise<void> {
    await Promise.all([
      this.store.refresh(),
      this.apiHealth.check(),
      this.sync.refreshSummary(),
    ]);
    await Promise.all([this.loadRecentPlants(), this.loadCachedTaxonCount()]);
    this.refreshedAt.set(new Date());
  }

  ngOnDestroy(): void {
    this.releasePlantPreviews();
  }

  plantName(observation: BotanicalObservation): string {
    return (
      observation.presumedScientificName.trim() ||
      observation.localName.trim() ||
      'Plante sans nom'
    );
  }

  identificationLabel(observation: BotanicalObservation): string {
    const labels = {
      confirmed: 'Identification confirmée',
      provisional: 'Identification provisoire',
      unknown: 'À identifier',
    } as const;
    return labels[observation.identificationStatus];
  }

  syncLabel(status: SyncStatus): string {
    const labels: Record<SyncStatus, string> = {
      'local-only': 'Local',
      pending: 'En attente',
      syncing: 'Synchronisation',
      synced: 'Synchronisé',
      failed: 'À réessayer',
      conflict: 'Conflit',
    };
    return labels[status];
  }

  private async loadRecentPlants(): Promise<void> {
    this.releasePlantPreviews();
    const surveys = this.store.surveys().slice(0, 12);
    const observations = (
      await Promise.all(
        surveys.map(async (survey) => ({
          survey,
          observations: await this.store
            .listObservations(survey.id)
            .catch(() => []),
        })),
      )
    )
      .flatMap(({ survey, observations: items }) =>
        items.map((observation) => ({ observation, surveyTitle: survey.title })),
      )
      .sort(
        (left, right) =>
          Date.parse(right.observation.updatedAt) -
          Date.parse(left.observation.updatedAt),
      )
      .slice(0, 4);

    this.recentPlants.set(
      await Promise.all(
        observations.map(async (item) => ({
          ...item,
          previewUrl: await this.loadPlantPreview(item.observation),
        })),
      ),
    );
  }

  private async loadPlantPreview(
    observation: BotanicalObservation,
  ): Promise<string | null> {
    const photo = observation.photos.find(
      (item) => item.deletionState === 'active',
    );
    if (!photo) return null;
    try {
      return await this.photos.preview(photo);
    } catch {
      return null;
    }
  }

  private async loadCachedTaxonCount(): Promise<void> {
    try {
      this.cachedTaxonCount.set(
        (await this.store.repository.listCachedCatalogSpecies()).length,
      );
    } catch {
      this.cachedTaxonCount.set(0);
    }
  }

  private releasePlantPreviews(): void {
    for (const item of this.recentPlants()) {
      if (item.previewUrl?.startsWith('blob:')) {
        URL.revokeObjectURL(item.previewUrl);
      }
    }
    this.recentPlants.set([]);
  }
}
