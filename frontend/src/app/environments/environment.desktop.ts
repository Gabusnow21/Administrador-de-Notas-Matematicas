export const environment = {
  production: false,
  // Dev desktop: backend local (Docker gestor_backend). El build de
  // producción (environment.desktop.prod.ts) apunta al VPS.
  apiUrl: 'http://localhost:8081/api',
  isDesktop: true,
};
