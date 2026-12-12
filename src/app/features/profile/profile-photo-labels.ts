/**
 * Message affiché quand l'envoi de la photo de profil échoue. Un texte unique pour
 * toutes les causes rendait le diagnostic impossible : l'écran disait « la photo n'a
 * pas pu être envoyée » aussi bien pour une session expirée que pour une panne
 * serveur. Fonction pure, hors du composant, pour être testable — et volontairement
 * sans dépendance à `HttpErrorResponse`, que le compilateur de test refuse de charger.
 */
export function photoUploadMessage(error: unknown): string {
  const status = (error as { status?: unknown } | null)?.status;
  if (typeof status !== 'number') {
    return 'La photo n’a pas pu être envoyée.';
  }
  switch (status) {
    case 0:
      return 'Serveur inaccessible. Vérifiez votre connexion, puis réessayez.';
    case 401:
      return 'Votre session a expiré. Reconnectez-vous, puis réessayez.';
    case 400:
      return 'Le serveur a refusé cette image. Choisissez une autre photo JPEG ou PNG.';
    case 413:
      return 'L’image est trop volumineuse pour le serveur. Choisissez-en une plus légère.';
    default:
      return 'Le serveur n’a pas pu enregistrer la photo. Signalez-le si cela se répète.';
  }
}
