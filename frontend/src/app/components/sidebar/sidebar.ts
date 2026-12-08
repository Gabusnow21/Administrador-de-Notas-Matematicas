import { Component, inject, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth';

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css'
})
export class SidebarComponent {
  public authService = inject(AuthService);

  /** El padre (Layout) abre el panel de Apariencia. */
  readonly themeRequested = output<void>();
  
  isExpanded = false;

  toggle() {
    this.isExpanded = !this.isExpanded;
  }
}
