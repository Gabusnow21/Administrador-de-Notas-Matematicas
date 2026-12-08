import {
  Component,
  ElementRef,
  HostListener,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  THEME_PALETTES,
  ThemeMode,
  ThemeService,
  foregroundForColor,
} from '../../services/theme';

interface PaletteOption {
  id: (typeof THEME_PALETTES)[number]['id'];
  label: string;
  description: string;
  icon: string;
  navbar: string;
  sidebar: string;
  foreground: string;
}

interface ModeOption {
  value: ThemeMode;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-theme-panel',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './theme-panel.html',
  styleUrl: './theme-panel.css',
})
export class ThemePanelComponent {
  protected readonly theme = inject(ThemeService);
  protected readonly foregroundForColor = foregroundForColor;

  /** Controlado por el padre (Layout): botón en navbar/sidebar/dropdown. */
  readonly open = input(false);
  readonly closed = output<void>();

  private readonly panelRef = viewChild<ElementRef<HTMLElement>>('panel');
  private readonly closeButtonRef = viewChild<ElementRef<HTMLButtonElement>>('closeButton');
  private returnFocusTo: HTMLElement | null = null;
  private dragStartY: number | null = null;
  private dragDelta = 0;

  protected readonly modes: readonly ModeOption[] = [
    { value: 'light', label: 'Claro', icon: 'bi-sun-fill' },
    { value: 'dark', label: 'Oscuro', icon: 'bi-moon-stars-fill' },
    { value: 'system', label: 'Automático', icon: 'bi-circle-half' },
  ];

  /** Swatches con los colores efectivos según el modo claro/oscuro actual. */
  protected readonly paletteOptions = computed<PaletteOption[]>(() => {
    const resolved = this.theme.resolvedMode();
    return THEME_PALETTES.map((palette) => {
      const chrome = palette[resolved];
      return {
        id: palette.id,
        label: palette.label,
        description: palette.description,
        icon: palette.icon,
        navbar: chrome.navbar,
        sidebar: chrome.sidebar,
        foreground: foregroundForColor(chrome.navbar),
      };
    });
  });

  constructor() {
    afterRenderEffect(() => {
      if (this.open()) {
        this.returnFocusTo = document.activeElement as HTMLElement | null;
        document.body.style.overflow = 'hidden';
        this.closeButtonRef()?.nativeElement.focus();
      } else {
        document.body.style.overflow = '';
        this.restoreFocus();
      }
    });
  }

  ngOnDestroy(): void {
    document.body.style.overflow = '';
    this.restoreFocus();
  }

  protected selectMode(mode: ThemeMode): void {
    this.theme.setMode(mode);
  }

  protected selectPalette(id: PaletteOption['id']): void {
    this.theme.selectPalette(id);
  }

  protected onSeparateToggle(event: Event): void {
    this.theme.setSeparateChrome((event.target as HTMLInputElement).checked);
  }

  protected onNavbarColor(event: Event): void {
    this.theme.setNavbarColor((event.target as HTMLInputElement).value);
  }

  protected onSidebarColor(event: Event): void {
    this.theme.setSidebarColor((event.target as HTMLInputElement).value);
  }

  protected resetColors(): void {
    this.theme.resetCustomColors();
  }

  protected close(): void {
    this.closed.emit();
  }

  /**
   * Swipe-down en la zona del handle (solo bottom sheet móvil): arrastrar
   * hacia abajo sigue el dedo y soltar tras >90px cierra el panel.
   */
  onDragStart(event: PointerEvent): void {
    if (!this.open() || !this.isMobileSheet()) return;
    this.dragStartY = event.clientY;
    this.dragDelta = 0;
    try {
      (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    } catch {
      /* puntero sintético o ya inactivo: el drag sigue por bubbling */
    }
    const panel = this.panelRef()?.nativeElement;
    if (panel) panel.style.transition = 'none';
  }

  onDragMove(event: PointerEvent): void {
    if (this.dragStartY === null) return;
    this.dragDelta = Math.max(0, event.clientY - this.dragStartY);
    const panel = this.panelRef()?.nativeElement;
    if (panel) panel.style.transform = `translateY(${this.dragDelta}px)`;
  }

  onDragEnd(): void {
    if (this.dragStartY === null) return;
    const shouldClose = this.dragDelta > 90;
    this.dragStartY = null;
    this.dragDelta = 0;
    const panel = this.panelRef()?.nativeElement;
    if (panel) {
      panel.style.transition = '';
      panel.style.transform = '';
    }
    if (shouldClose) this.close();
  }

  private isMobileSheet(): boolean {
    try {
      const view = document.defaultView;
      if (typeof view?.matchMedia === 'function') {
        return view.matchMedia('(max-width: 767.98px)').matches;
      }
      return (view?.innerWidth ?? 0) < 768;
    } catch {
      return false;
    }
  }

  @HostListener('document:keydown', ['$event'])
  protected onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.open()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    } else if (event.key === 'Tab') {
      this.trapTab(event);
    }
  }

  private trapTab(event: KeyboardEvent): void {
    const panel = this.panelRef()?.nativeElement;
    if (!panel) return;
    // Orden del documento garantizado (querySelectorAll puede agrupar por selector).
    const focusable = Array.from(
      panel.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    ).sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !panel.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  private restoreFocus(): void {
    const target = this.returnFocusTo;
    this.returnFocusTo = null;
    if (target && document.contains(target)) target.focus();
  }
}
