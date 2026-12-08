import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GestionMaterias } from './gestion-materias';

describe('GestionMaterias', () => {
  let component: GestionMaterias;
  let fixture: ComponentFixture<GestionMaterias>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GestionMaterias]
    })
    .compileComponents();

    fixture = TestBed.createComponent(GestionMaterias);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('abre el formulario móvil y agrupa las acciones de cada materia', () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    component.nuevaMateria();
    expect(component.mostrarFormularioMovil).toBe(true);
    expect(component.esEdicion).toBe(false);

    const materia = { id: 1, nombre: 'Matemáticas', descripcion: 'Números' };
    const acciones = component.accionesMateria(materia);
    expect(acciones.map(accion => accion.id)).toEqual(['editar', 'eliminar']);
    expect(acciones[1].tone).toBe('danger');

    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    component.ejecutarAccionMateria('editar', materia);
    expect(component.esEdicion).toBe(true);
    expect(component.materiaForm.nombre).toBe('Matemáticas');
    expect(component.mostrarFormularioMovil).toBe(true);
  });
});
