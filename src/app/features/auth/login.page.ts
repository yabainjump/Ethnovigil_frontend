import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonButton, IonContent, IonHeader, IonIcon, IonInput, IonSpinner, IonToolbar } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { eyeOffOutline, eyeOutline, leafOutline, lockClosedOutline, logInOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { ConnectivityService } from '../../core/services/connectivity.service';

@Component({ selector: 'app-login', templateUrl: './login.page.html', styleUrl: './auth.page.scss', imports: [ReactiveFormsModule, RouterLink, IonHeader, IonToolbar, IonContent, IonInput, IonButton, IonIcon, IonSpinner] })
export class LoginPage {
  readonly auth = inject(AuthSessionService); readonly connectivity = inject(ConnectivityService); private readonly router = inject(Router);
  readonly passwordVisible = signal(false);
  readonly form = new FormGroup({ identifier: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(254)] }), password: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(256)] }) });
  constructor() { addIcons({ eyeOffOutline, eyeOutline, leafOutline, lockClosedOutline, logInOutline, shieldCheckmarkOutline }); }
  async submit(): Promise<void> {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    const value = this.form.getRawValue();
    try { await this.auth.login(normalizeIdentifier(value.identifier), value.password); await this.router.navigateByUrl('/dashboard', { replaceUrl: true }); } catch { /* message du service */ }
  }
}

/** Un e-mail est seulement mis en minuscules : ses points et tirets font partie de l'adresse. */
export function normalizeIdentifier(value: string): string {
  const clean = value.trim();
  if (clean.includes('@')) return clean.toLowerCase();
  if (clean.startsWith('+')) return `+${clean.slice(1).replace(/\D/g, '')}`;
  return `+237${clean.replace(/\D/g, '')}`;
}
