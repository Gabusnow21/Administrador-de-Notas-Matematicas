import { Component, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { ToastContainerComponent } from './components/toast-container/toast-container';
import { ThemeService } from './services/theme';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastContainerComponent],
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('frontend');
  // Instanciar el ThemeService en la raíz aplica el tema guardado
  // (data-theme/data-bs-theme + variables de navbar/sidebar) al arrancar.
  protected readonly themeService = inject(ThemeService);
}
