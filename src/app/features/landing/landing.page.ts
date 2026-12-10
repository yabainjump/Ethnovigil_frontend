import { Component, DestroyRef, ElementRef, ViewEncapsulation, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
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
/** Couleur de la barre du navigateur mobile, accordée au hero vert forêt le temps de la visite. */
export const LANDING_THEME_COLOR = '#0b231c';

/**
 * Page d'accueil publique du site web. Elle ne lit aucune donnée d'étude : elle présente l'outil et mène à la connexion.
 * Les styles partagés par ses sections (`.lp-*`) sont globaux mais tous préfixés, d'où l'encapsulation désactivée.
 */
@Component({
  selector: 'app-landing',
  templateUrl: './landing.page.html',
  styleUrls: ['./landing.page.scss', './landing-motion.scss'],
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
  private readonly meta = inject(Meta);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly scroller = viewChild.required<ElementRef<HTMLElement>>('scroller');
  private previousThemeColor: string | null = null;
  readonly authenticated = computed(() => this.session.user() !== null);
  readonly scrolled = signal(false);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const scroller = this.scroller().nativeElement;
      let frame = 0;
      // Écouteur passif posé hors du template : un défilement ne déclenche pas de détection de changements.
      const onScroll = () => { frame ||= requestAnimationFrame(() => { frame = 0; this.applyScroll(scroller); }); };
      scroller.addEventListener('scroll', onScroll, { passive: true });
      destroyRef.onDestroy(() => { scroller.removeEventListener('scroll', onScroll); cancelAnimationFrame(frame); });
      this.applyScroll(scroller);
    });
  }

  // Ionic garde la page en mémoire sous les écrans suivants : titre et couleur suivent l'entrée et la sortie de la page.
  ionViewWillEnter(): void {
    this.title.setTitle(LANDING_TITLE);
    this.previousThemeColor = this.meta.getTag('name="theme-color"')?.content ?? null;
    this.meta.updateTag({ name: 'theme-color', content: LANDING_THEME_COLOR });
  }

  ionViewWillLeave(): void {
    this.title.setTitle('EthnoVigil');
    if (this.previousThemeColor) this.meta.updateTag({ name: 'theme-color', content: this.previousThemeColor });
    else this.meta.removeTag('name="theme-color"');
  }

  go(id: string): void {
    const target = this.host.querySelector<HTMLElement>(`#${CSS.escape(id)}`);
    if (!target) return;
    target.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    if (id === 'contenu') target.focus({ preventScroll: true });
  }

  /**
   * Une lecture du défilement par image : en-tête opaque, barre de progression (`--progress` sur l'en-tête) et
   * parallaxe du hero (`--y` sur le hero, figé une fois le hero sorti de l'écran).
   */
  private applyScroll(scroller: HTMLElement): void {
    const top = scroller.scrollTop;
    const range = scroller.scrollHeight - scroller.clientHeight;
    this.host.querySelector<HTMLElement>('app-landing-header')?.style.setProperty('--progress', range > 0 ? (top / range).toFixed(4) : '0');
    if (top <= scroller.clientHeight * 1.2) this.host.querySelector<HTMLElement>('app-landing-hero')?.style.setProperty('--y', top.toFixed(0));
    const scrolled = top > 24;
    if (scrolled !== this.scrolled()) this.scrolled.set(scrolled);
  }
}
