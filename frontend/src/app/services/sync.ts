import { Injectable, inject, signal } from '@angular/core';
import { Table } from 'dexie';
import { LocalDbService } from './local-db';
import { GradoService } from './grado';
import { EstudianteService } from './estudiante';
import { MateriaService } from './materia';
import { TrimestreService } from './trimestre';
import { ActividadService } from './actividad';
import { UsuarioService } from './usuario';
import { CalificacionService } from './calificacion';
import { ReporteConfigService } from './reporte-config.service';
import { firstValueFrom } from 'rxjs';

/**
 * Sincronización offline-first (push con reintentos + pull completo).
 *
 * Orden de subida por claves foráneas:
 * usuarios → grados → estudiantes → materias → trimestres → actividades →
 * calificaciones. Al crear un registro offline se remapean los FK locales
 * (localId) a los IDs reales del servidor en las tablas dependientes.
 *
 * Política de errores: un cambio NUNCA se descarta ni se marca synced ante
 * un error. Los 4xx se cuentan como conflictos (quedan pendientes para
 * revisión/reintento); los 0/5xx quedan pendientes para la próxima pasada.
 */
@Injectable({
  providedIn: 'root',
})
export class SyncService {
  private localDb = inject(LocalDbService);

  // Servicios API
  private gradoService = inject(GradoService);
  private estudianteService = inject(EstudianteService);
  private materiaService = inject(MateriaService);
  private trimestreService = inject(TrimestreService);
  private actividadService = inject(ActividadService);
  private calificacionService = inject(CalificacionService);
  private usuarioService = inject(UsuarioService);
  private reporteConfigService = inject(ReporteConfigService);

  // Estado para la UI (signals)
  isOnline = signal<boolean>(navigator.onLine);
  isSyncing = signal<boolean>(false);
  isBackendReachable = signal<boolean>(true);
  /** Cambios locales aún no subidos (create/update/delete en cualquier tabla). */
  pendientesCount = signal<number>(0);
  /** Cambios rechazados por el servidor (4xx) en la última subida. */
  conflictosCount = signal<number>(0);
  /** Última sincronización completada sin errores de subida. */
  ultimaSyncOk = signal<Date | null>(null);

  // Mapas localId -> id de servidor, válidos durante una pasada de push.
  private idsGrados = new Map<number, number>();
  private idsEstudiantes = new Map<number, number>();
  private idsMaterias = new Map<number, number>();
  private idsTrimestres = new Map<number, number>();
  private idsActividades = new Map<number, number>();

  constructor() {
    this.initNetworkListeners();

    if (this.isOnline()) {
      // Pequeño respiro (3s) para que Angular estabilice componentes
      setTimeout(() => {
        this.sincronizar();
      }, 3000);
    }

    this.verificarBackend();
    setInterval(() => this.verificarBackend(), 30000);
    void this.refrescarPendientes();
  }

  /** Recuenta los cambios pendientes en todas las tablas. */
  async refrescarPendientes(): Promise<void> {
    try {
      const tablas: Table<any, number>[] = [
        this.localDb.usuarios, this.localDb.grados, this.localDb.estudiantes,
        this.localDb.materias, this.localDb.trimestres, this.localDb.actividades,
        this.localDb.calificaciones,
      ];
      let total = 0;
      for (const tabla of tablas) {
        total += (await this.localDb.getPendientes(tabla)).length;
      }
      this.pendientesCount.set(total);
    } catch {
      // Sin BD disponible (SSR/tests): el contador queda como estaba.
    }
  }

  // Método Ping
  verificarBackend() {
    this.gradoService.getGrados().subscribe({
      next: () => {
        if (!this.isBackendReachable()) {
          this.isBackendReachable.set(true);
          this.sincronizar(); // Auto-sync al volver
        }
      },
      error: () => {
        if (this.isBackendReachable()) {
          this.isBackendReachable.set(false);
        }
      }
    });
  }

  get isFullyOnline() {
    return this.isOnline() && this.isBackendReachable();
  }

  private initNetworkListeners() {
    window.addEventListener('online', () => {
      this.isOnline.set(true);
      this.sincronizar();
    });

    window.addEventListener('offline', () => {
      this.isOnline.set(false);
    });
  }

