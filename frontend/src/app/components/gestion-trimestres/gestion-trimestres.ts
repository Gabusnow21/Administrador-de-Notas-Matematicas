import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Trimestre, TrimestreService } from '../../services/trimestre';
import { AuthService } from '../../services/auth';
import { ToastService } from '../../services/toast.service';
import { SkeletonComponent } from '../shared/skeleton/skeleton';
import { BottomSheetComponent } from '../shared/bottom-sheet/bottom-sheet';
import { ActionMenuComponent, ActionMenuItem } from '../shared/action-menu/action-menu';

@Component({
  selector: 'app-gestion-trimestres',
  standalone: true,
  imports: [FormsModule, DatePipe, NgTemplateOutlet, SkeletonComponent, BottomSheetComponent, ActionMenuComponent],
  templateUrl: './gestion-trimestres.html',
  styleUrl: './gestion-trimestres.css'
})
export class GestionTrimestres implements OnInit {
  private trimestreService = inject(TrimestreService);
  public authService = inject(AuthService);
  private toast = inject(ToastService);

  trimestres: Trimestre[] = [];
  loading = true;
  procesando = false;
  esEdicion = false;
  mostrarFormularioMovil = false;

  trimestreForm: Partial<Trimestre> = {
    nombre: '',
    anioEscolar: new Date().getFullYear(),
    activo: true
  };

  ngOnInit() {
    this.cargarTrimestres();
  }

  cargarTrimestres() {
    this.loading = true;
    this.trimestreService.getAll().subscribe({
      next: (data) => {
        this.trimestres = data;
        this.loading = false;
      },
      error: (e) => {
        console.error(e);
        this.loading = false;
      }
    });
  }

  guardar() {
    this.procesando = true;
    const obs = this.esEdicion
      ? this.trimestreService.actualizar(this.trimestreForm as Trimestre)
      : this.trimestreService.crear(this.trimestreForm);

    obs.subscribe({
      next: () => {
        this.procesando = false;
        this.cancelarEdicion();
        this.cargarTrimestres();
      },
      error: (e) => {
        this.procesando = false;
        this.toast.error('Error al guardar trimestre');
        console.error(e);
      }
    });
  }

  nuevoTrimestre(): void {
    this.cancelarEdicion();
    this.mostrarFormularioMovil = this.esMovil();
  }

  editar(t: Trimestre) {
    this.esEdicion = true;
    this.trimestreForm = { ...t };
    this.mostrarFormularioMovil = this.esMovil();
  }

  accionesTrimestre(): ActionMenuItem[] {
    return [
      { id: 'editar', label: 'Editar trimestre', icon: 'bi-pencil-fill' },
      { id: 'eliminar', label: 'Eliminar trimestre', icon: 'bi-trash-fill', tone: 'danger' },
    ];
  }

  ejecutarAccionTrimestre(accion: string, trimestre: Trimestre): void {
    if (accion === 'editar') this.editar(trimestre);
    if (accion === 'eliminar') this.eliminar(trimestre);
  }

  cerrarFormularioMovil(): void {
    this.mostrarFormularioMovil = false;
  }

  private esMovil(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 768;
  }

  eliminar(t: Trimestre) {
    if (!confirm('¿Eliminar trimestre?')) return;
    this.trimestreService.borrar(t.id).subscribe({
      next: () => {
        this.toast.success('Trimestre eliminado');
        this.cargarTrimestres();
      },
      error: () => this.toast.error('Error al eliminar')
    });
  }

  cancelarEdicion() {
    this.esEdicion = false;
    this.mostrarFormularioMovil = false;
    this.trimestreForm = {
      nombre: '',
      anioEscolar: new Date().getFullYear(),
      activo: true
    };
  }
}
