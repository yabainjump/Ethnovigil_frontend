import { IDBFactory, IDBKeyRange } from 'fake-indexeddb';
import { normalizeAdverseEvent, normalizeSource, normalizeUse, observationFieldDefaults, type AdverseEvent, type BotanicalObservation, type BotanicalPhoto } from '../models/observation.model';
import type { Survey } from '../models/survey.model';
import { DATABASE_NAME, DATABASE_VERSION, IndexedDbEthnobotanyRepository } from './indexed-db-ethnobotany.repository';

describe('IndexedDbEthnobotanyRepository', () => {
  beforeEach(() => { Object.defineProperty(globalThis, 'indexedDB', { value: new IDBFactory(), configurable: true }); Object.defineProperty(globalThis, 'IDBKeyRange', { value: IDBKeyRange, configurable: true }); });
  it('creates, updates and filters surveys without overwriting a duplicate', async () => {
    const repository = new IndexedDbEthnobotanyRepository(); const survey = makeSurvey(); await repository.createSurvey(survey);
    await expect(repository.createSurvey({ ...survey })).rejects.toBeTruthy();
    await repository.updateSurvey({ ...survey, title: 'Titre modifié', revision: 2 });
    expect((await repository.findSurveyById(survey.id))?.title).toBe('Titre modifié');
    expect(await repository.listSurveys({ query: 'modifié', status: 'draft' })).toHaveLength(1); await repository.close();
  });
  it('persists multiple observations, relations, GPS and photo bytes', async () => {
    const repository = new IndexedDbEthnobotanyRepository(); const survey = makeSurvey(); await repository.createSurvey(survey);
    const first = makeObservation(survey.id, 'Prunier africain'); const second = makeObservation(survey.id, 'Moringa');
    await repository.createObservation(first); await repository.createObservation(second);
    const photo: BotanicalPhoto = { id: crypto.randomUUID(), observationId: first.id, type: 'leaf', localPath: 'indexeddb://photo/1', mimeType: 'image/jpeg', size: 3, sha256: 'abc', createdAt: new Date().toISOString(), caption: '', deletionState: 'active', transferStatus: 'pending', transferAttempts: 0, nextTransferAt: new Date().toISOString() };
    const secondPhoto: BotanicalPhoto = { ...photo, id: crypto.randomUUID(), type: 'flower', localPath: 'indexeddb://photo/2', sha256: 'def' };
    await repository.addPhoto(photo, new Blob([new Uint8Array([1, 2, 3]).buffer])); await repository.addPhoto(secondPhoto, new Blob([new Uint8Array([4, 5, 6]).buffer])); await repository.close();
    const reopened = new IndexedDbEthnobotanyRepository(); const hydrated = await reopened.findObservationById(first.id); expect(hydrated?.uses).toHaveLength(1); expect(hydrated?.sources).toHaveLength(1); expect(hydrated?.location?.latitude).toBe(5.4); expect(hydrated?.photos).toHaveLength(2);
    expect(await reopened.readPhoto(photo.id)).toBeDefined(); expect(await reopened.readPhoto(secondPhoto.id)).toBeDefined(); expect((await reopened.findSurveyById(survey.id))?.observationCount).toBe(2); await reopened.close();
  });
  it('persists reported manifestations inside the observation and counts them on the dashboard', async () => {
    const repository = new IndexedDbEthnobotanyRepository(); const survey = makeSurvey(); await repository.createSurvey(survey);
    const observation = makeObservation(survey.id, 'Kinkéliba'); observation.plantOrigins = ['purchased'];
    observation.adverseEvents = [makeEvent(observation.id, observation.uses[0].id, 'mal au ventre'), makeEvent(observation.id, null, 'ça gratte')];
    await repository.createObservation(observation); await repository.close();
    const reopened = new IndexedDbEthnobotanyRepository(); const hydrated = await reopened.findObservationById(observation.id);
    expect(hydrated?.adverseEvents.map((item) => item.reportedTerm)).toEqual(['mal au ventre', 'ça gratte']);
    expect(hydrated?.adverseEvents[0].relatedUseId).toBe(observation.uses[0].id); expect(hydrated?.plantOrigins).toEqual(['purchased']);
    expect((await reopened.getDashboardStatistics()).adverseEventCount).toBe(2);
    await reopened.updateObservation({ ...hydrated!, adverseEvents: [], revision: 2 });
    expect((await reopened.findObservationById(observation.id))?.adverseEvents).toEqual([]); await reopened.close();
  });
  it('reads observations stored before J5 with neutral structured defaults', async () => {
    const repository = new IndexedDbEthnobotanyRepository(); const survey = makeSurvey(); await repository.createSurvey(survey);
    const observation = makeObservation(survey.id, 'Ancienne fiche') as unknown as Record<string, unknown>;
    delete observation['plantOrigins']; delete observation['adverseEvents'];
    const legacyUse = { ...(observation['uses'] as Array<Record<string, unknown>>)[0] }; for (const key of ['plantParts', 'preparationMethods', 'administrationRoutes', 'doseStatus']) delete legacyUse[key];
    observation['uses'] = [legacyUse];
    await repository.createObservation(observation as unknown as BotanicalObservation);
    const hydrated = await repository.findObservationById(String(observation['id']));
    expect(hydrated?.adverseEvents).toEqual([]); expect(hydrated?.plantOrigins).toEqual([]);
    expect(hydrated?.uses[0]).toMatchObject({ plantParts: [], doseStatus: 'not-asked', reportedPreparation: 'infusion' }); await repository.close();
  });
  it('migrates the legacy store additively and keeps it readable', async () => {
    await seedLegacy(); const repository = new IndexedDbEthnobotanyRepository(); const surveys = await repository.listSurveys();
    expect(surveys).toHaveLength(1); expect(surveys[0].code).toBe('ENQ-2026-OLD'); const observations = await repository.listObservations(surveys[0].id);
    expect(observations[0].localName).toBe('Kinkéliba'); expect(observations[0].additionalNotes).toBe('Paroles conservées');
    const database = await openCurrent(); expect(await request(database.transaction('survey-drafts').objectStore('survey-drafts').count())).toBe(1); database.close(); await repository.close();
  });
  it('calculates real dashboard statistics', async () => { const repository = new IndexedDbEthnobotanyRepository(); const survey = makeSurvey(); await repository.createSurvey(survey); const observation = makeObservation(survey.id, 'Nom'); observation.identificationStatus = 'confirmed'; observation.presumedScientificName = 'Prunus africana'; await repository.createObservation(observation); await repository.setSurveyStatus(survey.id, 'completed', new Date().toISOString()); expect(await repository.getDashboardStatistics()).toMatchObject({ surveyCount: 1, completedSurveyCount: 1, observationCount: 1, distinctPlantCount: 1 }); await repository.close(); });
  it('persists an atomic outbox across restart without enqueueing pre-existing local data', async () => {
    const repository = new IndexedDbEthnobotanyRepository(); const existing = makeSurvey(); await repository.createSurvey(existing);
    await repository.setSyncIdentity('user-1'); const survey = makeSurvey(); await repository.createSurvey(survey);
    for (let index = 0; index < 10; index++) await repository.createObservation(makeObservation(survey.id, `Plante ${index}`));
    expect(await repository.listReadySyncOperations(new Date(Date.now() + 1000).toISOString(), 50)).toHaveLength(11);
    await repository.close();
    const reopened = new IndexedDbEthnobotanyRepository(); expect(await reopened.getSyncIdentity()).toBe('user-1');
    const operations = await reopened.listReadySyncOperations(new Date(Date.now() + 1000).toISOString(), 50);
    expect(operations).toHaveLength(11); expect(operations.some((item) => item.entityId === existing.id)).toBe(false);
    await reopened.completeSyncOperations([{ operationId: operations[0].id, entityType: operations[0].entityType, entityId: operations[0].entityId, status: 'accepted', serverRevision: 1 }], 'user-1');
    expect((await reopened.getSyncSummary('user-1')).pending).toBe(10); await reopened.close();
  });
  it('normalizes pulled observation relations and isolates data by active user', async () => {
    const repository = new IndexedDbEthnobotanyRepository();
    await repository.setSyncIdentity('user-1');
    const survey = makeSurvey();
    const observation = makeObservation(survey.id, 'Kinkéliba');
    const remoteSurvey = { ...survey, syncStatus: undefined, syncOwnerId: undefined } as unknown as Record<string, unknown>;
    const remoteObservation = { ...observation,
      uses: observation.uses.map(({ observationId: _observationId, ...use }) => use),
      sources: observation.sources.map(({ observationId: _observationId, ...source }) => source),
      location: observation.location ? (({ observationId: _observationId, ...location }) => location)(observation.location) : undefined,
      photos: undefined, syncStatus: undefined, syncOwnerId: undefined } as unknown as Record<string, unknown>;
    await repository.applyRemoteChanges([
      { sequence: '1', entityType: 'survey', entityId: survey.id, action: 'upsert', revision: 1, snapshot: remoteSurvey, changedAt: survey.updatedAt },
      { sequence: '2', entityType: 'observation', entityId: observation.id, action: 'upsert', revision: 1, snapshot: remoteObservation, changedAt: observation.updatedAt },
    ], 'user-1', '2');
    const pulled = await repository.findObservationById(observation.id);
    expect(pulled?.uses[0].observationId).toBe(observation.id);
    expect(pulled?.sources[0].observationId).toBe(observation.id);
    expect(pulled?.location?.observationId).toBe(observation.id);
    expect(await repository.getSyncCursor('user-1')).toBe('2');
    await repository.setSyncIdentity('user-2');
    expect(await repository.listSurveys()).toHaveLength(0);
    expect(await repository.findObservationById(observation.id)).toBeUndefined();
    await repository.close();
  });
  it('creates tombstones and coalesces pending upserts into deletes', async () => {
    const repository = new IndexedDbEthnobotanyRepository(); await repository.setSyncIdentity('user-1');
    const survey = makeSurvey(); const observation = makeObservation(survey.id, 'Moringa');
    await repository.createSurvey(survey); await repository.createObservation(observation);
    const deletedAt = new Date().toISOString();
    await repository.deleteObservation(observation.id, deletedAt);
    expect(await repository.findObservationById(observation.id)).toBeUndefined();
    await repository.deleteSurvey(survey.id, deletedAt);
    expect(await repository.findSurveyById(survey.id)).toBeUndefined();
    const operations = await repository.listReadySyncOperations(new Date(Date.now() + 1000).toISOString(), 10);
    expect(operations).toHaveLength(2); expect(operations.every((item) => item.action === 'delete')).toBe(true);
    await repository.close();
  });
});

