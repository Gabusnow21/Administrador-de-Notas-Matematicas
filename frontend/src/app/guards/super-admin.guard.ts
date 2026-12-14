import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { AuthService } from '../services/auth';
import { ToastService } from '../services/toast.service';

export const superAdminGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);
  const toast = inject(ToastService);

  if (!authService.isLoggedIn()) {
    router.navigate(['/login']);
    return false;
  }

  if (authService.isSuperAdmin()) {
    return true;
  }

  toast.warning('Acceso denegado: se requieren permisos de SUPER_ADMIN.');
  router.navigate(['/dashboard']);
  return false;
};
