import {
  Component,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonBadge, IonButton, IonHeader, IonIcon, IonToolbar } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cloudOfflineOutline, radioOutline } from 'ionicons/icons';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { ConnectivityService } from '../../../core/services/connectivity.service';

@Component({
  selector: 'app-header',
  templateUrl: './app-header.component.html',
  styleUrl: './app-header.component.scss',
  imports: [IonHeader, IonToolbar, IonBadge, IonIcon, IonButton, RouterLink],
})
export class AppHeaderComponent implements OnInit, OnDestroy {
  readonly title = input('EthnoVigil');
  readonly subtitle = input('');
  /** Masqué sur la page Profil elle-même, où il mènerait à la page courante. */
  readonly showProfileButton = input(true);
  readonly connectivity = inject(ConnectivityService);
  readonly auth = inject(AuthSessionService);
  readonly photoUrl = signal<string | null>(null);
  readonly initials = computed(() => {
    const profile = this.auth.profile();
    return (
      `${profile?.givenName?.[0] ?? ''}${profile?.familyName?.[0] ?? ''}`.toUpperCase() ||
      'EV'
    );
  });

  constructor() {
    addIcons({ radioOutline, cloudOfflineOutline });
  }

  ngOnInit(): void {
    void this.loadPhoto();
  }

  ngOnDestroy(): void {
    this.replacePhoto(null);
  }

  private async loadPhoto(): Promise<void> {
    if (!this.auth.profile()?.profilePhotoAvailable) return;
    try {
      this.replacePhoto(URL.createObjectURL(await this.auth.getProfilePhoto()));
    } catch {
      this.replacePhoto(null);
    }
  }

  private replacePhoto(url: string | null): void {
    const previous = this.photoUrl();
    if (previous) URL.revokeObjectURL(previous);
    this.photoUrl.set(url);
  }
}
