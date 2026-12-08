import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';

export const THEME_STORAGE_KEY = 'edumath:theme';

export type ThemeMode = 'light' | 'dark' | 'system';
export type ResolvedTheme = 'light' | 'dark';
export type PaletteId = 'pizarra' | 'cuaderno' | 'lapiz' | 'uva' | 'grafito' | 'oceano';

export interface PaletteChrome {
  navbar: string;
  sidebar: string;
}

export interface ThemePalette {
  id: PaletteId;
  label: string;
  description: string;
  icon: string;
  light: PaletteChrome;
  dark: PaletteChrome;
}

/**
 * Presets escolares para navbar + sidebar. El contenido (cards, tablas,
 * formularios) no cambia con la paleta: solo `data-theme` claro/oscuro.
 * Los valores `dark` son variantes apenas más profundas para que el
 * chrome no compita con las superficies oscuras.
 */
export const THEME_PALETTES: readonly ThemePalette[] = [
  {
    id: 'pizarra',
    label: 'Pizarra',
    description: 'Verde pizarrón',
    icon: 'bi-easel-fill',
    light: { navbar: '#2f5d50', sidebar: '#264a40' },
    dark: { navbar: '#22483d', sidebar: '#1b3830' },
  },
  {
    id: 'cuaderno',
    label: 'Cuaderno',
    description: 'Forro azul clásico',
    icon: 'bi-journal-fill',
    light: { navbar: '#1e3c72', sidebar: '#17305c' },
    dark: { navbar: '#162a4f', sidebar: '#122541' },
  },
  {
    id: 'lapiz',
    label: 'Lápiz',
    description: 'Madera y terracota',
    icon: 'bi-pencil-fill',
    light: { navbar: '#b45309', sidebar: '#92400e' },
    dark: { navbar: '#92400e', sidebar: '#78350f' },
  },
  {
    id: 'uva',
    label: 'Uva',
    description: 'Morado escolar',
    icon: 'bi-palette-fill',
    light: { navbar: '#5b21b6', sidebar: '#4c1d95' },
    dark: { navbar: '#4c1d95', sidebar: '#3b1273' },
  },
  {
    id: 'grafito',
    label: 'Grafito',
    description: 'Lápiz grafito',
    icon: 'bi-circle-fill',
    light: { navbar: '#1f2937', sidebar: '#111827' },
    dark: { navbar: '#111827', sidebar: '#0b1220' },
  },
  {
    id: 'oceano',
    label: 'Océano',
    description: 'Témpera azul-verde',
    icon: 'bi-droplet-fill',
    light: { navbar: '#0f766e', sidebar: '#115e59' },
    dark: { navbar: '#0b4f4a', sidebar: '#083f3a' },
  },
] as const;

export const DEFAULT_PALETTE_ID: PaletteId = 'cuaderno';

export interface ThemeState {
  mode: ThemeMode;
  palette: PaletteId;
  separateChrome: boolean;
  navbarColor: string | null;
  sidebarColor: string | null;
}

const DEFAULT_STATE: ThemeState = {
  mode: 'system',
  palette: DEFAULT_PALETTE_ID,
  separateChrome: false,
  navbarColor: null,
  sidebarColor: null,
};

const MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];
const PALETTE_IDS: readonly PaletteId[] = THEME_PALETTES.map((p) => p.id);

/** Normaliza `#rgb` / `#rrggbb` a `#rrggbb` en minúsculas. Devuelve null si no es válido. */
export function normalizeHexColor(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(trimmed)) return trimmed;
  if (/^#[0-9a-f]{3}$/.test(trimmed)) {
    return `#${trimmed[1]}${trimmed[1]}${trimmed[2]}${trimmed[2]}${trimmed[3]}${trimmed[3]}`;
  }
  return null;
}

