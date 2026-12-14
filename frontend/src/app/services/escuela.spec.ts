import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';

import { Escuela, EscuelaService } from './escuela';
import { environment } from '../environments/environment';

const API = `${environment.apiUrl}/escuelas`;

describe('EscuelaService', () => {
  let service: EscuelaService;
  let httpMock: HttpTestingController;

  const escuela: Escuela = {
    id: 1,
    nombre: 'Colegio A',
    codigo: 'A',
    activo: true,
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(EscuelaService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('lista las escuelas', () => {
    service.listar().subscribe((escuelas) => expect(escuelas).toEqual([escuela]));

    const req = httpMock.expectOne(API);
    expect(req.request.method).toBe('GET');
    req.flush([escuela]);
  });

  it('consulta la escuela del usuario', () => {
    service.mia().subscribe((actual) => expect(actual).toEqual(escuela));

    const req = httpMock.expectOne(`${API}/mia`);
    expect(req.request.method).toBe('GET');
    req.flush(escuela);
  });

  it('crea una escuela', () => {
    const nueva: Escuela = { nombre: 'Nueva', codigo: 'NEW', activo: true };
    service.crear(nueva).subscribe((creada) => expect(creada.id).toBe(2));

    const req = httpMock.expectOne(API);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(nueva);
    req.flush({ ...nueva, id: 2 });
  });

  it('actualiza una escuela', () => {
    service.actualizar(1, escuela).subscribe();

    const req = httpMock.expectOne(`${API}/1`);
    expect(req.request.method).toBe('PUT');
    req.flush(escuela);
  });

  it('asigna un usuario a una escuela', () => {
    service.asignarUsuario(7, 1).subscribe();

    const req = httpMock.expectOne(`${environment.apiUrl}/usuarios/7/escuela`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ escuelaId: 1 });
    req.flush({});
  });
});
