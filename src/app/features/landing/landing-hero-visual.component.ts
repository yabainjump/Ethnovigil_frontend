import { Component } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cloudOfflineOutline } from 'ionicons/icons';
import { LandingPhoneComponent } from './landing-phone.component';

/**
 * Illustration du hero : la maquette et ses deux cartes flottantes. Elle s'incline vers la souris grâce aux variables
 * --px et --py posées par le hero (de -0,5 à 0,5) ; sans elles, elle reste droite.
 */
@Component({
  selector: 'app-landing-hero-visual',
  templateUrl: './landing-hero-visual.component.html',
  styleUrl: './landing-hero-visual.component.scss',
  imports: [IonIcon, LandingPhoneComponent],
})
export class LandingHeroVisualComponent {
  constructor() { addIcons({ cloudOfflineOutline }); }
}
