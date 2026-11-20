import { HttpClient, HttpHeaders } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ApiConfigService } from './api-config.service';
import { AuthSessionService } from './auth-session.service';
import { LocalityService } from './locality.service';

describe('LocalityService', () => {
  beforeEach(() => localStorage.removeItem('ethnovigil-localities'));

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
});
