import type { BotanicalObservation } from '../models/observation.model';
import type { Survey } from '../models/survey.model';
import { consistentAdverseEvents } from '../services/survey-store.service';
import { BackupError, decryptBackup, encryptBackup } from './backup-crypto';
import { BackupDataError, buildBackupData, parseBackupData } from './backup-payload';
import { csvCell, toCsv } from './csv';
import { buildDataset, coordinate } from './survey-datasets';

describe('CSV export', () => {
  it('produces an Excel-compatible file with BOM, semicolons, CRLF and escaped quotes', () => {
    const csv = toCsv(['Terme', 'N'], [['« mal au ventre » ; "fort"', 2.5]]);
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toBe('﻿"Terme";"N"\r\n"« mal au ventre » ; ""fort""";"2,5"\r\n');
  });

  it('neutralizes spreadsheet formulas in text but not in numbers', () => {
    for (const value of ['=HYPERLINK("x")', '+1', '-2', '@SUM(A1)', '\tx']) expect(csvCell(value).startsWith(`"'`)).toBe(true);
    expect(csvCell(-3.5)).toBe('"-3,5"');
    expect(csvCell(null)).toBe('""');
  });

  it('applies the requested GPS precision', () => {
    expect(coordinate(3.84876, 'excluded')).toBeNull();
    expect(coordinate(3.84876, 'rounded')).toBe(3.85);
    expect(coordinate(3.84876, 'exact')).toBe(3.84876);
    expect(coordinate(undefined, 'exact')).toBeNull();
  });

  it('exports one row per reported manifestation with verbatim term, labels and linked use', () => {
    const { survey, observation } = fixture();
    const dataset = buildDataset('adverse-events', [{ survey, observations: [observation] }], { coordinates: 'excluded', includeRespondentAliases: false }, '20261117-1000');
    expect(dataset.filename).toBe('ethnovigil-adverse-events-20261117-1000.csv');
    expect(dataset.rowCount).toBe(1);
    expect(dataset.content).toContain('"« mal au ventre »"');
    expect(dataset.content).toContain('"Digestif"');
    expect(dataset.content).toContain('"Décoction"');
    expect(dataset.content).toContain('"Médicament : paracétamol"');
    expect(dataset.content).toContain('"Arrêt de la plante | Consultation médicale"');
  });

  it('omits coordinates and respondent aliases unless explicitly requested', () => {
    const { survey, observation } = fixture();
    const bundles = [{ survey, observations: [observation] }];
    const hidden = buildDataset('observations', bundles, { coordinates: 'excluded', includeRespondentAliases: false }, 's').content;
    expect(hidden).not.toContain('3,84876');
    expect(buildDataset('observations', bundles, { coordinates: 'exact', includeRespondentAliases: false }, 's').content).toContain('3,84876');
    expect(buildDataset('sources', bundles, { coordinates: 'excluded', includeRespondentAliases: false }, 's').content).not.toContain('R-07');
    expect(buildDataset('sources', bundles, { coordinates: 'excluded', includeRespondentAliases: true }, 's').content).toContain('R-07');
  });
});

describe('Encrypted backup', () => {
  it('round-trips with the passphrase and never stores plaintext', async () => {
    const envelope = await encryptBackup({ secret: 'mal au ventre' }, 'phrase secrète longue', 100_000);
    const text = JSON.stringify(envelope);
    expect(text).not.toContain('mal au ventre');
    expect(await decryptBackup(text, 'phrase secrète longue')).toEqual({ secret: 'mal au ventre' });
  });

  it('rejects a weak passphrase, a wrong passphrase, a tampered file and a foreign file', async () => {
    await expect(encryptBackup({}, 'court')).rejects.toMatchObject({ code: 'weak_passphrase' });
    const envelope = await encryptBackup({ a: 1 }, 'phrase secrète longue', 100_000);
    await expect(decryptBackup(JSON.stringify(envelope), 'autre phrase longue')).rejects.toBeInstanceOf(BackupError);
    const tampered = { ...envelope, data: envelope.data.slice(0, -4) + (envelope.data.endsWith('AAAA') ? 'BBBB' : 'AAAA') };
    await expect(decryptBackup(JSON.stringify(tampered), 'phrase secrète longue')).rejects.toMatchObject({ code: 'wrong_passphrase_or_corrupted' });
    await expect(decryptBackup('{"format":"autre"}', 'phrase secrète longue')).rejects.toMatchObject({ code: 'invalid_file' });
    await expect(decryptBackup(JSON.stringify({ ...envelope, kdf: { ...envelope.kdf, iterations: 1 } }), 'phrase secrète longue')).rejects.toMatchObject({ code: 'invalid_file' });
  });

  it('serializes fiches without photo bytes or sync ownership and validates them strictly on restore', () => {
    const { survey, observation } = fixture();
    const data = buildBackupData([{ survey: { ...survey, syncOwnerId: 'user-1', serverRevision: 4 }, observations: [{ ...observation, syncOwnerId: 'user-1' }] }]);
    expect(data.observations[0].photos).toEqual([]);
    expect(data.surveys[0].syncOwnerId).toBeUndefined();
    const parsed = parseBackupData(JSON.parse(JSON.stringify(data)));
    expect(parsed.observations[0].adverseEvents[0].reportedTerm).toBe('« mal au ventre »');
    expect(parsed.observations[0].uses[0].preparationMethods).toEqual(['decoction']);
    expect(() => parseBackupData({ ...data, observations: [{ ...data.observations[0], surveyId: crypto.randomUUID() }] })).toThrow(BackupDataError);
    expect(() => parseBackupData({ ...data, surveys: [{ ...data.surveys[0], id: 'not-a-uuid' }] })).toThrow(BackupDataError);
  });
});

