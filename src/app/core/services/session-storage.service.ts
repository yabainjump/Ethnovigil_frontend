import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { SecureStorage } from '@aparajita/capacitor-secure-storage';

const KEY = 'authenticated-session';

@Injectable({ providedIn: 'root' })
export class SessionStorageService {
  private readonly native = Capacitor.isNativePlatform();

  async get<T>(): Promise<T | null> {
    try {
      if (this.native) {
        await SecureStorage.setKeyPrefix('ethnovigil_');
        return await SecureStorage.get(KEY) as T | null;
      }
      const value = sessionStorage.getItem(KEY);
      return value ? JSON.parse(value) as T : null;
    } catch { return null; }
  }

  async set<T>(value: T): Promise<void> {
    if (this.native) {
      await SecureStorage.setKeyPrefix('ethnovigil_');
      await SecureStorage.set(KEY, value as Record<string, unknown>);
      return;
    }
    sessionStorage.setItem(KEY, JSON.stringify(value));
  }

  async clear(): Promise<void> {
    try {
      if (this.native) {
        await SecureStorage.setKeyPrefix('ethnovigil_');
        await SecureStorage.remove(KEY);
      } else sessionStorage.removeItem(KEY);
    } catch { /* Une session absente est déjà fermée. */ }
  }
}
