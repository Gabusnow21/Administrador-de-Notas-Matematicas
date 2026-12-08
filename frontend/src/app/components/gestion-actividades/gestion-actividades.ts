import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { Materia, MateriaService } from '../../services/materia';
import { Trimestre, TrimestreService } from '../../services/trimestre';
import { Actividad, ActividadService } from '../../services/actividad';
import { SyncService } from '../../services/sync';
import { AuthService } from '../../services/auth';
import { ToastService } from '../../services/toast.service';
import { SkeletonComponent } from '../shared/skeleton/skeleton';
import { BottomSheetComponent } from '../shared/bottom-sheet/bottom-sheet';
import { ActionMenuComponent, ActionMenuItem } from '../shared/action-menu/action-menu';

@Component({
  selector: 'app-gestion-actividades',
  standalone: true,
  imports: [FormsModule, NgTemplateOutlet, SkeletonComponent, BottomSheetComponent, ActionMenuComponent],
  templateUrl: './gestion-actividades.html',
  styleUrl: './gestion-actividades.css',
})
export class GestionActividades implements OnInit {
  private materiaService = inject(MateriaService);
  private trimestreService = inject(TrimestreService);
  private actividadService = inject(ActividadService);
  public syncService = inject(SyncService);
  private authService = inject(AuthService);
  private toast = inject(ToastService);

  materias: Materia[] = [];
  trimestres: Trimestre[] = [];
  actividades: Actividad[] = [];

  selMateria: number = 0;
  selTrimestre: number = 0;

  esEdicion: boolean = false;
  procesando: boolean = false;
  mostrarFormularioMovil = false;
  mostrarSubActividadesMovil = false;
  loadingActividades = false;
  ponderacionTotal: number = 0;

  actividadForm: Partial<Actividad> = {
    nombre: '',
    descripcion: '',
    ponderacion: 0,
    promedia: false
  };

  selectedActividad: Actividad | null = null;
  modoEdicionSubactividad: boolean = false;
  subActividadForm: Partial<Actividad> = {};

  ngOnInit() {
    this.cargarCatalogos();
  }

  cargarCatalogos() {
    this.materiaService.getAll().subscribe(d => this.materias = d);
    this.trimestreService.getAll().subscribe(d => this.trimestres = d);
  }

  forzarSincronizacion() {
    this.syncService.sincronizar();
  }

  cargarActividades() {
    this.actividades = [];
    if (this.selMateria > 0 && this.selTrimestre > 0) {
      this.loadingActividades = true;
      this.actividadService.getByMateriaAndTrimestre(this.selMateria, this.selTrimestre)
        .subscribe({
          next: (data) => {
            this.actividades = this.buildTree(data);
            this.ponderacionTotal = this.actividades.reduce((sum, act) => sum + (act.ponderacion || 0), 0);
            this.loadingActividades = false;
          },
          error: (err) => {
            console.error(err);
            this.loadingActividades = false;
          }
        });
    }
    this.cancelarEdicion();
  }

  private buildTree(actividades: Actividad[]): Actividad[] {
    const tree: Actividad[] = [];
    const map = new Map<number, Actividad>();

    // 1. Inicializar subActividades y mapear las que tienen ID de servidor
    actividades.forEach(act => {
      act.subActividades = [];
      if (act.id) {
        map.set(act.id, act);
      }
    });

    // 2. Construir árbol
    actividades.forEach(act => {
      if (act.parentId && map.has(act.parentId)) {
        // Es hija y encontramos al padre: agregar al padre
        map.get(act.parentId)!.subActividades?.push(act);
      } else {
        // Es raíz, o huérfana (padre no encontrado), o hija offline de padre offline
        // Agregar al nivel superior (tree)
        
        // NOTA: Si es hija pero no encontramos al padre (porque el padre es offline sin ID),
        // aparecerá como raíz temporalmente. Esto es aceptable para visualización offline.
        tree.push(act);
      }
    });

    return tree;
  }

  guardar() {
    this.procesando = true;

    const formPonderacion = this.actividadForm.ponderacion || 0;
    const ponderacionOtrasRaices = this.actividades
      .filter(act => act.id !== this.actividadForm.id)
      .reduce((sum, act) => sum + (act.ponderacion || 0), 0);

    if (ponderacionOtrasRaices + formPonderacion > 100) {
      this.toast.warning('La ponderación total de las actividades principales no puede exceder el 100%.');
      this.procesando = false;
      return;
    }

    const payload: Partial<Actividad> = {
      ...this.actividadForm,
      materiaId: Number(this.selMateria),
      trimestreId: Number(this.selTrimestre),
      parentId: undefined 
    };

    const serviceCall = this.esEdicion
      ? this.actividadService.actualizar(payload)
      : this.actividadService.crear(payload);

    serviceCall.subscribe({
      next: () => this.finalizarOperacion(),
      error: (e) => this.handleError(e, this.esEdicion ? 'actualizar' : 'crear')
    });
  }

