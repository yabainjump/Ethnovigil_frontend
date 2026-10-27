import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { ETHNOBOTANY_REPOSITORY } from '../data/ethnobotany.repository';
import { ApiConfigService } from './api-config.service';

export interface SessionUser { id: string; email: string; displayName: string; role: 'collector' | 'reviewer' | 'admin' }
interface LoginResponse { accessToken: string; tokenType: 'Bearer'; expiresIn: number }

@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  private readonly http = inject(HttpClient);
  private readonly repository = inject(ETHNOBOTANY_REPOSITORY);
  private readonly config = inject(ApiConfigService);
  private readonly tokenState = signal<string | null>(null);
  readonly user = signal<SessionUser | null>(null);
  readonly authenticating = signal(false);
  readonly error = signal<string | null>(null);

  get accessToken(): string | null { return this.tokenState(); }
  get authorizationHeaders(): HttpHeaders { return new HttpHeaders({ Authorization: `Bearer ${this.tokenState() ?? ''}` }); }

  async login(email: string, password: string): Promise<void> {
    this.authenticating.set(true); this.error.set(null);
    try {
      const login = await firstValueFrom(this.http.post<LoginResponse>(`${this.config.apiUrl()}/v1/auth/login`, { email, password }).pipe(timeout(8000)));
      this.tokenState.set(login.accessToken);
      const user = await firstValueFrom(this.http.get<SessionUser>(`${this.config.apiUrl()}/v1/auth/me`, { headers: this.authorizationHeaders }).pipe(timeout(8000)));
      this.user.set(user); await this.repository.setSyncIdentity(user.id);
    } catch (error) {
      this.tokenState.set(null); this.user.set(null);
      await this.repository.setSyncIdentity(null);
      this.error.set(error instanceof HttpErrorResponse && error.status === 401 ? 'Identifiants incorrects.' : 'Serveur inaccessible ou configuration invalide.');
      throw error;
    } finally { this.authenticating.set(false); }
  }

  async logout(): Promise<void> { this.tokenState.set(null); this.user.set(null); await this.repository.setSyncIdentity(null); }
  async expire(): Promise<void> { this.tokenState.set(null); this.user.set(null); await this.repository.setSyncIdentity(null); this.error.set('Session expirée. Reconnectez-vous pour reprendre la synchronisation.'); }
}
