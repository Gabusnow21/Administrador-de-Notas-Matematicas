import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { BottomSheetComponent } from './bottom-sheet';

describe('BottomSheetComponent', () => {
  let fixture: ComponentFixture<BottomSheetComponent>;
  let component: BottomSheetComponent;

  const el = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [BottomSheetComponent] }).compileComponents();
    fixture = TestBed.createComponent(BottomSheetComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('title', 'Editar elemento');
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  afterEach(() => {
    fixture.destroy();
    document.body.style.overflow = '';
  });

  it('renderiza un diálogo accesible y bloquea el scroll', () => {
    const dialog = el().querySelector('[role="dialog"]');
    expect(dialog).toBeTruthy();
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(el().textContent).toContain('Editar elemento');
    expect(document.body.style.overflow).toBe('hidden');
  });

  it('emite closed con el botón cerrar y con Escape', () => {
    const closed = vi.fn();
    component.closed.subscribe(closed);

    el().querySelector<HTMLButtonElement>('.bottom-sheet-close')?.click();
    expect(closed).toHaveBeenCalledTimes(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('desbloquea el scroll al cerrar', async () => {
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.body.style.overflow).toBe('');
    expect(el().querySelector('.bottom-sheet')).toBeNull();
  });
});
