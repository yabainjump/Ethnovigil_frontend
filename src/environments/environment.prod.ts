// Valeur par défaut du déploiement de production (ADR-0028). Le script `deploy-ethnovigil-frontend.sh` (dépôt
// backend, dossier deploy/) réécrit ce fichier depuis API_URL avant chaque build : l'adresse de l'API reste une
// donnée de déploiement.
// Sur Android, l'écran « Synchronisation » permet de pointer une autre API (recette, développement).
export const environment = {
  production: true,
  apiUrl: 'https://api.ethnovigil.yaba-in.com/api',
};
