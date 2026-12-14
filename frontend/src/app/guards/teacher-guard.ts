import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth';
import { ToastService } from '../services/toast.service';

export const teacherGuard: CanActivateFn = (route, state) => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);

  if (!authService.isLoggedIn()) {
    router.navigate(['/login']);
    return false;
  }

  if (authService.isTeacher() || authService.isAdmin() || authService.isSuperAdmin()) {
    return true;
  } else {
    toast.warning('Acceso denegado: Se requieren permisos de Profesor o Administrador.');
    router.navigate(['/dashboard']);
    return false;
  }
};
