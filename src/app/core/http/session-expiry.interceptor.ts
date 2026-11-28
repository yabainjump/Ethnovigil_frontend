import { HttpErrorResponse, type HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { ApiConfigService } from '../services/api-config.service';
import { AuthSessionService } from '../services/auth-session.service';

/**
 * Le jeton d'accès expire au bout de `JWT_EXPIRES_IN_SECONDS` et n'est pas renouvelé. Sans ce filet, les écrans en
 * ligne (profil, accréditations, catalogue, analyses) échouaient en silence tandis que l'application se croyait
 * connectée. Un refus 401 de l'API ferme donc la session et renvoie à la connexion, avec le message « Session
 * expirée ».
 *
 * Deux exceptions :
 * - la connexion et l'inscription, dont le 401 signifie « identifiants incorrects » ;
 * - la synchronisation en arrière-plan, qui gère déjà ce cas (état « auth-required ») sans arracher un collecteur
 *   à la saisie hors ligne qu'il est en train de faire.
 */
const OWN_HANDLING = /\/v1\/(auth\/(login|register)|sync\/|observations\/)/;
let expiring = false;

export const sessionExpiryInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthSessionService);
  const router = inject(Router);
  const config = inject(ApiConfigService);
  return next(request).pipe(catchError((error: unknown) => {
    if (isExpiredSession(error, request.url, config.apiUrl()) && auth.user() && !expiring) {
      expiring = true;
      void auth.expire()
        .then(() => router.navigateByUrl('/auth/login', { replaceUrl: true }))
        .finally(() => { expiring = false; });
    }
    return throwError(() => error);
  }));
};

export function isExpiredSession(error: unknown, url: string, apiUrl: string): boolean {
  return error instanceof HttpErrorResponse && error.status === 401 && url.startsWith(apiUrl) && !OWN_HANDLING.test(url);
}
