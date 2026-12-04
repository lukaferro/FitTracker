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
    path: 'history',
    loadComponent: () =>
      import('./features/history/history.component').then(
        (m) => m.HistoryComponent
      ),
  },
  {
    path: '**',
    redirectTo: '',
  },
];
