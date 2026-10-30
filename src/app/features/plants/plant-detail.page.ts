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
  ],
})
export class PlantDetailPage {
  private readonly route = inject(ActivatedRoute);
  private readonly api = inject(ScienceApiService);
  readonly item = signal<BotanicalSpeciesDetail | null>(null);
  readonly error = signal(false);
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
}
