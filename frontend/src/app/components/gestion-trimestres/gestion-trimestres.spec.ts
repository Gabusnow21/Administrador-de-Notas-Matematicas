import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

import { GestionTrimestres } from './gestion-trimestres';

describe('GestionTrimestres (acciones móviles)', () => {
  let fixture: ComponentFixture<GestionTrimestres>;
  let component: GestionTrimestres;

  beforeEach(async () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    await TestBed.configureTestingModule({
      imports: [GestionTrimestres],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    fixture = TestBed.createComponent(GestionTrimestres);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    Object.defineProperty(window, 'innerWidth', { value: 1024, configurable: true });
  });

  it('abre el formulario en bottom sheet al crear', () => {
    component.nuevoTrimestre();
    expect(component.mostrarFormularioMovil).toBe(true);
    expect(component.esEdicion).toBe(false);
    expect(component.trimestreForm.activo).toBe(true);
  });

  it('edita desde el menú de acciones conservando los datos', () => {
    const trimestre = {
      id: 1,
      nombre: 'Primer Trimestre',
      anioEscolar: 2026,
      activo: true,
      fechaInicio: new Date('2026-01-01'),
      fechaFin: new Date('2026-04-01'),
    };
    component.ejecutarAccionTrimestre('editar', trimestre);
    expect(component.esEdicion).toBe(true);
    expect(component.mostrarFormularioMovil).toBe(true);
    expect(component.trimestreForm.nombre).toBe('Primer Trimestre');
    expect(component.accionesTrimestre().map(item => item.id)).toEqual(['editar', 'eliminar']);
  });
});
