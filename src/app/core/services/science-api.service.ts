import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout, TimeoutError } from 'rxjs';
import type {
  Accreditation,
  AiReadiness,
  BotanicalSpecies,
  BotanicalSpeciesDetail,
  IdentificationProposal,
  ScientificImportItem,
  ScientificImportItemPage,
  ScientificImportJob,
  ScientificImportReviewFilter,
  ScientificConnectorStatus,
  CatalogPackage,
  Page,
  ScientificEnrichmentDashboard,
  ScientificEnrichmentJob,
  ScientificEnrichmentPreview,
  ScientificEnrichmentResult,
  ScientificEnrichmentResultStatus,
} from '../models/science.model';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';
import { ETHNOBOTANY_REPOSITORY } from '../data/ethnobotany.repository';
import { readCachedPhytochemistry } from '../data/phytochemistry-cache';
import { InsilicoService } from './insilico.service';

/**
 * La fiche d'espèce est l'écran le plus lourd de l'application : description, images, assertions,
 * bibliographie et sources externes en une seule réponse. Dix secondes suffisaient à l'abandonner
 * sur un poste chargé ou un réseau mobile, alors que le serveur répondait correctement derrière.
 */
export const SPECIES_DETAIL_TIMEOUT_MS = 20000;

/**
 * Pourquoi la fiche n'a pas pu être lue. Sans cette distinction, un simple dépassement de délai
 * s'affichait « Reconnectez-vous ou ouvrez une fiche déjà mise en cache » : l'écran accusait la
 * connexion, qui n'était pas en cause, et ne proposait aucun moyen de réessayer.
 */
export type SpeciesDetailFailure = 'slow' | 'offline' | 'not-found' | 'forbidden' | 'unknown';

export class SpeciesDetailError extends Error {
  constructor(readonly reason: SpeciesDetailFailure) {
    super(`species_detail_${reason}`);
    this.name = 'SpeciesDetailError';
  }
}

/** Un dépassement de délai n'est pas une absence de réseau, et un 404 n'est pas une panne. */
export function classifySpeciesDetailFailure(failure: unknown): SpeciesDetailFailure {
  if (failure instanceof TimeoutError) return 'slow';
  if (failure instanceof HttpErrorResponse) {
    if (failure.status === 0) return 'offline';
    if (failure.status === 404) return 'not-found';
    if (failure.status === 401 || failure.status === 403) return 'forbidden';
  }
  return 'unknown';
}

