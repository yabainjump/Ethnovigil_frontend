import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonInput, IonSelect, IonSelectOption, IonSpinner, IonTitle, IonToggle, IonToolbar } from '@ionic/angular';
import { AuthSessionService } from '../../core/services/auth-session.service';
import { AREA_KINDS, LocalityService, type AreaKind, type Locality } from '../../core/services/locality.service';
import { FieldLabelComponent } from '../../shared/components/field-label/field-label.component';

/** Administration des localités proposées à la saisie (ADR-0021) : ajout, ordre et désactivation, sans suppression. */
@Component({
  selector: 'app-localities-admin',
  templateUrl: './localities-admin.page.html',
  styleUrl: './localities-admin.page.scss',
  imports: [ReactiveFormsModule, FieldLabelComponent, IonHeader, IonToolbar, IonButtons, IonBackButton, IonTitle, IonContent, IonInput, IonSelect, IonSelectOption, IonButton, IonToggle, IonSpinner],
})
export class LocalitiesAdminPage {
  readonly auth = inject(AuthSessionService);
  private readonly localities = inject(LocalityService);
  readonly items = signal<Locality[]>([]);
  readonly loading = signal(false);
  readonly busy = signal(false);
  readonly error = signal('');
  readonly name = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/), Validators.maxLength(160)] });
  readonly kind = new FormControl<AreaKind>('locality', { nonNullable: true });
  readonly parentId = new FormControl('', { nonNullable: true });
  /** Groupe Angular autour du champ : sans lui, « Ajouter » déclencherait l'envoi natif du formulaire (rechargement). */
  readonly addForm = new FormGroup({ name: this.name, kind: this.kind, parentId: this.parentId });
  readonly kinds = AREA_KINDS;
  readonly KIND_LABELS: Record<AreaKind, string> = { region: 'Région', department: 'Département', subdivision: 'Arrondissement', locality: 'Localité' };

  /** Parents possibles pour le niveau choisi : ceux du niveau juste au-dessus, et rien pour une région. */
  parentChoices(): Locality[] {
    const above = AREA_KINDS[AREA_KINDS.indexOf(this.kind.value) - 1];
    return above ? this.items().filter((item) => (item.kind ?? 'locality') === above) : [];
  }
  parentName(item: Locality): string {
    return this.items().find((candidate) => candidate.id === item.parentId)?.name ?? '';
  }
  /** Déplacer n'a de sens qu'entre voisins de même niveau et de même parent. */
  canMove(index: number, offset: -1 | 1): boolean {
    const list = this.items(); const target = list[index + offset];
    return !!target && (target.kind ?? 'locality') === (list[index].kind ?? 'locality') && (target.parentId ?? null) === (list[index].parentId ?? null);
  }

  get isAdmin(): boolean { return this.auth.user()?.role === 'admin'; }

  async ionViewWillEnter(): Promise<void> { if (this.isAdmin) await this.load(); }

  async add(): Promise<void> {
    if (this.name.invalid || this.busy()) { this.name.markAsTouched(); return; }
    const kind = this.kind.value;
    const parentId = this.parentId.value || null;
    const sameLevel = this.items().filter((item) => (item.kind ?? 'locality') === kind && (item.parentId ?? null) === parentId);
    const position = Math.max(-1, ...sameLevel.map((item) => item.position)) + 1;
    await this.run(() => this.localities.create(this.name.value.trim(), position, kind, parentId).then(() => this.name.reset()));
  }

  async setActive(item: Locality, active: boolean): Promise<void> { await this.run(() => this.localities.update(item.id, { active })); }

  async move(index: number, offset: -1 | 1): Promise<void> {
    const list = [...this.items()]; const target = index + offset;
    if (target < 0 || target >= list.length || !this.canMove(index, offset)) return;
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
      this.error.set(error instanceof HttpErrorResponse && error.status === 409 ? 'Ce lieu existe déjà à ce niveau, sous le même parent.'
        : error instanceof HttpErrorResponse && error.status === 400 ? 'Rattachement impossible : un lieu se range sous le niveau juste au-dessus, et une région n’a pas de parent.'
        : error instanceof HttpErrorResponse && error.status === 403 ? 'Action réservée à l’administrateur.' : 'Modification impossible : vérifiez la connexion au serveur.');
    } finally { this.busy.set(false); }
  }

  private applyList(items: Locality[]): void {
    const rank = (item: Locality) => AREA_KINDS.indexOf((item.kind ?? 'locality') as AreaKind);
    const sorted = [...items].sort((a, b) => rank(a) - rank(b) || a.position - b.position || a.name.localeCompare(b.name, 'fr'));
    this.items.set(sorted);
    const active = sorted.filter((item) => item.active);
    this.localities.remember(active.filter((item) => (item.kind ?? 'locality') === 'locality').map((item) => item.name));
    this.localities.rememberAreas(active);
  }
}
