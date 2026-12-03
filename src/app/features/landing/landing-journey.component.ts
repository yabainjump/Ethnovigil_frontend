import { Component, ElementRef, computed, inject, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmarkCircle } from 'ionicons/icons';
import { LandingPhoneComponent } from './landing-phone.component';
import { RevealDirective } from './landing-motion.directives';
import { LANDING_STEPS } from './landing.content';

@Component({
  selector: 'app-landing-journey',
  templateUrl: './landing-journey.component.html',
  styleUrl: './landing-journey.component.scss',
  imports: [IonIcon, LandingPhoneComponent, RevealDirective],
})
export class LandingJourneyComponent {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly steps = LANDING_STEPS;
  readonly active = signal(0);
  readonly step = computed(() => this.steps[this.active()]);

  constructor() { addIcons({ checkmarkCircle }); }

  select(index: number, focus = false): void {
    const next = (index + this.steps.length) % this.steps.length;
    this.active.set(next);
    if (focus) this.host.querySelector<HTMLElement>(`#tab-${this.steps[next].id}`)?.focus();
  }

  /** Navigation au clavier du motif « onglets » (WAI-ARIA) : flèches, Début et Fin. */
  onKey(event: KeyboardEvent): void {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
    if (event.key in moves) this.select(this.active() + moves[event.key], true);
    else if (event.key === 'Home') this.select(0, true);
    else if (event.key === 'End') this.select(this.steps.length - 1, true);
    else return;
    event.preventDefault();
  }
}
