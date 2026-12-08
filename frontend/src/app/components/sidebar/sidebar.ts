import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  PLATFORM_ID,
  inject,
  output,
  viewChild,
} from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../../services/auth';

/** Preferencia del rail expandido en escritorio (en móvil el menú siempre arranca cerrado). */
export const SIDEBAR_EXPANDED_STORAGE_KEY = 'edumath:sidebar-expanded';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
})
export class SidebarComponent {
  public authService = inject(AuthService);

  /** El padre (Layout) abre el panel de Apariencia. */
  readonly themeRequested = output<void>();

  private readonly router = inject(Router);
  private readonly document = inject(DOCUMENT);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  isExpanded = false;
  private scrollLocked = false;
  private returnFocusTo: HTMLElement | null = null;
  private swipeStartX: number | null = null;
  private swipeDelta = 0;

  private readonly sidebarNavRef = viewChild<ElementRef<HTMLElement>>('sidebarNav');
  private readonly toggleButtonRef = viewChild<ElementRef<HTMLButtonElement>>('toggleButton');

  constructor() {
    // Restaurar el rail expandido solo en escritorio: en móvil el overlay
    // nunca debe aparecer abierto al cargar.
    if (this.isBrowser && !this.isMobileViewport()) {
      try {
        this.isExpanded = this.document.defaultView?.localStorage.getItem(SIDEBAR_EXPANDED_STORAGE_KEY) === 'true';
      } catch {
        /* storage bloqueado: arranca colapsado */
      }
    }
    // En móvil el menú es overlay: al cambiar de ruta se cierra solo.
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        if (this.isExpanded && this.isMobileViewport()) this.setExpanded(false);
      });
  }

  ngOnDestroy(): void {
    this.unlockScroll();
  }

  toggle() {
    this.setExpanded(!this.isExpanded);
  }

  close() {
    this.setExpanded(false);
  }

  /** Cierre al tocar un enlace del menú en móvil (también si la ruta no cambia). */
  onNavClick(event: MouseEvent): void {
    if (!this.isExpanded || !this.isMobileViewport()) return;
    if ((event.target as HTMLElement).closest('a')) this.setExpanded(false);
  }

  /** En móvil cierra el menú antes de abrir Apariencia (evita doble scroll-lock). */
  onThemeClick(): void {
    if (this.isMobileViewport()) this.setExpanded(false);
    this.themeRequested.emit();
  }

  onEscape(): void {
    if (this.isExpanded) this.setExpanded(false);
  }

  /**
   * Swipe hacia la izquierda sobre el menú abierto (móvil): el panel sigue
   * el dedo y soltar tras 70px lo cierra. El scroll vertical lo sigue
   * manejando el navegador (touch-action: pan-y en .sidebar).
   */
  onSwipeStart(event: PointerEvent): void {
    if (!this.isExpanded || !this.isMobileViewport()) return;
    this.swipeStartX = event.clientX;
    this.swipeDelta = 0;
  }

  onSwipeMove(event: PointerEvent): void {
    if (this.swipeStartX === null) return;
    this.swipeDelta = Math.min(0, event.clientX - this.swipeStartX);
    const nav = this.sidebarNavRef()?.nativeElement;
    if (nav) nav.style.transform = `translateX(${this.swipeDelta}px)`;
  }

  onSwipeEnd(): void {
    if (this.swipeStartX === null) return;
    const shouldClose = this.swipeDelta <= -70;
    this.swipeStartX = null;
    this.swipeDelta = 0;
    const nav = this.sidebarNavRef()?.nativeElement;
    if (nav) nav.style.transform = '';
    if (shouldClose) this.setExpanded(false);
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.isExpanded) return;
    if (event.key === 'Escape') {
      this.onEscape();
    } else if (event.key === 'Tab' && this.isMobileViewport()) {
      this.trapTab(event);
    }
  }

  private setExpanded(value: boolean): void {
    const wasExpanded = this.isExpanded;
    this.isExpanded = value;
    // Limpiar cualquier desplazamiento de swipe en curso.
    const nav = this.sidebarNavRef()?.nativeElement;
    if (nav) nav.style.transform = '';
    this.swipeStartX = null;
    this.swipeDelta = 0;
    if (!this.isBrowser) return;

    // Persistir solo cambios hechos en escritorio (el botón "Más" móvil no
    // debe pisar la preferencia del rail).
    if (!this.isMobileViewport()) {
      try {
        this.document.defaultView?.localStorage.setItem(SIDEBAR_EXPANDED_STORAGE_KEY, String(value));
      } catch {
        /* storage bloqueado: la preferencia queda en memoria */
      }
    }

    if (value && this.isMobileViewport()) {
      this.returnFocusTo = this.document.activeElement as HTMLElement | null;
      this.document.body.style.overflow = 'hidden';
      this.scrollLocked = true;
      // Llevar el foco al menú recién abierto (tras aplicar la clase expanded).
      queueMicrotask(() => this.toggleButtonRef()?.nativeElement.focus({ preventScroll: true }));
    } else {
      this.unlockScroll();
      if (wasExpanded && this.returnFocusTo) {
        const target = this.returnFocusTo;
        this.returnFocusTo = null;
        if (this.document.contains(target)) target.focus({ preventScroll: true });
      }
    }
  }

  /** Atrapa el Tab dentro del overlay móvil mientras está abierto. */
  private trapTab(event: KeyboardEvent): void {
    const nav = this.sidebarNavRef()?.nativeElement;
    if (!nav) return;
    // querySelectorAll con varios selectores no siempre devuelve el orden
    // del documento: se ordena explícitamente por posición en el DOM.
    const focusable = Array.from(
      nav.querySelectorAll<HTMLElement>('a[href], button:not(:disabled)'),
    ).sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = this.document.activeElement;
    if (event.shiftKey && (active === first || !nav.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !nav.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  private unlockScroll(): void {
    if (this.scrollLocked) {
      this.document.body.style.overflow = '';
      this.scrollLocked = false;
    }
  }

  private isMobileViewport(): boolean {
    if (!this.isBrowser) return false;
    const view = this.document.defaultView;
    // matchMedia puede no existir (tests): fallback a innerWidth.
    if (typeof view?.matchMedia === 'function') {
      try {
        return view.matchMedia('(max-width: 767.98px)').matches;
      } catch {
        /* sigue al fallback */
      }
    }
    return (view?.innerWidth ?? 0) < 768;
  }
}
