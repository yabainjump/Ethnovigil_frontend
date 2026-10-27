import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { ApiConfigService } from './api-config.service';

interface HealthResponse {
  status: 'ok';
  service: string;
  timestamp: string;
}

export type ApiHealthState = 'checking' | 'available' | 'unavailable';

@Injectable({ providedIn: 'root' })
export class ApiHealthService {
  private readonly http = inject(HttpClient);
  private readonly config = inject(ApiConfigService);
  readonly state = signal<ApiHealthState>('checking');

  async check(): Promise<void> {
    this.state.set('checking');
    try {
      const response = await firstValueFrom(
        this.http.get<HealthResponse>(`${this.config.apiUrl()}/health`).pipe(timeout(3000)),
      );
      this.state.set(response.status === 'ok' ? 'available' : 'unavailable');
    } catch {
      this.state.set('unavailable');
    }
  }
}
