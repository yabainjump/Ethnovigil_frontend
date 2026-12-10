import { Component } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { documentTextOutline, gitCompareOutline, leaf, chatbubblesOutline } from 'ionicons/icons';
import { CountUpDirective, RevealDirective, SpotlightDirective } from './landing-motion.directives';
import { LANDING_FACTS, LANDING_PLANTS } from './landing.content';

@Component({
  selector: 'app-landing-facts',
  templateUrl: './landing-facts.component.html',
  styleUrl: './landing-facts.component.scss',
  imports: [IonIcon, RevealDirective, CountUpDirective, SpotlightDirective],
})
export class LandingFactsComponent {
  readonly plants = LANDING_PLANTS;
  readonly plantList = LANDING_PLANTS.map((plant) => `${plant.latin} (${plant.local})`).join(', ');
  readonly facts = LANDING_FACTS;
  readonly pains = [
    { icon: 'document-text-outline', text: 'Des fiches papier exposées aux pertes et aux erreurs de transcription' },
    { icon: 'chatbubbles-outline', text: 'Une même manifestation décrite avec des mots très différents' },
    { icon: 'git-compare-outline', text: 'Des observations difficiles à rapprocher de la littérature scientifique' },
  ];

  constructor() { addIcons({ documentTextOutline, gitCompareOutline, leaf, chatbubblesOutline }); }
}
