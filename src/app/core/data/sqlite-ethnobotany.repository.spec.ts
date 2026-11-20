import type { SQLiteConnection, SQLiteDBConnection } from '@capacitor-community/sqlite';
import { normalizeAdverseEvent, normalizeSource, normalizeUse, observationFieldDefaults, type BotanicalObservation } from '../models/observation.model';
import { openSqliteConnection, SqliteEthnobotanyRepository } from './sqlite-ethnobotany.repository';

describe('openSqliteConnection', () => {
  function fakeSqlite(state: { consistent: boolean; exists: boolean; open: boolean }) {
    const calls: string[] = [];
    const database = {
      isDBOpen: async () => ({ result: state.open }),
      open: async () => { calls.push('open'); },
    } as unknown as SQLiteDBConnection;
    const sqlite = {
      checkConnectionsConsistency: async () => { calls.push('consistency'); return { result: state.consistent }; },
      isConnection: async () => ({ result: state.exists }),
      retrieveConnection: async () => { calls.push('retrieve'); return database; },
      createConnection: async () => { calls.push('create'); return database; },
    } as unknown as SQLiteConnection;
    return { sqlite, calls };
  }

  it('recreates the connection after a WebView reload left an orphan native connection', async () => {
    // Après rechargement : rien côté JS, la vérification ferme la connexion native et renvoie false.
    const { sqlite, calls } = fakeSqlite({ consistent: false, exists: false, open: false });
    await openSqliteConnection(sqlite);
    expect(calls).toEqual(['consistency', 'create', 'open']);
  });

  it('reuses a consistent open connection instead of creating a duplicate', async () => {
    const { sqlite, calls } = fakeSqlite({ consistent: true, exists: true, open: true });
    await openSqliteConnection(sqlite);
    expect(calls).toEqual(['consistency', 'retrieve']);
  });
});

