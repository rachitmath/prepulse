import { Routes } from '@angular/router';
import { authGuard } from './core/guards/auth.guard';
import { profileCompleteGuard } from './core/guards/profile-complete.guard';

export const routes: Routes = [
  {
    path: 'auth',
    loadComponent: () =>
      import('./pages/auth/auth.component').then((m) => m.AuthComponent),
  },
  {
    path: 'profile-setup',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/profile-setup/profile-setup.component').then(
        (m) => m.ProfileSetupComponent,
      ),
  },
  {
    path: 'dashboard',
    canActivate: [authGuard, profileCompleteGuard],
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component').then(
        (m) => m.DashboardComponent,
      ),
  },
  {
    path: 'interview/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/interview-room/interview-room.component').then(
        (m) => m.InterviewRoomComponent,
      ),
  },
  {
    path: 'report/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/report/report.component').then((m) => m.ReportComponent),
  },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: '**', redirectTo: 'dashboard' },
];
