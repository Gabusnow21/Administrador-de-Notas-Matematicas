import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GestionActividades } from './gestion-actividades';

describe('GestionActividades', () => {
  let component: GestionActividades;
  let fixture: ComponentFixture<GestionActividades>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GestionActividades]
    })
    .compileComponents();

    fixture = TestBed.createComponent(GestionActividades);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('agrupa las acciones de actividades y sub-actividades', () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    const actividad = {
      id: 1,
      nombre: 'Examen 1',
      ponderacion: 20,
      materiaId: 1,
      trimestreId: 1,
      subActividades: [],
    };

    expect(component.accionesActividad(actividad).map(item => item.id)).toEqual([
      'subactividades',
      'editar',
      'eliminar',
    ]);
    expect(component.accionesSubActividad().map(item => item.id)).toEqual(['editar', 'eliminar']);

    component.ejecutarAccionActividad('editar', actividad);
    expect(component.esEdicion).toBe(true);
    expect(component.mostrarFormularioMovil).toBe(true);

    component.ejecutarAccionActividad('subactividades', actividad);
    expect(component.selectedActividad).toBe(actividad);
    expect(component.mostrarSubActividadesMovil).toBe(true);

    component.cerrarModal();
    expect(component.selectedActividad).toBeNull();
    expect(component.mostrarSubActividadesMovil).toBe(false);
  });
});
