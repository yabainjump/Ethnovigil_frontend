import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import {
  IonBackButton,
  IonContent,
  IonHeader,
  IonIcon,
  IonSpinner,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  bookOutline,
  imagesOutline,
  leafOutline,
  locationOutline,
  shieldCheckmarkOutline,
  warningOutline,
} from 'ionicons/icons';
import type { BotanicalSpeciesDetail } from '../../core/models/science.model';
import { ScienceApiService } from '../../core/services/science-api.service';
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
  readonly error = signal(false);
  private readonly auth = inject(AuthSessionService);
  /** Base bibliographique éditable par les réviseurs et l'administrateur (ADR-0025). */
  get canEditLiterature(): boolean { const role = this.auth.user()?.role; return role === 'reviewer' || role === 'admin'; }
  constructor() {
    addIcons({
      bookOutline,
      imagesOutline,
      leafOutline,
      locationOutline,
      shieldCheckmarkOutline,
      warningOutline,
    });
  }
  async ionViewWillEnter() {
    try {
      this.item.set(
        await this.api.speciesDetail(
          this.route.snapshot.paramMap.get('id') ?? '',
        ),
      );
    } catch {
      this.error.set(true);
    }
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
