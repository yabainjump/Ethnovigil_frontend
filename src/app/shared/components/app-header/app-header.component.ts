import { Component, inject, input } from '@angular/core';
import { IonBadge, IonHeader, IonIcon, IonTitle, IonToolbar } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cloudOfflineOutline, radioOutline } from 'ionicons/icons';
import { ConnectivityService } from '../../../core/services/connectivity.service';

@Component({
  selector: 'app-header',
  templateUrl: './app-header.component.html',
  styleUrl: './app-header.component.scss',
  imports: [IonHeader, IonToolbar, IonTitle, IonBadge, IonIcon],
})
export class AppHeaderComponent {
  readonly title = input('EthnoVigil');
  readonly connectivity = inject(ConnectivityService);

  constructor() {
    addIcons({ radioOutline, cloudOfflineOutline });
  }
}
