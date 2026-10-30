import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { IonBackButton, IonButton, IonContent, IonHeader, IonIcon, IonInput, IonSpinner, IonToolbar } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cameraOutline, checkmarkOutline, lockClosedOutline, personOutline, saveOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { AuthSessionService, type ProfileInput } from '../../core/services/auth-session.service';

@Component({ selector: 'app-profile', templateUrl: './profile.page.html', styleUrl: './profile.page.scss', imports: [ReactiveFormsModule, RouterLink, IonHeader, IonToolbar, IonBackButton, IonContent, IonInput, IonButton, IonIcon, IonSpinner] })
export class ProfilePage {
  readonly auth = inject(AuthSessionService); private readonly router = inject(Router); readonly saving = signal(false); readonly message = signal<string | null>(null); readonly error = signal<string | null>(null); readonly photoPreview = signal<string | null>(null);
  readonly form = new FormGroup({
    givenName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }), familyName: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(80)] }),
    academicTitle: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(160)] }), institution: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }), department: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(200)] }),
    professionalEmail: new FormControl('', { nonNullable: true, validators: [Validators.email, Validators.maxLength(254)] }), primaryRegion: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(120)] }),
    secondaryRegions: new FormControl('', { nonNullable: true }), officialLanguages: new FormControl('', { nonNullable: true }), localLanguages: new FormControl('', { nonNullable: true }), expertiseDomains: new FormControl('', { nonNullable: true }), emergencyContact: new FormControl('', { nonNullable: true }),
  });
  readonly passwordForm = new FormGroup({ currentPassword: new FormControl('', { nonNullable: true, validators: [Validators.required] }), newPassword: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(12)] }) });
  constructor() { addIcons({ cameraOutline, checkmarkOutline, lockClosedOutline, personOutline, saveOutline, shieldCheckmarkOutline }); }
  async ionViewWillEnter(): Promise<void> { const profile = this.auth.profile(); if (!profile) { await this.router.navigateByUrl('/auth/login'); return; } this.form.patchValue({ ...profile, secondaryRegions: profile.secondaryRegions.join(', '), officialLanguages: profile.officialLanguages.join(', '), localLanguages: profile.localLanguages.join(', '), expertiseDomains: profile.expertiseDomains.join(', ') }); if (profile.profilePhotoAvailable) { try { this.setPreview(URL.createObjectURL(await this.auth.getProfilePhoto())); } catch { /* initiales conservées */ } } }
  async save(): Promise<void> { if (this.form.invalid) { this.form.markAllAsTouched(); return; } this.saving.set(true); this.error.set(null); try { const value = this.form.getRawValue(); const input: ProfileInput = { ...value, secondaryRegions: list(value.secondaryRegions), officialLanguages: list(value.officialLanguages), localLanguages: list(value.localLanguages), expertiseDomains: list(value.expertiseDomains), emergencyContact: normalizeOptionalPhone(value.emergencyContact) }; await this.auth.updateProfile(input); this.message.set('Profil enregistré.'); } catch { this.error.set('Le profil n’a pas pu être enregistré.'); } finally { this.saving.set(false); } }
  async selectPhoto(event: Event): Promise<void> { const file = (event.target as HTMLInputElement).files?.[0]; if (!file) return; if (!['image/jpeg','image/png'].includes(file.type) || file.size > 5 * 1024 * 1024) { this.error.set('Choisissez une image JPEG ou PNG de 5 Mo maximum.'); return; } this.saving.set(true); try { await this.auth.uploadProfilePhoto(file); this.setPreview(URL.createObjectURL(file)); this.message.set('Photo de profil mise à jour.'); } catch { this.error.set('La photo n’a pas pu être envoyée.'); } finally { this.saving.set(false); } }
  async changePassword(): Promise<void> { if (this.passwordForm.invalid) return; this.saving.set(true); try { const value = this.passwordForm.getRawValue(); await this.auth.changePassword(value.currentPassword, value.newPassword); this.passwordForm.reset(); this.message.set('Mot de passe modifié.'); } catch { this.error.set('Mot de passe actuel incorrect ou nouveau mot de passe insuffisant.'); } finally { this.saving.set(false); } }
  private setPreview(url: string): void { const previous = this.photoPreview(); if (previous) URL.revokeObjectURL(previous); this.photoPreview.set(url); }
}
function list(value: string): string[] { return [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))]; }
function normalizeOptionalPhone(value: string): string { const clean = value.replace(/[\s().-]/g, ''); return clean && !clean.startsWith('+') ? `+237${clean}` : clean; }
