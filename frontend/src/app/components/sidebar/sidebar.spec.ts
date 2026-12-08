import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SIDEBAR_EXPANDED_STORAGE_KEY, SidebarComponent } from './sidebar';

@Component({ selector: 'app-dummy-route', template: '' })
class DummyRouteComponent {}

describe('SidebarComponent (mobile behavior)', () => {
  let fixture: ComponentFixture<SidebarComponent>;
  let component: SidebarComponent;
  let router: Router;

  const originalInnerWidth = window.innerWidth;

  function setViewportWidth(width: number): void {
    Object.defineProperty(window, 'innerWidth', { value: width, configurable: true });
  }

  async function recreateAtWidth(width: number): Promise<void> {
    fixture.destroy();
    setViewportWidth(width);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideHttpClient(),
        provideRouter([
          { path: 'a', component: DummyRouteComponent },
          { path: '**', redirectTo: 'a' },
        ]),
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    localStorage.removeItem(SIDEBAR_EXPANDED_STORAGE_KEY);
    setViewportWidth(390);
    await TestBed.configureTestingModule({
      imports: [SidebarComponent],
      providers: [
        provideHttpClient(),
        provideRouter([
          { path: 'a', component: DummyRouteComponent },
          { path: '**', redirectTo: 'a' },
        ]),
      ],
    }).compileComponents();
    router = TestBed.inject(Router);
    fixture = TestBed.createComponent(SidebarComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    setViewportWidth(originalInnerWidth);
    document.body.style.overflow = '';
    localStorage.removeItem(SIDEBAR_EXPANDED_STORAGE_KEY);
  });

  it('locks body scroll while open on mobile and unlocks on toggle off', () => {
    component.toggle();
    expect(component.isExpanded).toBe(true);
    expect(document.body.style.overflow).toBe('hidden');

    component.toggle();
    expect(component.isExpanded).toBe(false);
    expect(document.body.style.overflow).toBe('');
  });

  it('does not lock scroll on desktop viewports', () => {
    setViewportWidth(1280);
    component.toggle();
    expect(component.isExpanded).toBe(true);
    expect(document.body.style.overflow).toBe('');

    setViewportWidth(390);
    component.close();
    expect(component.isExpanded).toBe(false);
  });

  it('closes on Escape', () => {
    component.toggle();
    component.onEscape();
    expect(component.isExpanded).toBe(false);
    expect(document.body.style.overflow).toBe('');
  });

  it('closes when a nav link is tapped on mobile', () => {
    component.toggle();
    const link = fixture.nativeElement.querySelector('a.nav-link') as HTMLElement;
    expect(link).toBeTruthy();
    component.onNavClick({ target: link } as unknown as MouseEvent);
    expect(component.isExpanded).toBe(false);
  });

  it('closes the menu before requesting the theme panel on mobile', () => {
    let emitted = false;
    component.themeRequested.subscribe(() => {
      emitted = true;
    });
    component.toggle();
    component.onThemeClick();
    expect(component.isExpanded).toBe(false);
    expect(emitted).toBe(true);
    expect(document.body.style.overflow).toBe('');
  });

  it('moves focus into the mobile menu and restores it on close', async () => {
    const trigger = document.createElement('button');
    document.body.appendChild(trigger);
    trigger.focus();
    expect(document.activeElement).toBe(trigger);

    component.toggle();
    await Promise.resolve();
    const toggleButton = fixture.nativeElement.querySelector(
      'button[aria-label="Toggle navigation menu"]',
    ) as HTMLElement;
    expect(document.activeElement).toBe(toggleButton);

    component.close();
    expect(document.activeElement).toBe(trigger);
    trigger.remove();
  });

  it('traps Tab at both ends while the mobile menu is open', () => {
    component.toggle();
    const focusable = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
        '.sidebar a[href], .sidebar button',
      ),
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    last.focus();
    const forward = new KeyboardEvent('keydown', { key: 'Tab', cancelable: true });
    component.onDocumentKeydown(forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(first);

    const backward = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      cancelable: true,
    });
    component.onDocumentKeydown(backward);
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);
  });

  it('restores the expanded rail on desktop but always starts closed on mobile', async () => {
    localStorage.setItem(SIDEBAR_EXPANDED_STORAGE_KEY, 'true');

    await recreateAtWidth(1280);
    expect(component.isExpanded).toBe(true);

    await recreateAtWidth(390);
    expect(component.isExpanded).toBe(false);
  });

  it('closes on swipe left and stays open on a short swipe', () => {
    const nav = fixture.nativeElement.querySelector('.sidebar') as HTMLElement;
    component.toggle();

    component.onSwipeStart({ clientX: 200 } as unknown as PointerEvent);
    component.onSwipeMove({ clientX: 180 } as unknown as PointerEvent);
    expect(nav.style.transform).toBe('translateX(-20px)');
    component.onSwipeEnd();
    expect(component.isExpanded).toBe(true);
    expect(nav.style.transform).toBe('');

    component.onSwipeStart({ clientX: 200 } as unknown as PointerEvent);
    component.onSwipeMove({ clientX: 110 } as unknown as PointerEvent);
    component.onSwipeEnd();
    expect(component.isExpanded).toBe(false);
  });

  it('closes on route change on mobile', async () => {
    component.toggle();
    expect(component.isExpanded).toBe(true);
    await router.navigateByUrl('/a');
    expect(component.isExpanded).toBe(false);
    expect(document.body.style.overflow).toBe('');
  });
});
