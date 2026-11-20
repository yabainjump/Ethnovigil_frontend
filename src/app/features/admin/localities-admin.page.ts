import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonSpinner, IonTitle, IonToggle, IonToolbar } from '@ionic/angular';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { LocalityService, type Locality } from '../../core/services/locality.service';
import { FieldLabelComponent } from '../../shared/components/field-label/field-label.component';

/** Administration des localités proposées à la saisie (ADR-0021) : ajout, ordre et désactivation, sans suppression. */
@Component({
  selector: 'app-localities-admin',
  templateUrl: './localities-admin.page.html',
  styleUrl: './localities-admin.page.scss',
  imports: [ReactiveFormsModule, FieldLabelComponent, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonInput, IonButton, IonToggle, IonSpinner],
})
export class LocalitiesAdminPage {
  readonly auth = inject(AuthSessionService);
  private readonly localities = inject(LocalityService);
  readonly items = signal<Locality[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly name = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(160)] });
  /** Groupe Angular autour du champ : sans lui, « Ajouter » déclencherait l'envoi natif du formulaire (rechargement). */
  readonly addForm = new FormGroup({ name: this.name });

  get isAdmin(): boolean { return this.auth.user()?.role === 'admin'; }

  async ionViewWillEnter(): Promise<void> { if (this.isAdmin) await this.load(); }

  async add(): Promise<void> {
    if (this.name.invalid || this.busy()) { this.name.markAsTouched(); return; }
    const position = Math.max(-1, ...this.items().map((item) => item.position)) + 1;
    await this.run(() => this.localities.create(this.name.value.trim(), position).then(() => this.name.reset()));
  }

  async setActive(item: Locality, active: boolean): Promise<void> { await this.run(() => this.localities.update(item.id, { active })); }

  async move(index: number, offset: -1 | 1): Promise<void> {
    const list = [...this.items()]; const target = index + offset;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    // Positions réécrites seulement pour les deux lignes échangées, dans l'ordre affiché.
    await this.run(async () => { await this.localities.update(list[index].id, { position: index }); await this.localities.update(list[target].id, { position: target }); });
  }

  private async load(): Promise<void> {
    this.loading.set(true); this.error.set('');
    try { this.applyList(await this.localities.listAll()); }
    catch { this.error.set('Liste indisponible : vérifiez la connexion au serveur.'); }
    finally { this.loading.set(false); }
  }

  private async run(work: () => Promise<unknown>): Promise<void> {
    this.busy.set(true); this.error.set('');
    try { await work(); this.applyList(await this.localities.listAll()); }
    catch (error) {
      this.error.set(error instanceof HttpErrorResponse && error.status === 409 ? 'Cette localité existe déjà.'
        : error instanceof HttpErrorResponse && error.status === 403 ? 'Action réservée à l’administrateur.' : 'Modification impossible : vérifiez la connexion au serveur.');
    } finally { this.busy.set(false); }
  }

  private applyList(items: Locality[]): void {
    const sorted = [...items].sort((a, b) => a.position - b.position || a.name.localeCompare(b.name, 'fr'));
    this.items.set(sorted);
    this.localities.remember(sorted.filter((item) => item.active).map((item) => item.name));
  }
}
