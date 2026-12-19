import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

function getApiBaseUrl(): string {
  const raw =
    typeof window !== 'undefined'
      ? (window as unknown as Record<string, unknown>)['__PREPPULSE_API_URL__']
      : '';
  return typeof raw === 'string' ? raw.trim().replace(/\/+$/, '') : '';
}

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const token = auth.token();
  const isApiCall = req.url.startsWith('/api');
  const apiBase = getApiBaseUrl();

  let updatedReq = req;
  if (isApiCall) {
    const targetUrl = apiBase ? `${apiBase}${req.url}` : req.url;
    updatedReq = req.clone({
      url: targetUrl,
      ...(token
        ? {
            setHeaders: {
              Authorization: `Bearer ${token}`,
            },
          }
        : {}),
    });
  }

  return next(updatedReq).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && !req.url.includes('/api/auth/')) {
        auth.logout();
      }
      return throwError(() => err);
    }),
  );
};
