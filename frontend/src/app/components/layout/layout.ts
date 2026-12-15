import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SidebarComponent } from '../sidebar/sidebar';
import { ThemePanelComponent } from '../theme-panel/theme-panel';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth';
import { SyncService } from '../../services/sync';
import { Escuela, EscuelaService } from '../../services/escuela';
import { SchoolContextService } from '../../services/school-context';
import { ToastService } from '../../services/toast.service';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SidebarComponent, ThemePanelComponent, CommonModule, FormsModule],
  templateUrl: './layout.html',
  styleUrl: './layout.css'
})
export class LayoutComponent implements OnInit {
  public authService = inject(AuthService);
  public syncService = inject(SyncService);
  public schoolContext = inject(SchoolContextService);
  private escuelaService = inject(EscuelaService);
  private toast = inject(ToastService);
  isDropdownOpen = false;
  readonly isThemePanelOpen = signal(false);

  escuelas: Escuela[] = [];
  escuelaSeleccionada: number | null = null;

  ngOnInit(): void {
    if (!this.authService.isSuperAdmin()) return;
    this.escuelaSeleccionada = this.schoolContext.escuelaId();
    this.escuelaService.listar().subscribe({
      next: (escuelas) => (this.escuelas = escuelas),
      error: () => (this.escuelas = []),
    });
  }

  /** Cambia la escuela activa del SUPER_ADMIN y recarga para refrescar datos. */
  cambiarEscuela(valor: number | string | null): void {
    const id = valor === null || valor === '' ? null : Number(valor);
    const actual = this.schoolContext.escuelaId();
    if (id === actual) return;

    // Cambiar de escuela sin conexion dejaria la cache local de la escuela
    // anterior como fuente de datos; se exige conexion para refrescar.
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      this.escuelaSeleccionada = actual;
      this.toast.warning('Necesitas conexión para cambiar de escuela.');
      return;
    }

    this.schoolContext.set(id);
    if (typeof window !== 'undefined') {
      window.location.reload();
    }
  }

  toggleDropdown() {
    this.isDropdownOpen = !this.isDropdownOpen;
  }

  logout() {
    this.authService.logout();
    this.isDropdownOpen = false;
  }

  forzarSincronizacion() {
    this.syncService.sincronizar();
  }

  openThemePanel() {
    this.isDropdownOpen = false;
    this.isThemePanelOpen.set(true);
  }

  closeThemePanel() {
    this.isThemePanelOpen.set(false);
  }
}