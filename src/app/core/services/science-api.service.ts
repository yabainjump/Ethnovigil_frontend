import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import type {
  Accreditation,
  AiReadiness,
  BotanicalSpecies,
  BotanicalSpeciesDetail,
  IdentificationProposal,
  ScientificImportItem,
} from '../models/science.model';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';
@Injectable({ providedIn: 'root' })
export class ScienceApiService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  private readonly auth = inject(AuthSessionService);
  species(search = '') {
    return this.speciesFiltered({ search });
  }
  async speciesFiltered(
    filters: Record<string, string | boolean>,
  ): Promise<BotanicalSpecies[]> {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters))
      if (value !== '' && value !== false)
        params = params.set(key, String(value));
    try {
      const rows = await firstValueFrom(
        this.http
          .get<Array<BotanicalSpecies & Record<string, unknown>>>(
            `${this.config.apiUrl()}/v1/species`,
            { headers: this.auth.authorizationHeaders, params },
          )
          .pipe(timeout(10000)),
      );
      const normalized = rows.map(normalizeSpecies);
      await cacheSpecies(
        normalized.filter((item) => item.validationStatus === 'validated'),
      );
      return normalized;
    } catch {
      return readSpeciesCache(String(filters['search'] ?? ''));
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
          .pipe(timeout(10000)),
      );
      const normalized = {
        ...row,
        ...normalizeSpecies(row),
      } as BotanicalSpeciesDetail;
      if (normalized.validationStatus === 'validated')
        await cacheDetail(normalized);
      return normalized;
    } catch {
      const cached = await readDetail(id);
      if (!cached) throw new Error('detail_unavailable');
      return cached;
    }
  }
  startScientificImport(names: string[]) {
    return firstValueFrom(
      this.http
        .post(
          `${this.config.apiUrl()}/v1/scientific-imports`,
          { names },
          { headers: this.auth.authorizationHeaders },
        )
        .pipe(timeout(90000)),
    );
  }
  importItems() {
    return firstValueFrom(
      this.http
        .get<ScientificImportItem[]>(
          `${this.config.apiUrl()}/v1/scientific-imports/items`,
          { headers: this.auth.authorizationHeaders },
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
