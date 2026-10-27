import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { IonContent, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { constructOutline } from 'ionicons/icons';
import { AppHeaderComponent } from '../../shared/components/app-header/app-header.component';

@Component({
  selector: 'app-placeholder',
  template: `<app-header [title]="title" /><ion-content><main class="page-shell"><section class="empty-card"><span class="empty-icon"><ion-icon name="construct-outline" /></span><h1>{{ title }}</h1><p>Ce module est volontairement réservé à un prochain jalon.</p></section></main></ion-content>`,
  imports: [AppHeaderComponent, IonContent, IonIcon],
})
export class PlaceholderPage {
  private readonly route = inject(ActivatedRoute);
  readonly title = String(this.route.snapshot.data['title'] ?? 'À venir');

  constructor() {
    addIcons({ constructOutline });
  }
}
