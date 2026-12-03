import { inject } from '@angular/core';
import type { CanMatchFn } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { AuthSessionService } from '../services/auth-session.service';

/**
 * La page d'accueil publique occupe la racine du site web pour un visiteur non connecté. Sinon la route suivante prend
 * le relais : tableau de bord pour une session ouverte, connexion pour l'application Android, comme auparavant.
 */
export const publicLandingGuard: CanMatchFn = () => !Capacitor.isNativePlatform() && inject(AuthSessionService).user() === null;
