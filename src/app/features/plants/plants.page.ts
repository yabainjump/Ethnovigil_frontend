import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IonButton,
  IonCheckbox,
  IonContent,
  IonIcon,
  IonInput,
  IonSpinner,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  cloudOfflineOutline,
  leafOutline,
  searchOutline,
  shieldCheckmarkOutline,
} from 'ionicons/icons';
import type { BotanicalSpecies } from '../../core/models/science.model';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { ScienceApiService } from '../../core/services/science-api.service';
import { AppHeaderComponent } from '../../shared/components/app-header/app-header.component';
@Component({
  selector: 'app-plants',
  templateUrl: './plants.page.html',
  styleUrl: './plants.page.scss',
  imports: [
    FormsModule,
    RouterLink,
    AppHeaderComponent,
    IonContent,
    IonInput,
    IonButton,
    IonCheckbox,
    IonIcon,
    IonSpinner,
  ],
})
export class PlantsPage {
  readonly auth = inject(AuthSessionService);
  private readonly api = inject(ScienceApiService);
  readonly items = signal<BotanicalSpecies[]>([]);
  readonly loading = signal(false);
  search = '';
  family = '';
  genus = '';
  localName = '';
  region = '';
  hasPhoto = false;
  documented = false;
  constructor() {
    addIcons({
      leafOutline,
      searchOutline,
      shieldCheckmarkOutline,
      cloudOfflineOutline,
    });
  }
  async ionViewWillEnter() {
    await this.load();
  }
  async load() {
    this.loading.set(true);
    try {
      this.items.set(
        await this.api.speciesFiltered({
          search: this.search,
          family: this.family,
          genus: this.genus,
          localName: this.localName,
          region: this.region,
          hasPhoto: this.hasPhoto,
          documented: this.documented,
        }),
      );
    } finally {
      this.loading.set(false);
    }
  }
}
