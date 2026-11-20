import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonItem, IonLabel, IonSelect, IonSelectOption, IonSpinner, IonTitle, IonToggle, IonToolbar } from '@ionic/angular';
import { BackupError, MIN_PASSPHRASE_LENGTH } from '../../core/export/backup-crypto';
import { BackupDataError } from '../../core/export/backup-payload';
import { DATASETS, DEFAULT_EXPORT_OPTIONS, type AgeExport, type CoordinatePrecision, type DatasetKey } from '../../core/export/survey-datasets';
import { DataExportService, type RestoreReport, type SavedFile } from '../../core/services/data-export.service';
import { ChoiceChipsComponent } from '../../shared/components/choice-chips/choice-chips.component';
import { FieldLabelComponent } from '../../shared/components/field-label/field-label.component';

const MAX_BACKUP_FILE_BYTES = 70 * 1024 * 1024;

@Component({
  selector: 'app-data-export',
  templateUrl: './data-export.page.html',
  styleUrl: './data-export.page.scss',
  imports: [ReactiveFormsModule, ChoiceChipsComponent, FieldLabelComponent, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonButton, IonInput, IonItem, IonLabel, IonSelect, IonSelectOption, IonToggle, IonSpinner],
})
export class DataExportPage {
  private readonly exporter = inject(DataExportService);
  readonly datasets = DATASETS;
  readonly minPassphrase = MIN_PASSPHRASE_LENGTH;
  readonly busy = signal<'' | 'export' | 'backup' | 'restore'>('');
  readonly exported = signal<SavedFile[]>([]);
  readonly backupResult = signal<string>('');
  readonly restoreResult = signal<RestoreReport | undefined>(undefined);
  readonly error = signal('');
  restoreFile: File | undefined;

  readonly exportForm = new FormGroup({
    datasets: new FormControl<string[]>(DATASETS.map(([key]) => key), { nonNullable: true }),
    coordinates: new FormControl<CoordinatePrecision>(DEFAULT_EXPORT_OPTIONS.coordinates, { nonNullable: true }),
    includeRespondentAliases: new FormControl(DEFAULT_EXPORT_OPTIONS.includeRespondentAliases, { nonNullable: true }),
    ages: new FormControl<AgeExport>(DEFAULT_EXPORT_OPTIONS.ages, { nonNullable: true }),
    includeSensitiveHealth: new FormControl(DEFAULT_EXPORT_OPTIONS.includeSensitiveHealth, { nonNullable: true }),
  });
  readonly backupForm = new FormGroup({
    passphrase: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(MIN_PASSPHRASE_LENGTH), Validators.maxLength(256)] }),
    confirmation: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });
  readonly restoreForm = new FormGroup({
    passphrase: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(256)] }),
  });

  get passphraseMismatch(): boolean { const value = this.backupForm.getRawValue(); return !!value.confirmation && value.passphrase !== value.confirmation; }

  async exportCsv(): Promise<void> {
    const value = this.exportForm.getRawValue();
    if (!value.datasets.length || this.busy()) return;
    await this.run('export', async () => {
      this.exported.set(await this.exporter.exportDatasets(value.datasets as DatasetKey[], { coordinates: value.coordinates, includeRespondentAliases: value.includeRespondentAliases, ages: value.ages, includeSensitiveHealth: value.includeSensitiveHealth }));
    });
  }

  async backup(): Promise<void> {
    if (this.backupForm.invalid || this.passphraseMismatch || this.busy()) { this.backupForm.markAllAsTouched(); return; }
    await this.run('backup', async () => {
      const result = await this.exporter.createBackup(this.backupForm.controls.passphrase.value);
      this.backupResult.set(`${result.filename} enregistré dans ${result.location} (${result.surveys} enquête(s), ${result.observations} observation(s)).`);
      this.backupForm.reset();
    });
  }

  selectRestoreFile(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0];
    this.restoreFile = file && file.size <= MAX_BACKUP_FILE_BYTES ? file : undefined;
    this.error.set(file && !this.restoreFile ? 'Fichier trop volumineux pour une sauvegarde EthnoVigil.' : '');
  }

  async restore(): Promise<void> {
    if (!this.restoreFile || this.restoreForm.invalid || this.busy()) { this.restoreForm.markAllAsTouched(); return; }
    const file = this.restoreFile;
    await this.run('restore', async () => {
      this.restoreResult.set(await this.exporter.restoreBackup(await file.text(), this.restoreForm.controls.passphrase.value));
      this.restoreForm.reset();
    });
  }

  private async run(kind: 'export' | 'backup' | 'restore', work: () => Promise<void>): Promise<void> {
    this.busy.set(kind); this.error.set('');
    try { await work(); }
    catch (error) {
      // Messages non sensibles : ni phrase secrète ni contenu d’enquête ne sont restitués.
      this.error.set(error instanceof BackupError || error instanceof BackupDataError ? error.message
        : kind === 'export' ? 'Export impossible. Vérifiez l’espace disponible et l’autorisation d’écriture.'
          : kind === 'backup' ? 'Sauvegarde impossible. Vérifiez l’espace disponible.' : 'Restauration impossible.');
    } finally { this.busy.set(''); }
  }
}
