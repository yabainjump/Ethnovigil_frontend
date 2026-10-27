import { DatePipe } from '@angular/common';
import { Component, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AlertController, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonTitle, IonToolbar } from '@ionic/angular';
import type { BotanicalObservation } from '../../core/models/observation.model';
import type { Survey, SurveyStatus } from '../../core/models/survey.model';
import { SurveyStoreService } from '../../core/services/survey-store.service';

@Component({ selector: 'app-survey-detail', templateUrl: './survey-detail.page.html', styleUrl: './survey-detail.page.scss', imports: [IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonButton, RouterLink, DatePipe] })
export class SurveyDetailPage {
  private readonly route = inject(ActivatedRoute); private readonly alerts = inject(AlertController); private readonly store = inject(SurveyStoreService);
  readonly loading = signal(true); readonly error = signal(false); readonly survey = signal<Survey | undefined>(undefined); readonly observations = signal<BotanicalObservation[]>([]);
  async ionViewWillEnter(): Promise<void> { await this.load(); }
  async changeStatus(status: SurveyStatus): Promise<void> {
    const survey = this.survey(); if (!survey) return;
    if (status === 'archived') { const alert = await this.alerts.create({ header: 'Archiver cette enquête ?', message: 'Elle restera consultable et pourra être modifiée après réouverture.', buttons: [{ text: 'Annuler', role: 'cancel' }, { text: 'Archiver', role: 'confirm' }] }); await alert.present(); if ((await alert.onDidDismiss()).role !== 'confirm') return; }
    await this.store.setStatus(survey.id, status); await this.load();
  }
  private async load(): Promise<void> { this.loading.set(true); this.error.set(false); try { const id = this.route.snapshot.paramMap.get('id') ?? ''; const [survey, observations] = await Promise.all([this.store.findById(id), this.store.listObservations(id)]); if (!survey) throw new Error(); this.survey.set(survey); this.observations.set(observations); } catch { this.error.set(true); } finally { this.loading.set(false); } }
}
