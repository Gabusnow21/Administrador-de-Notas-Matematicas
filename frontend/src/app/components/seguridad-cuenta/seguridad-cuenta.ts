import { Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import QRCode from 'qrcode';
import { AuthService } from '../../services/auth';
import { UsuarioService } from '../../services/usuario';
import { ToastService } from '../../services/toast.service';

interface Setup2fa {
  secret: string;
  uri: string;
  qrDataUrl: string;
}

/**
 * Seguridad de la cuenta (solo SUPER_ADMIN ve el enlace y la ruta exige ese rol):
 * cambio de contraseña y verificación en dos pasos (TOTP) con códigos de recuperación.
 */
@Component({
  selector: 'app-seguridad-cuenta',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule],
  templateUrl: './seguridad-cuenta.html',
  styleUrl: './seguridad-cuenta.css',
})
export class SeguridadCuenta implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly usuarioService = inject(UsuarioService);
  private readonly toast = inject(ToastService);

  cargando = true;
  twoFactorEnabled = false;
  procesando = false;

  setup: Setup2fa | null = null;
  codigoActivar = '';
  codigoDesactivar = '';
  /** Códigos de recuperación: se muestran UNA sola vez tras activar. */
  recoveryCodes: string[] = [];

  passwordForm: FormGroup = this.fb.group({
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(8)]],
  });

  ngOnInit(): void {
    this.usuarioService.getMe().subscribe({
      next: (me: any) => {
        this.twoFactorEnabled = !!me?.twoFactorEnabled;
        this.cargando = false;
      },
      error: () => {
        this.cargando = false;
        this.toast.error('No se pudo cargar el estado de seguridad.');
      },
    });
  }

  cambiarPassword() {
    if (this.passwordForm.invalid) return;
    this.procesando = true;
    const { currentPassword, newPassword } = this.passwordForm.value;
    this.authService.changePassword(currentPassword, newPassword).subscribe({
      next: () => {
        this.procesando = false;
        this.passwordForm.reset();
        this.toast.success('Contraseña actualizada correctamente.');
      },
      error: (err) => {
        this.procesando = false;
        this.toast.error(err?.status === 401
          ? 'La contraseña actual no coincide.'
          : (err?.error?.message || 'No se pudo cambiar la contraseña.'));
      },
    });
  }

  async iniciarActivacion() {
    this.procesando = true;
    this.recoveryCodes = [];
    this.authService.setup2fa().subscribe({
      next: async (resp) => {
        try {
          const qrDataUrl = await QRCode.toDataURL(resp.uri, { margin: 1, width: 220 });
          this.setup = { secret: resp.secret, uri: resp.uri, qrDataUrl };
        } catch {
          this.setup = { secret: resp.secret, uri: resp.uri, qrDataUrl: '' };
        }
        this.procesando = false;
      },
      error: () => {
        this.procesando = false;
        this.toast.error('No se pudo iniciar la activación 2FA.');
      },
    });
  }

  activar() {
    const code = this.codigoActivar.trim();
    if (!code) return;
    this.procesando = true;
    this.authService.enable2fa(code).subscribe({
      next: (resp) => {
        this.procesando = false;
        this.twoFactorEnabled = true;
        this.setup = null;
        this.codigoActivar = '';
        this.recoveryCodes = resp.recoveryCodes ?? [];
        if (this.recoveryCodes.length) {
          this.toast.success('Verificación en dos pasos activada. Guarda tus códigos de recuperación.');
        } else {
          this.toast.success('Verificación en dos pasos activada.');
        }
      },
      error: (err) => {
        this.procesando = false;
        this.toast.error(err?.status === 401 ? 'Código inválido. Revisa el código de tu app.' : 'No se pudo activar la verificación en dos pasos.');
      },
    });
  }

  desactivar() {
    const code = this.codigoDesactivar.trim();
    if (!code) return;
    this.procesando = true;
    this.authService.disable2fa(code).subscribe({
      next: () => {
        this.procesando = false;
        this.twoFactorEnabled = false;
        this.codigoDesactivar = '';
        this.recoveryCodes = [];
        this.toast.success('Verificación en dos pasos desactivada.');
      },
      error: (err) => {
        this.procesando = false;
        this.toast.error(err?.status === 401 ? 'Código inválido.' : 'No se pudo desactivar la verificación en dos pasos.');
      },
    });
  }

  copiarCodigos() {
    navigator.clipboard.writeText(this.recoveryCodes.join('\n'))
      .then(() => this.toast.success('Códigos copiados.'))
      .catch(() => this.toast.error('No se pudo copiar al portapapeles.'));
  }

  descargarCodigos() {
    const blob = new Blob(
      [['Códigos de recuperación EduMath (guárdalos en un lugar seguro, son de un solo uso):', '', ...this.recoveryCodes].join('\n')],
      { type: 'text/plain' },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'edumath-codigos-recuperacion.txt';
    a.click();
    URL.revokeObjectURL(url);
  }
}
