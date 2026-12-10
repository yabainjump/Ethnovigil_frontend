import { Component, computed, signal } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { analyticsOutline, arrowDown, chatbubbleEllipsesOutline, libraryOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { SEED_NORMALIZED_TERMS } from '../../core/normalization/normalized-term-seed';
import { bestProposal, type DictionaryTerm, type TermProposal } from '../../core/normalization/term-normalization';
import { RevealDirective, SpotlightDirective } from './landing-motion.directives';
import { LANDING_PRINCIPLES, NORMALIZATION_SAMPLES } from './landing.content';

export type DemoDecision = 'accepted' | 'corrected' | 'refused';

/** Dictionnaire de départ tel qu'il est installé sur un appareil neuf : termes actifs, encore « à valider ». */
const DEMO_DICTIONARY: readonly DictionaryTerm[] = SEED_NORMALIZED_TERMS.map((term) => ({ ...term, active: true, reviewed: false }));
export const DEMO_TERM_MAX_LENGTH = 120;

@Component({
  selector: 'app-landing-science',
  templateUrl: './landing-science.component.html',
  styleUrl: './landing-science.component.scss',
  imports: [IonIcon, RevealDirective, SpotlightDirective],
})
export class LandingScienceComponent {
  readonly principles = LANDING_PRINCIPLES;
  readonly samples = NORMALIZATION_SAMPLES;
  readonly maxLength = DEMO_TERM_MAX_LENGTH;
  readonly term = signal<string>(NORMALIZATION_SAMPLES[0]);
  readonly decision = signal<DemoDecision | null>(null);
  /** Calcul local et déterministe, identique à celui de la fiche : rien n'est enregistré ni envoyé. */
  readonly proposal = computed<TermProposal | undefined>(() => bestProposal(this.term(), DEMO_DICTIONARY));

  constructor() { addIcons({ analyticsOutline, arrowDown, chatbubbleEllipsesOutline, libraryOutline, shieldCheckmarkOutline }); }

  setTerm(value: string): void {
    this.term.set(value.slice(0, DEMO_TERM_MAX_LENGTH));
    this.decision.set(null);
  }

  onInput(event: Event): void { this.setTerm((event.target as HTMLInputElement).value); }

  reasonLabel(reason: TermProposal['reason']): string {
    return { exact: 'Expression identique', contains: 'Expression contenue', similar: 'Orthographe proche' }[reason];
  }

  decisionMessage(decision: DemoDecision, label: string): string {
    if (decision === 'accepted') return `« ${label} » est enregistré à côté de la parole d’origine, qui reste inchangée.`;
    if (decision === 'corrected') return 'Dans l’application, l’enquêteur choisit alors un autre terme du dictionnaire.';
    return 'Proposition refusée : seule la parole d’origine est conservée.';
  }
}