  // ==========================================
  // ORQUESTADOR PRINCIPAL
  // ==========================================

  async sincronizar() {
    if (!this.isOnline() || this.isSyncing()) return;

    this.isSyncing.set(true);
    this.conflictosCount.set(0);

    try {
      // 1. SUBIDA (PUSH): primero los cambios nuevos
      await this.pushCambios();

      // 2. BAJADA (PULL): solo después de intentar subir
      await this.pullDatos();

      if (this.conflictosCount() === 0) {
        this.ultimaSyncOk.set(new Date());
      }
    } catch (error) {
      console.error('❌ Error durante la sincronización:', error);
    } finally {
      this.isSyncing.set(false);
      await this.refrescarPendientes();
    }
  }

  /** Un 4xx es un conflicto del servidor: se cuenta y el cambio QUEDA pendiente. */
  private registrarError(err: unknown, contexto: string) {
    const status = (err as any)?.status;
    if (typeof status === 'number' && status >= 400 && status < 500) {
      this.conflictosCount.update(n => n + 1);
      console.warn(`⚠️ Conflicto de sincronización (${contexto}, HTTP ${status}): el cambio queda pendiente.`, err);
    } else {
      console.error(`Error sincronizando ${contexto} (se reintentará):`, err);
    }
  }

  /** Sustituye un FK local (localId) por el ID real ya obtenido del servidor. */
  private async remapear(tabla: Table<any, number>, campo: string, mapa: Map<number, number>) {
    if (mapa.size === 0) return;
    const pendientes = await this.localDb.getPendientes(tabla);
    for (const fila of pendientes) {
      const nuevo = mapa.get(fila[campo]);
      if (nuevo != null) {
        await tabla.update(fila.localId!, { [campo]: nuevo } as any);
      }
    }
  }

  // ==========================================
  // 1. LÓGICA DE SUBIDA (PUSH)
  // ==========================================

  private async pushCambios() {
    this.idsGrados.clear();
    this.idsEstudiantes.clear();
    this.idsMaterias.clear();
    this.idsTrimestres.clear();
    this.idsActividades.clear();

    await this.syncUsuarios();
    await this.syncGrados();
    await this.remapear(this.localDb.estudiantes, 'gradoId', this.idsGrados);
    await this.syncEstudiantes();
    await this.syncMaterias();
    await this.syncTrimestres();
    await this.remapear(this.localDb.actividades, 'materiaId', this.idsMaterias);
    await this.remapear(this.localDb.actividades, 'trimestreId', this.idsTrimestres);
    await this.syncActividades();
    await this.remapear(this.localDb.calificaciones, 'estudianteId', this.idsEstudiantes);
    await this.remapear(this.localDb.calificaciones, 'actividadId', this.idsActividades);
    await this.syncCalificaciones();
  }

  // 1.a Sincronizar Usuarios
  private async syncUsuarios() {
    const pendientes = await this.localDb.getPendientes(this.localDb.usuarios);

    for (const p of pendientes) {
      try {
        if (p.syncStatus === 'create') {
          const guardado: any = await firstValueFrom(this.usuarioService.crear(p, true));
          if (guardado?.id != null) {
            await this.localDb.usuarios.update(p.localId!, { id: guardado.id, syncStatus: 'synced' });
          } else {
            console.warn('⚠️ El servidor no devolvió ID para el usuario:', p.username);
          }
        } else if (p.syncStatus === 'delete') {
          if (p.id) {
            await firstValueFrom(this.usuarioService.borrar(p, true));
          }
          await this.localDb.usuarios.delete(p.localId!);
        }
      } catch (err) {
        this.registrarError(err, `usuario ${p.username}`);
      }
    }
  }

