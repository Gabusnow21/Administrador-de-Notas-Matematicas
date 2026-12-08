import { CommonModule } from '@angular/common';
import {
  Component,
  ElementRef,
  HostListener,
  afterRenderEffect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { DOCUMENT } from '@angular/common';

let nextSheetId = 0;

/** Panel inferior reutilizable: hoja en móvil y drawer lateral en escritorio. */
@Component({
  selector: 'app-bottom-sheet',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './bottom-sheet.html',
  styleUrl: './bottom-sheet.css',
})
export class BottomSheetComponent {
  private readonly document = inject(DOCUMENT);

  readonly open = input(false);
  readonly title = input('');
  readonly description = input('');
  readonly closed = output<void>();

  protected readonly titleId = `bottom-sheet-title-${++nextSheetId}`;
  private readonly sheetRef = viewChild<ElementRef<HTMLElement>>('sheet');
  private readonly closeButtonRef = viewChild<ElementRef<HTMLButtonElement>>('closeButton');

  private returnFocusTo: HTMLElement | null = null;
  private previousBodyOverflow: string | null = null;
  private dragStartY: number | null = null;
  private dragDelta = 0;

  constructor() {
    afterRenderEffect(() => {
      if (this.open()) {
        this.returnFocusTo = this.document.activeElement as HTMLElement | null;
        this.lockScroll();
        this.closeButtonRef()?.nativeElement.focus({ preventScroll: true });
      } else {
        this.unlockScroll();
        this.restoreFocus();
      }
    });
  }

  ngOnDestroy(): void {
    this.unlockScroll();
  }

  close(): void {
    this.closed.emit();
  }

  onDragStart(event: PointerEvent): void {
    if (!this.open() || !this.isMobileSheet()) return;
    this.dragStartY = event.clientY;
    this.dragDelta = 0;
    try {
      (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
    } catch {
      // Puntero sintético o inactivo: el drag sigue por bubbling.
    }
    const sheet = this.sheetRef()?.nativeElement;
    if (sheet) sheet.style.transition = 'none';
  }

  onDragMove(event: PointerEvent): void {
    if (this.dragStartY === null) return;
    this.dragDelta = Math.max(0, event.clientY - this.dragStartY);
    const sheet = this.sheetRef()?.nativeElement;
    if (sheet) sheet.style.transform = `translateY(${this.dragDelta}px)`;
  }

  onDragEnd(): void {
    if (this.dragStartY === null) return;
    const shouldClose = this.dragDelta > 90;
    this.dragStartY = null;
    this.dragDelta = 0;
    const sheet = this.sheetRef()?.nativeElement;
    if (sheet) {
      sheet.style.transition = '';
      sheet.style.transform = '';
    }
    if (shouldClose) this.close();
  }

  @HostListener('document:keydown', ['$event'])
  onDocumentKeydown(event: KeyboardEvent): void {
    if (!this.open()) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
    } else if (event.key === 'Tab') {
      this.trapTab(event);
    }
  }

  private lockScroll(): void {
    if (this.previousBodyOverflow === null) {
      this.previousBodyOverflow = this.document.body.style.overflow;
    }
    this.document.body.style.overflow = 'hidden';
  }

  private unlockScroll(): void {
    if (this.previousBodyOverflow === null) return;
    this.document.body.style.overflow = this.previousBodyOverflow;
    this.previousBodyOverflow = null;
  }

  private restoreFocus(): void {
    const target = this.returnFocusTo;
    this.returnFocusTo = null;
    if (target && this.document.contains(target)) target.focus({ preventScroll: true });
  }

  private trapTab(event: KeyboardEvent): void {
    const sheet = this.sheetRef()?.nativeElement;
    if (!sheet) return;
    const focusable = Array.from(
      sheet.querySelectorAll<HTMLElement>(
        'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex]:not([tabindex="-1"])',
      ),
    ).sort((a, b) =>
      a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1,
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = this.document.activeElement;
    if (event.shiftKey && (active === first || !sheet.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !sheet.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  private isMobileSheet(): boolean {
    try {
      const view = this.document.defaultView;
      if (typeof view?.matchMedia === 'function') {
        return view.matchMedia('(max-width: 767.98px)').matches;
      }
      return (view?.innerWidth ?? 0) < 768;
    } catch {
      return false;
    }
  }
}
