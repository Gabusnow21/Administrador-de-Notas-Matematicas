import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export const SCHOOL_CONTEXT_STORAGE = 'edumath:escuela';

/**
 * Escuela activa elegida por un SUPER_ADMIN. Se envía al backend en la
 * cabecera {@code X-Escuela-Id} para acotar las consultas a ese tenant.
 */
@Injectable({ providedIn: 'root' })
export class SchoolContextService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly idSignal = signal<number | null>(this.leer());

  readonly escuelaId = this.idSignal.asReadonly();
  readonly activa = computed(() => this.idSignal() !== null);

  set(escuelaId: number | null): void {
    this.idSignal.set(escuelaId);
    if (!isPlatformBrowser(this.platformId)) return;
    try {
      if (escuelaId === null) {
        localStorage.removeItem(SCHOOL_CONTEXT_STORAGE);
      } else {
        localStorage.setItem(SCHOOL_CONTEXT_STORAGE, String(escuelaId));
      }
    } catch {
      // Sin storage: el contexto sigue en memoria.
    }
  }

  clear(): void {
    this.set(null);
  }

  private leer(): number | null {
    if (!isPlatformBrowser(this.platformId)) return null;
    try {
      const crudo = localStorage.getItem(SCHOOL_CONTEXT_STORAGE);
      const id = crudo ? Number(crudo) : NaN;
      return Number.isFinite(id) && id > 0 ? id : null;
    } catch {
      return null;
    }
  }
}
