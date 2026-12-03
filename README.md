# EthnoVigil — application mobile

Application Ionic/Angular (Capacitor Android) de collecte ethnobotanique et de phytovigilance, conçue offline-first : enquêtes, observations, usages, sources, photographies et GPS sont enregistrés localement (IndexedDB dans le navigateur, SQLite/SQLCipher sur Android) puis synchronisés avec l’API `ethnovigil_backend`.

La documentation complète (architecture, données et synchronisation, tests, ADR, charte `design.md`, consignes `AGENTS.md`) se trouve dans le dépôt **ethnovigil_backend**, dossier `docs/`.

## Prérequis

- Node.js 22.12 ou supérieur, npm 10 ou supérieur
- Android : Android Studio, Android SDK 36; Windows/PowerShell pour les scripts actuels

## Commandes

```bash
npm install
npm start            # http://localhost:4200
npm run lint
npm test -- --watch=false
npm run build
npm audit --omit=dev
```

L’API doit tourner séparément (voir `ethnovigil_backend`).

Sur le web, la racine `/` présente EthnoVigil à un visiteur non connecté (page d’accueil, aussi accessible par `/accueil`) ; l’application Android ouvre directement la connexion.

## Android

Un JDK 21 local, ignoré par Git, est installé sans modifier Java globalement :

```powershell
npm run android:setup-jdk
npm run android:build
```

APK attendu : `android/app/build/outputs/apk/debug/app-debug.apk`. Une compilation réussie ne valide ni l’installation ni le comportement hors ligne sur un téléphone réel.

## Sécurité

Ne jamais versionner `.env`, clés, keystores, données d’enquête ou exports réels.
