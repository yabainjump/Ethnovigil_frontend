import { computed, Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { IonButton, IonContent, IonIcon, IonSpinner, PopoverController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  callOutline,
  checkmarkCircleOutline,
  chevronForwardOutline,
  clipboardOutline,
  cloudOfflineOutline,
  documentTextOutline,
  ellipsisVertical,
  flaskOutline,
  languageOutline,
  leafOutline,
  lockClosedOutline,
  logOutOutline,
  mailOutline,
  mapOutline,
  pencilOutline,
  refreshOutline,
  ribbonOutline,
  shieldCheckmarkOutline,
} from 'ionicons/icons';
import type { Accreditation } from '../../core/models/science.model';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { ScienceApiService } from '../../core/services/science-api.service';
import { SurveyStoreService } from '../../core/services/survey-store.service';
import { SyncEngineService } from '../../core/services/sync-engine.service';
import { AppHeaderComponent } from '../../shared/components/app-header/app-header.component';
import { ProfileMenuComponent, type ProfileMenuChoice } from './profile-menu.component';

@Component({
  selector: 'app-profile',
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss',
  imports: [
    AppHeaderComponent,
    RouterLink,
    IonContent,
    IonButton,
    IonIcon,
    IonSpinner,
  ],
})
export class ProfilePage {
  readonly auth = inject(AuthSessionService);
  readonly store = inject(SurveyStoreService);
  readonly sync = inject(SyncEngineService);
  private readonly science = inject(ScienceApiService);
  private readonly router = inject(Router);
  private readonly popovers = inject(PopoverController);
  readonly photoPreview = signal<string | null>(null);
  readonly accreditations = signal<Accreditation[]>([]);
  readonly loading = signal(false);
  readonly platformLabel = Capacitor.isNativePlatform()
    ? 'SQLite chiffré'
    : 'IndexedDB local';
  readonly verifiedAccreditation = computed(
    () =>
      this.accreditations().find((item) => item.status === 'verified') ?? null,
  );
  readonly pendingAccreditations = computed(
    () =>
      this.accreditations().filter((item) => item.status === 'pending').length,
  );
  readonly fullName = computed(() => {
    const profile = this.auth.profile();
    return profile
      ? `${profile.givenName} ${profile.familyName}`.trim()
      : (this.auth.user()?.displayName ?? 'Profil');
  });
  readonly initials = computed(() => {
    const profile = this.auth.profile();
    return (
      `${profile?.givenName?.[0] ?? ''}${profile?.familyName?.[0] ?? ''}`.toUpperCase() ||
      'EV'
    );
  });

  constructor() {
    addIcons({
      callOutline,
      checkmarkCircleOutline,
      chevronForwardOutline,
      clipboardOutline,
      cloudOfflineOutline,
      documentTextOutline,
      ellipsisVertical,
      flaskOutline,
      languageOutline,
      leafOutline,
      lockClosedOutline,
      logOutOutline,
      mailOutline,
      mapOutline,
      pencilOutline,
      refreshOutline,
      ribbonOutline,
      shieldCheckmarkOutline,
    });
  }

  async ionViewWillEnter(): Promise<void> {
    if (!this.auth.profile()) {
      await this.router.navigateByUrl('/auth/login');
      return;
    }
    this.loading.set(true);
    try {
      await Promise.all([
        this.auth.refreshProfile().catch(() => undefined),
        this.store.refresh(),
        this.sync.refreshSummary().catch(() => undefined),
      ]);
      this.accreditations.set(
        await this.science.accreditations().catch(() => []),
      );
      await this.loadPhoto();
    } finally {
      this.loading.set(false);
    }
  }

  regions(): string[] {
    const profile = this.auth.profile();
    return profile
      ? [profile.primaryRegion, ...profile.secondaryRegions].filter(Boolean)
      : [];
  }
  languages(): string[] {
    const profile = this.auth.profile();
    return profile
      ? [...profile.officialLanguages, ...profile.localLanguages].filter(
          Boolean,
        )
      : [];
  }
  async synchronize(): Promise<void> {
    await this.sync.retryNow();
  }
  /** Menu ⋮ : déroulé sous le bouton, il renvoie le choix à sa fermeture. */
  async openMenu(event: Event): Promise<void> {
    const menu = await this.popovers.create({
      component: ProfileMenuComponent,
      componentProps: { isAdmin: this.auth.user()?.role === 'admin' },
      event, side: 'bottom', alignment: 'end', cssClass: 'profile-menu-popover',
    });
    await menu.present();
    const { data } = await menu.onDidDismiss<ProfileMenuChoice>();
    if (data === 'logout') await this.logout();
    else if (data) await this.router.navigateByUrl(data);
  }
  async logout(): Promise<void> {
    await this.auth.logout();
    await this.router.navigateByUrl('/auth/login', { replaceUrl: true });
  }

  private async loadPhoto(): Promise<void> {
    if (!this.auth.profile()?.profilePhotoAvailable) {
      this.replacePhoto(null);
      return;
    }
    try {
      this.replacePhoto(URL.createObjectURL(await this.auth.getProfilePhoto()));
    } catch {
      this.replacePhoto(null);
    }
  }
  private replacePhoto(url: string | null): void {
    const previous = this.photoPreview();
    if (previous) URL.revokeObjectURL(previous);
    this.photoPreview.set(url);
  }
}
