import { describe, expect, it } from 'vitest';
import { photoUploadMessage } from './profile-photo-labels';

describe('photoUploadMessage', () => {
  it('distingue la session expirée de l’image refusée', () => {
    const expired = photoUploadMessage({ status: 401 });
    const refused = photoUploadMessage({ status: 400 });
    expect(expired).toContain('session');
    expect(refused).toContain('refusé');
    expect(expired).not.toBe(refused);
  });

  it('nomme la connexion quand la requête n’a pas abouti', () => {
    expect(photoUploadMessage({ status: 0 })).toContain('connexion');
  });

  it('nomme le poids quand le serveur refuse le corps', () => {
    expect(photoUploadMessage({ status: 413 })).toContain('volumineuse');
  });

  it('impute la panne au serveur pour une erreur interne', () => {
    const message = photoUploadMessage({ status: 500 });
    expect(message).toContain('serveur');
    expect(message).toContain('répète');
  });

  it('reste compréhensible pour une erreur sans code de statut', () => {
    for (const value of [new Error('boom'), null, undefined, 'panne']) {
      expect(photoUploadMessage(value)).toBe(
        'La photo n’a pas pu être envoyée.',
      );
    }
  });

  it('n’expose ni code de statut ni adresse technique', () => {
    for (const status of [0, 400, 401, 413, 500, 503]) {
      const message = photoUploadMessage({
        status,
        url: 'https://api.example/v1/users/me/profile/photo',
        message: 'Http failure response',
      });
      expect(message).not.toMatch(/http|api|example|\b\d{3}\b/i);
    }
  });
});
