import { inject } from '@angular/core';
import { Router, type CanActivateFn } from '@angular/router';
import { AuthSessionService } from '../services/auth-session.service';

export const authenticatedGuard: CanActivateFn = () => inject(AuthSessionService).user() ? true : inject(Router).createUrlTree(['/auth/login']);
export const anonymousGuard: CanActivateFn = () => inject(AuthSessionService).user() ? inject(Router).createUrlTree(['/dashboard']) : true;
