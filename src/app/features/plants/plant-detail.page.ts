import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonSpinner,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  bookOutline,
  cloudOfflineOutline,
  helpCircleOutline,
  hourglassOutline,
  imagesOutline,
  leafOutline,
  lockClosedOutline,
  locationOutline,
  refreshOutline,
  shieldCheckmarkOutline,
  warningOutline,
} from 'ionicons/icons';
import type { BotanicalSpeciesDetail } from '../../core/models/science.model';
import {
  ScienceApiService,
  SpeciesDetailError,
  type SpeciesDetailFailure,
} from '../../core/services/science-api.service';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { LiteratureEditorComponent } from './literature-editor.component';
import { PhytochemistryPanelComponent } from './phytochemistry-panel.component';
import { SpeciesReportsComponent } from './species-reports.component';
import { SpeciesValidationComponent } from './species-validation.component';
import { ToxicityPanelComponent } from './toxicity-panel.component';
@Component({
  selector: 'app-plant-detail',
  templateUrl: './plant-detail.page.html',
  styleUrl: './plant-detail.page.scss',
  imports: [
    IonHeader,
    IonToolbar,
    IonBackButton,
    IonButton,
    IonContent,
    IonIcon,
    IonSpinner,
    LiteratureEditorComponent,
    PhytochemistryPanelComponent,
    SpeciesReportsComponent,
    SpeciesValidationComponent,
    ToxicityPanelComponent,
  ],
})
export class PlantDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ScienceApiService);
  readonly item = signal<BotanicalSpeciesDetail | null>(null);
  /** Raison du dernier échec, `null` tant que la fiche se charge ou s'affiche. */
  readonly failure = signal<SpeciesDetailFailure | null>(null);
  readonly loading = signal(false);
  private readonly auth = inject(AuthSessionService);
  /** Base bibliographique éditable par les réviseurs et l'administrateur (ADR-0025). */
  get canEditLiterature(): boolean { const role = this.auth.user()?.role; return role === 'reviewer' || role === 'admin'; }
  constructor() {
    addIcons({
      bookOutline,
      cloudOfflineOutline,
      helpCircleOutline,
      hourglassOutline,
      imagesOutline,
      leafOutline,
      lockClosedOutline,
      locationOutline,
      refreshOutline,
      shieldCheckmarkOutline,
      warningOutline,
    });
  }
  ionViewWillEnter() {
    return this.load();
  }
  /** Chargement de la fiche, rejouable : l'écran d'échec propose un nouvel essai. */
  async load(): Promise<void> {
    this.loading.set(true);
    try {
      this.item.set(
        await this.api.speciesDetail(
          this.route.snapshot.paramMap.get('id') ?? '',
        ),
      );
      this.failure.set(null);
    } catch (failure) {
      this.failure.set(
        failure instanceof SpeciesDetailError ? failure.reason : 'unknown',
      );
    } finally {
      this.loading.set(false);
    }
  }
  /**
   * Ce que l'écran annonce. Un serveur lent n'est pas une session perdue : le message ne doit
   * accuser la connexion que lorsqu'elle est réellement en cause.
   */
  failureTitle(reason: SpeciesDetailFailure): string {
    return {
      slow: 'Fiche trop longue à venir',
      offline: 'Aucun réseau joignable',
      'not-found': 'Fiche introuvable',
      forbidden: 'Lecture non autorisée',
      unknown: 'Fiche indisponible',
    }[reason];
  }
  failureHint(reason: SpeciesDetailFailure): string {
    return {
      slow: 'Le serveur a bien été joint, mais n’a pas répondu dans les temps. Réessayez : la fiche n’est pas perdue.',
      offline: 'Les fiches déjà ouvertes en ligne restent consultables hors connexion ; celle-ci ne l’a jamais été.',
      'not-found': 'Cette fiche n’existe plus sur le serveur, ou son adresse est erronée.',
      forbidden: 'Votre session ne permet pas de lire cette fiche. Reconnectez-vous.',
      unknown: 'Le serveur n’a pas pu rendre la fiche. Réessayez dans un instant.',
    }[reason];
  }
  failureIcon(reason: SpeciesDetailFailure): string {
    return {
      slow: 'hourglass-outline',
      offline: 'cloud-offline-outline',
      'not-found': 'help-circle-outline',
      forbidden: 'lock-closed-outline',
      unknown: 'warning-outline',
    }[reason];
  }
  /** Un nouvel essai n'a de sens que si la fiche peut encore arriver. */
  retryable(reason: SpeciesDetailFailure): boolean {
    return reason === 'slow' || reason === 'offline' || reason === 'unknown';
  }
  value(row: Record<string, unknown>, key: string) {
    return String(row[key] ?? '');
  }
  list(row: Record<string, unknown>, key: string) {
    return Array.isArray(row[key]) ? (row[key] as unknown[]) : [];
  }
  primaryImage(plant: BotanicalSpeciesDetail): string | null {
    const candidates = [
      ...(plant.referencePhotos ?? []).map((photo) => photo.url),
      ...plant.images.flatMap((image) => [
        this.value(image, 'cached_url'),
        this.value(image, 'thumbnail_url'),
        this.value(image, 'image_url'),
      ]),
    ];
    return candidates.find((url) => /^https:\/\//i.test(url)) ?? null;
  }
  imageUrl(image: Record<string, unknown>) {
    return this.value(image, 'thumbnail_url') || this.value(image, 'image_url');
  }
  providerLabel(provider: string) {
    return ({
      gbif: 'GBIF',
      inaturalist: 'iNaturalist',
      wikimedia_commons: 'Wikimedia Commons',
      europe_pmc: 'Europe PMC',
      pubmed: 'PubMed / NCBI',
    } as Record<string, string>)[provider] ?? provider;
  }
  validationLabel(status: BotanicalSpeciesDetail['validationStatus']): string {
    return ({ draft: 'Brouillon', validated: 'Validée', retired: 'Retirée' } as const)[status];
  }
  fieldLabel(field: string): string {
    return ({
      general_description: 'Description générale', habit: 'Port', biological_type: 'Type biologique', size_description: 'Dimensions', stem_bark: 'Tige et écorce', leaves: 'Feuilles', flowers: 'Fleurs', fruits: 'Fruits', seeds: 'Graines', roots: 'Racines', habitat: 'Habitat', geographic_distribution: 'Répartition géographique', distinctive_features: 'Caractères distinctifs', similar_species: 'Espèces proches',
    } as Record<string, string>)[field] ?? field;
  }
}
