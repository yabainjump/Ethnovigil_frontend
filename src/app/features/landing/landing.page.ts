import { Component, ElementRef, ViewEncapsulation, computed, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { LandingAccessComponent } from './landing-access.component';
import { LandingChaptersComponent } from './landing-chapters.component';
import { LandingFactsComponent } from './landing-facts.component';
import { LandingFooterComponent } from './landing-footer.component';
import { LandingHeaderComponent } from './landing-header.component';
import { LandingHeroComponent } from './landing-hero.component';
import { LandingJourneyComponent } from './landing-journey.component';
import { LandingScienceComponent } from './landing-science.component';
import { prefersReducedMotion } from './landing.content';

export const LANDING_TITLE = 'EthnoVigil — Ethnobotanique et phytovigilance au Cameroun';

/**
 * Page d'accueil publique du site web. Elle ne lit aucune donnée d'étude : elle présente l'outil et mène à la connexion.
 * Les styles partagés par ses sections (`.lp-*`) sont globaux mais tous préfixés, d'où l'encapsulation désactivée.
 */
@Component({
  selector: 'app-landing',
  templateUrl: './landing.page.html',
  styleUrl: './landing.page.scss',
  encapsulation: ViewEncapsulation.None,
  host: { class: 'lp-host' },
  imports: [
    LandingHeaderComponent, LandingHeroComponent, LandingFactsComponent, LandingJourneyComponent, LandingChaptersComponent,
    LandingScienceComponent, LandingAccessComponent, LandingFooterComponent,
  ],
})
export class LandingPage {
  private readonly session = inject(AuthSessionService);
  private readonly title = inject(Title);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly authenticated = computed(() => this.session.user() !== null);
  readonly scrolled = signal(false);

  // Ionic garde la page en mémoire sous les écrans suivants : le titre suit donc l'entrée et la sortie de la page.
  ionViewWillEnter(): void { this.title.setTitle(LANDING_TITLE); }
  ionViewWillLeave(): void { this.title.setTitle('EthnoVigil'); }

  onScroll(event: Event): void {
    const scrolled = (event.target as HTMLElement).scrollTop > 24;
    if (scrolled !== this.scrolled()) this.scrolled.set(scrolled);
  }

  go(id: string): void {
    const target = this.host.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (!target) return;
    target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    if (id === 'contenu') target.focus({ preventScroll: true });
  }
}
