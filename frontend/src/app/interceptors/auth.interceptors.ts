import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth';
import { SchoolContextService } from '../services/school-context';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const authService = inject(AuthService);
  const schoolContext = inject(SchoolContextService);
  const router = inject(Router);
  const token = authService.getToken();

  if (token && !authService.isTokenOffline()) {
    const escuelaId = authService.isSuperAdmin() ? schoolContext.escuelaId() : null;
    const clonedRequest = req.clone({
      setHeaders: {
        Authorization: `Bearer ${token}`,
        ...(escuelaId ? { 'X-Escuela-Id': String(escuelaId) } : {}),
      }
    });
    return next(clonedRequest).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401) {
          authService.logout();
        }
        return throwError(() => error);
      })
    );
  }

  return next(req);
};