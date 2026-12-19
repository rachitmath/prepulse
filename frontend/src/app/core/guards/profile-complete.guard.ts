import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { map, catchError, of } from 'rxjs';
import { AuthService } from '../services/auth.service';

export const profileCompleteGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const current = auth.user();

  if (current && current.profileCompleted) {
    return true;
  }

  if (current && current.profileCompleted === false) {
    return router.createUrlTree(['/profile-setup']);
  }

  return auth.refreshMe().pipe(
    map((user) =>
      user.profileCompleted ? true : router.createUrlTree(['/profile-setup']),
    ),
    catchError(() => of(router.createUrlTree(['/profile-setup']))),
  );
};
