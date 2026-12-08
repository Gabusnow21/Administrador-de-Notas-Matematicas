import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { Dashboard } from './dashboard';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';

describe('Dashboard', () => {
  let component: Dashboard;
  let fixture: ComponentFixture<Dashboard>;

  beforeEach(async () => {
    // El componente usa el global `bootstrap` de Bootstrap JS (no disponible en jsdom).
    (globalThis as Record<string, unknown>)['bootstrap'] = {
      Modal: class {
        hide() {}
        show() {}
        toggle() {}
      },
    };

    await TestBed.configureTestingModule({
      imports: [Dashboard],
      providers: [provideHttpClient(), provideRouter([])]
    })
    .compileComponents();

    fixture = TestBed.createComponent(Dashboard);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('muestra el error de carga y permite reintentar', () => {
    (component as unknown as Record<string, unknown>)['gradoService'] = {
      getGrados: () => throwError(() => new Error('500')),
    };

    component.cargarGrados();
    expect(component.loading).toBe(false);
    expect(component.errorCarga).toContain('No se pudieron cargar los grados');

    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-error-display')).toBeTruthy();
    expect(host.textContent).toContain('Reintentar');

    (component as unknown as Record<string, unknown>)['gradoService'] = {
      getGrados: () => of([{ id: 1, nivel: '9no', seccion: 'A', anioEscolar: 2026 }]),
    };
    host.querySelector<HTMLButtonElement>('app-error-display button')?.click();
    fixture.detectChanges();

    expect(component.errorCarga).toBeNull();
    expect(component.grados.length).toBe(1);
  });
});
