import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Escuela, EscuelaService } from '../../services/escuela';
import { Usuario, UsuarioService } from '../../services/usuario';
import { ToastService } from '../../services/toast.service';
import { SkeletonComponent } from '../shared/skeleton/skeleton';
import { BottomSheetComponent } from '../shared/bottom-sheet/bottom-sheet';
import { ActionMenuComponent, ActionMenuItem } from '../shared/action-menu/action-menu';

function escuelaVacia(): Escuela {
  return { nombre: '', codigo: '', activo: true };
}

@Component({
  selector: 'app-gestion-escuelas',
  standalone: true,
  imports: [CommonModule, FormsModule, SkeletonComponent, BottomSheetComponent, ActionMenuComponent],
  templateUrl: './gestion-escuelas.html',
  styleUrl: './gestion-escuelas.css',
})
export class GestionEscuelas implements OnInit {
  private readonly escuelaService = inject(EscuelaService);
  private readonly usuarioService = inject(UsuarioService);
  private readonly toast = inject(ToastService);

  escuelas: Escuela[] = [];
  administradores: Usuario[] = [];

  loading = true;
  procesando = false;
  mostrarFormulario = false;
  esEdicion = false;
  form: Escuela = escuelaVacia();
  administradorSeleccionado: number | null = null;

  ngOnInit(): void {
    this.cargar();
    this.cargarAdministradores();
  }

  cargar(): void {
    this.loading = true;
    this.escuelaService.listar().subscribe({
      next: (escuelas) => {
        this.escuelas = escuelas;
        this.loading = false;
      },
      error: () => {
        this.loading = false;
        this.toast.error('No se pudieron cargar las escuelas.');
      },
    });
  }

  cargarAdministradores(): void {
    this.usuarioService.getAll().subscribe({
      next: (usuarios) => {
        this.administradores = usuarios.filter((u) => u.role === 'ADMIN' || u.role === 'SUPER_ADMIN');
      },
      error: () => {
        this.administradores = [];
      },
    });
  }

  nuevaEscuela(): void {
    this.esEdicion = false;
    this.form = escuelaVacia();
    this.administradorSeleccionado = null;
    this.mostrarFormulario = true;
  }

  editar(escuela: Escuela): void {
    this.esEdicion = true;
    this.form = { ...escuela };
    const admin = this.administradores.find((u) => u.escuelaId === escuela.id);
    this.administradorSeleccionado = admin?.id ?? null;
    this.mostrarFormulario = true;
  }

  cerrarFormulario(): void {
    this.mostrarFormulario = false;
  }

  guardar(): void {
    if (!this.form.nombre?.trim() || !this.form.codigo?.trim()) {
      this.toast.warning('El nombre y el código son obligatorios.');
      return;
    }

    this.procesando = true;
    const peticion = this.esEdicion && this.form.id
      ? this.escuelaService.actualizar(this.form.id, this.form)
      : this.escuelaService.crear(this.form);

    peticion.subscribe({
      next: (guardada) => {
        this.asignarAdministradorSiAplica(guardada);
        this.procesando = false;
        this.mostrarFormulario = false;
        this.toast.success(this.esEdicion ? 'Escuela actualizada.' : 'Escuela creada.');
        this.cargar();
      },
      error: (err) => {
        this.procesando = false;
        this.toast.error(err?.error?.detail || err?.error?.message || 'No se pudo guardar la escuela.');
      },
    });
  }

  accionesEscuela(escuela: Escuela): ActionMenuItem[] {
    return [
      { id: 'editar', label: 'Editar escuela', icon: 'bi-pencil-fill' },
      {
        id: 'estado',
        label: escuela.activo ? 'Desactivar escuela' : 'Activar escuela',
        icon: escuela.activo ? 'bi-pause-circle' : 'bi-play-circle',
        tone: escuela.activo ? 'danger' : 'default',
      },
    ];
  }

  ejecutarAccion(accion: string, escuela: Escuela): void {
    if (accion === 'editar') {
      this.editar(escuela);
      return;
    }
    if (accion === 'estado' && escuela.id) {
      this.escuelaService
        .actualizar(escuela.id, { ...escuela, activo: !escuela.activo })
        .subscribe({
          next: () => {
            this.toast.success(escuela.activo ? 'Escuela desactivada.' : 'Escuela activada.');
            this.cargar();
          },
          error: () => this.toast.error('No se pudo cambiar el estado de la escuela.'),
        });
    }
  }

  private asignarAdministradorSiAplica(guardada: Escuela): void {
    if (!guardada.id || !this.administradorSeleccionado) return;
    this.escuelaService
      .asignarUsuario(this.administradorSeleccionado, guardada.id)
      .subscribe({
        next: () => this.cargarAdministradores(),
        error: () => this.toast.warning('La escuela se guardó, pero no se pudo asignar el administrador.'),
      });
  }
}
