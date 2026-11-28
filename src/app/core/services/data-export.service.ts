import { Injectable, inject } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { decryptBackup, encryptBackup } from '../export/backup-crypto';
import { buildBackupData, parseBackupData } from '../export/backup-payload';
import { buildDataset, type DatasetKey, type ExportOptions, type ExportedDataset, type SurveyBundle } from '../export/survey-datasets';
import { SurveyStoreService } from './survey-store.service';

export interface SavedFile { filename: string; location: string; rowCount?: number }
export interface RestoreReport { surveysRestored: number; observationsRestored: number; skippedExisting: number; failed: number }

const EXPORT_FOLDER = 'EthnoVigil';

/** Export CSV, sauvegarde chiffrée et restauration additive, entièrement hors ligne (ADR-0020). */
@Injectable({ providedIn: 'root' })
export class DataExportService {
  private readonly store = inject(SurveyStoreService);
  private get repository() { return this.store.repository; }

  async collectBundles(): Promise<SurveyBundle[]> {
    const surveys = await this.repository.listSurveys();
    return Promise.all(surveys.map(async (survey) => ({ survey, observations: await this.repository.listObservations(survey.id) })));
  }

  async exportDatasets(keys: readonly DatasetKey[], options: ExportOptions): Promise<SavedFile[]> {
    const bundles = await this.collectBundles();
    const stamp = timestamp();
    const datasets: ExportedDataset[] = keys.map((key) => buildDataset(key, bundles, options, stamp));
    const saved: SavedFile[] = [];
    for (const dataset of datasets) saved.push({ ...(await this.saveFile(dataset.filename, dataset.content, 'text/csv;charset=utf-8')), rowCount: dataset.rowCount });
    return saved;
  }

  async createBackup(passphrase: string): Promise<SavedFile & { surveys: number; observations: number }> {
    const data = buildBackupData(await this.collectBundles());
    const envelope = await encryptBackup(data, passphrase);
    const saved = await this.saveFile(`ethnovigil-sauvegarde-${timestamp()}.evbackup`, JSON.stringify(envelope), 'application/octet-stream');
    return { ...saved, surveys: data.surveys.length, observations: data.observations.length };
  }

  async restoreBackup(fileContent: string, passphrase: string): Promise<RestoreReport> {
    const data = parseBackupData(await decryptBackup(fileContent, passphrase));
    const report: RestoreReport = { surveysRestored: 0, observationsRestored: 0, skippedExisting: 0, failed: 0 };
    for (const survey of data.surveys) {
      if (await this.repository.findSurveyById(survey.id)) { report.skippedExisting += 1; continue; }
      try { await this.repository.createSurvey(survey); report.surveysRestored += 1; } catch { report.failed += 1; }
    }
    for (const observation of data.observations) {
      if (await this.repository.findObservationById(observation.id)) { report.skippedExisting += 1; continue; }
      // createObservation vérifie l’enquête parente; un échec (doublon, parent absent) n’interrompt pas la restauration.
      try { await this.repository.createObservation(observation); report.observationsRestored += 1; } catch { report.failed += 1; }
    }
    await this.store.refresh();
    return report;
  }

  /** Enregistre un CSV produit ailleurs (statistiques J6) au même endroit que les exports J5.2. */
  saveCsv(filename: string, content: string): Promise<SavedFile> { return this.saveFile(filename, content, 'text/csv;charset=utf-8'); }

  /** Enregistre un fichier binaire tel quel (rapports J8.1 : PDF, et CSV avec son BOM), au même endroit que les exports. */
  async saveBlob(filename: string, blob: Blob): Promise<SavedFile> {
    if (Capacitor.isNativePlatform()) {
      await ensureStoragePermission();
      // Sans encodage, Filesystem attend du base64 et écrit les octets exacts.
      await Filesystem.writeFile({ directory: Directory.Documents, path: `${EXPORT_FOLDER}/${filename}`, data: await toBase64(blob), recursive: true });
      return { filename, location: `Documents/${EXPORT_FOLDER}` };
    }
    return browserDownload(filename, blob);
  }

  private async saveFile(filename: string, content: string, mimeType: string): Promise<SavedFile> {
    if (Capacitor.isNativePlatform()) {
      await ensureStoragePermission();
      await Filesystem.writeFile({ directory: Directory.Documents, path: `${EXPORT_FOLDER}/${filename}`, data: content, encoding: Encoding.UTF8, recursive: true });
      return { filename, location: `Documents/${EXPORT_FOLDER}` };
    }
    return browserDownload(filename, new Blob([content], { type: mimeType }));
  }
}

// Android 10 et antérieurs exigent une autorisation explicite pour Documents; elle est accordée d’office ensuite.
async function ensureStoragePermission(): Promise<void> {
  if ((await Filesystem.checkPermissions()).publicStorage !== 'granted' && (await Filesystem.requestPermissions()).publicStorage !== 'granted')
    throw new Error('storage_permission_denied');
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] ?? '');
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'));
    reader.readAsDataURL(blob);
  });
}

function browserDownload(filename: string, blob: Blob): SavedFile {
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = url; link.download = filename; link.rel = 'noopener';
    document.body.appendChild(link); link.click(); link.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return { filename, location: 'Téléchargements du navigateur' };
}

export function timestamp(): string {
  // Heure locale de l'appareil : c'est celle que l'enquêteur lit au moment de l'export.
  const now = new Date(); const pad = (value: number) => String(value).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}`;
}
