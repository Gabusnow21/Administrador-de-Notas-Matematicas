import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { Materia, MateriaService } from '../../services/materia';
import { AuthService } from '../../services/auth';
import { SyncService } from '../../services/sync';
import { ToastService } from '../../services/toast.service';
import { SkeletonComponent } from '../shared/skeleton/skeleton';
import { BottomSheetComponent } from '../shared/bottom-sheet/bottom-sheet';
import { ActionMenuComponent, ActionMenuItem } from '../shared/action-menu/action-menu';

export interface MateriaData {
  id?: number;
  nombre: string;
  descripcion: string;
}

@Component({
  selector: 'app-gestion-materias',
  imports: [FormsModule, SkeletonComponent, BottomSheetComponent, ActionMenuComponent, NgTemplateOutlet],
  templateUrl: './gestion-materias.html',
  styleUrl: './gestion-materias.css',
})
export class GestionMaterias implements OnInit {
  private materiaService = inject(MateriaService);
  public authService = inject(AuthService);
  public syncService = inject(SyncService);
  private toast = inject(ToastService);

  materias: Materia[] = [];
  loading: boolean = true;
  procesando: boolean = false;

  // Estado del formulario
  esEdicion: boolean = false;
  mostrarFormularioMovil = false;
  materiaForm: MateriaData = { nombre: '', descripcion: '' };

  ngOnInit() {
    this.cargarMaterias();
  }

  cargarMaterias() {
    this.loading = true;
    this.materiaService.getAll().subscribe({
      next: (data) => {
        this.materias = data;
        this.loading = false;
      },
      error: (err) => {
        console.error(err);
        this.loading = false;
      }
    });
  }

  nuevaMateria() {
    this.cancelarEdicion();
    this.mostrarFormularioMovil = this.esMovil();
  }

  // Preparar formulario para editar
  editar(materia: Materia) {
    this.esEdicion = true;
    // Copiamos el objeto para no editar la lista en vivo
    this.materiaForm = { ...materia };
    this.mostrarFormularioMovil = this.esMovil();
  }

  // Limpiar formulario
  cancelarEdicion() {
    this.esEdicion = false;
    this.mostrarFormularioMovil = false;
    this.materiaForm = { nombre: '', descripcion: '' };
  }

  accionesMateria(materia: Materia): ActionMenuItem[] {
    return [
      { id: 'editar', label: 'Editar materia', icon: 'bi-pencil-fill' },
      { id: 'eliminar', label: 'Eliminar materia', icon: 'bi-trash-fill', tone: 'danger' },
    ];
  }

  ejecutarAccionMateria(accion: string, materia: Materia): void {
    if (accion === 'editar') this.editar(materia);
    if (accion === 'eliminar') this.eliminar(materia);
  }

  private esMovil(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 768;
  }
  // Guardar cambios (crear o actualizar)
  guardar() {
    this.procesando = true;

    if (this.esEdicion) {
      this.materiaService.actualizar(this.materiaForm as Materia).subscribe({
        next: () => this.finalizarOperacion(),
        error: () => { this.procesando = false; this.toast.error('Error al actualizar'); }
      });
    } else {
      this.materiaService.crear(this.materiaForm as Materia).subscribe({
        next: () => this.finalizarOperacion(),
        error: () => { this.procesando = false; this.toast.error('Error al crear'); }
      });
    }
  }

  eliminar(materia: Materia) {
    if(!confirm('¿Eliminar esta materia?')) return;

    const idParaBorrar = materia.id || materia.localId;

    if (idParaBorrar) {
        this.materiaService.borrar(idParaBorrar).subscribe({
          next: () => {
            this.toast.success('Materia eliminada');
            this.cargarMaterias();
          },
          error: () => this.toast.error('No se pudo eliminar offline.')
        });
    }
  }

  forzarSincronizacion() {
    this.syncService.sincronizar();
  }

  private finalizarOperacion() {
    this.procesando = false;
    this.cancelarEdicion();
    this.cargarMaterias();
  }

  cerrarFormularioMovil(): void {
    this.mostrarFormularioMovil = false;
  }

  logout() {
    this.authService.logout();
  }

}
