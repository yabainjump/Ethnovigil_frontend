import type { GeolocationPlugin } from '@capacitor/geolocation';
import { vi } from 'vitest';
import { ObservationGeolocationService } from './geolocation.service';

describe('ObservationGeolocationService', () => {
  const service = new ObservationGeolocationService();
  it('creates a validated manual location', () => { expect(service.manual('obs', 5.5, 10.4, ' repère ')).toMatchObject({ observationId: 'obs', latitude: 5.5, longitude: 10.4, notes: 'repère', acquisitionMode: 'manual' }); });
  it('rejects coordinates outside Earth bounds', () => { expect(() => service.manual('obs', 91, 0)).toThrow(/latitude/); expect(() => service.manual('obs', 0, -181)).toThrow(/longitude/); });
  it('does not request an already granted permission', async () => {
    const request = vi.fn();
    setGeolocation(service, { checkPermissions: vi.fn().mockResolvedValue({ location: 'granted', coarseLocation: 'granted' }), requestPermissions: request, getCurrentPosition: vi.fn().mockResolvedValue({ timestamp: 1, coords: { latitude: 5.5, longitude: 10.4, accuracy: 4, altitude: null, altitudeAccuracy: null, heading: null, speed: null, magneticHeading: null, trueHeading: null, headingAccuracy: null, course: null } }) });
    await expect(service.capture('obs')).resolves.toMatchObject({ latitude: 5.5, longitude: 10.4, acquisitionMode: 'automatic' });
    expect(request).not.toHaveBeenCalled();
  });
  it('returns an actionable message when location services are disabled', async () => {
    setGeolocation(service, { checkPermissions: vi.fn().mockRejectedValue({ code: 'OS-PLUG-GLOC-0007', message: 'Location services are not enabled.' }) });
    await expect(service.capture('obs')).rejects.toThrow('Activez la localisation du téléphone');
  });
});

function setGeolocation(service: ObservationGeolocationService, methods: Partial<GeolocationPlugin>): void {
  (service as unknown as { geolocation: Partial<GeolocationPlugin> }).geolocation = methods;
}
