import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowDown, arrowForward, cloudOfflineOutline, lockClosedOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { LandingPhoneComponent } from './landing-phone.component';
import { frond } from './landing.content';

@Component({
  selector: 'app-landing-hero',
  templateUrl: './landing-hero.component.html',
  styleUrl: './landing-hero.component.scss',
  imports: [RouterLink, IonIcon, LandingPhoneComponent],
})
export class LandingHeroComponent {
  readonly authenticated = input(false);
  readonly explore = output<void>();
  /** Deux feuilles composées en filigrane, calculées une fois. */
  readonly fronds = [...frond(1500, -40, 142, 760, 46, 11), ...frond(-60, 860, -38, 560, 38, 9)];

  constructor() { addIcons({ arrowDown, arrowForward, cloudOfflineOutline, lockClosedOutline, shieldCheckmarkOutline }); }

  discover(event: Event): void {
    event.preventDefault();
    this.explore.emit();
  }
}