  // 1.b Sincronizar Grados
  private async syncGrados() {
    const pendientes = await this.localDb.getPendientes(this.localDb.grados);

    for (const p of pendientes) {
      try {
        if (p.syncStatus === 'create') {
          const guardado: any = await firstValueFrom(this.gradoService.crearGrado(p as any, true));
          if (guardado?.id != null) {
            if (p.localId != null) this.idsGrados.set(p.localId, guardado.id);
            await this.localDb.grados.update(p.localId!, { id: guardado.id, syncStatus: 'synced' });
          }
        } else if (p.syncStatus === 'update') {
          await firstValueFrom(this.gradoService.actualizarGrado(p as any, true));
          await this.localDb.grados.update(p.localId!, { syncStatus: 'synced' });
        } else if (p.syncStatus === 'delete') {
          if (p.id) await firstValueFrom(this.gradoService.deleteGrado(p as any, true));
          await this.localDb.grados.delete(p.localId!);
        }
      } catch (err) {
        this.registrarError(err, `grado ${p.localId}`);
      }
    }
  }

  // 1.c Sincronizar Estudiantes
  private async syncEstudiantes() {
    const pendientes = await this.localDb.getPendientes(this.localDb.estudiantes);

    for (const p of pendientes) {
      try {
        const payload: any = {
          nombres: p.nombres,
          apellidos: p.apellidos,
          email: p.email,
          gradoId: p.gradoId,
          codigoProgreso: p.codigoProgreso,
          fechaNacimiento: p.fechaNacimiento,
          nfcId: p.nfcId,
        };

        if (p.syncStatus === 'create') {
          const guardado: any = await firstValueFrom(this.estudianteService.createEstudiante(payload, true));
          if (guardado?.id != null) {
            if (p.localId != null) this.idsEstudiantes.set(p.localId, guardado.id);
            await this.localDb.estudiantes.update(p.localId!, { id: guardado.id, syncStatus: 'synced' });
          }
        } else if (p.syncStatus === 'update') {
          await firstValueFrom(this.estudianteService.updateEstudiante({ ...p, ...payload } as any, true));
          await this.localDb.estudiantes.update(p.localId!, { syncStatus: 'synced' });
        } else if (p.syncStatus === 'delete') {
          if (p.id) await firstValueFrom(this.estudianteService.deleteEstudiante(p as any, true));
          await this.localDb.estudiantes.delete(p.localId!);
        }
      } catch (err) {
        this.registrarError(err, `estudiante ${p.localId}`);
      }
    }
  }

  // 1.d Sincronizar Materias
  private async syncMaterias() {
    const pendientes = await this.localDb.getPendientes(this.localDb.materias);

    for (const p of pendientes) {
      try {
        if (p.syncStatus === 'create') {
          const guardado: any = await firstValueFrom(this.materiaService.crear(p as any, true));
          if (guardado?.id != null) {
            if (p.localId != null) this.idsMaterias.set(p.localId, guardado.id);
            await this.localDb.materias.update(p.localId!, { id: guardado.id, syncStatus: 'synced' });
          }
        } else if (p.syncStatus === 'update') {
          await firstValueFrom(this.materiaService.actualizar(p as any, true));
          await this.localDb.materias.update(p.localId!, { syncStatus: 'synced' });
        } else if (p.syncStatus === 'delete') {
          if (p.id) await firstValueFrom(this.materiaService.borrar(p.id, true));
          await this.localDb.materias.delete(p.localId!);
        }
      } catch (err) {
        this.registrarError(err, `materia ${p.localId}`);
      }
    }
  }

  // 1.e Sincronizar Trimestres
  private async syncTrimestres() {
    const pendientes = await this.localDb.getPendientes(this.localDb.trimestres);

    for (const p of pendientes) {
      try {
        if (p.syncStatus === 'create') {
          const guardado: any = await firstValueFrom(this.trimestreService.crear(p as any, true));
          if (guardado?.id != null) {
            if (p.localId != null) this.idsTrimestres.set(p.localId, guardado.id);
            await this.localDb.trimestres.update(p.localId!, { id: guardado.id, syncStatus: 'synced' });
          }
        } else if (p.syncStatus === 'update') {
          await firstValueFrom(this.trimestreService.actualizar(p as any, true));
          await this.localDb.trimestres.update(p.localId!, { syncStatus: 'synced' });
        } else if (p.syncStatus === 'delete') {
          if (p.id) await firstValueFrom(this.trimestreService.borrar(p.id, true));
          await this.localDb.trimestres.delete(p.localId!);
        }
      } catch (err) {
        this.registrarError(err, `trimestre ${p.localId}`);
      }
    }
  }