  nuevaActividad(): void {
    this.cancelarEdicion();
    this.mostrarFormularioMovil = this.esMovil();
  }

  editar(act: Actividad) {
    this.esEdicion = true;
    this.actividadForm = { ...act };
    this.mostrarFormularioMovil = this.esMovil();
  }

  accionesActividad(actividad: Actividad): ActionMenuItem[] {
    return [
      {
        id: 'subactividades',
        label: `Sub-actividades (${actividad.subActividades?.length || 0})`,
        icon: 'bi-diagram-3-fill',
      },
      { id: 'editar', label: 'Editar actividad', icon: 'bi-pencil-fill' },
      { id: 'eliminar', label: 'Eliminar actividad', icon: 'bi-trash-fill', tone: 'danger' },
    ];
  }

  ejecutarAccionActividad(accion: string, actividad: Actividad): void {
    if (accion === 'subactividades') this.verSubActividades(actividad);
    if (accion === 'editar') this.editar(actividad);
    if (accion === 'eliminar') this.eliminar(actividad);
  }

  accionesSubActividad(): ActionMenuItem[] {
    return [
      { id: 'editar', label: 'Editar sub-actividad', icon: 'bi-pencil-fill' },
      { id: 'eliminar', label: 'Eliminar sub-actividad', icon: 'bi-trash-fill', tone: 'danger' },
    ];
  }

  ejecutarAccionSubActividad(accion: string, subActividad: Actividad): void {
    if (accion === 'editar') this.editarSubactividad(subActividad);
    if (accion === 'eliminar') this.eliminar(subActividad);
  }

  cerrarFormularioMovil(): void {
    this.mostrarFormularioMovil = false;
  }

  private esMovil(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 768;
  }

  eliminar(actividad: Actividad) {
    if (!confirm('¿Eliminar actividad? Se borrarán las notas y sub-actividades asociadas.')) return;
    this.actividadService.borrar(actividad).subscribe({
      next: () => {
        this.toast.success('Actividad eliminada');
        if (this.selectedActividad) {
          this.cerrarModal();
        }
        this.cargarActividades();
      }
    });
  }

  cancelarEdicion() {
    this.esEdicion = false;
    this.mostrarFormularioMovil = false;
    this.actividadForm = {
      nombre: '',
      descripcion: '',
      ponderacion: 0,
      promedia: false
    };
  }

  verSubActividades(actividad: Actividad) {
    this.selectedActividad = actividad;
    this.modoEdicionSubactividad = false;
    this.mostrarSubActividadesMovil = this.esMovil();
  }

  cerrarModal() {
    this.selectedActividad = null;
    this.modoEdicionSubactividad = false;
    this.mostrarSubActividadesMovil = false;
  }

  iniciarSubActividad() {
    this.modoEdicionSubactividad = true;
    this.subActividadForm = {
      nombre: '',
      descripcion: '',
      ponderacion: 0,
      parentId: this.selectedActividad?.id
    };
  }

  editarSubactividad(sub: Actividad) {
    this.modoEdicionSubactividad = true;
    this.subActividadForm = { ...sub };
  }

  cancelarEdicionSubactividad() {
    this.modoEdicionSubactividad = false;
  }

  guardarSubactividad() {
    this.procesando = true;
    const formPonderacion = this.subActividadForm.ponderacion || 0;

    if (this.selectedActividad && this.selectedActividad.subActividades) {
      const ponderacionHermanas = this.selectedActividad.subActividades
        .filter(sub => sub.id !== this.subActividadForm.id)
        .reduce((sum, sub) => sum + (sub.ponderacion || 0), 0);

      if (ponderacionHermanas + formPonderacion > (this.selectedActividad.ponderacion || 0)) {
        this.toast.warning(`La suma de ponderaciones de las sub-actividades no puede exceder la del padre (${this.selectedActividad.ponderacion}%).`);
        this.procesando = false;
        return;
      }
    }
    
    const payload: Partial<Actividad> = {
      ...this.subActividadForm,
      materiaId: Number(this.selMateria),
      trimestreId: Number(this.selTrimestre)
    };
    
    console.log('Payload de sub-actividad a guardar:', JSON.stringify(payload, null, 2));

    const isEdit = !!payload.id;
    const serviceCall = isEdit
      ? this.actividadService.actualizar(payload)
      : this.actividadService.crear(payload);

    serviceCall.subscribe({
      next: () => {
        this.finalizarOperacion(true);
      },
      error: (e) => this.handleError(e, isEdit ? 'actualizar' : 'crear')
    });
  }

  private finalizarOperacion(enModal: boolean = false) {
    this.procesando = false;
    if (enModal) {
      this.cerrarModal();
    } else {
      this.cancelarEdicion();
    }
    this.cargarActividades();
  }

  private handleError(e: any, accion: string) {
    console.error(e);
    this.procesando = false;
    this.toast.error(`Error al ${accion}: ` + (e.error?.message || e.error || e.message));
  }

  logout() {
    this.authService.logout();
  }
}
