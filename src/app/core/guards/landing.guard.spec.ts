import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import type { Route } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AuthSessionService, type SessionUser } from '../services/auth-session.service';
import { publicLandingGuard } from './landing.guard';

const reviewer: SessionUser = { id: 'u2', email: 'r@example.org', phoneE164: null, displayName: 'Réviseuse', role: 'reviewer' };

function matches(user: SessionUser | null): boolean {
  TestBed.configureTestingModule({ providers: [{ provide: AuthSessionService, useValue: { user: signal(user) } }] });
  return TestBed.runInInjectionContext(() => publicLandingGuard({} as Route, [])) as boolean;
}

describe('page d’accueil à la racine', () => {
  afterEach(() => vi.restoreAllMocks());

  it('s’affiche sur le web pour un visiteur non connecté', () => {
    expect(matches(null)).toBe(true);
  });

  it('laisse une session ouverte aller au tableau de bord', () => {
    expect(matches(reviewer)).toBe(false);
  });

  it('ne s’affiche jamais dans l’application Android', () => {
    vi.spyOn(Capacitor, 'isNativePlatform').mockReturnValue(true);
    expect(matches(null)).toBe(false);
  });
});
