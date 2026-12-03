import { Component } from '@angular/core';
import { RevealDirective } from './landing-motion.directives';
import { LANDING_CHAPTERS, frond } from './landing.content';

@Component({
  selector: 'app-landing-chapters',
  templateUrl: './landing-chapters.component.html',
  styleUrl: './landing-chapters.component.scss',
  imports: [RevealDirective],
})
export class LandingChaptersComponent {
  readonly chapters = LANDING_CHAPTERS;
  readonly fieldSprig = frond(70, 182, -82, 128, 13, 7);
  readonly herbariumSprig = frond(128, 172, -76, 118, 11, 9);
}
