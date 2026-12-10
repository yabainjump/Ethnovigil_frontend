import { Component, DestroyRef, ElementRef, afterNextRender, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowDown, arrowForward, cloudOfflineOutline, lockClosedOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { LandingHeroDecorComponent } from './landing-hero-decor.component';
import { LandingHeroVisualComponent } from './landing-hero-visual.component';
import { followPointer } from './landing-motion.directives';

@Component({
  selector: 'app-landing-hero',
  templateUrl: './landing-hero.component.html',
  styleUrl: './landing-hero.component.scss',
  imports: [RouterLink, IonIcon, LandingHeroDecorComponent, LandingHeroVisualComponent],
})
export class LandingHeroComponent {
  readonly authenticated = input(false);
  readonly explore = output<void>();
  /** Titre découpé en mots pour une apparition en cascade ; les deux derniers portent l'accent. */
  readonly titleWords = 'De l’observation à la connaissance scientifique.'.split(' ')
    .map((text, index, all) => ({ text, accent: index >= all.length - 2 }));

  constructor() {
    addIcons({ arrowDown, arrowForward, cloudOfflineOutline, lockClosedOutline, shieldCheckmarkOutline });
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    // --px et --py (de -0,5 à 0,5) orientent la maquette, ses cartes et la lueur du décor.
    afterNextRender(() => followPointer(host, destroyRef, (x, y) => {
      host.style.setProperty('--px', (x - 0.5).toFixed(3));
      host.style.setProperty('--py', (y - 0.5).toFixed(3));
    }, () => { host.style.removeProperty('--px'); host.style.removeProperty('--py'); }));
  }

  discover(event: Event): void {
    event.preventDefault();
    this.explore.emit();
  }
}
