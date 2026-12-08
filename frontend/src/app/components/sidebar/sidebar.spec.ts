import { Component } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { SidebarComponent } from './sidebar';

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

  beforeEach(async () => {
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

  it('closes on route change on mobile', async () => {
    component.toggle();
    expect(component.isExpanded).toBe(true);
    await router.navigateByUrl('/a');
    expect(component.isExpanded).toBe(false);
    expect(document.body.style.overflow).toBe('');
  });
});
