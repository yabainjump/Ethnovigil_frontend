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
import type { BotanicalSpecies, CatalogPackage } from '../../core/models/science.model';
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
  readonly total = signal(0);
  readonly pages = signal(0);
  readonly packages = signal<CatalogPackage[]>([]);
  readonly packageMessage = signal<string | null>(null);
  page = 1;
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
    try { this.packages.set(await this.api.catalogPackages()); } catch { this.packages.set([]); }
  }
  async load(page = 1) {
    this.loading.set(true);
    try {
      const result = await this.api.speciesPage({
          search: this.search,
          family: this.family,
          genus: this.genus,
          localName: this.localName,
          region: this.region,
          hasPhoto: this.hasPhoto,
          documented: this.documented,
          page,
          pageSize: 30,
        });
      this.items.set(result.items);
      this.page = result.page;
      this.total.set(result.total);
      this.pages.set(result.pages);
    } finally {
      this.loading.set(false);
    }
  }
  async downloadPackage(item: CatalogPackage) {
    this.loading.set(true);
    try { const count = await this.api.downloadCatalogPackage(item); this.packageMessage.set(`${count} taxon(s) enregistrés dans le stockage local chiffré Android.`); }
    catch { this.packageMessage.set('Téléchargement du catalogue ciblé impossible.'); }
    finally { this.loading.set(false); }
  }
}
