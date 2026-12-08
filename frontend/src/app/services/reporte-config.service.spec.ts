import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../environments/environment';
import {
  CONFIGURACION_REPORTE_POR_DEFECTO,
  REPORTE_CONFIG_STORAGE,
  REPORTE_RESUELTOS_STORAGE,
  ReporteConfigService,
  clonarConfig,
} from './reporte-config.service';

describe('ReporteConfigService', () => {
  let service: ReporteConfigService;
  let httpMock: HttpTestingController;
  const url = `${environment.apiUrl}/configuracion/reporte-boleta`;

  beforeEach(() => {
    localStorage.removeItem(REPORTE_CONFIG_STORAGE);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    service = TestBed.inject(ReporteConfigService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify({ ignoreCancelled: true });
    localStorage.removeItem(REPORTE_CONFIG_STORAGE);
    localStorage.removeItem(`${REPORTE_CONFIG_STORAGE}:usuario:7`);
    localStorage.removeItem(`${REPORTE_CONFIG_STORAGE}:grado:1`);
    localStorage.removeItem(`${REPORTE_CONFIG_STORAGE}:publico:10179258`);
    localStorage.removeItem(REPORTE_RESUELTOS_STORAGE);
  });

  /** Petición de plantilla para un ámbito concreto. */
  function esperarConfig(ambito = 'global') {
    return httpMock.expectOne(
      req => req.url === url && req.params.get('ambito') === ambito
    );
  }

  it('debería crearse con la configuración por defecto', () => {
    expect(service).toBeTruthy();
    expect(service.getSnapshot().encabezado.institucion).toBe(
      CONFIGURACION_REPORTE_POR_DEFECTO.encabezado.institucion
    );
  });

  it('ensureLoaded usa los valores por defecto si el servidor no tiene configuración', async () => {
    const promesa = service.ensureLoaded();

    esperarConfig().flush({});

    const config = await promesa;
    expect(config.conducta.bloques).toHaveLength(2);
    expect(config.encabezado.titulo).toBe(CONFIGURACION_REPORTE_POR_DEFECTO.encabezado.titulo);
  });

  it('ensureLoaded aplica la configuración del servidor y la cachea localmente', async () => {
    const promesa = service.ensureLoaded();

    esperarConfig().flush({
      encabezado: { institucion: 'Escuela de Prueba' },
      estilos: { orientacion: 'landscape' },
    });

    const config = await promesa;
    expect(config.encabezado.institucion).toBe('Escuela de Prueba');
    expect(config.estilos.orientacion).toBe('landscape');
    // Campos ausentes se reponen con los valores por defecto
    expect(config.materias.columnas.trimestres).toHaveLength(3);

    const cache = JSON.parse(localStorage.getItem(REPORTE_CONFIG_STORAGE)!);
    expect(cache.encabezado.institucion).toBe('Escuela de Prueba');
  });

  it('ensureLoaded mantiene la caché si el servidor falla', async () => {
    // Sembrar la caché local
    localStorage.setItem(
      REPORTE_CONFIG_STORAGE,
      JSON.stringify({ ...clonarConfig(CONFIGURACION_REPORTE_POR_DEFECTO), pie: { habilitado: true, texto: 'Desde caché' } })
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const nuevoServicio = TestBed.inject(ReporteConfigService);
    const nuevoHttp = TestBed.inject(HttpTestingController);

    // La caché está disponible de inmediato (síncrono)
    expect(nuevoServicio.getSnapshot().pie.texto).toBe('Desde caché');

    const promesa = nuevoServicio.ensureLoaded();
    nuevoHttp.expectOne(req => req.url === url).error(new ProgressEvent('error'), { status: 0 });

    const config = await promesa;
    expect(config.pie.texto).toBe('Desde caché');
  });

  it('guardar persiste la configuración válida en el servidor', async () => {
    const config = clonarConfig(CONFIGURACION_REPORTE_POR_DEFECTO);
    config.encabezado.institucion = 'Institución Actualizada';

    let error: unknown = null;
    service.guardar(config).subscribe({ error: (e: unknown) => (error = e) });

    const peticion = esperarConfig();
    expect(peticion.request.method).toBe('PUT');
    peticion.flush({});

    await Promise.resolve();
    expect(error).toBeNull();
    expect(service.getSnapshot().encabezado.institucion).toBe('Institución Actualizada');
    expect(localStorage.getItem(REPORTE_CONFIG_STORAGE)).toContain('Institución Actualizada');
  });

  it('guardar rechaza configuraciones inválidas sin llamar al servidor', () => {
    const config = clonarConfig(CONFIGURACION_REPORTE_POR_DEFECTO);
    config.materias.columnas.trimestres.forEach(t => (t.visible = false));
    config.materias.columnas.total.visible = false;
    config.materias.columnas.promedio.visible = false;

    let mensaje: string | null = null;
    service.guardar(config).subscribe({ error: (e: Error) => (mensaje = e.message) });

    expect(mensaje).toContain('al menos una columna visible');
    httpMock.expectNone(req => req.url === url);
  });

  it('restaurarPorDefecto vuelve al reporte histórico', () => {
    const config = clonarConfig(CONFIGURACION_REPORTE_POR_DEFECTO);
    config.estilos.orientacion = 'landscape';
    service.guardar(config).subscribe();
    esperarConfig().flush({});

    const restaurada = service.restaurarPorDefecto();
    expect(restaurada.estilos.orientacion).toBe('portrait');
    expect(service.getSnapshot().estilos.orientacion).toBe('portrait');
  });

  it('recargar vuelve a pedir la configuración al servidor', async () => {
    const primera = service.ensureLoaded();
    esperarConfig().flush({});
    await primera;

    const segunda = service.recargar();
    esperarConfig().flush({ encabezado: { codigo: '999' } });
    const config = await segunda;
    expect(config.encabezado.codigo).toBe('999');
  });

  it('carga y cachea la plantilla de un ámbito sin contaminar la global', async () => {
    const promesa = service.ensureLoaded('usuario:7');

    esperarConfig('usuario:7').flush({ encabezado: { codigo: 'DOCENTE-7' } });

    const config = await promesa;
    expect(config.encabezado.codigo).toBe('DOCENTE-7');

    const cache = JSON.parse(localStorage.getItem(`${REPORTE_CONFIG_STORAGE}:usuario:7`)!);
    expect(cache.encabezado.codigo).toBe('DOCENTE-7');

    // La plantilla global conserva sus valores.
    expect(service.getSnapshot().encabezado.codigo).toBe(
      CONFIGURACION_REPORTE_POR_DEFECTO.encabezado.codigo
    );
    expect(localStorage.getItem(REPORTE_CONFIG_STORAGE)).toBeNull();
  });

  it('guardar envía el ámbito seleccionado', async () => {
    const config = clonarConfig(CONFIGURACION_REPORTE_POR_DEFECTO);
    config.encabezado.institucion = 'Escuela del grado';

    service.guardar(config, 'grado:1').subscribe();

    const peticion = esperarConfig('grado:1');
    expect(peticion.request.method).toBe('PUT');
    expect(peticion.request.body.encabezado.institucion).toBe('Escuela del grado');
    peticion.flush({});

    expect(service.getSnapshot('grado:1').encabezado.institucion).toBe('Escuela del grado');
  });

  it('obtenerPublica consulta la plantilla resuelta para el NIE', async () => {
    const promesa = service.obtenerPublica('10179258');

    httpMock
      .expectOne(`${environment.apiUrl}/tickets/reporte-config/10179258`)
      .flush({ encabezado: { institucion: 'Escuela del grado' } });

    const config = await promesa;
    expect(config.encabezado.institucion).toBe('Escuela del grado');
    // Campos no definidos por la plantilla resuelta usan los valores por defecto.
    expect(config.conducta.bloques).toHaveLength(2);
  });

  it('resolverParaEstudiante consulta la plantilla resuelta del docente', async () => {
    const promesa = service.resolverParaEstudiante(1);

    httpMock
      .expectOne(`${environment.apiUrl}/configuracion/reporte-boleta/para-estudiante/1`)
      .flush({ encabezado: { codigo: 'DOCENTE' } });

    const config = await promesa;
    expect(config.encabezado.codigo).toBe('DOCENTE');
    // Lo no definido por el servidor usa los valores por defecto.
    expect(config.conducta.bloques).toHaveLength(2);
  });

  it('resolverParaEstudiante usa las capas cacheadas sin conexión', async () => {
    localStorage.setItem(
      REPORTE_RESUELTOS_STORAGE,
      JSON.stringify({
        actualizadoEn: 1,
        global: { encabezado: { codigo: 'G' } },
        grados: { '1': { encabezado: { codigo: 'G1' } } },
        usuario: { encabezado: { titulo: 'Docente' } },
      })
    );

    const promesa = service.resolverParaEstudiante(1, 1);

    httpMock
      .expectOne(`${environment.apiUrl}/configuracion/reporte-boleta/para-estudiante/1`)
      .error(new ProgressEvent('error'), { status: 0 });

    const config = await promesa;
    expect(config.encabezado.codigo).toBe('G1');
    expect(config.encabezado.titulo).toBe('Docente');
  });

  it('sincronizarResueltos guarda las capas para uso offline', async () => {
    const promesa = service.sincronizarResueltos();

    httpMock
      .expectOne(`${environment.apiUrl}/configuracion/reporte-boleta/resueltos`)
      .flush({
        actualizadoEn: 123,
        global: { encabezado: { codigo: 'G' } },
        usuario: { encabezado: { titulo: 'U' } },
        grados: { '1': { encabezado: { codigo: 'G1' } } },
      });

    await promesa;

    const cache = JSON.parse(localStorage.getItem(REPORTE_RESUELTOS_STORAGE)!);
    expect(cache.grados['1'].encabezado.codigo).toBe('G1');
    expect(service.fechaResueltos()?.getTime()).toBe(123);
  });

  it('resolverOffline combina global, grado y docente', () => {
    localStorage.setItem(
      REPORTE_RESUELTOS_STORAGE,
      JSON.stringify({
        actualizadoEn: 1,
        global: { encabezado: { codigo: 'G', titulo: 'Global' }, estilos: { tamanoFuente: 11 } },
        grados: { '1': { encabezado: { codigo: 'G1' } } },
        usuario: { encabezado: { titulo: 'Docente' } },
      })
    );

    const config = service.resolverOffline(1);
    expect(config.encabezado.codigo).toBe('G1');
    expect(config.encabezado.titulo).toBe('Docente');
    expect(config.estilos.tamanoFuente).toBe(11);

    // Grado sin capa propia: global + docente.
    const sinCapa = service.resolverOffline(99);
    expect(sinCapa.encabezado.codigo).toBe('G');
  });

  it('resolverOffline sin copia usa la plantilla global', () => {
    const config = service.resolverOffline(1);
    expect(config.encabezado.institucion).toBe(
      CONFIGURACION_REPORTE_POR_DEFECTO.encabezado.institucion
    );
  });
});
