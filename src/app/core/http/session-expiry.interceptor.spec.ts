import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { ApiConfigService } from '../services/api-config.service';
import { AuthSessionService } from '../services/auth-session.service';
import { isExpiredSession, sessionExpiryInterceptor } from './session-expiry.interceptor';

const API = 'https://api.ethnovigil.test/api';

function setup(connected = true) {
  const user = signal<unknown>(connected ? { id: 'u-1' } : null);
  const expire = vi.fn(async () => { user.set(null); });
  const navigateByUrl = vi.fn().mockResolvedValue(true);
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([sessionExpiryInterceptor])),
      provideHttpClientTesting(),
      { provide: ApiConfigService, useValue: { apiUrl: () => API } },
      { provide: AuthSessionService, useValue: { user, expire } },
      { provide: Router, useValue: { navigateByUrl } },
    ],
  });
  return { http: TestBed.inject(HttpClient), backend: TestBed.inject(HttpTestingController), expire, navigateByUrl };
}

async function fail(http: HttpClient, backend: HttpTestingController, url: string, status: number) {
  const pending = firstValueFrom(http.get(url)).catch((error: unknown) => error);
  backend.expectOne(url).flush({}, { status, statusText: 'refus' });
  const error = await pending;
  await Promise.resolve(); await Promise.resolve();
  return error;
}

describe('session expirée', () => {
  it('ferme la session et renvoie à la connexion quand l’API refuse le jeton', async () => {
    const { http, backend, expire, navigateByUrl } = setup();
    const error = await fail(http, backend, `${API}/v1/users/me/profile`, 401);
    expect(error).toBeInstanceOf(HttpErrorResponse); // l'appelant reçoit toujours l'erreur
    expect(expire).toHaveBeenCalledTimes(1);
    expect(navigateByUrl).toHaveBeenCalledWith('/auth/login', { replaceUrl: true });
  });

  it('laisse la connexion, l’inscription et la synchronisation gérer leur propre refus', async () => {
    const { http, backend, expire } = setup();
    for (const path of ['/v1/auth/login', '/v1/auth/register', '/v1/sync/pull', '/v1/observations/o-1/photos']) {
      await fail(http, backend, `${API}${path}`, 401);
    }
    expect(expire).not.toHaveBeenCalled();
  });

  it('ignore les autres erreurs, les autres serveurs et une session déjà fermée', async () => {
    const { http, backend, expire } = setup();
    await fail(http, backend, `${API}/v1/accreditations`, 403);
    await fail(http, backend, `${API}/v1/accreditations`, 500);
    await fail(http, backend, 'https://ailleurs.example/v1/accreditations', 401);
    expect(expire).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    const closed = setup(false);
    await fail(closed.http, closed.backend, `${API}/v1/accreditations`, 401);
    expect(closed.expire).not.toHaveBeenCalled();
  });

  it('reconnaît une session expirée', () => {
    expect(isExpiredSession(new HttpErrorResponse({ status: 401 }), `${API}/v1/species/x`, API)).toBe(true);
    expect(isExpiredSession(new HttpErrorResponse({ status: 401 }), `${API}/v1/auth/login`, API)).toBe(false);
    expect(isExpiredSession(new Error('réseau'), `${API}/v1/species/x`, API)).toBe(false);
  });
});