@Injectable({ providedIn: 'root' })
export class ScienceApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  private readonly catalog = inject(ETHNOBOTANY_REPOSITORY);
  private readonly insilico = inject(InsilicoService);
  species(search = '') {
    return this.speciesFiltered({ search });
  }
  async speciesFiltered(
    filters: Record<string, string | boolean>,
  ): Promise<BotanicalSpecies[]> {
    return (await this.speciesPage(filters)).items;
  }
  async speciesPage(
    filters: Record<string, string | boolean | number>,
  ): Promise<Page<BotanicalSpecies>> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters))
      if (value !== '' && value !== false)
        params = params.set(key, String(value));
    try {
      const rows = await firstValueFrom(
        this.http
          .get<Page<BotanicalSpecies & Record<string, unknown>>>(
            `${this.config.apiUrl()}/v1/species`,
            { headers: this.auth.authorizationHeaders, params },
          )
          .pipe(timeout(10000)),
      );
      const normalized = rows.items.map(normalizeSpecies);
      return { ...rows, items: normalized };
    } catch {
      const items = await this.catalog.listCachedCatalogSpecies(String(filters['search'] ?? ''));
      return { items, page: 1, pageSize: items.length, total: items.length, pages: items.length ? 1 : 0 };
    }
  }
  async speciesDetail(id: string): Promise<BotanicalSpeciesDetail> {
    try {
      const row = await firstValueFrom(
        this.http
          .get<BotanicalSpeciesDetail & Record<string, unknown>>(
            `${this.config.apiUrl()}/v1/species/${id}`,
            { headers: this.auth.authorizationHeaders },
          )
          .pipe(timeout(SPECIES_DETAIL_TIMEOUT_MS)),
      );
      const normalized = {
        ...row,
        ...normalizeSpecies(row),
        images: row.images ?? [],
        assertions: row.assertions ?? [],
        bibliography: row.bibliography ?? [],
        externalSources: row.externalSources ?? [],
        observations: row.observations ?? [],
      } as BotanicalSpeciesDetail;
      if (normalized.validationStatus === 'validated')
        await cacheDetail(normalized);
      return normalized;
    } catch (failure) {
      const [cached, phytochemistry] = await Promise.all([readDetail(id), readCachedPhytochemistry(id).catch(() => null)]);
      const offline = phytochemistry ? { attribution: phytochemistry.attribution, metabolites: phytochemistry.metabolites } : undefined;
      if (cached) return { ...cached, externalSources: cached.externalSources ?? [], phytochemistry: cached.phytochemistry ?? offline };
      // Fiche jamais ouverte en ligne : résumé reconstitué depuis le paquet catalogue téléchargé (ADR-0026).
      const species = (await this.catalog.listCachedCatalogSpecies('')).find((item) => item.id === id);
      // Aucun repli possible : l'écran doit savoir pourquoi, pour le dire juste et proposer un nouvel essai.
      if (!species) throw new SpeciesDetailError(classifySpeciesDetailFailure(failure));
      return { ...species, vernacularNames: [], images: [], assertions: [], bibliography: [], externalSources: [], observations: [],
        phytochemistry: offline, offlineSummary: true };
    }
  }
  startScientificImport(names: string[], source = 'federated') {
    return firstValueFrom(
      this.http
        .post(
          `${this.config.apiUrl()}/v1/scientific-imports`,
          { names, source, mergeStrategy: 'review', confirmLicenses: true },
          { headers: this.auth.authorizationHeaders },
        )
        .pipe(timeout(90000)),
    );
  }
  previewScientificImport(names: string[], source = 'federated') {
    return firstValueFrom(this.http.post<Record<string, unknown>>(`${this.config.apiUrl()}/v1/scientific-imports/preview`,
      { names, source, mergeStrategy: 'review', confirmLicenses: true }, { headers: this.auth.authorizationHeaders }).pipe(timeout(10000)));
  }
  scientificImports() {
    return firstValueFrom(this.http.get<ScientificImportJob[]>(`${this.config.apiUrl()}/v1/scientific-imports`, { headers: this.auth.authorizationHeaders }).pipe(timeout(10000)));
  }
  scientificConnectors() {
    return firstValueFrom(this.http.get<ScientificConnectorStatus[]>(`${this.config.apiUrl()}/v1/scientific-imports/connectors`, { headers: this.auth.authorizationHeaders }).pipe(timeout(10000)));
  }
  /** Validation, remise en brouillon ou retrait d'une fiche d'espèce (ADR-0029), réviseurs et administrateur. */
  setSpeciesValidation(id: string, status: BotanicalSpecies['validationStatus'], note: string) {
    return firstValueFrom(this.http.patch<{ id: string; validationStatus: BotanicalSpecies['validationStatus']; version: number }>(
      `${this.config.apiUrl()}/v1/species/${id}/validation`, { status, note }, { headers: this.auth.authorizationHeaders }).pipe(timeout(10000)));
  }
  pauseScientificImport(id: string) { return firstValueFrom(this.http.patch(`${this.config.apiUrl()}/v1/scientific-imports/${id}/pause`, {}, { headers: this.auth.authorizationHeaders })); }
  resumeScientificImport(id: string) { return firstValueFrom(this.http.patch(`${this.config.apiUrl()}/v1/scientific-imports/${id}/resume`, {}, { headers: this.auth.authorizationHeaders })); }
  catalogPackages() { return firstValueFrom(this.http.get<CatalogPackage[]>(`${this.config.apiUrl()}/v1/catalog-packages`, { headers: this.auth.authorizationHeaders }).pipe(timeout(10000))); }
  catalogPackageSpecies(id: string, page = 1) { return firstValueFrom(this.http.get<Page<BotanicalSpecies>>(`${this.config.apiUrl()}/v1/catalog-packages/${id}/species`, { headers: this.auth.authorizationHeaders, params: { page } }).pipe(timeout(10000))); }
  async downloadCatalogPackage(item: CatalogPackage) {
    const species: BotanicalSpecies[] = [];
    let page = 1, pages = 1;
    do {
      const result = await this.catalogPackageSpecies(item.id, page);
      species.push(...result.items.map((row) => normalizeSpecies(row as BotanicalSpecies & Record<string, unknown>)));
      pages = result.pages; page++;
    } while (page <= pages);
    await this.catalog.replaceCatalogPackage(item.id, item.version, species);
    // Molécules acceptées des espèces du paquet, dessinées ensuite hors ligne par RDKit.js (J7).
    await this.insilico.downloadPackage(item.id);
    return species.length;
  }
  importItems(filters: {
    importId?: string;
    status?: ScientificImportReviewFilter;
    page?: number;
    pageSize?: number;
  } = {}) {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters))
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    return firstValueFrom(
      this.http
        .get<ScientificImportItemPage>(
          `${this.config.apiUrl()}/v1/scientific-imports/items`,
          { headers: this.auth.authorizationHeaders, params },
        )
        .pipe(timeout(10000)),
    );
  }
  reviewImportItem(
    id: string,
    decision: 'accepted' | 'rejected',
    note: string,
  ) {
    return firstValueFrom(
      this.http
        .patch(
          `${this.config.apiUrl()}/v1/scientific-imports/items/${id}`,
          { decision, note },
          { headers: this.auth.authorizationHeaders },
        )
        .pipe(timeout(10000)),
    );
  }
  batchAcceptImportItems(importId: string, note: string) {
    return firstValueFrom(
      this.http
        .patch<{ accepted: number; remaining: number }>(
          `${this.config.apiUrl()}/v1/scientific-imports/items/batch-accept`,
          { importId, note },
          { headers: this.auth.authorizationHeaders },
        )
        .pipe(timeout(90000)),
    );
  }
  scientificEnrichmentDashboard() {
    return firstValueFrom(this.http.get<ScientificEnrichmentDashboard>(`${this.config.apiUrl()}/v1/scientific-enrichments/dashboard`, { headers: this.auth.authorizationHeaders }).pipe(timeout(10000)));
  }
  scientificEnrichmentJobs() {
    return firstValueFrom(this.http.get<ScientificEnrichmentJob[]>(`${this.config.apiUrl()}/v1/scientific-enrichments`, { headers: this.auth.authorizationHeaders }).pipe(timeout(10000)));
  }
  scientificEnrichmentResults(filters: { jobId?: string; status?: ScientificEnrichmentResultStatus|'all'; page?: number; pageSize?: number } = {}) {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '') params = params.set(key, String(value));
    return firstValueFrom(this.http.get<Page<ScientificEnrichmentResult>>(`${this.config.apiUrl()}/v1/scientific-enrichments/results`, { headers: this.auth.authorizationHeaders, params }).pipe(timeout(10000)));
  }
  previewScientificEnrichment(speciesIds: string[], providers?: string[]) {
    return firstValueFrom(this.http.post<ScientificEnrichmentPreview>(`${this.config.apiUrl()}/v1/scientific-enrichments/preview`, { speciesIds, providers }, { headers: this.auth.authorizationHeaders }).pipe(timeout(10000)));
  }
  startScientificEnrichment(speciesIds: string[], providers: string[], idempotencyKey: string) {
    return firstValueFrom(this.http.post<ScientificEnrichmentJob>(`${this.config.apiUrl()}/v1/scientific-enrichments`, { speciesIds, providers, idempotencyKey }, { headers: this.auth.authorizationHeaders }).pipe(timeout(10000)));
  }
  pauseScientificEnrichment(id: string) { return firstValueFrom(this.http.patch(`${this.config.apiUrl()}/v1/scientific-enrichments/${id}/pause`, {}, { headers: this.auth.authorizationHeaders })); }
  resumeScientificEnrichment(id: string) { return firstValueFrom(this.http.patch(`${this.config.apiUrl()}/v1/scientific-enrichments/${id}/resume`, {}, { headers: this.auth.authorizationHeaders })); }
  retryScientificEnrichmentErrors(id: string) { return firstValueFrom(this.http.patch(`${this.config.apiUrl()}/v1/scientific-enrichments/${id}/retry-errors`, {}, { headers: this.auth.authorizationHeaders })); }
  reviewScientificEnrichment(id: string, decision: 'accepted'|'rejected', note: string) {
    return firstValueFrom(this.http.patch(`${this.config.apiUrl()}/v1/scientific-enrichments/results/${id}/review`, { decision, note }, { headers: this.auth.authorizationHeaders }).pipe(timeout(10000)));
  }
  accreditations() {
    return firstValueFrom(
      this.http
        .get<Accreditation[]>(`${this.config.apiUrl()}/v1/accreditations`, {
          headers: this.auth.authorizationHeaders,
        })
        .pipe(timeout(8000)),
    );
  }
  createAccreditation(input: {
    issuingBody: string;
    type: string;
    referenceNumber: string;
    validUntil?: string;
  }) {
    return firstValueFrom(
      this.http
        .post<Accreditation>(
          `${this.config.apiUrl()}/v1/accreditations`,
          input,
          { headers: this.auth.authorizationHeaders },
        )
        .pipe(timeout(8000)),
    );
  }
  uploadAccreditation(id: string, file: File) {
    return firstValueFrom(
      this.http
        .put<void>(
          `${this.config.apiUrl()}/v1/accreditations/${id}/document`,
          file,
          {
            headers: this.auth.authorizationHeaders.set(
              'Content-Type',
              file.type,
            ),
          },
        )
        .pipe(timeout(15000)),
    );
  }
  accreditationQueue() {
    return firstValueFrom(
      this.http
        .get<Accreditation[]>(
          `${this.config.apiUrl()}/v1/accreditations/queue`,
          { headers: this.auth.authorizationHeaders },
        )
        .pipe(timeout(8000)),
    );
  }
  reviewAccreditation(
    id: string,
    status: 'verified' | 'rejected',
    reviewNote: string,
  ) {
    return firstValueFrom(
      this.http
        .patch<Accreditation>(
          `${this.config.apiUrl()}/v1/accreditations/${id}/review`,
          { status, reviewNote },
          { headers: this.auth.authorizationHeaders },
        )
        .pipe(timeout(8000)),
    );
  }
  proposal(
    observationId: string,
    input: { speciesId?: string; proposedName: string; notes: string },
  ) {
    return firstValueFrom(
      this.http
        .post<IdentificationProposal>(
          `${this.config.apiUrl()}/v1/identifications/observations/${observationId}/proposals`,
          input,
          { headers: this.auth.authorizationHeaders },
        )
        .pipe(timeout(8000)),
    );
  }
  queue() {
    return firstValueFrom(
      this.http
        .get<IdentificationProposal[]>(
          `${this.config.apiUrl()}/v1/identifications/queue`,
          { headers: this.auth.authorizationHeaders },
        )
        .pipe(timeout(8000)),
    );
  }
  decide(
    id: string,
    input: {
      status: 'confirmed' | 'corrected' | 'rejected';
      speciesId?: string;
      reason: string;
    },
  ) {
    return firstValueFrom(
      this.http
        .patch<IdentificationProposal>(
          `${this.config.apiUrl()}/v1/identifications/${id}/decision`,
          input,
          { headers: this.auth.authorizationHeaders },
        )
        .pipe(timeout(8000)),
    );
  }
  readiness() {
    return firstValueFrom(
      this.http
        .get<AiReadiness>(`${this.config.apiUrl()}/v1/ai/readiness`, {
          headers: this.auth.authorizationHeaders,
        })
        .pipe(timeout(8000)),
    );
  }
}
const DB = 'ethnovigil-reference';
const STORE = 'species';
async function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE, { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function normalizeSpecies(
  row: BotanicalSpecies & Record<string, unknown>,
): BotanicalSpecies {
  return {
    ...row,
    scientificName: String(row.scientificName ?? row['scientific_name'] ?? ''),
    taxonomicAuthor: String(
      row.taxonomicAuthor ?? row['taxonomic_author'] ?? '',
    ),
    taxonRank: String(row.taxonRank ?? row['taxon_rank'] ?? 'species'),
    taxonomicStatus: String(
      row.taxonomicStatus ?? row['taxonomic_status'] ?? 'unchecked',
    ),
    externalIdentifiers: (row.externalIdentifiers ??
      row['external_identifiers'] ??
      {}) as Record<string, string>,
    lastVerifiedAt: (row.lastVerifiedAt ?? row['last_verified_at'] ?? null) as
      string | null,
    validationStatus: (row.validationStatus ??
      row['validation_status'] ??
      'draft') as BotanicalSpecies['validationStatus'],
    version: Number(row.version ?? 1),
  };
}
async function cacheSpecies(rows: BotanicalSpecies[]) {
  const database = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = database.transaction(STORE, 'readwrite');
    for (const row of rows) tx.objectStore(STORE).put(row);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  database.close();
}
async function readSpeciesCache(search: string) {
  const database = await db();
  const rows = await new Promise<BotanicalSpecies[]>((resolve, reject) => {
    const req = database.transaction(STORE).objectStore(STORE).getAll();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  database.close();
  const q = search.trim().toLowerCase();
  return rows
    .filter(
      (x) =>
        x.validationStatus === 'validated' &&
        (!q ||
          `${x.scientificName} ${x.genus} ${x.family} ${x.primaryLocalName?.name ?? ''}`
            .toLowerCase()
            .includes(q)),
    )
    .sort((a, b) => a.scientificName.localeCompare(b.scientificName));
}
async function cacheDetail(row: BotanicalSpeciesDetail) {
  const database = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = database.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(row);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  database.close();
}
async function readDetail(id: string) {
  const database = await db();
  const row = await new Promise<BotanicalSpeciesDetail | null>(
    (resolve, reject) => {
      const req = database.transaction(STORE).objectStore(STORE).get(id);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    },
  );
  database.close();
  return row;
}