describe('Local adverse event consistency', () => {
  it('drops dangling use links, contradictory consequences and unreported products before queuing', () => {
    const { observation } = fixture();
    const [event] = observation.adverseEvents;
    const result = consistentAdverseEvents([
      { ...event, id: undefined, relatedUseId: 'removed-use', consequences: ['none', 'hospitalization'], concomitantStatus: 'unknown' },
      { ...event, id: undefined, reportedTerm: '   ' },
    ], new Set([observation.uses[0].id]), observation.id);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ relatedUseId: null, consequences: ['hospitalization'], concomitantProducts: [], observationId: observation.id });
    expect(result[0].id).toMatch(/^[0-9a-f-]{36}$/);
  });
});

function fixture(): { survey: Survey; observation: BotanicalObservation } {
  const now = '2026-11-17T10:00:00.000Z'; const surveyId = crypto.randomUUID(); const id = crypto.randomUUID(); const useId = crypto.randomUUID();
  const survey: Survey = { id: surveyId, code: 'ENQ-2026-T', title: 'Phytovigilance', investigatorName: 'E1', createdAt: now, updatedAt: now, region: 'Ouest', department: '',
    subdivision: '', locality: 'Bangangté', objective: '', generalNotes: '', status: 'draft', observationCount: 1, revision: 1, syncStatus: 'local-only' };
  const observation: BotanicalObservation = {
    id, surveyId, createdAt: now, updatedAt: now, localName: 'Kinkéliba', localNameLanguage: '', presumedScientificName: 'Combretum micranthum', botanicalFamily: '',
    otherLocalNames: [], identificationCertainty: 'unknown', identificationStatus: 'provisional', identificationNotes: '', lifeForm: 'shrub', generalDescription: '',
    leavesDescription: '', flowersDescription: '', fruitsDescription: '', barkOrStemDescription: '', rootsDescription: '', observedHabitat: '', plantCondition: '',
    additionalNotes: '', revision: 1, syncStatus: 'local-only', photos: [], plantOrigins: ['purchased'],
    uses: [{ id: useId, observationId: id, category: 'médicinal', reportedIndication: 'paludisme', plantPart: '', reportedPreparation: '', reportedAdministration: '',
      reportedFrequency: '', reportedPrecautions: '', notes: '', plantParts: ['leaf'], preparationMethods: ['decoction'], administrationRoutes: ['oral'],
      plantQuantity: '', preparedQuantity: '', administeredQuantity: '', useDuration: '', doseStatus: 'unknown' }],
    sources: [{ id: crypto.randomUUID(), observationId: id, type: 'interview', respondentAlias: 'R-07', collectedAt: now, consent: 'obtained', provenanceNotes: '' }],
    location: { observationId: id, latitude: 3.84876, longitude: 11.50213, accuracy: 8, capturedAt: now, acquisitionMode: 'automatic', notes: '' },
    adverseEvents: [{ id: crypto.randomUUID(), observationId: id, relatedUseId: useId, reportedTerm: '« mal au ventre »', bodySystem: 'digestive', onsetPeriod: '',
      onsetDelay: '2 heures', duration: '', perceivedIntensity: '', evolution: 'resolved', plantContinuation: 'stopped', rechallenge: 'unknown', severity: 'moderate',
      consequences: ['plant-stopped', 'medical-consultation'], consequenceNotes: '', concomitantStatus: 'reported',
      concomitantProducts: [{ id: crypto.randomUUID(), type: 'medication', name: 'paracétamol', notes: '' }], otherFactors: '', notes: '' }],
  };
  return { survey, observation };
}
