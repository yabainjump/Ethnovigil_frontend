import { Routes } from '@angular/router';
import {
  anonymousGuard,
  authenticatedGuard,
} from './core/guards/authenticated.guard';
import { publicLandingGuard } from './core/guards/landing.guard';
import { tranquilGuard } from './core/guards/tranquil.guard';

const loadLandingPage = () => import('./features/landing/landing.page').then((m) => m.LandingPage);

export const routes: Routes = [
  // Racine du site web pour un visiteur non connecté ; ailleurs, la route suivante s'applique inchangée.
  { path: '', pathMatch: 'full', canMatch: [publicLandingGuard], loadComponent: loadLandingPage },
  { path: 'accueil', loadComponent: loadLandingPage },
  {
    path: '',
    canActivate: [authenticatedGuard],
    loadComponent: () => import('./layout/tabs.page').then((m) => m.TabsPage),
    children: [
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard.page').then(
            (m) => m.DashboardPage,
          ),
      },
      {
        path: 'surveys',
        loadComponent: () =>
          import('./features/surveys/survey-list.page').then(
            (m) => m.SurveyListPage,
          ),
      },
      {
        path: 'plants',
        loadComponent: () =>
          import('./features/plants/plants.page').then((m) => m.PlantsPage),
      },
      {
        path: 'analysis',
        loadComponent: () =>
          import('./features/science/science.page').then((m) => m.SciencePage),
      },
      {
        // Ouverte depuis le menu ⋮ du profil ; l'onglet « Plus » a disparu.
        path: 'sync',
        loadComponent: () =>
          import('./features/sync/sync.page').then((m) => m.SyncPage),
      },
      { path: 'more', redirectTo: 'profile', pathMatch: 'full' },
      {
        path: 'profile',
        loadComponent: () =>
          import('./features/profile/profile.page').then((m) => m.ProfilePage),
      },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },
  {
    path: 'auth/login',
    canActivate: [anonymousGuard],
    loadComponent: () =>
      import('./features/auth/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'auth/register',
    canActivate: [anonymousGuard],
    loadComponent: () =>
      import('./features/auth/register.page').then((m) => m.RegisterPage),
  },
  {
    path: 'profile/edit',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/profile/profile-edit.page').then(
        (m) => m.ProfileEditPage,
      ),
  },
  {
    path: 'plants/:id',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/plants/plant-detail.page').then(
        (m) => m.PlantDetailPage,
      ),
  },
  {
    path: 'catalog-admin',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/plants/catalog-admin.page').then(
        (m) => m.CatalogAdminPage,
      ),
  },
  {
    path: 'accreditations',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/profile/accreditations.page').then(
        (m) => m.AccreditationsPage,
      ),
  },
  {
    path: 'statistics',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/statistics/statistics.page').then((m) => m.StatisticsPage),
  },
  {
    path: 'literature',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/statistics/literature-comparison.page').then((m) => m.LiteratureComparisonPage),
  },
  {
    path: 'terms-admin',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/admin/terms-admin.page').then((m) => m.TermsAdminPage),
  },
  {
    path: 'normalization',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/admin/normalization-review.page').then((m) => m.NormalizationReviewPage),
  },
  {
    path: 'localities-admin',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/admin/localities-admin.page').then((m) => m.LocalitiesAdminPage),
  },
  {
    path: 'data-export',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/data/data-export.page').then((m) => m.DataExportPage),
  },
  {
    path: 'surveys/new',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/surveys/survey-form.page').then(
        (m) => m.SurveyFormPage,
      ),
  },
  {
    path: 'surveys/:id/edit',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/surveys/survey-form.page').then(
        (m) => m.SurveyFormPage,
      ),
  },
  {
    path: 'surveys/:surveyId/observations/new',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/observations/observation-form.page').then(
        (m) => m.ObservationFormPage,
      ),
  },
  {
    path: 'surveys/:surveyId/observations/:observationId/edit',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/observations/observation-form.page').then(
        (m) => m.ObservationFormPage,
      ),
  },
  {
    path: 'surveys/:id',
    canActivate: [authenticatedGuard],
    loadComponent: () =>
      import('./features/surveys/survey-detail.page').then(
        (m) => m.SurveyDetailPage,
      ),
  },
  {
    // Console d'administration (ADR-0032) : web seulement, administrateur seulement. `canMatch` et non `canActivate` :
    // hors de ces conditions la route ne correspond pas, et la route universelle ci-dessous prend le relais, comme
    // pour une adresse inconnue. Le serveur protège réellement les données ; ceci n'est qu'un confort d'interface.
    path: 'tranquil',
    canMatch: [tranquilGuard],
    loadComponent: () => import('./features/tranquil/tranquil.page').then((m) => m.TranquilPage),
    children: [
      {
        path: '',
        pathMatch: 'full',
        loadComponent: () =>
          import('./features/tranquil/tranquil-overview.component').then((m) => m.TranquilOverviewComponent),
      },
      {
        path: 'comptes',
        loadComponent: () =>
          import('./features/tranquil/tranquil-accounts.component').then((m) => m.TranquilAccountsComponent),
      },
      {
        path: 'revues',
        loadComponent: () =>
          import('./features/tranquil/tranquil-reviews.component').then((m) => m.TranquilReviewsComponent),
      },
      {
        path: 'calcul',
        loadComponent: () =>
          import('./features/tranquil/tranquil-compute.component').then((m) => m.TranquilComputeComponent),
      },
      {
        path: 'synchronisation',
        loadComponent: () =>
          import('./features/tranquil/tranquil-sync.component').then((m) => m.TranquilSyncComponent),
      },
      {
        path: 'journal',
        loadComponent: () =>
          import('./features/tranquil/tranquil-audit.component').then((m) => m.TranquilAuditComponent),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
    pathMatch: 'full',
  },
];
