import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ETHNOBOTANY_REPOSITORY } from '../data/ethnobotany.repository';
import { AuthSessionService, validStoredSession } from './auth-session.service';
import { SessionStorageService } from './session-storage.service';

/** Jeton sans expiration passée : seule la forme de la session est en cause ici. */
function token(): string {
  const payload = btoa(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `entete.${payload}.signature`;
}

function completeSession() {
  return { accessToken: token(), user: { id: 'user-1', role: 'collector' }, profile: { id: 'user-1' } };
}

function build(stored: unknown, setSyncIdentity = vi.fn().mockResolvedValue(undefined)) {
  const clear = vi.fn().mockResolvedValue(undefined);
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(),
      { provide: SessionStorageService, useValue: { get: vi.fn().mockResolvedValue(stored), set: vi.fn(), clear } },
      { provide: ETHNOBOTANY_REPOSITORY, useValue: { setSyncIdentity } },
    ],
  });
  return { service: TestBed.inject(AuthSessionService), clear, setSyncIdentity };
}

afterEach(() => TestBed.resetTestingModule());

/**
 * `restoreSession` est un initialiseur d'application : une exception y laissait l'application
 * entièrement blanche, sur tous les écrans, et le défaut se répétait à chaque ouverture puisque la
 * session fautive était relue. Sur Android, où la session persiste dans le stockage sécurisé,
 * l'application serait restée inutilisable. Relevé le 13 décembre 2026.
 */
describe('forme d’une session enregistrée', () => {
  it('accepte la session complète qu’écrit l’application', () => {
    expect(validStoredSession(completeSession())).toBe(true);
  });

  it('refuse une session à laquelle il manque l’identité ou le profil', () => {
    expect(validStoredSession({ accessToken: token() })).toBe(false);
    expect(validStoredSession({ accessToken: token(), user: { role: 'collector' } })).toBe(false);
    expect(validStoredSession({ accessToken: token(), user: { id: '' }, profile: {} })).toBe(false);
    expect(validStoredSession({ accessToken: token(), user: { id: 'user-1' } })).toBe(false);
  });

  it('refuse ce qui n’est pas une session', () => {
    expect(validStoredSession(null)).toBe(false);
    expect(validStoredSession(undefined)).toBe(false);
    expect(validStoredSession('session')).toBe(false);
    expect(validStoredSession({ accessToken: '', user: { id: 'user-1' }, profile: {} })).toBe(false);
  });
});

describe('restauration de la session au démarrage', () => {
  it('rouvre une session complète', async () => {
    const stored = completeSession();
    const { service, setSyncIdentity } = build(stored);
    await service.restoreSession();
    expect(service.user()?.id).toBe('user-1');
    expect(service.accessToken).toBe(stored.accessToken);
    expect(setSyncIdentity).toHaveBeenCalledWith('user-1');
  });

  it('ferme une session incomplète au lieu d’empêcher l’application de démarrer', async () => {
    const { service, clear, setSyncIdentity } = build({ accessToken: token() });
    await expect(service.restoreSession()).resolves.toBeUndefined();
    expect(service.user()).toBeNull();
    expect(service.accessToken).toBeNull();
    expect(clear).toHaveBeenCalled();
    expect(setSyncIdentity).not.toHaveBeenCalledWith(expect.stringMatching(/./));
  });

  it('ne laisse pas remonter l’échec d’un stockage local en panne', async () => {
    const { service } = build(completeSession(), vi.fn().mockRejectedValue(new Error('IndexedDB indisponible')));
    await expect(service.restoreSession()).resolves.toBeUndefined();
  });
});
