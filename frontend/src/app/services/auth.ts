import { HttpClient } from '@angular/common/http';
import { Injectable, inject, PLATFORM_ID } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { tap, catchError } from 'rxjs';
import { Router } from '@angular/router';
import { jwtDecode } from 'jwt-decode';
import { LocalDbService } from './local-db';
import { Observable, from, of, throwError } from 'rxjs';
import { environment } from '../environments/environment';

@Injectable({
  providedIn: 'root',
})

export class AuthService {
  // Inyección de dependencias moderna (Angular 16+)
  private http = inject(HttpClient);
  private router = inject(Router);
  private localDb = inject(LocalDbService); 
  private platformId = inject(PLATFORM_ID);

  // URL de tu Backend (Asegúrate que coincida con tu Spring Boot)
  private apiUrl = `${environment.apiUrl}/auth`;
  private tokenKey = 'authToken';
  private offlineUserKey = 'offlineUser';

  constructor() { }

  private get isOnline(): boolean { return navigator.onLine; }

  // --- FUNCIÓN AUXILIAR PARA GENERAR HASH SHA-256 ---
  private async hashPassword(password: string): Promise<string> {
    const encoder = new TextEncoder();
    const data = encoder.encode(password);
    const hashBuffer = await crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    const hashHex = hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    return hashHex;
  }

  // --- LOGIN HIBRIDO---
  login(credentials: {username: string, password: string}): Observable<any> {

    if (this.isOnline) {
      // Intento Online
      return this.http.post<any>(`${this.apiUrl}/login`, credentials).pipe(
        tap(async response => {
          if (response.token) {
            this.setToken(response.token);

            // 🔒 GUARDAR HASH DE CONTRASEÑA PARA VALIDACIÓN OFFLINE FUTURA
            const passwordHash = await this.hashPassword(credentials.password);
            const user = await this.localDb.getUsuarioByUsername(credentials.username);

            if (user) {
              // Actualizar usuario existente con el hash
              await this.localDb.usuarios.where('username').equals(credentials.username)
                .modify({ passwordHash: passwordHash });
            }

            // Limpiamos sesión offline si existía
            if (isPlatformBrowser(this.platformId)) {
              localStorage.removeItem(this.offlineUserKey);
            }
          }
        }),
        catchError(err => {
          // Solo sin red (status 0) se usa la sesion offline: ante un
          // rechazo del servidor (401/403/429) no se intenta el bypass local.
          if (err?.status === 0) {
            return this.loginOffline(credentials);
          }
          return throwError(() => err);
        })
      );
    } else {
      // Intento directo Offline
      return this.loginOffline(credentials);
    }
  }

  // --- LÓGICA LOGIN OFFLINE ---
  private loginOffline(credentials: {username: string, password: string}): Observable<any> {
    return from(this.hashPassword(credentials.password).then(async inputHash => {
      const user = await this.localDb.getUsuarioByUsername(credentials.username);

      if (!user) {
        throw new Error('Usuario no encontrado localmente (Debes iniciar sesión online al menos una vez)');
      }

      // SUPER_ADMIN nunca entra offline: exige conexion para aplicar su 2FA.
      if (user.role === 'SUPER_ADMIN') {
        throw new Error('La cuenta SUPER_ADMIN requiere conexión para iniciar sesión.');
      }

      // 🔒 VALIDACIÓN DE CONTRASEÑA CON HASH
      if (!user.passwordHash) {
        throw new Error('Sin credenciales offline. Debes iniciar sesión online al menos una vez para habilitar modo offline.');
      }

      // Comparar el hash de la contraseña ingresada con el hash guardado
      if (inputHash !== user.passwordHash) {
        throw new Error('Contraseña incorrecta');
      }

      // ✅ Contraseña válida - Permitir acceso offline
      const fakeToken = this.createFakeToken(user);
      this.setToken(fakeToken);

      // Guardamos flag de sesión offline (sin passwordHash)
      if (isPlatformBrowser(this.platformId)) {
        const { passwordHash, ...safeUserData } = user;
        localStorage.setItem(this.offlineUserKey, JSON.stringify(safeUserData));
      }

      return { token: fakeToken };
    }));
  }

