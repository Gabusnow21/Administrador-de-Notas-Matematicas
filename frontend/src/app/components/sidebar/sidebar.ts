import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Component, HostListener, PLATFORM_ID, inject, output } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AuthService } from '../../services/auth';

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

  constructor() {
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

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.isExpanded) this.setExpanded(false);
  }

  private setExpanded(value: boolean): void {
    this.isExpanded = value;
    if (!this.isBrowser) return;
    if (value && this.isMobileViewport()) {
      this.document.body.style.overflow = 'hidden';
      this.scrollLocked = true;
    } else {
      this.unlockScroll();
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
