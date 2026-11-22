import type { PhytochemistryMetabolite } from '../models/insilico.model';

/**
 * Cache local des relations plante–métabolite acceptées, téléchargées avec un paquet catalogue (ADR-0026).
 * Données scientifiques publiques (LOTUS, PubChem), sans donnée d'enquête : une base IndexedDB séparée suffit, sans
 * migration des bases existantes.
 */
export interface CachedPhytochemistry {
  speciesId: string; attribution: string; metabolites: PhytochemistryMetabolite[]; packageIds: string[]; savedAt: string;
}

const DB = 'ethnovigil-phytochemistry';
const STORE = 'species';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE, { keyPath: 'speciesId' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Remplace le contenu d'un paquet : les espèces qui n'y figurent plus sont retirées, sauf si un autre paquet les garde. */
export async function replacePackagePhytochemistry(packageId: string, attribution: string, items: Array<{ speciesId: string; metabolites: PhytochemistryMetabolite[] }>): Promise<void> {
  const database = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(STORE, 'readwrite');
      const store = transaction.objectStore(STORE);
      const incoming = new Map(items.map((item) => [item.speciesId, item]));
      const cursorRequest = store.openCursor();
      cursorRequest.onsuccess = () => {
        const cursor = cursorRequest.result;
        if (cursor) {
          const row = cursor.value as CachedPhytochemistry;
          if (row.packageIds.includes(packageId) && !incoming.has(row.speciesId)) {
            const packageIds = row.packageIds.filter((id) => id !== packageId);
            if (packageIds.length) cursor.update({ ...row, packageIds }); else cursor.delete();
          }
          cursor.continue();
          return;
        }
        const now = new Date().toISOString();
        for (const item of items) {
          const read = store.get(item.speciesId);
          read.onsuccess = () => {
            const previous = read.result as CachedPhytochemistry | undefined;
            store.put({ speciesId: item.speciesId, attribution, metabolites: item.metabolites, savedAt: now,
              packageIds: [...new Set([...(previous?.packageIds ?? []), packageId])] } satisfies CachedPhytochemistry);
          };
        }
      };
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } finally { database.close(); }
}

export async function readCachedPhytochemistry(speciesId: string): Promise<CachedPhytochemistry | null> {
  const database = await open();
  try {
    return await new Promise((resolve, reject) => {
      const request = database.transaction(STORE).objectStore(STORE).get(speciesId);
      request.onsuccess = () => resolve((request.result as CachedPhytochemistry | undefined) ?? null);
      request.onerror = () => reject(request.error);
    });
  } finally { database.close(); }
}