  // Crear un token falso para que el resto de la app (getRole, etc) funcione
  private createFakeToken(user: any): string {
    const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const payload = btoa(JSON.stringify({ 
      sub: user.username, 
      role: user.role, 
      nombre: user.nombre + " " + user.apellido,
      offline: true,
      exp: Math.floor(Date.now() / 1000) + (7 * 24 * 60 * 60)
    }));
    const signature = "offline_signature";
    return `${header}.${payload}.${signature}`;
  }

  // --- SEGUNDO PASO 2FA (SUPER_ADMIN con 2FA activo) ---
  // El challengeToken vive solo en memoria (componente), nunca en storage.
  verify2fa(challengeToken: string, code: string): Observable<any> {
    return this.http.post<any>(`${this.apiUrl}/verify-2fa`, { challengeToken, code }).pipe(
      tap(response => {
        if (response.token) {
          this.setToken(response.token);
          if (isPlatformBrowser(this.platformId)) {
            localStorage.removeItem(this.offlineUserKey);
          }
        }
      })
    );
  }

  setup2fa(): Observable<{ secret: string; uri: string }> {
    return this.http.post<{ secret: string; uri: string }>(`${this.apiUrl}/2fa/setup`, {});
  }

  enable2fa(code: string): Observable<{ recoveryCodes: string[] }> {
    return this.http.post<{ recoveryCodes: string[] }>(`${this.apiUrl}/2fa/enable`, { code });
  }

  disable2fa(code: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/2fa/disable`, { code });
  }

  changePassword(currentPassword: string, newPassword: string): Observable<void> {
    return this.http.post<void>(`${this.apiUrl}/change-password`, { currentPassword, newPassword });
  }

  // --- REGISTRO (Opcional por ahora) ---
  register(userData: any) {
    return this.http.post<any>(`${this.apiUrl}/register`, userData).pipe(
      tap(response => {
        if (response.token) {
          this.setToken(response.token);
        }
      })
    );
  }

  // --- LOGOUT ---
  logout() {
    if (isPlatformBrowser(this.platformId)) {
      localStorage.removeItem(this.tokenKey);
      localStorage.removeItem(this.offlineUserKey);
    }
    this.router.navigate(['/login']);
  }

  // --- UTILIDADES ---

  // --- MÉTODOS SEGUROS (SSR SAFE) ---

  private setToken(token: string) {
    // Solo guardamos si estamos en el navegador
    if (isPlatformBrowser(this.platformId)) {
      localStorage.setItem(this.tokenKey, token);
    }
  }

  // Obtener el token (para adjuntarlo a las peticiones)
  getToken(): string | null {
    if (isPlatformBrowser(this.platformId)) {
      return localStorage.getItem(this.tokenKey);
    }
    return null; // En el servidor retornamos null
  }

  // Saber si el usuario está logueado (para proteger rutas)
  isLoggedIn(): boolean {
    if (isPlatformBrowser(this.platformId)) {
      return !!localStorage.getItem(this.tokenKey);
    }
    return false; // En el servidor retornamos false
  }

  private getDecodedToken(): any {
    const token = this.getToken();
    if (token) {
      try {
        return jwtDecode(token);
      } catch(e) {
        return null;
      }
    }
    return null;
  }

  isTokenExpired(): boolean {
    const decoded: any = this.getDecodedToken();
    if (!decoded || !decoded.exp) return true;
    const currentTime = Math.floor(Date.now() / 1000);
    return decoded.exp < currentTime;
  }

  isTokenOffline(): boolean {
    const token = this.getToken();
    if (!token) return false;
    const decoded: any = this.getDecodedToken();
    return decoded?.offline === true || token.includes('offline_signature');
  }

  getRole(): string {
    const decoded: any = this.getDecodedToken();
    if (!decoded) return '';
    
    return decoded.role || ''; 
  }

  isAdmin(): boolean {
    const role = this.getRole();
    return role === 'ADMIN';
  }

  /** Administra todas las escuelas (multi-tenant). */
  isSuperAdmin(): boolean {
    return this.getRole() === 'SUPER_ADMIN';
  }

  isTeacher(): boolean {
    const role = this.getRole();
    return role === 'USER';
  }

  getUserName(): string {
    const decoded: any = this.getDecodedToken();
    return decoded?.nombre || decoded?.sub || 'Usuario';
  }
}
