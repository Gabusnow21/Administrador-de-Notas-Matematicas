import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter, withHashLocation } from '@angular/router';
import { routes } from './app.routes';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { authInterceptor } from './interceptors/auth.interceptors';
import { ReactiveFormsModule } from '@angular/forms';
import { environment } from './environments/environment';
import { isTauriSync } from './utils/platform';

// En Tauri no hay servidor que resuelva rutas profundas: se usa hash
// (#/dashboard). En web se conserva PathLocationStrategy para no afectar SSR/SEO.
const useHashLocation = environment.isDesktop || isTauriSync();

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing : true }),
    provideRouter(routes, ...(useHashLocation ? [withHashLocation()] : [])),
    provideHttpClient(
     withInterceptors([authInterceptor])),
    ReactiveFormsModule // <--- Habilita formularios reactivos
  ]
};