function makeSurvey(): Survey { const now = new Date().toISOString(); return { id: crypto.randomUUID(), code: `ENQ-${crypto.randomUUID()}`, title: 'Inventaire', investigatorName: 'Enquêteur 1', createdAt: now, updatedAt: now, region: 'Ouest', department: 'Mifi', subdivision: 'Bafoussam', locality: 'Village', objective: '', generalNotes: '', status: 'draft', observationCount: 0, revision: 1, syncStatus: 'local-only' }; }
function makeObservation(surveyId:string,localName:string):BotanicalObservation{const now=new Date().toISOString(),id=crypto.randomUUID();return{id,surveyId,createdAt:now,updatedAt:now,localName,localNameLanguage:'',presumedScientificName:'',botanicalFamily:'',otherLocalNames:[],identificationCertainty:'unknown',identificationStatus:'unknown',identificationNotes:'',lifeForm:'tree',generalDescription:'',leavesDescription:'',flowersDescription:'',fruitsDescription:'',barkOrStemDescription:'',rootsDescription:'',observedHabitat:'',plantCondition:'',additionalNotes:'',revision:1,syncStatus:'local-only',uses:[normalizeUse({id:crypto.randomUUID(),observationId:id,category:'médicinal',reportedIndication:'déclarée',plantPart:'feuille',reportedPreparation:'infusion',reportedAdministration:'orale',reportedFrequency:'',reportedPrecautions:'',notes:'',plantParts:[],preparationMethods:[],administrationRoutes:[],plantQuantity:'',preparedQuantity:'',administeredQuantity:'',useDuration:'',doseStatus:'not-asked'})],sources:[normalizeSource({id:crypto.randomUUID(),observationId:id,type:'interview',respondentAlias:'R-01',collectedAt:now,consent:'obtained',provenanceNotes:''})],location:{observationId:id,latitude:5.4,longitude:10.4,capturedAt:now,acquisitionMode:'manual',notes:''},photos:[],plantOrigins:[],adverseEvents:[],...observationFieldDefaults()};}
function makeEvent(observationId:string,relatedUseId:string|null,reportedTerm:string):AdverseEvent{return normalizeAdverseEvent({id:crypto.randomUUID(),observationId,relatedUseId,reportedTerm,bodySystem:'digestive',onsetPeriod:'',onsetDelay:'',duration:'',perceivedIntensity:'',evolution:'unknown',plantContinuation:'unknown',rechallenge:'unknown',severity:'unknown',consequences:[],consequenceNotes:'',concomitantStatus:'unknown',concomitantProducts:[],otherFactors:'',notes:''});}
function seedLegacy():Promise<void>{return new Promise((resolve,reject)=>{const open=indexedDB.open(DATABASE_NAME,1);open.onupgradeneeded=()=>open.result.createObjectStore('survey-drafts',{keyPath:'id'});open.onerror=()=>reject(open.error);open.onsuccess=()=>{const db=open.result;const tx=db.transaction('survey-drafts','readwrite');tx.objectStore('survey-drafts').add({id:'ENQ-2026-OLD',createdAt:'2026-01-01T00:00:00.000Z',updatedAt:'2026-01-02T00:00:00.000Z',localPlantName:'Kinkéliba',locality:'Bafoussam',notes:'Paroles conservées',status:'draft'});tx.oncomplete=()=>{db.close();resolve();};tx.onerror=()=>reject(tx.error);};});}
function openCurrent():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const open=indexedDB.open(DATABASE_NAME,DATABASE_VERSION);open.onsuccess=()=>resolve(open.result);open.onerror=()=>reject(open.error);});}
function request<T>(value:IDBRequest<T>):Promise<T>{return new Promise((resolve,reject)=>{value.onsuccess=()=>resolve(value.result);value.onerror=()=>reject(value.error);});}
