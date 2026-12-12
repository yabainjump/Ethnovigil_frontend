import { Component, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import type {
  CatalogPackageSummary, ComputeAnalysis, ComputeSubmission,
} from '../../core/models/tranquil.model';
import { TranquilApiService } from '../../core/services/tranquil-api.service';
import { ConsoleConfirmComponent } from './console-confirm.component';
import { formatDate, formatDateTime, plural, statusLabel } from './console-format';

/** Portées d'un paquet : chacune dit quel filtre l'accompagne. `custom` prend tout le catalogue validé. */
const SCOPES = [
  { value: 'region' as const, label: 'Par région', field: 'region' as const, hint: 'Nom de la région, même partiel' },
  { value: 'family' as const, label: 'Par famille', field: 'family' as const, hint: 'Nom exact de la famille' },
  { value: 'custom' as const, label: 'Tout le catalogue validé', field: null, hint: '' },
];

/**
 * Calcul (ADR-0032) : analyses et lots de prédictions encore ouverts ou en échec récent, les paquets du catalogue
 * téléchargés par les téléphones, puis deux jeux de quotas distincts : les analyses de l'application
 * (ADR-0022, point 8), qui ne concernent aucun fournisseur d'IA, et l'aide documentaire (ADR-0034, point 9), qui
 * borne la dépense chez ce fournisseur en comptant extractions et synthèses ensemble.
 */
@Component({
  selector: 'app-tranquil-compute',
  imports: [FormsModule, ConsoleConfirmComponent],
  template: `
    <section class="console-section">
      <h1>Calcul</h1>
      <p class="console-lead">
        Les analyses en cours ou en échec, les paquets que les téléphones téléchargent, et les limites que chaque
        utilisateur peut lancer.
      </p>

      @if (error()) { <p class="console-error">{{ error() }}</p> }

      <h2>Analyses in silico</h2>
      @if (analyses(); as list) {
        @if (list.length) {
          <div class="console-table-wrap">
            <table>
              <thead><tr><th>Plante</th><th>Type</th><th>État</th><th>Lancée par</th><th>Le</th><th>Erreur</th></tr></thead>
              <tbody>
                @for (row of list; track row.id) {
                  <tr>
                    <td><em>{{ row.speciesName ?? '—' }}</em></td>
                    <td class="muted">{{ row.kind === 'phytochemistry' ? 'Phytochimie' : 'Saisie manuelle' }}</td>
                    <td [class.attention]="row.status === 'failed'">{{ status(row.status) }}</td>
                    <td class="muted">{{ row.requestedByName ?? '—' }}</td>
                    <td class="muted">{{ dateTime(row.createdAt) }}</td>
                    <td class="code muted">{{ row.errorCode ?? '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="console-empty"><p>Aucune analyse en cours ni en échec.</p></div>
        }
      }

      <h2>Lots de prédictions toxicologiques</h2>
      @if (submissions(); as list) {
        @if (list.length) {
          <div class="console-table-wrap">
            <table>
              <thead><tr><th>Plante</th><th>Outil</th><th>État</th><th class="numeric">Molécules</th><th>Préparé par</th><th>Le</th></tr></thead>
              <tbody>
                @for (row of list; track row.id) {
                  <tr>
                    <td><em>{{ row.speciesName ?? '—' }}</em></td>
                    <td class="muted">{{ row.tool }}</td>
                    <td [class.attention]="row.status === 'failed'">{{ status(row.status) }}</td>
                    <td class="numeric">{{ row.moleculeCount }}</td>
                    <td class="muted">{{ row.requestedByName ?? '—' }}</td>
                    <td class="muted">{{ dateTime(row.createdAt) }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="console-empty"><p>Aucun lot ouvert ni en échec.</p></div>
        }
      }

      <h2>Paquets du catalogue</h2>
      <p class="muted">
        Ce que les téléphones téléchargent pour consulter le catalogue hors ligne. Publier un paquet fige les espèces
        validées qui correspondent à sa portée ; les téléphones recevront cette version à leur prochaine
        synchronisation.
      </p>
      @if (packages(); as list) {
        @if (list.length) {
          <div class="console-table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Nom</th><th>Portée</th><th>État</th><th class="numeric">Espèces</th>
                  <th class="numeric">Version</th><th>Publié le</th><th>Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (row of list; track row.id) {
                  <tr>
                    <td>{{ row.name }}<br><span class="code muted">{{ row.slug }}</span></td>
                    <td class="muted">{{ scopeLabel(row) }}</td>
                    <td [class.attention]="row.status === 'draft'">{{ status(row.status) }}</td>
                    <td class="numeric">{{ row.itemCount }}</td>
                    <td class="numeric">{{ row.version }}</td>
                    <td class="muted">{{ date(row.publishedAt) }}</td>
                    <td>
                      <button type="button" class="console-button" [disabled]="busy()" (click)="promptPublish(row)">
                        {{ row.status === 'published' ? 'Republier' : 'Publier' }}
                      </button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="console-empty"><p>Aucun paquet n'existe encore.</p></div>
        }
      }

      <h3>Créer un paquet</h3>
      <div class="console-filters">
        <span class="field-pair">
          <label for="package-name">Nom</label>
          <input id="package-name" class="console-field" type="text" maxlength="240" [(ngModel)]="name" [disabled]="busy()"
                 placeholder="Catalogue Centre">
        </span>
        <span class="field-pair">
          <label for="package-slug">Identifiant</label>
          <input id="package-slug" class="console-field" type="text" maxlength="120" [(ngModel)]="slug" [disabled]="busy()"
                 placeholder="catalogue-centre">
        </span>
        <span class="field-pair">
          <label for="package-scope">Portée</label>
          <select id="package-scope" class="console-field" [(ngModel)]="scope" [disabled]="busy()">
            @for (option of scopes; track option.value) { <option [value]="option.value">{{ option.label }}</option> }
          </select>
        </span>
        @if (scopeField()) {
          <input class="console-field" type="text" maxlength="120" [(ngModel)]="filter" [disabled]="busy()"
                 [placeholder]="scopeHint()" [attr.aria-label]="scopeHint()">
        }
        <button type="button" class="console-button primary" [disabled]="busy()" (click)="createPackage()">Créer</button>
      </div>
      <p class="muted">
        L'identifiant sert d'adresse au paquet : lettres minuscules, chiffres et tirets. Un paquet naît en brouillon et
        ne part sur aucun téléphone tant qu'il n'est pas publié.
      </p>

      <h2>Quotas d'analyses</h2>
      <p class="muted">
        Nombre d'analyses qu'un même utilisateur peut lancer. Ces limites protègent le serveur de calcul ; elles ne
        concernent aucun fournisseur extérieur.
      </p>
      <div class="console-filters">
        <span class="field-pair">
          <label for="quota-active">Analyses simultanées</label>
          <input id="quota-active" class="console-field" type="number" min="1" max="20" [(ngModel)]="maxActive" [disabled]="busy()">
        </span>
        <span class="field-pair">
          <label for="quota-daily">Analyses par 24 heures</label>
          <input id="quota-daily" class="console-field" type="number" min="1" max="200" [(ngModel)]="maxDaily" [disabled]="busy()">
        </span>
        <button type="button" class="console-button primary" [disabled]="busy()" (click)="saveQuotas()">Enregistrer</button>
        @if (saved()) { <span class="muted">Enregistré.</span> }
      </div>

      <h2>Quotas d'aide documentaire</h2>
      <p class="muted">
        Nombre de demandes d'aide documentaire qu'un même utilisateur peut adresser au fournisseur d'IA. Extractions
        d'articles et synthèses par plante sont comptées ensemble : ces limites bornent la dépense chez le
        fournisseur, et non un type d'appel. Elles ne sont pas les quotas d'analyses ci-dessus, qui protègent le
        serveur de calcul.
      </p>
      <div class="console-filters">
        <span class="field-pair">
          <label for="ai-quota-active">Demandes d'IA simultanées</label>
          <input id="ai-quota-active" class="console-field" type="number" min="1" max="20" [(ngModel)]="aiMaxActive" [disabled]="busy()">
        </span>
        <span class="field-pair">
          <label for="ai-quota-daily">Demandes d'IA par 24 heures</label>
          <input id="ai-quota-daily" class="console-field" type="number" min="1" max="500" [(ngModel)]="aiMaxDaily" [disabled]="busy()">
        </span>
        <button type="button" class="console-button primary" [disabled]="busy()" (click)="saveAiQuotas()">Enregistrer</button>
        @if (aiSaved()) { <span class="muted">Enregistré.</span> }
      </div>
    </section>

    <app-console-confirm />
  `,
})
export class TranquilComputeComponent {
  private readonly api = inject(TranquilApiService);
  private readonly dialog = viewChild.required(ConsoleConfirmComponent);
  readonly analyses = signal<ComputeAnalysis[] | null>(null);
  readonly submissions = signal<ComputeSubmission[] | null>(null);
  readonly packages = signal<CatalogPackageSummary[] | null>(null);
  readonly error = signal('');
  readonly busy = signal(false);
  readonly saved = signal(false);
  readonly aiSaved = signal(false);
  maxActive = 1;
  maxDaily = 10;
  aiMaxActive = 1;
  aiMaxDaily = 20;
  name = '';
  slug = '';
  scope: 'region' | 'family' | 'custom' = 'region';
  filter = '';

  readonly scopes = SCOPES;
  readonly status = statusLabel;
  readonly dateTime = formatDateTime;
  readonly date = formatDate;

  scopeField(): 'region' | 'family' | null { return SCOPES.find((option) => option.value === this.scope)?.field ?? null; }
  scopeHint(): string { return SCOPES.find((option) => option.value === this.scope)?.hint ?? ''; }

  /** « Par famille : Fabaceae », ou la portée seule quand elle ne porte aucun filtre. */
  scopeLabel(row: CatalogPackageSummary): string {
    const scope = SCOPES.find((option) => option.value === row.scopeType);
    const value = scope?.field ? row.filters[scope.field] : null;
    return value ? `${scope?.label} : ${value}` : scope?.label ?? row.scopeType;
  }

  async createPackage(): Promise<void> {
    const slug = this.slug.trim().toLowerCase();
    const name = this.name.trim();
    const field = this.scopeField();
    const filter = this.filter.trim();
    if (name.length < 3 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) {
      this.error.set('Donnez un nom d\'au moins trois caractères et un identifiant en minuscules, chiffres et tirets.');
      return;
    }
    if (field && !filter) { this.error.set('Cette portée demande une valeur de filtre.'); return; }
    this.busy.set(true); this.error.set('');
    try {
      await this.api.createCatalogPackage({
        slug, name, scopeType: this.scope, filters: field ? { [field]: filter } : {},
      });
      this.name = ''; this.slug = ''; this.filter = '';
      this.packages.set(await this.api.catalogPackages());
    } catch {
      this.error.set('Création impossible : cet identifiant est peut-être déjà pris.');
    } finally {
      this.busy.set(false);
    }
  }

  async promptPublish(row: CatalogPackageSummary): Promise<void> {
    const confirmed = await this.dialog().ask(
      row.status === 'published' ? 'Republier ce paquet ?' : 'Publier ce paquet ?',
      `« ${row.name} » sera recalculé sur les espèces validées du moment, puis téléchargé par les téléphones à leur prochaine synchronisation.`,
    );
    if (!confirmed) return;
    this.busy.set(true); this.error.set('');
    try {
      await this.api.publishCatalogPackage(row.id);
      this.packages.set(await this.api.catalogPackages());
    } catch {
      this.error.set('Publication impossible : vérifiez la connexion au serveur.');
    } finally {
      this.busy.set(false);
    }
  }

  constructor() { void this.load(); }

  async saveQuotas(): Promise<void> {
    this.busy.set(true); this.error.set(''); this.saved.set(false); this.aiSaved.set(false);
    try {
      const saved = await this.api.updateQuotas({ maxActivePerUser: this.maxActive, maxDailyPerUser: this.maxDaily });
      this.maxActive = saved.maxActivePerUser; this.maxDaily = saved.maxDailyPerUser;
      this.saved.set(true);
    } catch {
      this.error.set('Enregistrement impossible : vérifiez les valeurs et la connexion au serveur.');
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * Les bornes de l'aide documentaire s'enregistrent seules : les deux blocs se ressemblent, mais écrivent sur des
   * réglages distincts, et un administrateur qui change l'un ne doit pas réécrire l'autre.
   */
  async saveAiQuotas(): Promise<void> {
    this.busy.set(true); this.error.set(''); this.saved.set(false); this.aiSaved.set(false);
    try {
      const saved = await this.api.updateAiQuotas({ maxActivePerUser: this.aiMaxActive, maxDailyPerUser: this.aiMaxDaily });
      this.aiMaxActive = saved.maxActivePerUser; this.aiMaxDaily = saved.maxDailyPerUser;
      this.aiSaved.set(true);
    } catch {
      this.error.set('Enregistrement impossible : vérifiez les valeurs et la connexion au serveur.');
    } finally {
      this.busy.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const [compute, quotas, aiQuotas, packages] = await Promise.all([
        this.api.compute(), this.api.quotas(), this.api.aiQuotas(), this.api.catalogPackages(),
      ]);
      this.analyses.set(compute.analyses);
      this.submissions.set(compute.submissions);
      this.packages.set(packages);
      this.maxActive = quotas.maxActivePerUser;
      this.maxDaily = quotas.maxDailyPerUser;
      this.aiMaxActive = aiQuotas.maxActivePerUser;
      this.aiMaxDaily = aiQuotas.maxDailyPerUser;
    } catch {
      this.error.set('Données indisponibles : vérifiez la connexion au serveur.');
    }
  }
}
