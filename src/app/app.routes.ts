import { Routes } from '@angular/router';
import { authenticatedGuard } from './core/guards/authenticated.guard';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./layout/tabs.page').then((m) => m.TabsPage),
    children: [
      { path: 'dashboard', loadComponent: () => import('./features/dashboard/dashboard.page').then((m) => m.DashboardPage) },
      { path: 'surveys', loadComponent: () => import('./features/surveys/survey-list.page').then((m) => m.SurveyListPage) },
      { path: 'plants', loadComponent: () => import('./features/placeholder/placeholder.page').then((m) => m.PlaceholderPage), data: { title: 'Plantes' } },
      { path: 'analysis', loadComponent: () => import('./features/placeholder/placeholder.page').then((m) => m.PlaceholderPage), data: { title: 'Analyse' } },
      { path: 'more', loadComponent: () => import('./features/sync/sync.page').then((m) => m.SyncPage) },
      { path: '', redirectTo: 'dashboard', pathMatch: 'full' },
    ],
  },
  { path: 'auth/login', loadComponent: () => import('./features/auth/login.page').then((m) => m.LoginPage) },
  { path: 'auth/register', loadComponent: () => import('./features/auth/register.page').then((m) => m.RegisterPage) },
  { path: 'profile', canActivate: [authenticatedGuard], loadComponent: () => import('./features/profile/profile.page').then((m) => m.ProfilePage) },
  { path: 'surveys/new', loadComponent: () => import('./features/surveys/survey-form.page').then((m) => m.SurveyFormPage) },
  { path: 'surveys/:id/edit', loadComponent: () => import('./features/surveys/survey-form.page').then((m) => m.SurveyFormPage) },
  { path: 'surveys/:surveyId/observations/new', loadComponent: () => import('./features/observations/observation-form.page').then((m) => m.ObservationFormPage) },
  { path: 'surveys/:surveyId/observations/:observationId/edit', loadComponent: () => import('./features/observations/observation-form.page').then((m) => m.ObservationFormPage) },
  { path: 'surveys/:id', loadComponent: () => import('./features/surveys/survey-detail.page').then((m) => m.SurveyDetailPage) },
  {
    path: '**',
    redirectTo: 'dashboard',
    pathMatch: 'full',
  },
];
