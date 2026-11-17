import { Component, computed, inject, signal } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonSpinner,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  eyeOffOutline,
  eyeOutline,
  leafOutline,
  personAddOutline,
  shieldCheckmarkOutline,
} from 'ionicons/icons';
import { AuthSessionService } from '../../core/services/auth-session.service';

@Component({
  selector: 'app-register',
  templateUrl: './register.page.html',
  styleUrl: './auth.page.scss',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonBackButton,
    IonContent,
    IonInput,
    IonButton,
    IonCheckbox,
    IonIcon,
    IonSpinner,
  ],
})
export class RegisterPage {
  readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  readonly passwordVisible = signal(false);
  readonly passwordValue = signal('');
  readonly form = new FormGroup({
    givenName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(80)],
    }),
    familyName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(80)],
    }),
    phone: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/^[26]\d{8}$/)],
    }),
    password: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.minLength(12),
        Validators.maxLength(128),
      ],
    }),
    confirmation: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    termsAccepted: new FormControl(false, {
      nonNullable: true,
      validators: [Validators.requiredTrue],
    }),
  });
  readonly strength = computed(() => passwordStrength(this.passwordValue()));
  constructor() {
    addIcons({
      eyeOffOutline,
      eyeOutline,
      leafOutline,
      personAddOutline,
      shieldCheckmarkOutline,
    });
    this.form.controls.password.valueChanges.subscribe((value) =>
      this.passwordValue.set(value),
    );
  }
  async submit(): Promise<void> {
    if (
      this.form.invalid ||
      this.form.controls.password.value !==
        this.form.controls.confirmation.value ||
      this.strength() < 4
    ) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    try {
      await this.auth.register({
        givenName: value.givenName.trim(),
        familyName: value.familyName.trim(),
        phoneE164: `+237${value.phone}`,
        password: value.password,
        termsAccepted: value.termsAccepted,
      });
      await this.router.navigateByUrl('/profile/edit', { replaceUrl: true });
    } catch {
      /* message du service */
    }
  }
}
function passwordStrength(value: string): number {
  return [
    value.length >= 12,
    /[a-z]/.test(value),
    /[A-Z]/.test(value),
    /\d/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ].filter(Boolean).length;
}
