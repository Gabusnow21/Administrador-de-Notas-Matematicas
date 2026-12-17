import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth';
import { UsuarioService, Usuario } from '../../services/usuario';
import { ToastService } from '../../services/toast.service';
import { ThemeService } from '../../services/theme';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private router = inject(Router);
  private usuarioService = inject(UsuarioService);
  private toast = inject(ToastService);
  protected readonly themeService = inject(ThemeService);

  isRegistering = false;

  loginForm: FormGroup = this.fb.group({
    username: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required]]
  });

  registerForm: FormGroup = this.fb.group({
    nombre: ['', [Validators.required]],
    apellido: ['', [Validators.required]],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(8)]]
  });

  // Segundo paso 2FA (solo SUPER_ADMIN con 2FA activo)
  needs2fa = false;
  challengeToken = '';
  twoFactorForm: FormGroup = this.fb.group({
    code: ['', [Validators.required]]
  });

  /** Alterna claro/oscuro respetando la preferencia guardada del tema. */
  toggleTheme() {
    this.themeService.setMode(this.themeService.resolvedMode() === 'dark' ? 'light' : 'dark');
  }

  errorMessage: string = '';
  isLoading: boolean = false;

  toggleRegister(event: Event) {
    event.preventDefault();
    this.isRegistering = !this.isRegistering;
    this.errorMessage = '';
    this.loginForm.reset();
    this.registerForm.reset();
  }

  onSubmit() {
    if (this.loginForm.invalid) return;

    this.isLoading = true;
    this.errorMessage = '';

    this.authService.login(this.loginForm.value).subscribe({
      next: (resp) => {
        this.isLoading = false;
        if (resp?.status === '2FA_REQUIRED' && resp?.challengeToken) {
          // Segundo paso: el token temporal vive solo en memoria.
          this.challengeToken = resp.challengeToken;
          this.needs2fa = true;
          this.twoFactorForm.reset();
          return;
        }
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        console.error('Error de login:', err);
        this.isLoading = false;
        if (err.status === 429) {
          this.errorMessage = 'Cuenta bloqueada temporalmente por intentos fallidos. Inténtalo en unos minutos.';
        } else if (err.status === 403 || err.status === 401) {
          this.errorMessage = 'Usuario o contraseña incorrectos.';
        } else {
          this.errorMessage = 'Error de conexión con el servidor.';
        }
      }
    });
  }

  onVerify2fa() {
    if (this.twoFactorForm.invalid) return;
    this.isLoading = true;
    this.errorMessage = '';

    this.authService.verify2fa(this.challengeToken, this.twoFactorForm.value.code?.trim()).subscribe({
      next: () => {
        this.isLoading = false;
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.isLoading = false;
        if (err.status === 429) {
          this.errorMessage = 'Cuenta bloqueada temporalmente por intentos fallidos. Inténtalo en unos minutos.';
          this.cancel2fa();
        } else {
          this.errorMessage = 'Código inválido o expirado. Verifica el código de tu app o usa un código de recuperación.';
        }
      }
    });
  }

  cancel2fa() {
    this.needs2fa = false;
    this.challengeToken = '';
    this.loginForm.reset();
    this.twoFactorForm.reset();
  }

  onRegister() {
    if (this.registerForm.invalid) return;

    this.isLoading = true;
    this.errorMessage = '';

    const formValue = this.registerForm.value;
    const newUser: Usuario = {
      nombre: formValue.nombre,
      apellido: formValue.apellido,
      username: formValue.email, // Mapeo de email a username
      password: formValue.password,
      role: 'USER' // Rol por defecto
    };

    this.usuarioService.crear(newUser).subscribe({
      next: () => {
        this.isLoading = false;
        this.isRegistering = false;
        this.toast.success('Registro exitoso! Ahora puedes iniciar sesión.');
        this.loginForm.reset();
      },
      error: (err) => {
        console.error('Error de registro:', err);
        this.isLoading = false;
        if (err.status === 409) {
          this.errorMessage = 'El correo electrónico ya está en uso.';
        } else {
          this.errorMessage = 'Error al registrar el usuario.';
        }
      }
    });
  }
}
