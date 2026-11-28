import { Component, computed, inject } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInput, IonSpinner, IonTitle, IonToolbar } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cloudDoneOutline, cloudOfflineOutline, refreshOutline, warningOutline } from 'ionicons/icons';
import { ApiConfigService } from '../../core/services/api-config.service';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { SyncEngineService } from '../../core/services/sync-engine.service';

@Component({ selector: 'app-sync', templateUrl: './sync.page.html', styleUrl: './sync.page.scss',
  imports: [ReactiveFormsModule, RouterLink, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonInput, IonButton, IonIcon, IonSpinner] })
export class SyncPage {
  readonly auth = inject(AuthSessionService); readonly sync = inject(SyncEngineService); readonly config = inject(ApiConfigService); private readonly router=inject(Router);
  readonly apiForm = new FormGroup({ apiUrl: new FormControl(this.config.apiUrl(), { nonNullable: true, validators: [Validators.required] }) });
  readonly statusLabel = computed(() => ({ idle: 'Prêt', offline: 'Hors ligne', 'auth-required': 'Connexion requise', checking: 'Vérification du serveur', syncing: 'Synchronisation en cours', synced: 'Synchronisé', failed: 'Échec temporaire', conflict: 'Conflit à examiner' })[this.sync.state()]);

  constructor() { addIcons({ cloudDoneOutline, cloudOfflineOutline, refreshOutline, warningOutline }); }
  async logout(): Promise<void> { await this.auth.logout(); await this.router.navigateByUrl('/auth/login',{replaceUrl:true}); }
  async synchronize(): Promise<void> { await this.sync.retryNow(); }
  saveApiUrl(): void { if (this.apiForm.invalid) return; try { this.config.setApiUrl(this.apiForm.controls.apiUrl.value); } catch { this.apiForm.controls.apiUrl.setErrors({ invalidUrl: true }); } }
}
