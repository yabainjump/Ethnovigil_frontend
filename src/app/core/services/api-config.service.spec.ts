import { describe, expect, it } from 'vitest';
import { resolveApiUrl } from './api-config.service';

const COMPILED = 'https://api.ethnovigil.yaba-in.com/api';

describe('adresse de l’API', () => {
  it('ignore toute adresse enregistrée en production : l’adresse de compilation fait foi', () => {
    expect(resolveApiUrl('https://localhost:3443/api', COMPILED, false)).toBe(COMPILED);
    expect(resolveApiUrl(null, COMPILED, false)).toBe(COMPILED);
  });

  it('accepte une adresse enregistrée et valide dans une version de développement', () => {
    expect(resolveApiUrl('https://192.168.1.20:3443/api/', COMPILED, true)).toBe('https://192.168.1.20:3443/api');
    expect(resolveApiUrl(null, COMPILED, true)).toBe(COMPILED);
  });

  it('retombe sur l’adresse de compilation si l’adresse enregistrée est invalide', () => {
    expect(resolveApiUrl('ftp://exemple/api', COMPILED, true)).toBe(COMPILED);
    expect(resolveApiUrl('https://user:secret@exemple/api', COMPILED, true)).toBe(COMPILED);
    expect(resolveApiUrl('pas une adresse', COMPILED, true)).toBe(COMPILED);
  });
});
