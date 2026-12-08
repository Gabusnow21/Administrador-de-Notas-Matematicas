import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { ActionMenuComponent, ActionMenuItem } from './action-menu';

const ITEMS: ActionMenuItem[] = [
  { id: 'subir', label: 'Subir', icon: 'bi-arrow-up' },
  { id: 'bajar', label: 'Bajar', icon: 'bi-arrow-down', disabled: true },
  { id: 'eliminar', label: 'Eliminar', icon: 'bi-trash', tone: 'danger' },
];

describe('ActionMenuComponent', () => {
  let fixture: ComponentFixture<ActionMenuComponent>;
  let component: ActionMenuComponent;

  const el = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ActionMenuComponent] }).compileComponents();
    fixture = TestBed.createComponent(ActionMenuComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('items', ITEMS);
    fixture.componentRef.setInput('label', 'Acciones del ítem');
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    document.body.style.overflow = '';
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
  });

  it('abre un bottom sheet con las acciones en móvil', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    el().querySelector<HTMLButtonElement>('.action-menu-trigger')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const menu = el().querySelector('[role="menu"]');
    expect(menu).toBeTruthy();
    expect(menu?.querySelectorAll('.action-menu-item').length).toBe(3);
    expect(menu?.textContent).toContain('Eliminar');
    expect(el().querySelector('.action-menu-popover')).toBeNull();
  });

  it('emite la acción seleccionada y no emite para ítems deshabilitados', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    const selected = vi.fn();
    component.selected.subscribe(selected);
    component.open();
    fixture.detectChanges();
    await fixture.whenStable();

    const buttons = Array.from(el().querySelectorAll<HTMLButtonElement>('.action-menu-item'));
    buttons[1].click();
    expect(selected).not.toHaveBeenCalled();

    buttons[0].click();
    expect(selected).toHaveBeenCalledWith('subir');
    expect(component.isOpen()).toBe(false);
  });

  it('usa un popover flotante en escritorio', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true });
    component.open();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const popover = el().querySelector('.action-menu-popover');
    expect(popover).toBeTruthy();
    expect(popover?.getAttribute('role')).toBe('menu');
    expect(el().querySelector('app-bottom-sheet [role="dialog"]')).toBeNull();
  });
});
