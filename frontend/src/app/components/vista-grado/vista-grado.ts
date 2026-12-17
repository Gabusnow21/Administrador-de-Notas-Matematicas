import { Component, inject, OnInit} from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { EstudianteService, Estudiante, EstudianteDesactivado } from '../../services/estudiante';
import { FormsModule } from '@angular/forms';
import { Grado, GradoService } from '../../services/grado';
import { SyncService } from '../../services/sync';
import { AuthService } from '../../services/auth';
import { Reporte } from '../../services/reporte';
import { ToastService } from '../../services/toast.service';
import { SkeletonComponent } from '../shared/skeleton/skeleton';

@Component({
  selector: 'app-vista-grado',
  standalone: true,
  imports: [RouterLink, FormsModule, DatePipe, SkeletonComponent],
  templateUrl: './vista-grado.html',
  styleUrl: './vista-grado.css',
})

export class VistaGrado implements OnInit {

  //Inyecciones de servicios
  private route = inject(ActivatedRoute)
  private estudianteService = inject(EstudianteService);
  private gradoService = inject(GradoService);
  public syncService = inject(SyncService);
  private authService = inject(AuthService);
  private reporteService = inject(Reporte);
  private toast = inject(ToastService);

  //Variables
  estudiantes: Estudiante[] = [];
  estudiantesInactivos: EstudianteDesactivado[] = [];
  cargandoInactivos: boolean = false;
  restaurandoId: number | null = null;
  gradoId: number = 0;
  loading: boolean = true;
  descargando: boolean = false;
  nombreGrado: string = '';//Nombre del grado actual
  gradoActual: Grado | null = null;

  mostrarFormulario: boolean = false;//Controla la visibilidad del formulario
  procesando: boolean = false;//Indicador de procesamiento del formulario
  UpdateEdicion: boolean = false;//Controla si se está en modo edición

  //Modelo para el nuevo estudiante
  nuevoEstudiante: any = {
    id: null,
    nombres: '',
    apellidos: '',
    gradoId: 0,
    codigoProgreso: ''
  };

  ngOnInit(): void {
    this.route.paramMap.subscribe(params => {
      // 1. Obtener el valor crudo
      const idParam = params.get('id');
      console.log(' Navegación detectada. ID en URL:', idParam);

      // 2. Convertir y Validar
      const idNumerico = Number(idParam);

      if (idParam && !isNaN(idNumerico) && idNumerico > 0) {
        // Caso Éxito
        this.gradoId = idNumerico;
        this.nuevoEstudiante.gradoId = this.gradoId; // Sincronizar formulario de inscripción
        
        this.loading = true;
        this.obtenerInfoGrado();
        this.cargarEstudiantes();
        this.cargarInactivos();

      } else {
        // Caso Error (NaN o 0)
        console.warn('ID inválido al cargar vista grado:', idParam);
        this.gradoId = 0;
        this.loading = false;
      }
    });
  }

  //Cargar estudiantes del grado
  cargarEstudiantes() {
    this.estudianteService.getEstudiantesPorGrado(this.gradoId).subscribe({
      next: (data) => {
        this.estudiantes = data;
        this.loading = false;
      },
      error: (error) => {
        console.error('Error al cargar estudiantes:', error);
        this.loading = false;
      }
    });
  }

  get esAdmin(): boolean {
    return this.authService.isAdmin();
  }

  cargarInactivos() {
    if (!this.esAdmin || !this.gradoId) {
      this.estudiantesInactivos = [];
      return;
    }

    this.cargandoInactivos = true;
    this.estudianteService.getEstudiantesInactivosPorGrado(this.gradoId).subscribe({
      next: (data) => {
        this.estudiantesInactivos = data;
        this.cargandoInactivos = false;
      },
      error: (err) => {
        console.error('Error al cargar estudiantes desactivados:', err);
        this.cargandoInactivos = false;
      }
    });
  }


  // 👇 NUEVA FUNCIÓN: Preparar formulario para editar
  editarEstudiante(est: Estudiante) {
    this.UpdateEdicion = true;
    this.mostrarFormulario = true;
    // Copiamos los datos para no editar la tabla en vivo
    this.nuevoEstudiante = { 
      id: est.id,
      nombres: est.nombres,
      apellidos: est.apellidos,
      gradoId: this.gradoId, // Mantenemos el mismo grado
      codigoProgreso: est.codigoProgreso,
      fechaNacimiento: est.fechaNacimiento || ''
    };
  }

