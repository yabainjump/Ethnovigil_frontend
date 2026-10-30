import { HttpClient, HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { ETHNOBOTANY_REPOSITORY } from '../data/ethnobotany.repository';
import { ApiConfigService } from './api-config.service';
import { SessionStorageService } from './session-storage.service';

export interface SessionUser { id: string; email: string | null; phoneE164: string | null; displayName: string; role: 'collector' | 'reviewer' | 'admin' }
export interface UserProfile extends SessionUser {
  givenName: string; familyName: string; academicTitle: string; institution: string; department: string;
  professionalEmail: string; primaryRegion: string; secondaryRegions: string[]; officialLanguages: string[];
  localLanguages: string[]; expertiseDomains: string[]; emergencyContact: string;
  professionalStatus: 'unverified' | 'pending' | 'verified' | 'rejected'; profilePhotoAvailable: boolean;
}
export interface RegistrationInput { givenName: string; familyName: string; phoneE164: string; password: string; termsAccepted: boolean }
export type ProfileInput = Pick<UserProfile, 'givenName' | 'familyName' | 'academicTitle' | 'institution' | 'department' | 'professionalEmail' | 'primaryRegion' | 'secondaryRegions' | 'officialLanguages' | 'localLanguages' | 'expertiseDomains' | 'emergencyContact'>;
interface LoginResponse { accessToken: string; tokenType: 'Bearer'; expiresIn: number }
interface StoredSession { accessToken: string; user: SessionUser; profile: UserProfile }

@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  private readonly http = inject(HttpClient);
  private readonly repository = inject(ETHNOBOTANY_REPOSITORY);
  private readonly config = inject(ApiConfigService);
  private readonly storage = inject(SessionStorageService);
  private readonly tokenState = signal<string | null>(null);
  readonly user = signal<SessionUser | null>(null);
  readonly profile = signal<UserProfile | null>(null);
  readonly authenticating = signal(false);
  readonly error = signal<string | null>(null);

  get accessToken(): string | null { return this.tokenState(); }
  get authorizationHeaders(): HttpHeaders { return new HttpHeaders({ Authorization: `Bearer ${this.tokenState() ?? ''}` }); }

  async restoreSession(): Promise<void> {
    const stored = await this.storage.get<StoredSession>();
    if (!stored || tokenExpired(stored.accessToken)) { await this.clearSession(); return; }
    this.tokenState.set(stored.accessToken); this.user.set(stored.user); this.profile.set(stored.profile);
    await this.repository.setSyncIdentity(stored.user.id);
  }

  async login(identifier: string, password: string): Promise<void> {
    this.authenticating.set(true); this.error.set(null);
    try {
      const login = await firstValueFrom(this.http.post<LoginResponse>(`${this.config.apiUrl()}/v1/auth/login`, { identifier, password }).pipe(timeout(8000)));
      this.tokenState.set(login.accessToken);
      await this.loadIdentity();
    } catch (error) {
      await this.clearSession();
      this.error.set(error instanceof HttpErrorResponse && error.status === 401 ? 'Identifiants incorrects.' : 'Serveur inaccessible ou configuration invalide.');
      throw error;
    } finally { this.authenticating.set(false); }
  }

  async register(input: RegistrationInput): Promise<void> {
    this.authenticating.set(true); this.error.set(null);
    try {
      const login = await firstValueFrom(this.http.post<LoginResponse>(`${this.config.apiUrl()}/v1/auth/register`, input).pipe(timeout(10000)));
      this.tokenState.set(login.accessToken); await this.loadIdentity();
    } catch (error) {
      await this.clearSession();
      this.error.set(error instanceof HttpErrorResponse && error.status === 409 ? 'Inscription impossible avec ces informations.' : 'Serveur inaccessible ou formulaire invalide.');
      throw error;
    } finally { this.authenticating.set(false); }
  }

  async updateProfile(input: ProfileInput): Promise<void> {
    const profile = await firstValueFrom(this.http.patch<UserProfile>(`${this.config.apiUrl()}/v1/users/me/profile`, input, { headers: this.authorizationHeaders }).pipe(timeout(10000)));
    this.profile.set(profile); this.user.set(profile); await this.persistSession();
  }

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await firstValueFrom(this.http.post<void>(`${this.config.apiUrl()}/v1/users/me/password`, { currentPassword, newPassword }, { headers: this.authorizationHeaders }).pipe(timeout(10000)));
  }

  async uploadProfilePhoto(file: File): Promise<void> {
    await firstValueFrom(this.http.put<void>(`${this.config.apiUrl()}/v1/users/me/profile/photo`, file, { headers: this.authorizationHeaders.set('Content-Type', file.type) }).pipe(timeout(15000)));
    await this.refreshProfile();
  }
  getProfilePhoto(): Promise<Blob> { return firstValueFrom(this.http.get(`${this.config.apiUrl()}/v1/users/me/profile/photo`, { headers: this.authorizationHeaders, responseType: 'blob' }).pipe(timeout(10000))); }

  async refreshProfile(): Promise<void> {
    const profile = await firstValueFrom(this.http.get<UserProfile>(`${this.config.apiUrl()}/v1/users/me/profile`, { headers: this.authorizationHeaders }).pipe(timeout(8000)));
    this.profile.set(profile); this.user.set(profile); await this.persistSession();
  }

  private async loadIdentity(): Promise<void> {
    const user = await firstValueFrom(this.http.get<SessionUser>(`${this.config.apiUrl()}/v1/auth/me`, { headers: this.authorizationHeaders }).pipe(timeout(8000)));
    this.user.set(user); await this.repository.setSyncIdentity(user.id); await this.refreshProfile();
  }

  async logout(): Promise<void> { await this.clearSession(); this.error.set(null); }
  async expire(): Promise<void> { await this.clearSession(); this.error.set('Session expirée. Reconnectez-vous pour reprendre la synchronisation.'); }
  private async persistSession(): Promise<void> { const accessToken=this.tokenState(),user=this.user(),profile=this.profile();if(accessToken&&user&&profile)await this.storage.set<StoredSession>({accessToken,user,profile}); }
  private async clearSession(): Promise<void> { this.tokenState.set(null);this.user.set(null);this.profile.set(null);await Promise.all([this.repository.setSyncIdentity(null),this.storage.clear()]); }
}

function tokenExpired(token:string):boolean { try { const payload=JSON.parse(atob(token.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))) as {exp?:number};return !payload.exp||payload.exp*1000<=Date.now(); } catch { return true; } }
