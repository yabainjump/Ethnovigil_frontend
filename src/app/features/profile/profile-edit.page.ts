import { Component, inject, signal } from '@angular/core';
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
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonSpinner,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  businessOutline,
  cameraOutline,
  checkmarkOutline,
  languageOutline,
  lockClosedOutline,
  mailOutline,
  mapOutline,
  personOutline,
  saveOutline,
  shieldCheckmarkOutline,
} from 'ionicons/icons';
import type { Accreditation } from '../../core/models/science.model';
import {
  AuthSessionService,
  type ProfileInput,
} from '../../core/services/auth-session.service';
import { ScienceApiService } from '../../core/services/science-api.service';
import { photoUploadMessage } from './profile-photo-labels';

@Component({
  selector: 'app-profile-edit',
  templateUrl: './profile-edit.page.html',
  styleUrl: './profile-edit.page.scss',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonBackButton,
    IonContent,
    IonInput,
    IonButton,
    IonIcon,
    IonSpinner,
  ],
})
export class ProfileEditPage {
  readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  private readonly science = inject(ScienceApiService);
  readonly saving = signal(false);
  readonly message = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly photoPreview = signal<string | null>(null);
  readonly accreditations = signal<Accreditation[]>([]);
  readonly form = new FormGroup({
    givenName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(80)],
    }),
    familyName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(80)],
    }),
    academicTitle: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(160)],
    }),
    institution: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(200)],
    }),
    department: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(200)],
    }),
    professionalEmail: new FormControl('', {
      nonNullable: true,
      validators: [Validators.email, Validators.maxLength(254)],
    }),
    primaryRegion: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(120)],
    }),
    secondaryRegions: new FormControl('', { nonNullable: true }),
    officialLanguages: new FormControl('', { nonNullable: true }),
    localLanguages: new FormControl('', { nonNullable: true }),
    expertiseDomains: new FormControl('', { nonNullable: true }),
    emergencyContact: new FormControl('', { nonNullable: true }),
  });
  readonly passwordForm = new FormGroup({
    currentPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    newPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(12)],
    }),
  });

  constructor() {
    addIcons({
      businessOutline,
      cameraOutline,
      checkmarkOutline,
      languageOutline,
      lockClosedOutline,
      mailOutline,
      mapOutline,
      personOutline,
      saveOutline,
      shieldCheckmarkOutline,
    });
  }

  async ionViewWillEnter(): Promise<void> {
    const profile = this.auth.profile();
    if (!profile) {
      await this.router.navigateByUrl('/auth/login');
      return;
    }
    this.setPreview(null);
    this.form.patchValue({
      ...profile,
      secondaryRegions: profile.secondaryRegions.join(', '),
      officialLanguages: profile.officialLanguages.join(', '),
      localLanguages: profile.localLanguages.join(', '),
      expertiseDomains: profile.expertiseDomains.join(', '),
    });
    this.accreditations.set(
      await this.science.accreditations().catch(() => []),
    );
    if (profile.profilePhotoAvailable) {
      try {
        this.setPreview(URL.createObjectURL(await this.auth.getProfilePhoto()));
      } catch {
        this.setPreview(null);
      }
    }
  }

  async save(): Promise<void> {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Vérifiez les champs obligatoires et le courriel.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      const value = this.form.getRawValue();
      const input: ProfileInput = {
        ...value,
        secondaryRegions: list(value.secondaryRegions),
        officialLanguages: list(value.officialLanguages),
        localLanguages: list(value.localLanguages),
        expertiseDomains: list(value.expertiseDomains),
        emergencyContact: normalizeOptionalPhone(value.emergencyContact),
      };
      await this.auth.updateProfile(input);
      this.message.set('Profil enregistré.');
      await this.router.navigateByUrl('/profile', { replaceUrl: true });
    } catch {
      this.error.set('Le profil n’a pas pu être enregistré.');
    } finally {
      this.saving.set(false);
    }
  }

  async selectPhoto(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Sans cette remise à zéro, resélectionner le même fichier après un échec ne
    // déclenche plus l'événement « change » et l'écran paraît figé.
    input.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/png'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      this.error.set('Choisissez une image JPEG ou PNG de 5 Mo maximum.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      await this.auth.uploadProfilePhoto(file);
      this.setPreview(URL.createObjectURL(file));
      this.message.set('Photo de profil mise à jour.');
    } catch (error) {
      this.error.set(photoUploadMessage(error));
    } finally {
      this.saving.set(false);
    }
  }

  async changePassword(): Promise<void> {
    if (this.passwordForm.invalid) return;
    this.saving.set(true);
    this.error.set(null);
    try {
      const value = this.passwordForm.getRawValue();
      await this.auth.changePassword(value.currentPassword, value.newPassword);
      this.passwordForm.reset();
      this.message.set('Mot de passe modifié.');
    } catch {
      this.error.set(
        'Mot de passe actuel incorrect ou nouveau mot de passe insuffisant.',
      );
    } finally {
      this.saving.set(false);
    }
  }

  verifiedAccreditation(): Accreditation | undefined {
    return this.accreditations().find((item) => item.status === 'verified');
  }
  initials(): string {
    return (
      `${this.form.controls.givenName.value[0] ?? ''}${this.form.controls.familyName.value[0] ?? ''}`.toUpperCase() ||
      'EV'
    );
  }
  private setPreview(url: string | null): void {
    const previous = this.photoPreview();
    if (previous) URL.revokeObjectURL(previous);
    this.photoPreview.set(url);
  }
}
function list(value: string): string[] {
  return [
    ...new Set(
      value
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
    ),
  ];
}
function normalizeOptionalPhone(value: string): string {
  const clean = value.replace(/[\s().-]/g, '');
  return clean && !clean.startsWith('+') ? `+237${clean}` : clean;
}
