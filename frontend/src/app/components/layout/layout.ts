import { Component, inject, signal } from '@angular/core';
import { RouterOutlet, RouterLink, RouterLinkActive } from '@angular/router';
import { SidebarComponent } from '../sidebar/sidebar';
import { ThemePanelComponent } from '../theme-panel/theme-panel';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth';
import { SyncService } from '../../services/sync';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, SidebarComponent, ThemePanelComponent, CommonModule],
  templateUrl: './layout.html',
  styleUrl: './layout.css'
})
export class LayoutComponent {
  public authService = inject(AuthService);
  public syncService = inject(SyncService);
  isDropdownOpen = false;
  readonly isThemePanelOpen = signal(false);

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