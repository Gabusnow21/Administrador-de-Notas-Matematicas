# Testing E2E con Cypress

Guía para ejecutar y mantener los tests End-to-End del proyecto.

---

## Requisitos previos

1. **PostgreSQL** en `localhost:5433` con la base `gestor_calificaciones`
   (perfil `dev` del backend).
2. **Backend** en `http://localhost:8081`:
   ```bash
   cd backend
   mvn spring-boot:run
   ```
3. **Frontend** en `http://localhost:4200`:
   ```bash
   cd frontend
   pnpm start
   ```
4. **Usuarios de prueba** (seed de desarrollo):
   | Usuario | Contraseña | Rol |
   |---|---|---|
   | `admin@ejemplo.com` | `1234` | ADMIN |
   | `prueba-noadmin@test.com` | `1234` | USER (docente) |

   Los specs de `reportes.cy.ts` y el login real dependen de estos usuarios.

---

## Instalación

```bash
cd frontend
pnpm install
# Descarga del binario de Cypress (la primera vez)
pnpm exec cypress install
```

---

## Ejecución

### Modo headless (CI/local)
```bash
cd frontend
pnpm test:e2e
```

### Modo interactivo
```bash
cd frontend
pnpm test:e2e:open
```

---

## Estructura

```
frontend/e2e/
├── support.ts                # Comandos (login, loginViaApi, logout) y neutralización de animaciones
├── descargar-boleta.cy.ts    # Smoke de la página pública por NIE
├── pages/                    # Page Object Models
│   ├── login.page.ts
│   └── dashboard.page.ts
└── specs/
    ├── login.cy.ts           # Autenticación y accesibilidad del formulario
    ├── navigation.cy.ts      # Rutas protegidas, sidebar y roles
    ├── accessibility.cy.ts   # ARIA, foco y contraste
    └── reportes.cy.ts        # Selector de ámbito y vista "Mi reporte"
```

---

## Tests incluidos

### 1. Login (`specs/login.cy.ts`)
- Formulario visible y botón deshabilitado sin credenciales
- Habilitación al escribir usuario/contraseña
- Error con credenciales inválidas
- Alternar login/registro y accesibilidad del formulario

### 2. Navegación (`specs/navigation.cy.ts`)
- Rutas protegidas redirigen a login
- Sidebar con roles ARIA
- Protección de rutas por rol (admin/docente)

### 3. Accesibilidad (`specs/accessibility.cy.ts`)
- ARIA labels en navegación
- Foco en los campos del formulario
- Contraste y asociación label-input

### 4. Descargar boleta (`descargar-boleta.cy.ts`)
- Página pública por NIE y campo de entrada

### 5. Reportes por ámbito (`specs/reportes.cy.ts`)
- Admin: selector Global / Grado / Docente y guardado deshabilitado sin cambios
- Docente: acceso a `/mis-reportes` sin selector global

---

## Page Object Model

### LoginPage
```typescript
import { LoginPage } from '../pages/login.page';

const loginPage = new LoginPage();
loginPage.visit();
loginPage.login('user@example.com', 'password123');
loginPage.toggleToRegister();
```

### DashboardPage
```typescript
import { DashboardPage } from '../pages/dashboard.page';

const dashboardPage = new DashboardPage();
dashboardPage.visit();
dashboardPage.toggleSidebar();
dashboardPage.clickSidebarLink('Usuarios');
```

---

## Comandos personalizados

Definidos en `e2e/support.ts`:

| Comando | Descripción |
|---------|-------------|
| `cy.login(username, password)` | Login vía UI (verifica `/dashboard`) |
| `cy.loginViaApi(username, password)` | Login vía API y guarda el token |
| `cy.logout()` | Limpia la sesión |

### `cy.session` y rate limit
El backend limita el login a **5 intentos/min por IP**. Los specs que inician
sesión usan `cy.session`, que reutiliza la sesión entre pruebas y evita el 429:

```typescript
function iniciarSesion(usuario: string, contrasena: string): void {
  cy.session(usuario, () => cy.login(usuario, contrasena));
}
```

---

## Configuración

### `cypress.config.ts`
```typescript
export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:4200',
    specPattern: 'e2e/**/*.cy.ts',
    supportFile: 'e2e/support.ts',
    viewportWidth: 1280,
    viewportHeight: 720,
    video: false,
    // En headless la captura agota su timeout y enmascara el error real.
    screenshotOnRunFailure: false,
    env: { apiUrl: 'http://localhost:8081/api' }
  }
});
```

### Animaciones en headless
En modo headless las animaciones CSS no avanzan y los elementos quedan en
`opacity: 0`, lo que rompe las aserciones de visibilidad. `support.ts`
sobrescribe `cy.visit` para neutralizar animaciones y transiciones.

> No se importa `@cypress/angular/support`: el paquete no está instalado y
> ningún spec monta componentes (se prueba la app real).

---

## CI/CD

Actualmente **no hay workflow de GitHub Actions**; el pipeline es una tarea
pendiente. Cuando se añada, debe:

1. Levantar PostgreSQL (servicio) y sembrar los usuarios de prueba.
2. Arrancar backend (8081) y frontend (4200).
3. Ejecutar `pnpm test:e2e`.

Variables para entornos remotos:
```bash
CYPRESS_BASE_URL=https://staging.example.com
CYPRESS_API_URL=https://api-staging.example.com
```

---

## Añadir tests

1. Crear `e2e/specs/nombre.cy.ts` (o `e2e/nombre.cy.ts` para smoke sueltos).
2. Usar Page Objects si aplica.
3. `beforeEach` para la sesión (`cy.session`) y la visita.
4. Patrón AAA (Arrange, Act, Assert).

```typescript
describe('Nombre del Feature', () => {
  beforeEach(() => {
    cy.session('admin', () => cy.login('admin@ejemplo.com', '1234'));
    cy.visit('/ruta');
  });

  it('debería hacer algo', () => {
    // Arrange / Act / Assert
  });
});
```

---

## Troubleshooting

### "element is not visible" con estilos correctos
- Animación pendiente en headless: verificar que `support.ts` neutraliza
  animaciones/transiciones.

### 429 "Demasiados intentos de login"
- Esperar un minuto o usar `cy.session` (una sesión por usuario y spec).

### "Can't resolve '@cypress/angular/support'"
- Ese import no debe existir en `support.ts` (paquete no instalado).

### La captura de fallo agota el timeout
- Mantener `screenshotOnRunFailure: false` en headless.

### Login falla
- Verificar backend en 8081, credenciales seed y CORS.