  // Desactivar estudiante (solo ADMIN)
  eliminarEstudiante(est: Estudiante) {
    if (!this.esAdmin) {
      this.toast.warning('Solo un administrador puede desactivar estudiantes.');
      return;
    }
    if (!confirm(`¿Desactivar a ${est.nombres} ${est.apellidos}? Sus notas y asistencias se conservarán y podrá restaurarse después.`)) return;

    this.estudianteService.deleteEstudiante(est).subscribe({
      next: () => {
        this.toast.success('Estudiante desactivado');
        this.cargarEstudiantes();
        this.cargarInactivos();
      },
      error: (err) => this.toast.error(this.mensajeError(err, 'No se pudo desactivar al estudiante.'))
    });
  }

  restaurarEstudiante(est: EstudianteDesactivado) {
    if (!navigator.onLine) {
      this.toast.warning('Necesitas conexión para restaurar al estudiante.');
      return;
    }

    if (!confirm(`¿Restaurar a ${est.apellidos}, ${est.nombres}? Volverá con sus notas y asistencias.`)) return;

    this.restaurandoId = est.id;
    this.estudianteService.restaurarEstudiante(est.id).subscribe({
      next: () => {
        this.restaurandoId = null;
        this.toast.success('Estudiante restaurado');
        this.cargarEstudiantes();
        this.cargarInactivos();
      },
      error: (err) => {
        this.restaurandoId = null;
        this.toast.error(this.mensajeError(err, 'No se pudo restaurar al estudiante.'));
      }
    });
  }

  // Resetear formulario
  resetFormulario() {
    this.nuevoEstudiante = {
      id: null,
      nombres: '',
      apellidos: '',
      gradoId: this.gradoId,
      codigoProgreso: '',
      fechaNacimiento: ''
    };
  }

  // Iniciar inscripción
  iniciarInscripcion() {
    this.UpdateEdicion = false;
    this.resetFormulario();
    this.mostrarFormulario = true;
  }

  //Guardar nuevo estudiante
  guardarEstudiante() {
    this.procesando = true;
    // Aseguramos que el ID del grado sea el correcto
    this.nuevoEstudiante.gradoId = this.gradoId;
    // Fecha vacía -> undefined (el backend la guarda como null): sin fecha
    // registrada, la boleta pública usa los apellidos como respaldo.
    if (!this.nuevoEstudiante.fechaNacimiento) {
      this.nuevoEstudiante.fechaNacimiento = undefined;
    }
    if (this.UpdateEdicion) {
      // MODO ACTUALIZAR
      this.estudianteService.updateEstudiante(this.nuevoEstudiante).subscribe({
        next: () => this.finalizarOperacion(),
        error: (err) => this.manejarError(err)
      });
    } else {
      // MODO CREAR
      this.estudianteService.createEstudiante(this.nuevoEstudiante).subscribe({
        next: () => {
          this.finalizarOperacion();
        },
        error: (err) => this.manejarError(err)
      });
    }
  }
  // Obtener info del grado
  obtenerInfoGrado() {
    this.gradoService.getGradoPorId(this.gradoId).subscribe({
      next: (grado) => {
        this.gradoActual = grado;
      },
      error: (err) => {
        console.error('Error al obtener info del grado:', err);
      }
    });
  }

  forzarSincronizacion() {
    this.syncService.sincronizar();
  }

  async descargarBoletines() {
    if (this.descargando) return;
    this.descargando = true;

    for (const est of this.estudiantes) {
      if (est.id) {
        try {
          const blob = await this.reporteService.descargarBoletin(est.id).toPromise();
          if(blob){
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `Boletin_${est.nombres}_${est.apellidos}.pdf`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
          }
        } catch (err) {
          console.error(`Error descargando boletín para ${est.nombres}`, err);
          this.toast.error(`No se pudo generar el reporte para ${est.nombres}.`);
        }
      }
    }

    this.descargando = false;
  }

  // Helpers
  finalizarOperacion() {
    this.procesando = false;
    this.mostrarFormulario = false;
    this.cargarEstudiantes();
    this.resetFormulario();
  }

  manejarError(err: any) {
    console.error(err);
    this.procesando = false;
    if (err.error?.message?.includes('constraint')) {
      this.toast.error('Error: El código de progreso ya está en uso.');
    } else {
      this.toast.error('Ocurrió un error al guardar el estudiante.');
    }
  }

  logout() {
    this.authService.logout();
  }

  private mensajeError(err: any, porDefecto: string): string {
    const mensaje = err?.error?.message || err?.error?.detail;
    if (typeof mensaje === 'string') return mensaje;
    return porDefecto;
  }

}
