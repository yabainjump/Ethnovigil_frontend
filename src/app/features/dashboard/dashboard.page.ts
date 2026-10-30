import { Component, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { IonButton, IonContent, IonIcon, IonSpinner } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { addOutline, alertCircleOutline, arrowForwardOutline, checkmarkCircleOutline, clipboardOutline, leafOutline, logInOutline, personOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { AppHeaderComponent } from '../../shared/components/app-header/app-header.component';
import { SurveyStoreService } from '../../core/services/survey-store.service';
import { ApiHealthService } from '../../core/services/api-health.service';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { SyncEngineService } from '../../core/services/sync-engine.service';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
  imports: [AppHeaderComponent, IonContent, IonButton, IonIcon, IonSpinner, RouterLink, DatePipe],
})
export class DashboardPage {
  readonly store = inject(SurveyStoreService);
  readonly apiHealth = inject(ApiHealthService);
  readonly auth = inject(AuthSessionService);
  readonly sync = inject(SyncEngineService);

  constructor() {
    addIcons({ addOutline, alertCircleOutline, arrowForwardOutline, checkmarkCircleOutline, clipboardOutline, leafOutline, logInOutline, personOutline, shieldCheckmarkOutline });
  }

  async ionViewWillEnter(): Promise<void> {
    await Promise.all([this.store.refresh(), this.apiHealth.check(), this.sync.refreshSummary()]);
  }
}
