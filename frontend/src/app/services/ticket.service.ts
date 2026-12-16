import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

// Estructura plana que entrega el backend para generar la boleta con jsPDF.
// Espeja BoletaDataDTO del backend (dev.gabus.dto.Ticket).
export interface BoletaData {
  estudiante: {
    nombres: string;
    apellidos: string;
    codigoProgreso: string;
  };
  calificaciones: { nota: number; actividadId: number }[];
  actividades: { id: number; nombre: string; ponderacion: number; materiaId: number; trimestreId: number }[];
  materias: { id: number; nombre: string }[];
  trimestres: { id: number }[];
}

/** Respuesta de POST /tickets/verify: token temporal para el flujo público. */
export interface TicketVerifyResponse {
  token: string;
  expiresInSeconds: number;
}

@Injectable({
  providedIn: 'root',
})
export class TicketService {
  private http = inject(HttpClient);
  private apiUrl = environment.apiUrl;

  /**
   * Verifica NIE + apellidos y recibe el token temporal (10 min) que
   * autoriza datos/descarga/configuración de ese NIE. Sin token el backend
   * responde 401: el NIE por sí solo ya no basta.
   */
  verificar(nie: string, apellidos: string): Observable<TicketVerifyResponse> {
    return this.http.post<TicketVerifyResponse>(`${this.apiUrl}/tickets/verify`, { nie, apellidos });
  }

  getBoletaData(nie: string, token: string): Observable<BoletaData> {
    return this.http.get<BoletaData>(`${this.apiUrl}/tickets/data/${nie}`, {
      headers: this.conToken(token),
    });
  }

  descargarPdf(nie: string, token: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/tickets/download/${nie}`, {
      headers: this.conToken(token),
      responseType: 'blob',
    });
  }

  private conToken(token: string): HttpHeaders {
    return new HttpHeaders({ 'X-Ticket-Token': token });
  }
}
