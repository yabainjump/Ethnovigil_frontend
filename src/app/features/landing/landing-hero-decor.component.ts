import { Component } from '@angular/core';
import { frond } from './landing.content';

/** Rameau du décor : la tige, son point d'attache (pivot du balancement) et ses folioles. */
function branch(x: number, y: number, angle: number, length: number, size: number, count: number) {
  const rad = (angle * Math.PI) / 180;
  const end = `${(x + Math.cos(rad) * length).toFixed(0)} ${(y + Math.sin(rad) * length).toFixed(0)}`;
  return { origin: `${x}px ${y}px`, stem: `M${x} ${y}L${end}`, leaves: frond(x, y, angle, length, size, count) };
}

/**
 * Arrière-plan animé du hero, purement décoratif : deux feuilles composées qui poussent puis se balancent, du pollen
 * en suspension et une lueur. Il lit les variables du hero : --y (défilement, en pixels), --px et --py (souris).
 */
@Component({
  selector: 'app-landing-hero-decor',
  templateUrl: './landing-hero-decor.component.html',
  styleUrl: './landing-hero-decor.component.scss',
  host: { 'aria-hidden': 'true' },
})
export class LandingHeroDecorComponent {
  readonly branches = [branch(1500, -40, 142, 760, 46, 11), branch(-60, 860, -38, 560, 38, 9)];
  /** Position horizontale (%), diamètre (px), durée et décalage du cycle (s). */
  readonly spores = [6, 15, 27, 38, 49, 61, 70, 82, 93].map((left, i) => ({ left, size: 3 + (i % 3) * 1.5, duration: 15 + ((i * 7) % 9), delay: -i * 2.1 }));
}
