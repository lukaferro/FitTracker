import { Routes } from '@angular/router';
import { authGuard, guestOnlyGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [guestOnlyGuard],
    loadComponent: () =>
      import('./features/auth/login.component').then((m) => m.LoginComponent),
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'workout/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/workout/active-workout.component').then(
        (m) => m.ActiveWorkoutComponent
      ),
  },
  {
    path: 'stats',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/stats/stats.component').then((m) => m.StatsComponent),
  },
  {
    path: 'history',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/history/history.component').then(
        (m) => m.HistoryComponent
      ),
  },
  {
    path: 'character',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/character/character.component').then(
        (m) => m.CharacterComponent
      ),
  },
  {
    path: 'exercises',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./features/exercises/exercise-catalog.component').then(
        (m) => m.ExerciseCatalogComponent
      ),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
