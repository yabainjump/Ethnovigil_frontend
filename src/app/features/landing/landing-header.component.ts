import { Component, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowForward, closeOutline, menuOutline } from 'ionicons/icons';
import { LANDING_SECTIONS } from './landing.content';

@Component({
  selector: 'app-landing-header',
  templateUrl: './landing-header.component.html',
  styleUrl: './landing-header.component.scss',
  imports: [RouterLink, IonIcon],
  host: { '(document:keydown.escape)': 'open.set(false)' },
})
export class LandingHeaderComponent {
  readonly authenticated = input(false);
  readonly solid = input(false);
  readonly navigate = output<string>();
  readonly open = signal(false);
  readonly sections = LANDING_SECTIONS;

  constructor() { addIcons({ arrowForward, closeOutline, menuOutline }); }

  go(event: Event, id: string): void {
    event.preventDefault();
    this.open.set(false);
    this.navigate.emit(id);
  }
}
