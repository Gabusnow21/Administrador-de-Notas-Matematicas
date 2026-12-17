import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../environments/environment';
import { TicketService } from './ticket.service';

describe('TicketService', () => {
  let service: TicketService;
  let httpMock: HttpTestingController;
  const nie = '10179258';

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(TicketService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify({ ignoreCancelled: true });
  });

  it('verificar envía el NIE en la ruta y la fecha en el cuerpo', () => {
    service.verificar(nie, undefined, '2015-03-04').subscribe();
    const req = httpMock.expectOne(`${environment.apiUrl}/tickets/verify/${nie}`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ fechaNacimiento: '2015-03-04' });
    req.flush({ token: 'tok', expiresInSeconds: 600 });
  });

  it('verificar con apellidos (respaldo) los envía en el cuerpo', () => {
    service.verificar(nie, 'Pérez García').subscribe();
    const req = httpMock.expectOne(`${environment.apiUrl}/tickets/verify/${nie}`);
    expect(req.request.body).toEqual({ apellidos: 'Pérez García' });
    req.flush({ token: 'tok', expiresInSeconds: 600 });
  });

  it('getBoletaData envía el token en la cabecera', () => {
    service.getBoletaData(nie, 'tok-123').subscribe();
    const req = httpMock.expectOne(`${environment.apiUrl}/tickets/data/${nie}`);
    expect(req.request.headers.get('X-Ticket-Token')).toBe('tok-123');
    req.flush({});
  });

  it('descargarPdf pide blob con el token', () => {
    service.descargarPdf(nie, 'tok-123').subscribe();
    const req = httpMock.expectOne(`${environment.apiUrl}/tickets/download/${nie}`);
    expect(req.request.headers.get('X-Ticket-Token')).toBe('tok-123');
    expect(req.request.responseType).toBe('blob');
    req.flush(new Blob(['pdf']));
  });
});
