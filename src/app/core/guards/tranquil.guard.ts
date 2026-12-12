import { inject } from '@angular/core';
import type { CanMatchFn } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { AuthSessionService } from '../services/auth-session.service';

/**
 * Console d'administration (ADR-0032) : web seulement, administrateur seulement.
 *
 * `canMatch`, et non `canActivate` : quand la condition n'est pas remplie, la route ne correspond pas et la route
 * universelle prend le relais, exactement comme pour une adresse inconnue. Aucun message n'indique que la console
 * existe. Ce n'est qu'un confort d'interface : seul le serveur protège réellement les données (`TranquilGuard`).
 */
export const tranquilGuard: CanMatchFn = () =>
  !Capacitor.isNativePlatform() && inject(AuthSessionService).user()?.role === 'admin';
