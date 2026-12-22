import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import type { ToxicityMoleculeFiles, ToxicityOverview, ToxicityTool } from '../models/toxicity.model';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';
import { DataExportService } from './data-export.service';

export const MAX_RESULTS_BYTES = 4_000_000;

/**
 * Toxicologie prédictive (J8) : l'application prépare la liste des molécules, reçoit le fichier produit par l'outil
 * et suit sa lecture par le serveur de calcul. Elle ne calcule aucune prédiction et n'appelle aucun service tiers.
 */
@Injectable({ providedIn: 'root' })
export class ToxicityService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  private readonly files = inject(DataExportService);

  private get base() { return `${this.config.apiUrl()}/v1/insilico/toxicity`; }
  private get headers() { return this.auth.authorizationHeaders; }

  overview(speciesId: string) {
    return firstValueFrom(this.http.get<ToxicityOverview>(`${this.base}/species/${speciesId}`, { headers: this.headers }).pipe(timeout(20000)));
  }

  create(input: { speciesId: string; tool: ToxicityTool; toolVersion: string; predictedOn?: string; note?: string; metaboliteIds?: string[] }) {
    return firstValueFrom(this.http.post<{ id: string; status: string; moleculeCount: number }>(`${this.base}/submissions`, input,
      { headers: this.headers }).pipe(timeout(20000)));
  }

  /** Télécharge la liste des molécules à soumettre et l'enregistre au même endroit que les autres exports. */
  async downloadMolecules(submissionId: string) {
    const content = await firstValueFrom(this.http.get(`${this.base}/submissions/${submissionId}/molecules`,
      { headers: this.headers, responseType: 'text' }).pipe(timeout(30000)));
    return this.files.saveCsv(`ethnovigil-molecules-${submissionId.slice(0, 8)}.csv`, content);
  }

  async uploadResults(submissionId: string, file: File) {
    return this.putResults(`${this.base}/submissions/${submissionId}/results`, file);
  }

  /** État du lot molécule par molécule (ADR-0027 amendé le 22 décembre 2026). */
  moleculeFiles(submissionId: string) {
    return firstValueFrom(this.http.get<ToxicityMoleculeFiles>(`${this.base}/submissions/${submissionId}/molecule-files`,
      { headers: this.headers }).pipe(timeout(20000)));
  }

  /**
   * Dépose le fichier d'UNE molécule du lot. L'interface web de ProTox n'accepte qu'une molécule à la fois et son
   * export ne la nomme pas : la molécule est désignée ici, par l'adresse.
   */
  async uploadMoleculeResults(submissionId: string, metaboliteId: string, file: File) {
    return this.putResults(`${this.base}/submissions/${submissionId}/molecules/${metaboliteId}/results`, file);
  }

  private async putResults(url: string, file: File) {
    if (!file.size) throw new Error('empty_file');
    if (file.size > MAX_RESULTS_BYTES) throw new Error('file_too_large');
    const buffer = await file.arrayBuffer();
    let params = new HttpParams().set('fileName', safeFileName(file.name));
    const sha256 = await digest(buffer);
    if (sha256) params = params.set('sha256', sha256);
    return firstValueFrom(this.http.put<{ id: string; analysisId: string; status: string; sha256: string; bytes: number }>(
      url, buffer, { headers: this.headers.set('Content-Type', 'text/csv'), params }).pipe(timeout(60000)));
  }

  cancel(submissionId: string) {
    return firstValueFrom(this.http.patch<{ status: string }>(`${this.base}/submissions/${submissionId}/cancel`, {},
      { headers: this.headers }).pipe(timeout(20000)));
  }

  review(ids: string[], decision: 'accepted' | 'rejected', note: string) {
    return firstValueFrom(this.http.patch<{ updated: number; completedSubmissions: number }>(`${this.base}/predictions/review`,
      { ids, decision, note }, { headers: this.headers }).pipe(timeout(40000)));
  }
}

/**
 * Nom de fichier accepté par le serveur. Seul le dernier segment est gardé : un chemin choisi par l'appareil ne doit
 * pas voyager jusqu'au serveur. Le fichier y est de toute façon rangé sous un nom calculé, jamais sous celui-ci.
 */
export function safeFileName(name: string): string {
  const last = name.trim().split(/[\\/]/).pop() ?? '';
  const match = /\.(csv|txt|tsv)$/i.exec(last);
  const base = last.replace(/\.[^.]*$/, '').replace(/[^\w .()-]+/g, '-').replace(/^[.\s-]+|[.\s-]+$/g, '').slice(0, 80) || 'resultats';
  return `${base}${match ? match[0].toLowerCase() : '.csv'}`;
}

/**
 * Empreinte du fichier, calculée sur l'appareil pour que le serveur vérifie qu'il a reçu exactement le même.
 * `crypto.subtle` n'existe qu'en contexte sécurisé : sans lui, le serveur calcule seul l'empreinte.
 */
async function digest(buffer: ArrayBuffer): Promise<string | null> {
  try {
    const hash = await crypto.subtle.digest('SHA-256', buffer);
    return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}
