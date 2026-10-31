import { Component, inject, signal } from '@angular/core';
import {
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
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
import { documentAttachOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import type { Accreditation } from '../../core/models/science.model';
import { ScienceApiService } from '../../core/services/science-api.service';
@Component({
  selector: 'app-accreditations',
  templateUrl: './accreditations.page.html',
  styleUrl: './accreditations.page.scss',
  imports: [
    ReactiveFormsModule,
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
export class AccreditationsPage {
  private readonly api = inject(ScienceApiService);
  readonly items = signal<Accreditation[]>([]);
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  file: File | null = null;
  readonly form = new FormGroup({
    issuingBody: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    type: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    referenceNumber: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    validUntil: new FormControl('', { nonNullable: true }),
  });
  constructor() {
    addIcons({ documentAttachOutline, shieldCheckmarkOutline });
  }
  async ionViewWillEnter() {
    this.items.set(await this.api.accreditations());
  }
  choose(e: Event) {
    this.file = (e.target as HTMLInputElement).files?.[0] ?? null;
  }
  async submit() {
    if (this.form.invalid || !this.file) {
      this.message.set('Renseignez les références et joignez un justificatif.');
      return;
    }
    this.busy.set(true);
    try {
      const v = this.form.getRawValue();
      const item = await this.api.createAccreditation({
        ...v,
        validUntil: v.validUntil || undefined,
      });
      await this.api.uploadAccreditation(item.id, this.file);
      this.items.set(await this.api.accreditations());
      this.form.reset();
      this.file = null;
      this.message.set(
        'Justificatif soumis. Il reste non vérifié jusqu’à la revue autorisée.',
      );
    } catch {
      this.message.set(
        'Soumission impossible. PDF, JPEG ou PNG de 8 Mo maximum.',
      );
    } finally {
      this.busy.set(false);
    }
  }
}
