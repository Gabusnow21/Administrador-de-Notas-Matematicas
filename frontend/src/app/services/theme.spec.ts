import { TestBed } from '@angular/core/testing';

import {
  THEME_PALETTES,
  THEME_STORAGE_KEY,
  ThemeService,
  contrastRatio,
  foregroundForColor,
  mixHexColor,
  normalizeHexColor,
} from './theme';

describe('ThemeService', () => {
  let service: ThemeService;
  const root = document.documentElement;

  beforeEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    root.removeAttribute('data-theme');
    root.removeAttribute('data-bs-theme');
    TestBed.configureTestingModule({});
    service = TestBed.inject(ThemeService);
  });

  afterEach(() => {
    localStorage.removeItem(THEME_STORAGE_KEY);
    root.removeAttribute('data-theme');
    root.removeAttribute('data-bs-theme');
    root.removeAttribute('style');
  });

  it('defaults to system mode with the cuaderno palette', () => {
    expect(service.mode()).toBe('system');
    expect(service.palette()).toBe('cuaderno');
    // jsdom no implementa matchMedia: "system" resuelve a claro.
    expect(service.resolvedMode()).toBe('light');
    expect(service.resolvedNavbarColor()).toBe('#1e3c72');
    expect(service.resolvedSidebarColor()).toBe('#17305c');
  });

  it('applies dark mode to <html> including Bootstrap theme', () => {
    service.setMode('dark');
    expect(service.resolvedMode()).toBe('dark');
    expect(root.dataset['theme']).toBe('dark');
    expect(root.dataset['bsTheme']).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
    // Variante oscura del preset cuaderno.
    expect(root.style.getPropertyValue('--navbar-bg')).toBe('#162a4f');
    expect(root.style.getPropertyValue('--sidebar-bg')).toBe('#122541');
  });

  it('persists the state in localStorage', () => {
    service.setMode('dark');
    service.setPalette('pizarra');
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    expect(raw).toBeTruthy();
    const persisted = JSON.parse(raw!) as Record<string, unknown>;
    expect(persisted['mode']).toBe('dark');
    expect(persisted['palette']).toBe('pizarra');
  });

  it('loads the persisted state on startup', () => {
    localStorage.setItem(
      THEME_STORAGE_KEY,
      JSON.stringify({
        mode: 'dark',
        palette: 'uva',
        separateChrome: true,
        navbarColor: '#123456',
        sidebarColor: '#abcdef',
      }),
    );
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const loaded = TestBed.inject(ThemeService);

    expect(loaded.mode()).toBe('dark');
    expect(loaded.resolvedMode()).toBe('dark');
    expect(loaded.palette()).toBe('uva');
    expect(loaded.resolvedNavbarColor()).toBe('#123456');
    expect(loaded.resolvedSidebarColor()).toBe('#abcdef');
  });

  it('ignores corrupted persisted state', () => {
    localStorage.setItem(THEME_STORAGE_KEY, '{not json');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const loaded = TestBed.inject(ThemeService);
    expect(loaded.mode()).toBe('system');
    expect(loaded.palette()).toBe('cuaderno');
  });

  it('uses custom chrome colors only when separateChrome is on', () => {
    service.setPalette('pizarra');
    service.setNavbarColor('#ffc107');
    // Sin activar el modo separado, manda el preset.
    expect(service.resolvedNavbarColor()).toBe('#2f5d50');

    service.setSeparateChrome(true);
    service.setNavbarColor('#ffc107');
    service.setSidebarColor('#123456');
    expect(service.resolvedNavbarColor()).toBe('#ffc107');
    expect(service.resolvedSidebarColor()).toBe('#123456');
    // Fondo claro => texto oscuro automáticamente.
    expect(root.style.getPropertyValue('--navbar-fg')).toBe('#111827');
  });

  it('preloads preset colors when enabling separateChrome', () => {
    service.setPalette('oceano');
    service.setSeparateChrome(true);
    expect(service.navbarColor()).toBe('#0f766e');
    expect(service.sidebarColor()).toBe('#115e59');
  });

  it('selectPalette updates custom colors while separateChrome is on', () => {
    service.setSeparateChrome(true);
    service.setNavbarColor('#ff0000');
    service.setSidebarColor('#00ff00');

    service.selectPalette('uva');

    expect(service.palette()).toBe('uva');
    expect(service.navbarColor()).toBe('#5b21b6');
    expect(service.sidebarColor()).toBe('#4c1d95');
    expect(service.resolvedNavbarColor()).toBe('#5b21b6');
  });

  it('falls back to the preset when a custom color is invalid', () => {
    service.setSeparateChrome(true);
    service.setNavbarColor('not-a-color');
    expect(service.navbarColor()).toBeNull();
    expect(service.resolvedNavbarColor()).toBe('#1e3c72');
  });

  it('resetCustomColors returns to the preset', () => {
    service.setSeparateChrome(true);
    service.setNavbarColor('#ffc107');
    service.resetCustomColors();
    expect(service.separateChrome()).toBe(false);
    expect(service.navbarColor()).toBeNull();
    expect(service.resolvedNavbarColor()).toBe('#1e3c72');
  });
});

describe('theme color helpers', () => {
  it('normalizes hex colors', () => {
    expect(normalizeHexColor('#ABC')).toBe('#aabbcc');
    expect(normalizeHexColor(' #A1B2C3 ')).toBe('#a1b2c3');
    expect(normalizeHexColor('blue')).toBeNull();
    expect(normalizeHexColor(null)).toBeNull();
  });

  it('picks a readable foreground', () => {
    expect(foregroundForColor('#1e3c72')).toBe('#ffffff');
    expect(foregroundForColor('#ffc107')).toBe('#111827');
    expect(foregroundForColor('#ffffff')).toBe('#111827');
  });

  it('every school palette meets WCAG AA contrast on navbar and sidebar', () => {
    for (const palette of THEME_PALETTES) {
      for (const mode of ['light', 'dark'] as const) {
        for (const chrome of ['navbar', 'sidebar'] as const) {
          const bg = palette[mode][chrome];
          const ratio = contrastRatio(bg, foregroundForColor(bg));
          expect(ratio, `${palette.id}/${mode}/${chrome} ${bg}`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it('mixes colors', () => {
    expect(mixHexColor('#000000', '#ffffff', 50)).toBe('#808080');
    expect(mixHexColor('#123456', '#ffffff', 0)).toBe('#123456');
    expect(mixHexColor('#123456', '#ffffff', 100)).toBe('#ffffff');
  });
});
