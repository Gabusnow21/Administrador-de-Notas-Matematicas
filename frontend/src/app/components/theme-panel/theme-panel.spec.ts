import { ComponentFixture, TestBed } from '@angular/core/testing';

import { THEME_STORAGE_KEY, ThemeService } from '../../services/theme';
import { ThemePanelComponent } from './theme-panel';

describe('ThemePanelComponent', () => {
  let fixture: ComponentFixture<ThemePanelComponent>;
  let component: ThemePanelComponent;
  let service: ThemeService;
  const root = document.documentElement;

  const el = () => fixture.nativeElement as HTMLElement;

  async function openPanel(): Promise<void> {
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  function buttonByText(selector: string, text: string): HTMLButtonElement {
    const buttons = Array.from(el().querySelectorAll<HTMLButtonElement>(selector));
    const found = buttons.find((b) => b.textContent?.includes(text));
    if (!found) throw new Error(`Button "${text}" not found in ${selector}`);
    return found;
  }

  beforeEach(async () => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    TestBed.configureTestingModule({ imports: [ThemePanelComponent] });
    service = TestBed.inject(ThemeService);
    fixture = TestBed.createComponent(ThemePanelComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
    fixture.destroy();
    localStorage.removeItem(THEME_STORAGE_KEY);
    root.removeAttribute('data-theme');
    root.removeAttribute('data-bs-theme');
    root.removeAttribute('style');
    document.body.style.overflow = '';
  });

  it('renders nothing while closed', () => {
    expect(el().querySelector('.theme-panel')).toBeNull();
  });

  it('renders modes and the six school palettes when open', async () => {
    await openPanel();
    expect(el().querySelector('.theme-panel')).toBeTruthy();
    expect(el().querySelectorAll('.theme-mode-btn').length).toBe(3);
    expect(el().querySelectorAll('.theme-swatch').length).toBe(6);
    expect(el().textContent).toContain('Paleta escolar');
  });

  it('changes mode from the segmented control', async () => {
    await openPanel();
    buttonByText('.theme-mode-btn', 'Oscuro').click();
    fixture.detectChanges();
    expect(service.mode()).toBe('dark');
    expect(service.resolvedMode()).toBe('dark');
    expect(root.dataset['theme']).toBe('dark');

    buttonByText('.theme-mode-btn', 'Claro').click();
    expect(service.mode()).toBe('light');
    expect(root.dataset['theme']).toBe('light');
  });

  it('changes palette from a swatch', async () => {
    await openPanel();
    const swatch = el().querySelector<HTMLButtonElement>('[aria-label="Paleta Pizarra"]');
    expect(swatch).toBeTruthy();
    swatch!.click();
    fixture.detectChanges();
    expect(service.palette()).toBe('pizarra');
    expect(service.resolvedNavbarColor()).toBe('#2f5d50');
    expect(root.style.getPropertyValue('--navbar-bg')).toBe('#2f5d50');
  });

  it('reveals separate color inputs and applies custom colors', async () => {
    await openPanel();
    expect(el().querySelector('#themeNavbarColor')).toBeNull();

    const toggle = el().querySelector<HTMLInputElement>('#themeSeparateSwitch');
    expect(toggle).toBeTruthy();
    toggle!.checked = true;
    toggle!.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(service.separateChrome()).toBe(true);
    const navbarInput = el().querySelector<HTMLInputElement>('#themeNavbarColor');
    expect(navbarInput).toBeTruthy();

    navbarInput!.value = '#ffcc00';
    navbarInput!.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(service.navbarColor()).toBe('#ffcc00');
    expect(service.resolvedNavbarColor()).toBe('#ffcc00');
  });

  it('emits closed on close button click', async () => {
    await openPanel();
    let closed = false;
    component.closed.subscribe(() => {
      closed = true;
    });
    el().querySelector<HTMLButtonElement>('.theme-panel-close')!.click();
    expect(closed).toBe(true);
  });

  it('cierra al deslizar hacia abajo sobre el handle en móvil', async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    await openPanel();

    let closed = false;
    component.closed.subscribe(() => {
      closed = true;
    });

    const zone = el().querySelector('.theme-panel-handle-zone') as HTMLElement;
    const panel = el().querySelector('.theme-panel') as HTMLElement;
    const pointer = (type: string, clientY: number) => {
      const event = new Event(type, { bubbles: true });
      Object.assign(event, { clientY, pointerId: 1 });
      zone.dispatchEvent(event);
    };

    // Arrastre corto: sigue el dedo pero no cierra.
    pointer('pointerdown', 100);
    pointer('pointermove', 150);
    expect(panel.style.transform).toBe('translateY(50px)');
    pointer('pointerup', 150);
    expect(panel.style.transform).toBe('');
    expect(closed).toBe(false);

    // Arrastre largo: cierra.
    pointer('pointerdown', 100);
    pointer('pointermove', 210);
    pointer('pointerup', 210);
    expect(closed).toBe(true);
  });

  it('emits closed on Escape', async () => {
    await openPanel();
    let closed = false;
    component.closed.subscribe(() => {
      closed = true;
    });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed).toBe(true);
  });
});
