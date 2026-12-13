import { HttpClient, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';
import { areaSuggestions, LocalityService, type Locality } from './locality.service';

describe('LocalityService', () => {
  beforeEach(() => { localStorage.removeItem('ethnovigil-localities'); localStorage.removeItem('ethnovigil-areas'); });

  function create(get: () => unknown, accessToken: string | null = 'token') {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [
      { provide: HttpClient, useValue: { get } },
      { provide: ApiConfigService, useValue: { apiUrl: () => 'https://api.test/api' } },
      { provide: AuthSessionService, useValue: { accessToken, authorizationHeaders: new HttpHeaders() } },
    ] });
    return TestBed.inject(LocalityService);
  }

  it('falls back to the four field-sheet localities before any server answer', () => {
    expect(create(() => of([])).names()).toEqual(['Bangangté', 'Bazou', 'Banekane', 'Banngoulap']);
  });

  it('keeps only active localities from the server and remembers them for offline use', async () => {
    const service = create(() => of([{ id: '1', name: 'Bazou', position: 0, active: true }, { id: '2', name: 'Bamena', position: 1, active: false }]));
    await service.refresh();
    expect(service.names()).toEqual(['Bazou']);
    expect(create(() => throwError(() => new Error('offline'))).names()).toEqual(['Bazou']);
  });

  it('keeps the known list when the server is unreachable or the user is signed out', async () => {
    const offline = create(() => throwError(() => new Error('offline')));
    await offline.refresh();
    expect(offline.names()).toHaveLength(4);
    let called = false;
    const signedOut = create(() => { called = true; return of([]); }, null);
    await signedOut.refresh();
    expect(called).toBe(false);
  });

  // Découpage administratif en cascade — ADR-0021 amendé.
  const area = (id: string, name: string, kind: Locality['kind'], parentId: string | null = null): Locality =>
    ({ id, name, position: 0, active: true, kind, parentId });
  const map: Locality[] = [
    area('r1', 'Ouest', 'region'), area('r2', 'Centre', 'region'),
    area('d1', 'Ndé', 'department', 'r1'), area('d2', 'Mfoundi', 'department', 'r2'),
    area('s1', 'Bangangté', 'subdivision', 'd1'), area('s2', 'Bazou', 'subdivision', 'd1'),
    area('l1', 'Banekane', 'locality', 's1'), area('l2', 'Bangoulap', 'locality', 's2'),
  ];

  it('ne propose que les enfants du lieu choisi au-dessus', () => {
    expect(areaSuggestions(map, 'region', '')).toEqual(['Ouest', 'Centre']);
    expect(areaSuggestions(map, 'department', 'Ouest')).toEqual(['Ndé']);
    expect(areaSuggestions(map, 'subdivision', 'Ndé')).toEqual(['Bangangté', 'Bazou']);
    expect(areaSuggestions(map, 'locality', 'Bangangté')).toEqual(['Banekane']);
  });

  it('ignore la casse et les accents du niveau au-dessus', () => {
    expect(areaSuggestions(map, 'department', '  ouest ')).toEqual(['Ndé']);
    expect(areaSuggestions(map, 'subdivision', 'nde')).toEqual(['Bangangté', 'Bazou']);
  });

  it('propose tout plutôt que rien quand le niveau au-dessus est vide ou inconnu', () => {
    expect(areaSuggestions(map, 'department', '')).toEqual(['Ndé', 'Mfoundi']);
    expect(areaSuggestions(map, 'subdivision', 'Littoral')).toEqual(['Bangangté', 'Bazou']);
  });

  it('garde les lieux sans parent, pour ne pas faire disparaître les localités historiques', () => {
    const withOrphan = [...map, area('l3', 'Bamena', 'locality')];
    expect(areaSuggestions(withOrphan, 'locality', 'Bangangté')).toEqual(['Banekane', 'Bamena']);
  });

  it('retient le découpage pour le hors-ligne et n’en garde que les localités comme noms', async () => {
    const service = create(() => of(map.map((item) => ({ ...item }))));
    await service.refresh();
    expect(service.names()).toEqual(['Banekane', 'Bangoulap']);
    expect(service.areas()).toHaveLength(8);
    expect(create(() => throwError(() => new Error('offline'))).areas().map((item) => item.name)).toContain('Ndé');
  });

  it('lit comme localité une ligne sans niveau, ce qu’envoyait le serveur avant l’amendement', async () => {
    const service = create(() => of([{ id: 'x', name: 'Ancienne', position: 0, active: true }]));
    await service.refresh();
    expect(service.names()).toEqual(['Ancienne']);
    expect(service.areas()[0].kind).toBe('locality');
  });
});
