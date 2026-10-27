import { Injectable } from '@angular/core';
import { Geolocation } from '@capacitor/geolocation';
import type { ObservationLocation } from '../models/observation.model';

@Injectable({ providedIn: 'root' })
export class ObservationGeolocationService {
  private readonly geolocation = Geolocation;

  async capture(observationId: string): Promise<ObservationLocation> {
    try {
      let permission = await this.geolocation.checkPermissions();
      if (permission.location === 'prompt' || permission.location === 'prompt-with-rationale') {
        permission = await this.geolocation.requestPermissions({ permissions: ['location'] });
      }
      if (permission.location !== 'granted') throw new Error('Permission de localisation refusée.');
      const position = await this.geolocation.getCurrentPosition({ enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
      return this.manual(observationId, position.coords.latitude, position.coords.longitude, '', position.coords.accuracy, position.coords.altitude ?? undefined, 'automatic');
    } catch (error) {
      throw new Error(locationErrorMessage(error), { cause: error });
    }
  }

  manual(observationId: string, latitude: number, longitude: number, notes = '', accuracy?: number, altitude?: number, mode: 'automatic' | 'manual' = 'manual'): ObservationLocation {
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) throw new Error('La latitude doit être comprise entre -90 et 90.');
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) throw new Error('La longitude doit être comprise entre -180 et 180.');
    if (accuracy !== undefined && (!Number.isFinite(accuracy) || accuracy < 0)) throw new Error('La précision GPS est invalide.');
    return { observationId, latitude, longitude, accuracy, altitude, capturedAt: new Date().toISOString(), acquisitionMode: mode, notes: notes.trim() };
  }
}

function locationErrorMessage(error: unknown): string {
  const candidate = error as { code?: unknown; message?: unknown };
  const code = typeof candidate?.code === 'string' ? candidate.code : '';
  const message = typeof candidate?.message === 'string' ? candidate.message : '';
  if (message === 'Permission de localisation refusée.' || code === 'OS-PLUG-GLOC-0003' || code === 'OS-PLUG-GLOC-0009') return 'Permission de localisation refusée.';
  if (code === 'OS-PLUG-GLOC-0007' || code === 'OS-PLUG-GLOC-0017') return 'Activez la localisation du téléphone, puis réessayez.';
  if (code === 'OS-PLUG-GLOC-0010') return 'Position introuvable dans le délai prévu. Placez-vous à découvert puis réessayez.';
  if (code === 'OS-PLUG-GLOC-0018') return 'La permission GPS manque dans la configuration Android.';
  return 'Position GPS indisponible. Vous pouvez enregistrer l’observation sans localisation.';
}