  // 1.f Sincronizar Actividades
  private async syncActividades() {
    const pendientes = await this.localDb.getPendientes(this.localDb.actividades);

    for (const p of pendientes) {
      try {
        const payload: any = {
          nombre: p.nombre,
          descripcion: p.descripcion,
          ponderacion: p.ponderacion,
          materiaId: p.materiaId,
          trimestreId: p.trimestreId,
          parentId: p.parentId,
          promedia: p.promedia,
          fechaEntrega: (p as any).fechaEntrega,
        };

        if (p.syncStatus === 'create') {
          const guardado: any = await firstValueFrom(this.actividadService.crear(payload, true));
          if (guardado?.id != null) {
            if (p.localId != null) this.idsActividades.set(p.localId, guardado.id);
            await this.localDb.actividades.update(p.localId!, { id: guardado.id, syncStatus: 'synced' });
          }
        } else if (p.syncStatus === 'update') {
          await firstValueFrom(this.actividadService.actualizar({ ...payload, id: p.id, localId: p.localId }, true));
          await this.localDb.actividades.update(p.localId!, { syncStatus: 'synced' });
        } else if (p.syncStatus === 'delete') {
          if (p.id) await firstValueFrom(this.actividadService.borrar(p as any, true));
          await this.localDb.actividades.delete(p.localId!);
        }
      } catch (err) {
        this.registrarError(err, `actividad ${p.localId}`);
      }
    }
  }

  // 1.g Sincronizar Calificaciones
  private async syncCalificaciones() {
    const pendientes = await this.localDb.getPendientes(this.localDb.calificaciones);

    for (const p of pendientes) {
      try {
        const payload = {
          estudianteId: p.estudianteId,
          actividadId: p.actividadId,
          nota: p.nota,
          observacion: p.observacion || ''
        };

        if (p.syncStatus === 'create' || p.syncStatus === 'update') {
          const guardado: any = await firstValueFrom(this.calificacionService.guardarCalificacion(payload, true));
          if (guardado?.id != null) {
            await this.localDb.calificaciones.update(p.localId!, { id: guardado.id, syncStatus: 'synced' });
          } else if (p.syncStatus === 'update') {
            await this.localDb.calificaciones.update(p.localId!, { syncStatus: 'synced' });
          } else {
            console.warn('⚠️ La calificación se guardó pero sin ID; se conserva pendiente para no duplicar a ciegas.', p.localId);
          }
        }
      } catch (err) {
        this.registrarError(err, `calificación ${p.localId}`);
      }
    }
  }

  // ==========================================
  // 2. LÓGICA DE BAJADA (PULL)
  // ==========================================

  private async pullDatos() {
    try {
      // 1. Catálogos Básicos
      const [usuarios, grados, materias, trimestres] = await Promise.all([
        firstValueFrom(this.usuarioService.getAll()),
        firstValueFrom(this.gradoService.getGrados()),
        firstValueFrom(this.materiaService.getAll()),
        firstValueFrom(this.trimestreService.getAll())
      ]);

      await this.localDb.guardarUsuariosServer(usuarios);
      await this.localDb.guardarGradosServer(grados);
      await this.localDb.guardarCatalogos(materias, trimestres);

      // 2. Estudiantes (Iterando grados activos)
      const promesasEstudiantes = grados.map(g =>
        firstValueFrom(this.estudianteService.getEstudiantesPorGrado(g.id!))
      );
      await Promise.all(promesasEstudiantes);

      // 3. DATOS MASIVOS (Actividades y Calificaciones)
      await firstValueFrom(this.actividadService.sincronizarTodo());
      await firstValueFrom(this.calificacionService.sincronizarTodo());

      // 4. Plantillas del reporte para trabajar sin conexión
      await this.reporteConfigService.sincronizarResueltos();
    } catch (error) {
      console.error('⚠️ Error en Pull de datos:', error);
    }
  }
}
