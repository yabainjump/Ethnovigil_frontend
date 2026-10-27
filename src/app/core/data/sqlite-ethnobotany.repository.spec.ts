import type { SQLiteDBConnection } from '@capacitor-community/sqlite';
import type { BotanicalObservation } from '../models/observation.model';
import { SqliteEthnobotanyRepository } from './sqlite-ethnobotany.repository';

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
    uses: [{ id: 'use-id', observationId: 'observation-id', category: '', reportedIndication: '', plantPart: '', reportedPreparation: '', reportedAdministration: '', reportedFrequency: '', reportedPrecautions: '', notes: '' }],
    sources: [{ id: 'source-id', observationId: 'observation-id', type: 'direct-observation', respondentAlias: '', collectedAt: now, consent: 'not-applicable', provenanceNotes: '' }],
    location: { observationId: 'observation-id', latitude: 0, longitude: 0, capturedAt: now, acquisitionMode: 'manual', notes: '' },
    photos: [],
  };
}
