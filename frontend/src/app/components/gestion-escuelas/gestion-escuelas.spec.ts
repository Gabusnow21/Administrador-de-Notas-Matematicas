import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { GestionEscuelas } from './gestion-escuelas';
import { Escuela, EscuelaService } from '../../services/escuela';
import { UsuarioService } from '../../services/usuario';

const ESCUELAS: Escuela[] = [
  { id: 1, nombre: 'Colegio A', codigo: 'A', activo: true },
  { id: 2, nombre: 'Colegio B', codigo: 'B', activo: false },
];

describe('GestionEscuelas', () => {
  let fixture: ComponentFixture<GestionEscuelas>;
  let component: GestionEscuelas;
  let escuelaService: {
    listar: ReturnType<typeof vi.fn>;
    crear: ReturnType<typeof vi.fn>;
    actualizar: ReturnType<typeof vi.fn>;
    asignarUsuario: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    escuelaService = {
      listar: vi.fn(() => of(ESCUELAS)),
      crear: vi.fn((e: Escuela) => of({ ...e, id: 3 })),
      actualizar: vi.fn((_id: number, e: Escuela) => of(e)),
      asignarUsuario: vi.fn(() => of({})),
    };

    await TestBed.configureTestingModule({
      imports: [GestionEscuelas],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: EscuelaService, useValue: escuelaService },
        {
          provide: UsuarioService,
          useValue: {
            getAll: () => of([
              { id: 9, nombre: 'Admin', apellido: 'Uno', username: 'admin@test.local', role: 'ADMIN', escuelaId: 1 },
            ]),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GestionEscuelas);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('carga escuelas y administradores', () => {
    expect(component.escuelas).toEqual(ESCUELAS);
    expect(component.administradores.map((u) => u.username)).toEqual(['admin@test.local']);
  });

  it('abre el formulario de creación y guarda', () => {
    component.nuevaEscuela();
    expect(component.mostrarFormulario).toBe(true);
    expect(component.esEdicion).toBe(false);

    component.form = { nombre: 'Colegio C', codigo: 'C', activo: true };
    component.guardar();

    expect(escuelaService.crear).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: 'Colegio C', codigo: 'C' }),
    );
    expect(component.mostrarFormulario).toBe(false);
  });

  it('edita una escuela y asigna el administrador seleccionado', () => {
    const escuela = ESCUELAS[0];
    component.editar(escuela);
    expect(component.esEdicion).toBe(true);
    expect(component.administradorSeleccionado).toBe(9);

    component.guardar();

    expect(escuelaService.actualizar).toHaveBeenCalledWith(1, expect.objectContaining({ nombre: 'Colegio A' }));
    expect(escuelaService.asignarUsuario).toHaveBeenCalledWith(9, 1);
  });

  it('expone las acciones de editar y cambiar estado', () => {
    expect(component.accionesEscuela(ESCUELAS[0]).map((a) => a.id)).toEqual(['editar', 'estado']);
    expect(component.accionesEscuela(ESCUELAS[1])[1].label).toContain('Activar');
  });
});
