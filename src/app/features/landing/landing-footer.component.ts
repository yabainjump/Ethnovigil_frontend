import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { informationCircleOutline } from 'ionicons/icons';
import { LANDING_SECTIONS } from './landing.content';

@Component({
  selector: 'app-landing-footer',
  templateUrl: './landing-footer.component.html',
  styleUrl: './landing-footer.component.scss',
  imports: [RouterLink, IonIcon],
})
export class LandingFooterComponent {
  readonly authenticated = input(false);
  readonly navigate = output<string>();
  readonly sections = LANDING_SECTIONS;
  readonly year = new Date().getFullYear();

  constructor() { addIcons({ informationCircleOutline }); }

  go(event: Event, id: string): void {
    event.preventDefault();
    this.navigate.emit(id);
  }
}
