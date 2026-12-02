import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guards';
import { Shell } from './layout/shell';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/login').then((m) => m.Login),
    title: 'Sign in · JobTrail',
  },
  {
    path: 'register',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/register').then((m) => m.Register),
    title: 'Sign up · JobTrail',
  },
  {
    path: '',
    component: Shell,
    canActivate: [authGuard],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      {
        path: 'dashboard',
        loadComponent: () => import('./features/dashboard/dashboard').then((m) => m.Dashboard),
        title: 'Dashboard · JobTrail',
      },
      // Feature pages are lazy-loaded so the initial bundle only contains the shell.
      {
        path: 'board',
        loadComponent: () => import('./features/board/board').then((m) => m.Board),
        title: 'Board · JobTrail',
      },
      {
        path: 'skills',
        loadComponent: () => import('./features/skills/skill-radar').then((m) => m.SkillRadar),
        title: 'Skill Radar · JobTrail',
      },
      {
        path: 'applications/new',
        loadComponent: () =>
          import('./features/applications/application-form').then((m) => m.ApplicationForm),
        title: 'New application · JobTrail',
      },
      {
        path: 'applications/:id',
        loadComponent: () =>
          import('./features/applications/application-detail').then((m) => m.ApplicationDetail),
        title: 'Application · JobTrail',
      },
      {
        path: 'applications/:id/edit',
        loadComponent: () =>
          import('./features/applications/application-form').then((m) => m.ApplicationForm),
        title: 'Edit application · JobTrail',
      },
    ],
  },
  { path: '**', redirectTo: '' },
];
