import { Component, inject, type OnDestroy, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IonButton,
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
    IonIcon,
    IonSpinner,
  ],
})
export class PlantsPage implements OnDestroy {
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
  private searchTimer?: ReturnType<typeof setTimeout>;
  private requestId = 0;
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
  ngOnDestroy() {
    if (this.searchTimer) clearTimeout(this.searchTimer);
  }
  onSearchInput(value: string | null | undefined) {
    this.search = value ?? '';
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => void this.load(1), 300);
  }
  async load(page = 1) {
    const requestId = ++this.requestId;
    this.loading.set(true);
    try {
      const result = await this.api.speciesPage({
          search: this.search,
          page,
          pageSize: 30,
        });
      if (requestId !== this.requestId) return;
      this.items.set(result.items);
      this.page = result.page;
      this.total.set(result.total);
      this.pages.set(result.pages);
    } finally {
      if (requestId === this.requestId) this.loading.set(false);
    }
  }
  imageLabel(item: BotanicalSpecies) {
    return `${item.photoCount ?? 0} image(s)${item.primaryPhotoStatus === 'pending' ? ' candidate(s)' : ''}`;
  }
  async downloadPackage(item: CatalogPackage) {
    this.loading.set(true);
    try { const count = await this.api.downloadCatalogPackage(item); this.packageMessage.set(`${count} taxon(s) enregistrés hors ligne, avec leurs molécules acceptées.`); }
    catch { this.packageMessage.set('Téléchargement du catalogue ciblé impossible.'); }
    finally { this.loading.set(false); }
  }
}
