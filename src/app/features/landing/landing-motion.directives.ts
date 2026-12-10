import { DestroyRef, Directive, ElementRef, afterNextRender, inject, input } from '@angular/core';
import { pointerEffectsAllowed, prefersReducedMotion } from './landing.content';

/** Observe l'entrée de l'élément dans la fenêtre ; sans IntersectionObserver, l'effet est appliqué tout de suite. */
function whenVisible(element: Element, threshold: number, destroyRef: DestroyRef, run: () => void): void {
  if (typeof IntersectionObserver === 'undefined') { run(); return; }
  const observer = new IntersectionObserver((entries) => {
    if (entries.some((entry) => entry.isIntersecting)) { observer.disconnect(); run(); }
  }, { threshold });
  observer.observe(element);
  destroyRef.onDestroy(() => observer.disconnect());
}

/** Fait apparaître un bloc au défilement. Le style `.lp-reveal` vit dans la feuille de la page d'accueil. */
@Directive({ selector: '[appReveal]', host: { class: 'lp-reveal' } })
export class RevealDirective {
  /** Délai d'apparition en millisecondes ; l'attribut nu `appReveal` n'en applique aucun. */
  readonly appReveal = input<number | string>('');
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const delay = Number(this.appReveal()) || 0;
      if (delay) {
        this.element.style.transitionDelay = `${delay}ms`;
        // Le délai ne vaut que pour l'apparition : il ne doit pas retarder ensuite les effets de survol.
        this.element.addEventListener('transitionend', () => (this.element.style.transitionDelay = ''), { once: true });
      }
      whenVisible(this.element, 0.12, this.destroyRef, () => this.element.classList.add('is-visible'));
    });
  }
}

/** Compte de 0 jusqu'à la valeur cible lorsque le chiffre devient visible ; affiche directement la cible sinon. */
@Directive({ selector: '[appCountUp]' })
export class CountUpDirective {
  readonly appCountUp = input.required<number>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const target = this.appCountUp();
      if (target <= 0 || prefersReducedMotion() || typeof requestAnimationFrame === 'undefined') { this.show(target); return; }
      this.show(0);
      whenVisible(this.element, 0.6, this.destroyRef, () => this.animate(target));
    });
  }

  private animate(target: number): void {
    const start = performance.now();
    const duration = 1400;
    let frame = 0;
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      this.show(Math.round(target * (1 - Math.pow(1 - progress, 3))));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    this.destroyRef.onDestroy(() => cancelAnimationFrame(frame));
  }

  private show(value: number): void { this.element.textContent = String(value); }
}

/**
 * Suit le pointeur au-dessus d'un élément, une lecture par image et sans détection de changements : `move` reçoit la
 * position relative (0 à 1) et le cadre de l'élément, `leave` est appelé quand le pointeur sort. Sans effet au toucher.
 */
export function followPointer(
  element: HTMLElement, destroyRef: DestroyRef, move: (x: number, y: number, box: DOMRect) => void, leave?: () => void,
): void {
  if (!pointerEffectsAllowed()) return;
  let frame = 0;
  let last: PointerEvent | null = null;
  const onMove = (event: PointerEvent) => {
    last = event;
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      if (!last) return;
      const box = element.getBoundingClientRect();
      if (box.width && box.height) move((last.clientX - box.left) / box.width, (last.clientY - box.top) / box.height, box);
    });
  };
  const onLeave = () => { last = null; leave?.(); };
  element.addEventListener('pointermove', onMove, { passive: true });
  element.addEventListener('pointerleave', onLeave);
  destroyRef.onDestroy(() => {
    element.removeEventListener('pointermove', onMove);
    element.removeEventListener('pointerleave', onLeave);
    cancelAnimationFrame(frame);
  });
}

/** Halo lumineux qui suit la souris sur une carte. Le style `.lp-spot` vit dans `landing-motion.scss`. */
@Directive({ selector: '[appSpotlight]', host: { class: 'lp-spot' } })
export class SpotlightDirective {
  constructor() {
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => followPointer(element, destroyRef, (x, y, box) => {
      element.style.setProperty('--mx', `${Math.round(x * box.width)}px`);
      element.style.setProperty('--my', `${Math.round(y * box.height)}px`);
    }));
  }
}
