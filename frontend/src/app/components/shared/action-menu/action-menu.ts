import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  afterRenderEffect,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';
import { BottomSheetComponent } from '../bottom-sheet/bottom-sheet';

export interface ActionMenuItem {
  id: string;
  label: string;
  icon: string;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}

/**
 * Acciones agrupadas bajo un kebab: bottom sheet en móvil y popover flotante
 * en escritorio. El popover es `position: fixed` para no quedar recortado
 * dentro de tarjetas o contenedores `.table-responsive`.
 */
@Component({
  selector: 'app-action-menu',
  standalone: true,
  imports: [CommonModule, BottomSheetComponent],
  templateUrl: './action-menu.html',
  styleUrl: './action-menu.css',
})
export class ActionMenuComponent {
  private readonly document = inject(DOCUMENT);

  readonly items = input<readonly ActionMenuItem[]>([]);
  readonly label = input('Acciones');
  readonly menuTitle = input('');
  readonly selected = output<string>();

  readonly isOpen = signal(false);
  protected readonly mode = signal<'sheet' | 'popover'>('sheet');
  protected readonly popoverTop = signal(0);
  protected readonly popoverLeft = signal(0);
  protected readonly popoverWidth = 248;

  private readonly triggerRef = viewChild<ElementRef<HTMLButtonElement>>('trigger');
  private readonly popoverRef = viewChild<ElementRef<HTMLElement>>('popover');

  protected readonly enabledItems = computed(() => this.items().filter((item) => !item.disabled));

  constructor() {
    afterRenderEffect(() => {
      if (this.isOpen() && this.mode() === 'popover') {
        const first = this.popoverRef()?.nativeElement.querySelector<HTMLButtonElement>(
          '.action-menu-item:not(:disabled)',
        );
        first?.focus({ preventScroll: true });
      }
    });
  }

  toggle(): void {
    if (this.isOpen()) {
      this.close();
    } else {
      this.open();
    }
  }

  open(): void {
    const isDesktop = this.isDesktop();
    this.mode.set(isDesktop ? 'popover' : 'sheet');
    if (isDesktop) this.positionPopover();
    this.isOpen.set(true);
  }

  close(): void {
    const wasPopover = this.isOpen() && this.mode() === 'popover';
    this.isOpen.set(false);
    if (wasPopover) {
      queueMicrotask(() => this.triggerRef()?.nativeElement.focus({ preventScroll: true }));
    }
  }

  select(item: ActionMenuItem): void {
    if (item.disabled) return;
    this.selected.emit(item.id);
    this.close();
  }

  onMenuKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const buttons = Array.from(
      this.popoverRef()?.nativeElement.querySelectorAll<HTMLButtonElement>(
        '.action-menu-item:not(:disabled)',
      ) ?? [],
    );
    if (!buttons.length) return;
    const current = buttons.indexOf(this.document.activeElement as HTMLButtonElement);
    const delta = event.key === 'ArrowDown' ? 1 : -1;
    const next = (current + delta + buttons.length) % buttons.length;
    buttons[next].focus();
  }

  @HostListener('window:resize')
  onResize(): void {
    if (this.isOpen() && this.mode() === 'popover') this.close();
  }

  @HostListener('window:scroll')
  onScroll(): void {
    if (this.isOpen() && this.mode() === 'popover') this.close();
  }

  private positionPopover(): void {
    const trigger = this.triggerRef()?.nativeElement;
    const view = this.document.defaultView;
    if (!trigger || !view) return;
    const rect = trigger.getBoundingClientRect();
    const margin = 8;
    const width = Math.min(this.popoverWidth, view.innerWidth - margin * 2);
    const estimatedHeight = this.items().length * 44 + 12;
    const left = Math.min(
      Math.max(margin, rect.right - width),
      Math.max(margin, view.innerWidth - width - margin),
    );
    const below = rect.bottom + 6;
    const top =
      below + estimatedHeight <= view.innerHeight - margin
        ? below
        : Math.max(margin, rect.top - estimatedHeight - 6);
    this.popoverLeft.set(left);
    this.popoverTop.set(top);
  }

  private isDesktop(): boolean {
    try {
      const view = this.document.defaultView;
      if (typeof view?.matchMedia === 'function') {
        return view.matchMedia('(min-width: 768px)').matches;
      }
      return (view?.innerWidth ?? 0) >= 768;
    } catch {
      return false;
    }
  }
}
