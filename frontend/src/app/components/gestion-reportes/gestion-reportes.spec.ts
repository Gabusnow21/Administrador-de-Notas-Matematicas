import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';

import { GestionReportes } from './gestion-reportes';
import { CONFIGURACION_REPORTE_POR_DEFECTO } from '../../services/reporte-config.service';
import { GradoService } from '../../services/grado';
import { UsuarioService } from '../../services/usuario';
import { EscuelaService } from '../../services/escuela';
import { environment } from '../../environments/environment';

const URL_CONFIG = `${environment.apiUrl}/configuracion/reporte-boleta`;

const GRADOS = [{ id: 1, nivel: '7mo', seccion: 'A', anioEscolar: 2026 }];

describe('GestionReportes', () => {
  let component: GestionReportes;
  let fixture: ComponentFixture<GestionReportes>;
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GestionReportes],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter([]),
        // Stubs: evitan IndexedDB (no disponible en jsdom) y aíslan el HTTP.
        { provide: GradoService, useValue: { getGrados: () => of(GRADOS) } },
        {
          provide: EscuelaService,
          // Sin escuela propia: el editor cae a la plantilla global (comportamiento histórico).
          useValue: {
            listar: () => of([{ id: 1, nombre: 'Escuela A', codigo: 'A', activo: true }]),
            mia: () => throwError(() => new Error('sin escuela')),
          },
        },
        {
          provide: UsuarioService,
          useValue: {
            getTeachers: () => of([]),
            getMe: () => of({ id: 9, nombre: 'Docente', apellido: 'Prueba', username: 'docente@test.local', role: 'USER' }),
          },
        },
      ],
    }).compileComponents();

    httpMock = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GestionReportes);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    httpMock.verify();
  });

  /** Petición de plantilla para un ámbito concreto. */
  function esperarConfig(ambito = 'global') {
    return httpMock.expectOne(
      req => req.url === URL_CONFIG && req.params.get('ambito') === ambito
    );
  }

  async function cargarConfiguracion(): Promise<void> {
    fixture.detectChanges(); // ngOnInit: grados/docentes (stubs) -> plantilla
    // Los stubs resuelven en microtareas: se deja avanzar antes de esperar el GET.
    await new Promise(resolve => setTimeout(resolve, 0));
    esperarConfig().flush({});
    await new Promise(resolve => setTimeout(resolve, 0));
    fixture.detectChanges();
  }

  it('debería crearse', async () => {
    await cargarConfiguracion();
    expect(component).toBeTruthy();
    expect(component.cargando).toBe(false);
    expect(component.borrador.encabezado.titulo).toBe(CONFIGURACION_REPORTE_POR_DEFECTO.encabezado.titulo);
  });

  it('marca cambios y guarda la configuración válida', async () => {
    await cargarConfiguracion();

    component.borrador.encabezado.institucion = 'Nueva Institución';
    component.marcarSucio();
    expect(component.sucio).toBe(true);

    component.guardar();

    const peticion = esperarConfig();
    expect(peticion.request.method).toBe('PUT');
    peticion.request.body.encabezado.institucion = 'Nueva Institución';
    peticion.flush({});

    expect(component.sucio).toBe(false);
    expect(component.errores).toEqual([]);
  });

  it('no guarda si la configuración es inválida', async () => {
    await cargarConfiguracion();

    component.borrador.materias.columnas.trimestres.forEach(t => (t.visible = false));
    component.borrador.materias.columnas.total.visible = false;
    component.borrador.materias.columnas.promedio.visible = false;

    component.guardar();

    expect(component.errores.length).toBeGreaterThan(0);
    httpMock.expectNone({ method: 'PUT' });
  });

  it('restaura los valores por defecto en el borrador', async () => {
    await cargarConfiguracion();

    component.borrador.encabezado.institucion = 'Modificada';
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    component.restaurarPorDefecto();

    expect(component.borrador.encabezado.institucion).toBe(
      CONFIGURACION_REPORTE_POR_DEFECTO.encabezado.institucion
    );
    expect(component.sucio).toBe(true);
  });

  it('permite administrar bloques e ítems de conducta', async () => {
    await cargarConfiguracion();

    const bloquesIniciales = component.borrador.conducta.bloques.length;
    component.agregarBloque();
    expect(component.borrador.conducta.bloques).toHaveLength(bloquesIniciales + 1);

    const bloque = component.borrador.conducta.bloques.at(-1)!;
    expect(bloque.items).toHaveLength(0);

    component.agregarItem(bloque);
    expect(bloque.items).toHaveLength(1);
    expect(bloque.items[0].numero).toBe(16); // siguiente número libre (1..15 en uso)

    component.agregarItem(bloque);
    component.moverItem(bloque, 1, -1);
    expect(bloque.items[1].numero).toBe(16);

    component.eliminarItem(bloque, 0);
    expect(bloque.items).toHaveLength(1);
  });

  it('agrupa las acciones de contacto y conducta respetando límites', async () => {
    await cargarConfiguracion();

    component.borrador.encabezado.lineasContacto = [
      { texto: 'uno@escuela.test', negrita: false },
      { texto: 'dos@escuela.test', negrita: true },
    ];

    expect(component.accionesLineaContacto(0)[0].disabled).toBe(true);
    expect(component.accionesLineaContacto(1)[1].disabled).toBe(true);

    component.ejecutarAccionLineaContacto('bajar', 0);
    expect(component.borrador.encabezado.lineasContacto[0].texto).toBe('dos@escuela.test');

    component.ejecutarAccionLineaContacto('eliminar', 1);
    expect(component.borrador.encabezado.lineasContacto).toHaveLength(1);

    const bloque = component.borrador.conducta.bloques[0];
    expect(component.accionesItem(bloque, 0)[0].disabled).toBe(true);
    expect(component.accionesBloque().map(item => item.id)).toEqual(['agregar-item', 'eliminar']);
  });

  it('el SUPER_ADMIN parte de la plantilla global y carga las escuelas', async () => {
    const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
    const payload = btoa(JSON.stringify({
      sub: 'super@test.local',
      role: 'SUPER_ADMIN',
      nombre: 'Super Admin',
      exp: 9999999999,
    }));
    localStorage.setItem('authToken', `${header}.${payload}.fake_signature`);

    try {
      await cargarConfiguracion();

      expect(component.esSuperAdmin).toBe(true);
      expect(component.ambito).toBe('global');
      expect(component.escuelas.map((e) => e.codigo)).toEqual(['A']);
    } finally {
      localStorage.removeItem('authToken');
    }
  });

  it('cambia de ámbito y carga la plantilla del grado seleccionado', async () => {
    await cargarConfiguracion();

    component.gradoId = 1;
    const cambio = component.seleccionarGrado(1);

    esperarConfig('grado:1').flush({ encabezado: { codigo: 'GRADO-1' } });
    await cambio;

    expect(component.ambito).toBe('grado:1');
    expect(component.borrador.encabezado.codigo).toBe('GRADO-1');
    expect(component.sucio).toBe(false);
  });

  it('guarda la plantilla del ámbito seleccionado', async () => {
    await cargarConfiguracion();

    component.gradoId = 1;
    const cambio = component.seleccionarGrado(1);
    esperarConfig('grado:1').flush({});
    await cambio;

    component.borrador.encabezado.institucion = 'Escuela del grado';
    component.marcarSucio();
    component.guardar();

    const peticion = esperarConfig('grado:1');
    expect(peticion.request.method).toBe('PUT');
    expect(peticion.request.body.encabezado.institucion).toBe('Escuela del grado');
    peticion.flush({});
  });
});
