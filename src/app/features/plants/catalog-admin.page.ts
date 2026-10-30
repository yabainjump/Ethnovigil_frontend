import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonSpinner,
  IonTextarea,
  IonToolbar,
} from '@ionic/angular';
import type { ScientificImportItem } from '../../core/models/science.model';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { ScienceApiService } from '../../core/services/science-api.service';

@Component({
  selector: 'app-catalog-admin',
  templateUrl: './catalog-admin.page.html',
  styleUrl: './catalog-admin.page.scss',
  imports: [
    FormsModule,
    IonHeader,
    IonToolbar,
    IonBackButton,
    IonContent,
    IonTextarea,
    IonInput,
    IonButton,
    IonSpinner,
  ],
})
export class CatalogAdminPage {
  private readonly api = inject(ScienceApiService);
  readonly auth = inject(AuthSessionService);
  private readonly router = inject(Router);
  readonly items = signal<ScientificImportItem[]>([]);
  readonly busy = signal(false);
  readonly message = signal<string | null>(null);
  names =
    'Prunus africana\nGarcinia kola\nAlstonia boonei\nVoacanga africana\nRauvolfia vomitoria';
  notes: Record<string, string> = {};
  async ionViewWillEnter() {
    if (!['admin', 'reviewer'].includes(this.auth.user()?.role ?? '')) {
      await this.router.navigateByUrl('/plants');
      return;
    }
    await this.reload();
  }
  async reload() {
    this.busy.set(true);
    try {
      this.items.set(await this.api.importItems());
    } catch {
      this.message.set('File de revue indisponible.');
    } finally {
      this.busy.set(false);
    }
  }
  async start() {
    if (this.auth.user()?.role !== 'admin') return;
    const names = [
      ...new Set(
        this.names
          .split(/[\n;,]+/)
          .map((x) => x.trim())
          .filter(Boolean),
      ),
    ].slice(0, 10);
    if (!names.length) {
      this.message.set('Saisissez au moins un nom scientifique.');
      return;
    }
    this.busy.set(true);
    try {
      await this.api.startScientificImport(names);
      this.message.set(
        'Import terminé. Chaque candidat reste en attente de validation humaine.',
      );
      await this.reload();
    } catch {
      this.message.set(
        'Import impossible. Vérifiez la connexion et les fournisseurs.',
      );
    } finally {
      this.busy.set(false);
    }
  }
  async review(item: ScientificImportItem, decision: 'accepted' | 'rejected') {
    const note = (this.notes[item.id] ?? '').trim();
    if (note.length < 3) {
      this.message.set('Une justification de revue est obligatoire.');
      return;
    }
    this.busy.set(true);
    try {
      await this.api.reviewImportItem(item.id, decision, note);
      this.message.set(
        decision === 'accepted'
          ? 'Candidat intégré comme brouillon.'
          : 'Candidat rejeté.',
      );
      await this.reload();
    } catch {
      this.message.set('Revue impossible ou déjà effectuée.');
    } finally {
      this.busy.set(false);
    }
  }
  value(item: ScientificImportItem, key: string) {
    const gbif = item.candidate_payload['gbif'] as
      Record<string, unknown> | undefined;
    return String(gbif?.[key] ?? '');
  }
  count(item: ScientificImportItem, key: string) {
    const value = item.candidate_payload[key];
    return Array.isArray(value) ? value.length : 0;
  }
}
