import { Component, input } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  analyticsOutline, cameraOutline, checkmarkCircle, clipboardOutline, cloudDoneOutline, flaskOutline, gitCompareOutline,
  gridOutline, leafOutline, locationOutline, personCircleOutline, syncOutline, wifiOutline,
} from 'ionicons/icons';
import type { PhoneScreen } from './landing.content';

/** Maquette d'écran du téléphone, purement illustrative : aucune donnée d'étude n'y est lue. */
@Component({
  selector: 'app-landing-phone',
  templateUrl: './landing-phone.component.html',
  styleUrl: './landing-phone.component.scss',
  imports: [IonIcon],
  host: { role: 'img', '[attr.aria-label]': 'description()' },
})
export class LandingPhoneComponent {
  readonly screen = input<PhoneScreen>('dashboard');
  readonly bars = [{ name: 'Plante A', value: 92 }, { name: 'Plante B', value: 71 }, { name: 'Plante C', value: 54 }, { name: 'Plante D', value: 33 }];

  constructor() {
    addIcons({
      analyticsOutline, cameraOutline, checkmarkCircle, clipboardOutline, cloudDoneOutline, flaskOutline, gitCompareOutline,
      gridOutline, leafOutline, locationOutline, personCircleOutline, syncOutline, wifiOutline,
    });
  }

  description(): string {
    const labels: Record<PhoneScreen, string> = {
      dashboard: 'tableau de bord de l’enquêteur', survey: 'saisie d’une manifestation rapportée', sync: 'synchronisation des fiches',
      normalize: 'proposition d’un terme normalisé', analysis: 'statistiques de terrain',
    };
    return `Illustration de l’application EthnoVigil : ${labels[this.screen()]}`;
  }
}