describe('SqliteEthnobotanyRepository transactions', () => {
  it('does not start nested transactions for observation writes', async () => {
    const transactionFlags: Array<boolean | undefined> = [];
    const events: string[] = [];
    const database = {
      beginTransaction: async () => { events.push('begin'); },
      commitTransaction: async () => { events.push('commit'); },
      rollbackTransaction: async () => { events.push('rollback'); },
      query: async () => ({ values: [] }),
      run: async (_statement: string, _values?: unknown[], transaction?: boolean) => {
        transactionFlags.push(transaction);
        return { changes: { changes: 1 } };
      },
    } as unknown as SQLiteDBConnection;
    const repository = Object.create(SqliteEthnobotanyRepository.prototype) as SqliteEthnobotanyRepository;
    (repository as unknown as { databasePromise: Promise<SQLiteDBConnection> }).databasePromise = Promise.resolve(database);

    await repository.createObservation(makeObservation());

    expect(events).toEqual(['begin', 'commit']);
    expect(transactionFlags.length).toBe(5);
    expect(transactionFlags.every((flag) => flag === false)).toBe(true);
  });

  it('updates an observation without replacing its photo-referenced parent row', async () => {
    const statements: string[] = [];
    const database = {
      beginTransaction: async () => undefined,
      commitTransaction: async () => undefined,
      rollbackTransaction: async () => undefined,
      query: async () => ({ values: [] }),
      run: async (statement: string) => {
        statements.push(statement);
        return { changes: { changes: 1 } };
      },
    } as unknown as SQLiteDBConnection;
    const repository = Object.create(SqliteEthnobotanyRepository.prototype) as SqliteEthnobotanyRepository;
    (repository as unknown as { databasePromise: Promise<SQLiteDBConnection> }).databasePromise = Promise.resolve(database);

    await repository.updateObservation(makeObservation());

    expect(statements.some((statement) => statement.includes('INSERT OR REPLACE'))).toBe(false);
    expect(statements.some((statement) => statement.includes('UPDATE observations SET'))).toBe(true);
    expect(statements.some((statement) => statement.includes('botanical_photos'))).toBe(false);
  });

  it('persists reported adverse manifestations with explicit columns and replaces them on update', async () => {
    const statements: Array<{ sql: string; values: unknown[] }> = [];
    const database = {
      beginTransaction: async () => undefined, commitTransaction: async () => undefined, rollbackTransaction: async () => undefined,
      query: async () => ({ values: [] }),
      run: async (sql: string, values: unknown[] = []) => { statements.push({ sql, values }); return { changes: { changes: 1 } }; },
    } as unknown as SQLiteDBConnection;
    const repository = Object.create(SqliteEthnobotanyRepository.prototype) as SqliteEthnobotanyRepository;
    (repository as unknown as { databasePromise: Promise<SQLiteDBConnection> }).databasePromise = Promise.resolve(database);
    const observation = makeObservation();
    observation.adverseEvents = [normalizeAdverseEvent({ id: 'event-id', observationId: 'observation-id', relatedUseId: 'use-id', reportedTerm: '« mal au ventre »', bodySystem: 'digestive',
      onsetPeriod: '', onsetDelay: '2 h', duration: '', perceivedIntensity: '', evolution: 'resolved', plantContinuation: 'stopped', rechallenge: 'unknown', severity: 'mild',
      consequences: ['plant-stopped'], consequenceNotes: '', concomitantStatus: 'none', concomitantProducts: [], otherFactors: '', notes: '',
      bodySystems: ['digestive', 'hepatic'], onsetCategory: 'early', patientAgeValue: 3, patientAgeUnit: 'months', pregnancy: 'no' })];

    await repository.updateObservation(observation);

    const eventInsert = statements.find((item) => item.sql.includes('INSERT INTO adverse_events'));
    expect(eventInsert?.values).toEqual(expect.arrayContaining(['event-id', 'observation-id', 'use-id', '« mal au ventre »', 'mild', '["plant-stopped"]', 0]));
    expect(statements.findIndex((item) => item.sql.startsWith('DELETE FROM adverse_events'))).toBeLessThan(statements.indexOf(eventInsert!));
    const useInsert = statements.find((item) => item.sql.includes('INSERT INTO ethnobotanical_uses ('));
    expect(useInsert?.values).toEqual(expect.arrayContaining(['["leaf"]', '["decoction"]', '["oral"]', 'not-asked']));
    expect(statements.find((item) => item.sql.includes('UPDATE observations SET'))?.values).toContain('["wild"]');
    // J5.3 : champs de la fiche terrain dans la colonne JSON fiche_details (schéma v6).
    expect(eventInsert?.sql).toContain('fiche_details');
    const eventDetails = JSON.parse(String(eventInsert?.values.at(-1))) as Record<string, unknown>;
    expect(eventDetails).toMatchObject({ bodySystems: ['digestive', 'hepatic'], onsetCategory: 'early', patientAgeGroup: 'infant', pregnancy: 'no' });
    expect(eventInsert?.values).toContain('digestive');
    const sourceInsert = statements.find((item) => item.sql.includes('INSERT INTO information_sources ('));
    expect(JSON.parse(String(sourceInsert?.values.at(-1)))).toMatchObject({ informantProfile: 'traditional-healer', informantAgeGroup: '40-44' });
    const observationUpdate = statements.find((item) => item.sql.includes('UPDATE observations SET'));
    expect(JSON.parse(String(observationUpdate?.values.at(-2)))).toMatchObject({ formNumber: 'F-012', harvestPlaces: ['forest'] });
  });

  it('writes the observation and its outbox operation in the same transaction', async () => {
    const events: string[] = []; const statements: string[] = [];
    const database = {
      beginTransaction: async () => { events.push('begin'); }, commitTransaction: async () => { events.push('commit'); }, rollbackTransaction: async () => { events.push('rollback'); },
      query: async (statement: string) => statement.includes('sync_state') ? { values: [{ value: 'user-1' }] } : { values: [] },
      run: async (statement: string, _values?: unknown[], transaction?: boolean) => { statements.push(statement); expect(transaction).toBe(false); return { changes: { changes: 1 } }; },
    } as unknown as SQLiteDBConnection;
    const repository = Object.create(SqliteEthnobotanyRepository.prototype) as SqliteEthnobotanyRepository;
    (repository as unknown as { databasePromise: Promise<SQLiteDBConnection> }).databasePromise = Promise.resolve(database);

    await repository.createObservation(makeObservation());

    expect(events).toEqual(['begin', 'commit']);
    expect(statements.some((statement) => statement.includes('INSERT INTO sync_outbox'))).toBe(true);
  });
});

function makeObservation(): BotanicalObservation {
  const now = new Date().toISOString();
  return {
    id: 'observation-id', surveyId: 'survey-id', createdAt: now, updatedAt: now,
    localName: 'Nom local', localNameLanguage: '', presumedScientificName: '', botanicalFamily: '', otherLocalNames: [],
    identificationCertainty: 'unknown', identificationStatus: 'unknown', identificationNotes: '', lifeForm: 'unknown',
    generalDescription: '', leavesDescription: '', flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '',
    rootsDescription: '', observedHabitat: '', plantCondition: '', additionalNotes: '', revision: 1, syncStatus: 'pending',
    uses: [normalizeUse({ id: 'use-id', observationId: 'observation-id', category: '', reportedIndication: '', plantPart: '', reportedPreparation: '', reportedAdministration: '', reportedFrequency: '', reportedPrecautions: '', notes: '',
      plantParts: ['leaf'], preparationMethods: ['decoction'], administrationRoutes: ['oral'], plantQuantity: '', preparedQuantity: '', administeredQuantity: '', useDuration: '', doseStatus: 'not-asked' })],
    sources: [normalizeSource({ id: 'source-id', observationId: 'observation-id', type: 'direct-observation', respondentAlias: '', collectedAt: now, consent: 'not-applicable', provenanceNotes: '',
      informantProfile: 'traditional-healer', informantAgeYears: 42 })],
    location: { observationId: 'observation-id', latitude: 0, longitude: 0, capturedAt: now, acquisitionMode: 'manual', notes: '' },
    photos: [], plantOrigins: ['wild'], adverseEvents: [], ...observationFieldDefaults(), formNumber: 'F-012', harvestPlaces: ['forest'],
  };
}
