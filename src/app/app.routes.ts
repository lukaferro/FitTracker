import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/home/home.component').then((m) => m.HomeComponent),
  },
  {
    path: 'workout/:id',
    loadComponent: () =>
      import('./features/workout/active-workout.component').then(
        (m) => m.ActiveWorkoutComponent
      ),
  },
  {
    path: 'stats',
    loadComponent: () =>
      import('./features/stats/stats.component').then((m) => m.StatsComponent),
  },
  {
    path: 'history',
    loadComponent: () =>
      import('./features/history/history.component').then(
        (m) => m.HistoryComponent
      ),
  },
  {
    path: 'character',
    loadComponent: () =>
      import('./features/character/character.component').then(
        (m) => m.CharacterComponent
      ),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
