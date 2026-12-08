import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../environments/environment';

export interface Escuela {
  id?: number;
  nombre: string;
  codigo: string;
  logoIzquierda?: string | null;
  logoDerecha?: string | null;
  lineasContacto?: string | null;
  activo: boolean;
  creadoEn?: string;
}

/** CRUD de escuelas (multi-tenant). El backend restringe el CRUD a SUPER_ADMIN. */
@Injectable({ providedIn: 'root' })
export class EscuelaService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/escuelas`;
  private readonly apiUsuarios = `${environment.apiUrl}/usuarios`;

  listar(): Observable<Escuela[]> {
    return this.http.get<Escuela[]>(this.apiUrl);
  }

  /** Escuela del usuario autenticado (o la elegida por un SUPER_ADMIN). */
  mia(): Observable<Escuela> {
    return this.http.get<Escuela>(`${this.apiUrl}/mia`);
  }

  crear(escuela: Escuela): Observable<Escuela> {
    return this.http.post<Escuela>(this.apiUrl, escuela);
  }

  actualizar(id: number, escuela: Escuela): Observable<Escuela> {
    return this.http.put<Escuela>(`${this.apiUrl}/${id}`, escuela);
  }

  /** Asigna un usuario a una escuela (solo SUPER_ADMIN). */
  asignarUsuario(usuarioId: number, escuelaId: number | null): Observable<unknown> {
    return this.http.patch(`${this.apiUsuarios}/${usuarioId}/escuela`, { escuelaId });
  }
}
