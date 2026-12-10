import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  arrowForward, cameraOutline, checkmarkCircle, clipboardOutline, cloudOfflineOutline, desktopOutline, keyOutline, lockClosedOutline,
  locationOutline, phonePortraitOutline, ribbonOutline,
} from 'ionicons/icons';
import { RevealDirective, SpotlightDirective } from './landing-motion.directives';
import { LANDING_ROLES } from './landing.content';

@Component({
  selector: 'app-landing-access',
  templateUrl: './landing-access.component.html',
  styleUrl: './landing-access.component.scss',
  imports: [RouterLink, IonIcon, RevealDirective, SpotlightDirective],
})
export class LandingAccessComponent {
  readonly authenticated = input(false);
  readonly roles = LANDING_ROLES;

  constructor() {
    addIcons({
      arrowForward, cameraOutline, checkmarkCircle, clipboardOutline, cloudOfflineOutline, desktopOutline, keyOutline, lockClosedOutline,
      locationOutline, phonePortraitOutline, ribbonOutline,
    });
  }
}
