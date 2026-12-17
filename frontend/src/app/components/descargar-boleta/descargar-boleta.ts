import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TicketService } from '../../services/ticket.service';
import { Reporte } from '../../services/reporte';
import { ReporteConfigService } from '../../services/reporte-config.service';

@Component({
  selector: 'app-descargar-boleta',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './descargar-boleta.html',
  styleUrls: ['./descargar-boleta.css']
})
export class DescargarBoleta {
  private ticketService = inject(TicketService);
  private reporteService = inject(Reporte);
  private configService = inject(ReporteConfigService);

  nie: string = '';
  apellidos: string = '';
  fechaNacimiento = '';
  downloading = false;
  checkingNie = false;
  error = '';

  onInput() {
    this.error = '';
  }

  isNieValid(): boolean {
    return /^\d{8}$/.test(this.nie);
  }

  isFormValid(): boolean {
    // Segundo factor: fecha de nacimiento (preferente) o apellidos (respaldo).
    return this.isNieValid() && (!!this.fechaNacimiento || this.apellidos.trim().length >= 2);
  }

  onSubmit() {
    if (!this.isNieValid()) {
      this.error = 'El NIE debe tener exactamente 8 dígitos.';
      return;
    }
    if (!this.fechaNacimiento && this.apellidos.trim().length < 2) {
      this.error = 'Ingresa la fecha de nacimiento o los apellidos del estudiante.';
      return;
    }

    this.checkingNie = true;
    this.downloading = true;
    this.error = '';

    // Primero se verifica NIE + segundo factor; el token recibido (10 min)
    // autoriza pedir los datos y la configuración de reporte de ese NIE.
    this.ticketService.verificar(
      this.nie,
      this.apellidos.trim() || undefined,
      this.fechaNacimiento || undefined,
    ).subscribe({
      next: ({ token }) => {
        this.ticketService.getBoletaData(this.nie, token).subscribe({
          next: async (datos) => {
            try {
              // Plantilla resuelta para el estudiante (global → grado → docente).
              const config = await this.configService.obtenerPublica(this.nie, token);
              const blob = this.reporteService.generarPdfDesdeDatos(datos, config);
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = `boleta_${this.nie}.pdf`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              URL.revokeObjectURL(url);
              this.checkingNie = false;
              this.downloading = false;
            } catch {
              this.checkingNie = false;
              this.downloading = false;
              this.error = 'No se pudo generar la boleta. Intenta de nuevo.';
            }
          },
          error: (err) => this.fallo(err),
        });
      },
      error: (err) => this.fallo(err),
    });
  }

  private fallo(err: { status?: number }) {
    this.checkingNie = false;
    this.downloading = false;
    if (err?.status === 401) {
      this.error = 'Datos no válidos. Verifica el NIE y el segundo dato del estudiante.';
    } else if (err?.status === 404) {
      this.error = 'No hay boleta disponible para este NIE.';
    } else if (err?.status === 429) {
      this.error = 'Demasiadas solicitudes. Intenta de nuevo en un minuto.';
    } else {
      this.error = 'Error al obtener la boleta. Verifica tu conexión.';
    }
  }
}