/** Luminancia relativa WCAG (0 = negro, 1 = blanco). */
export function relativeLuminance(hex: string): number {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return 0;
  const channel = (start: number) => {
    const srgb = parseInt(normalized.slice(start, start + 2), 16) / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

/** Texto legible sobre un fondo: blanco salvo en fondos muy claros. */
export function foregroundForColor(hex: string): string {
  return relativeLuminance(hex) > 0.35 ? '#111827' : '#ffffff';
}

/** Ratio de contraste WCAG entre dos colores (1 = idénticos, 21 = blanco/negro). */
export function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

/** Mezcla `hex` con `target` en `percent` (0-100) hacia el target. */
export function mixHexColor(hex: string, target: string, percent: number): string {
  const from = normalizeHexColor(hex);
  const to = normalizeHexColor(target);
  if (!from || !to) return from ?? hex;
  const amount = Math.min(100, Math.max(0, percent)) / 100;
  const mix = (start: number) => {
    const a = parseInt(from.slice(start, start + 2), 16);
    const b = parseInt(to.slice(start, start + 2), 16);
    return Math.round(a + (b - a) * amount);
  };
  const part = (start: number) => mix(start).toString(16).padStart(2, '0');
  return `#${part(1)}${part(3)}${part(5)}`;
}

export function getPalette(id: PaletteId): ThemePalette {
  return THEME_PALETTES.find((p) => p.id === id) ?? THEME_PALETTES[1];
}

function sanitizeState(raw: unknown): ThemeState {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_STATE };
  const value = raw as Partial<ThemeState>;
  return {
    mode: MODES.includes(value.mode as ThemeMode) ? (value.mode as ThemeMode) : DEFAULT_STATE.mode,
    palette: PALETTE_IDS.includes(value.palette as PaletteId)
      ? (value.palette as PaletteId)
      : DEFAULT_STATE.palette,
    separateChrome: value.separateChrome === true,
    navbarColor: normalizeHexColor(value.navbarColor),
    sidebarColor: normalizeHexColor(value.sidebarColor),
  };
}

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly isBrowser = isPlatformBrowser(this.platformId);

  private readonly modeSignal = signal<ThemeMode>(DEFAULT_STATE.mode);
  private readonly paletteSignal = signal<PaletteId>(DEFAULT_STATE.palette);
  private readonly separateChromeSignal = signal<boolean>(DEFAULT_STATE.separateChrome);
  private readonly navbarColorSignal = signal<string | null>(null);
  private readonly sidebarColorSignal = signal<string | null>(null);
  private readonly systemDarkSignal = signal<boolean>(false);

  readonly mode = this.modeSignal.asReadonly();
  readonly palette = this.paletteSignal.asReadonly();
  readonly separateChrome = this.separateChromeSignal.asReadonly();
  readonly navbarColor = this.navbarColorSignal.asReadonly();
  readonly sidebarColor = this.sidebarColorSignal.asReadonly();
  readonly systemPrefersDark = this.systemDarkSignal.asReadonly();

  readonly resolvedMode = computed<ResolvedTheme>(() => {
    const mode = this.modeSignal();
    return mode === 'system' ? (this.systemDarkSignal() ? 'dark' : 'light') : mode;
  });

  readonly currentPalette = computed<ThemePalette>(() => getPalette(this.paletteSignal()));

  /** Color efectivo de la navbar (personalizado si está activado, si no el del preset). */
  readonly resolvedNavbarColor = computed<string>(() => {
    if (this.separateChromeSignal() && this.navbarColorSignal()) return this.navbarColorSignal()!;
    return this.currentPalette()[this.resolvedMode()].navbar;
  });

  readonly resolvedSidebarColor = computed<string>(() => {
    if (this.separateChromeSignal() && this.sidebarColorSignal()) return this.sidebarColorSignal()!;
    return this.currentPalette()[this.resolvedMode()].sidebar;
  });

  constructor() {
    if (!this.isBrowser) return;
    this.loadInitialState();
    this.systemDarkSignal.set(this.readSystemPrefersDark());
    this.listenSystemTheme();
    this.applyToDocument();
  }

  setMode(mode: ThemeMode): void {
    this.modeSignal.set(mode);
    this.persistAndApply();
  }

  setPalette(palette: PaletteId): void {
    if (!PALETTE_IDS.includes(palette)) return;
    this.paletteSignal.set(palette);
    this.persistAndApply();
  }

  /**
   * Seleccionar un preset desde la UI. Si la personalización separada está
   * activa, los colores custom se actualizan a los del nuevo preset para
   * que el swatch siempre tenga efecto visible.
   */
  selectPalette(palette: PaletteId): void {
    if (!PALETTE_IDS.includes(palette)) return;
    this.paletteSignal.set(palette);
    if (this.separateChromeSignal()) {
      const chrome = getPalette(palette)[this.resolvedMode()];
      this.navbarColorSignal.set(chrome.navbar);
      this.sidebarColorSignal.set(chrome.sidebar);
    }
    this.persistAndApply();
  }

  setSeparateChrome(separate: boolean): void {
    this.separateChromeSignal.set(separate);
    // Al activar por primera vez, precargar los colores del preset para que
    // los color pickers (Fase 2) nazcan con el color ya aplicado.
    if (separate) {
      const chrome = this.currentPalette()[this.resolvedMode()];
      if (!this.navbarColorSignal()) this.navbarColorSignal.set(chrome.navbar);
      if (!this.sidebarColorSignal()) this.sidebarColorSignal.set(chrome.sidebar);
    }
    this.persistAndApply();
  }

  setNavbarColor(color: string | null): void {
    this.navbarColorSignal.set(normalizeHexColor(color));
    this.persistAndApply();
  }

  setSidebarColor(color: string | null): void {
    this.sidebarColorSignal.set(normalizeHexColor(color));
    this.persistAndApply();
  }

  /** Vuelve a los colores del preset (limpia la personalización avanzada). */
  resetCustomColors(): void {
    this.navbarColorSignal.set(null);
    this.sidebarColorSignal.set(null);
    this.separateChromeSignal.set(false);
    this.persistAndApply();
  }

  /** Reaplica el tema actual al DOM (útil tras hidratación SSR). */
  refresh(): void {
    if (!this.isBrowser) return;
    this.systemDarkSignal.set(this.readSystemPrefersDark());
    this.applyToDocument();
  }

  private persistAndApply(): void {
    this.persist();
    if (this.isBrowser) this.applyToDocument();
  }

  private persist(): void {
    if (!this.isBrowser) return;
    try {
      const state: ThemeState = {
        mode: this.modeSignal(),
        palette: this.paletteSignal(),
        separateChrome: this.separateChromeSignal(),
        navbarColor: this.navbarColorSignal(),
        sidebarColor: this.sidebarColorSignal(),
      };
      this.document.defaultView?.localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // localStorage puede fallar (modo privado, cuota): el tema sigue en memoria.
    }
  }

  private loadInitialState(): void {
    try {
      const raw = this.document.defaultView?.localStorage.getItem(THEME_STORAGE_KEY);
      if (!raw) return;
      const state = sanitizeState(JSON.parse(raw) as unknown);
      this.modeSignal.set(state.mode);
      this.paletteSignal.set(state.palette);
      this.separateChromeSignal.set(state.separateChrome);
      this.navbarColorSignal.set(state.navbarColor);
      this.sidebarColorSignal.set(state.sidebarColor);
    } catch {
      // JSON corrupto o storage bloqueado: se queda el default (system/cuaderno).
    }
  }

  private readSystemPrefersDark(): boolean {
    try {
      return this.document.defaultView?.matchMedia('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  }

  private listenSystemTheme(): void {
    try {
      const media = this.document.defaultView?.matchMedia('(prefers-color-scheme: dark)');
      media?.addEventListener?.('change', (event) => {
        this.systemDarkSignal.set(event.matches);
        if (this.modeSignal() === 'system') this.applyToDocument();
      });
    } catch {
      // jsdom/entornos sin matchMedia: sin listener, el default es claro.
    }
  }

  private applyToDocument(): void {
    const root = this.document.documentElement;
    const resolved = this.resolvedMode();
    const navbarBg = this.resolvedNavbarColor();
    const sidebarBg = this.resolvedSidebarColor();
    const navbarFg = foregroundForColor(navbarBg);
    const sidebarFg = foregroundForColor(sidebarBg);
    // Hover/activo se derivan mezclando hacia el color de texto: sobre fondos
    // oscuros aclaran y sobre fondos claros (color personalizado) oscurecen.
    const navbarHoverBg = mixHexColor(navbarBg, navbarFg, 14);
    const sidebarHoverBg = mixHexColor(sidebarBg, sidebarFg, 10);
    const sidebarActiveBg = mixHexColor(sidebarBg, sidebarFg, 18);

    root.dataset['theme'] = resolved;
    root.dataset['bsTheme'] = resolved;
    root.style.colorScheme = resolved;
    root.style.setProperty('--navbar-bg', navbarBg);
    root.style.setProperty('--navbar-fg', navbarFg);
    root.style.setProperty('--navbar-hover-bg', navbarHoverBg);
    root.style.setProperty('--sidebar-bg', sidebarBg);
    root.style.setProperty('--sidebar-fg', sidebarFg);
    root.style.setProperty('--sidebar-link-color', mixHexColor(sidebarBg, sidebarFg, 72));
    root.style.setProperty('--sidebar-link-hover-color', sidebarFg);
    root.style.setProperty('--sidebar-link-hover-bg', sidebarHoverBg);
    root.style.setProperty('--sidebar-link-active-bg', sidebarActiveBg);
    root.style.setProperty('--sidebar-active-border', sidebarFg);

    this.upsertThemeColorMeta(navbarBg);
  }

  private upsertThemeColorMeta(color: string): void {
    let meta = this.document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) {
      meta = this.document.createElement('meta');
      meta.name = 'theme-color';
      this.document.head?.appendChild(meta);
    }
    meta.content = color;
  }
}
