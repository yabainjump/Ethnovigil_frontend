import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Route } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthSessionService, type SessionUser } from '../services/auth-session.service';
import { tranquilGuard } from './tranquil.guard';

const account = (role: SessionUser['role']): SessionUser => ({
  id: 'u1', email: null, phoneE164: '+237600000000', displayName: 'Compte', role,
});

function matches(user: SessionUser | null): boolean {
  // Remise à zéro : un même test évalue la garde pour plusieurs rôles, et TestBed refuse d'être reconfiguré en place.
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [{ provide: AuthSessionService, useValue: { user: signal(user) } }] });
  return TestBed.runInInjectionContext(() => tranquilGuard({} as Route, [])) as boolean;
}

describe('console d’administration /tranquil', () => {
  afterEach(() => vi.restoreAllMocks());

  it('s’ouvre sur le web pour un administrateur', () => {
    expect(matches(account('admin'))).toBe(true);
  });

  it('ne correspond pas pour un enquêteur, un réviseur ni un visiteur', () => {
    expect(matches(account('collector'))).toBe(false);
    expect(matches(account('reviewer'))).toBe(false);
    expect(matches(null)).toBe(false);
  });

  it('n’existe pas dans l’application Android, même pour un administrateur', () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    expect(matches(account('admin'))).toBe(false);
  });
});
