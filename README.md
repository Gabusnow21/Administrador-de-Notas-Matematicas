# 🎓 Sistema de Gestión de Calificaciones

![Java](https://img.shields.io/badge/Java-17-orange?style=for-the-badge&logo=java)
![Spring Boot](https://img.shields.io/badge/Spring_Boot-3-brightgreen?style=for-the-badge&logo=spring)
![Angular](https://img.shields.io/badge/Angular-17%2B-dd0031?style=for-the-badge&logo=angular)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-blue?style=for-the-badge&logo=postgresql)
![Status](https://img.shields.io/badge/Estado-MVP%20Completado-success?style=for-the-badge)

Una aplicación web robusta y moderna diseñada para la administración académica, el registro de calificaciones y la generación de reportes oficiales. Construida con una arquitectura segura y escalable, enfocada en la experiencia de usuario y la integridad de los datos.

---

## 📋 Tabla de Contenidos
1. [Descripción General](#descripción-general)
2. [Características Principales](#características-principales)
3. [Arquitectura y Tecnologías](#arquitectura-y-tecnologías)
4. [Instalación y Configuración](#instalación-y-configuración)
5. [Despliegue con Docker](#despliegue-con-docker)
6. [Seguridad](#seguridad)
7. [Roadmap](#roadmap)

---

## Descripción General

Este proyecto nace de la necesidad de modernizar la gestión escolar, pasando de procesos manuales a un sistema digital centralizado. Actualmente, el sistema permite:
* **Administradores:** Gestionar la estructura académica (materias, grados, usuarios).
* **Profesores:** Registrar notas, gestionar actividades y descargar boletines.

El sistema se encuentra en su **Fase 2**, ofreciendo un MVP (Producto Mínimo Viable) completamente funcional con seguridad basada en roles y generación de reportes PDF.

---

## Características Principales

###  Gestión Académica
* **CRUD Completo:** Gestión de Grados, Materias, Trimestres y Actividades.
* **Lógica de Notas (Upsert):** Sistema inteligente que detecta si una nota debe crearse o actualizarse, evitando duplicados.
* **Prevención de Errores:** Control de recursión infinita en relaciones bidireccionales JPA.

###  Frontend Moderno (Angular 17)
* **Standalone Components:** Arquitectura modular sin `AppModule`.
* **Signals & Control Flow:** Uso de la nueva sintaxis `@if`, `@for` para máximo rendimiento.
* **UX Reactiva:** Selectores en cascada (Grado -> Materia -> Actividad), *loading spinners* y validaciones visuales.

###  Reportes Avanzados
* **Motor JasperReports:** Generación de boletines oficiales en formato PDF "pixel-perfect".
* **Descarga de BLOBs:** Manejo de flujos binarios para descargas directas en el navegador sin pop-ups.
* **Cálculos Automáticos:** El backend procesa promedios aritméticos y agrupaciones antes de renderizar el reporte.

---

## Arquitectura y Tecnologías

### Stack Tecnológico

|Capa |	Tecnología	| Detalles|
|:------------|:-----------------|:----------------------|
|Base de Datos|	PostgreSQL	|Modelo relacional normalizado.|
|Backend	|Spring Boot 3 (Java 17)	|API RESTful, JPA, Hibernate.|
|Seguridad	|JWT (Stateless)	|Inyección de Roles (Claims), Filtros |personalizados.|
|Frontend	|Angular 17+	|Standalone, Bootstrap 5, RxJS.|
|Reportes	|JasperReports 6.20	|Diseño .jrxml y exportación PDF.|

### Diagrama de Flujo Simplificado
```mermaid
graph TD
    A[Cliente Angular 17] -->|JWT Auth| B(Spring Security Filter)
    B --> C{Rol?}
    C -->|ADMIN| D[Configuración Usuarios/Grados]
    C -->|USER| E[Carga de Notas]
    E --> F[API REST Spring Boot]
    D --> F
    F --> G[(PostgreSQL)]
    F --> H[JasperReports Engine]
    H -->|PDF Byte Stream| A
```

---

## Instalación y Configuración
Prerrequisitos
Java JDK 17+

Node.js (v18+) & Angular CLI

PostgreSQL

1. Backend (Spring Boot)
Clonar el repositorio.

Configurar `src/main/resources/application.properties` con tus credenciales de BD:

`Properties`

```
spring.datasource.url=jdbc:postgresql://localhost:5432/tu_base_de_datos
spring.datasource.username=tu_usuario
spring.datasource.password=tu_contraseña
````
Ejecutar el proyecto:


`Bash`

```./mvnw spring-boot:run```
2. Frontend (Angular)
Navegar a la carpeta del cliente.

Instalar dependencias:

`Bash`
`pnpm install`

Iniciar el servidor de desarrollo:

`Bash`
`pnpm ng serve`

Acceder a `http://localhost:4200.`

**Modo local:** Para apuntar a un backend local en el puerto 8081:
`Bash`
`pnpm ng serve --configuration local`

**Desarrollo de Backend:**
- Copia `.env.example` a `.env` en la raiz del proyecto
- Ajusta las variables de entorno segun tu entorno local
- Asegurate de tener PostgreSQL corriendo en el puerto 5433 (configurado en `application-dev.properties`)
- La `jwt.secret.key` debe ser un string Base64 válido (genera una con `openssl rand -base64 64`)

## Despliegue con Docker

### Variables de entorno

```bash
cp .env.example .env
```

Edita `.env` con los valores del entorno (BD, JWT, etc.). Este archivo **no se versiona**
(`.gitignore` lo excluye) y es la única fuente de secretos para los despliegues.

Valores mínimos requeridos:

| Variable | Descripción |
|---|---|
| `DB_NAME` / `DB_USER` / `DB_PASSWORD` | Credenciales de PostgreSQL |
| `JDBC_DATABASE_URL` | `jdbc:postgresql://db:5432/<bd>` (host `db` dentro de la red Docker) |
| `JWT_SECRET` | Clave Base64 para firmar tokens (`openssl rand -base64 64`) |

### Local (frontend en `http://localhost:4200`)

```bash
./start.sh
```

Usa `docker-compose.local.yml` y `.env`.

### Producción (Traefik + `gestor.edumathsv.work`)

```bash
./deploy.sh
```

Usa `docker-compose.yml` y `.env`: construye y levanta `db`, `backend` y `frontend`.
El reverse proxy global se levanta aparte (compartido entre stacks):

```bash
docker compose -f proxy-global/docker-compose.yml up -d
```

Notas:
- La BD no publica puertos al host; solo el backend accede a ella por `gestor_network`.
  Para consultarla: `docker exec gestor_db psql -U <usuario> -d <bd>`.
- El dashboard de Traefik no se expone; no hay puerto 8080 publicado.
- En el perfil `prod` el backend no imprime SQL ni logs DEBUG de seguridad/web.

## App de escritorio (Tauri)

El mismo frontend Angular se empaqueta con [Tauri 2](https://v2.tauri.app/)
(config en `frontend/src-tauri/`, plan completo en `PLAN-TAURI-DESKTOP.md`).
En desktop las rutas usan hash (`#/dashboard`); en web se conserva la ruta
normal. El build de producción apunta a `https://gestor.edumathsv.work/api`;
el modo dev desktop (`desktop-dev`) apunta al backend local en `localhost:8081`.

### Prerrequisitos

```bash
# Rust vía rustup (Tauri 2.13 requiere rustc >= 1.92)
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
source "$HOME/.cargo/env"

# Dependencias de sistema (Debian/Ubuntu)
sudo apt update
sudo apt install libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev libayatana-appindicator3-dev librsvg2-dev pkg-config
```

### Comandos

```bash
cd frontend
pnpm install
pnpm tauri:doctor     # diagnóstico de prerrequisitos (Rust, WebKitGTK, mingw/NSIS)
pnpm tauri info       # info del entorno Tauri
pnpm tauri:dev        # desarrollo: levanta Angular (desktop-dev) + ventana Tauri
pnpm tauri:build:linux  # AppImage + .deb
pnpm tauri:build:win    # instalador Windows NSIS (en Windows nativo usa MSVC;
                        # desde Linux, cross-compile GNU con mingw: sudo apt install gcc-mingw-w64-x86-64 nsis)
```

Artefactos: `frontend/src-tauri/target/<target>/release/bundle/`.

### Troubleshooting

- **`failed to run 'cargo metadata' ... No such file or directory`**: Rust está
  instalado pero `~/.cargo/bin` no está en el `PATH` del proceso (pnpm ejecuta
  los scripts con `sh -c`, que no lee `~/.bashrc`). Solución:
  `source "$HOME/.cargo/env"` en la misma terminal, o abrir una terminal nueva.
  Los scripts `build-linux.sh`/`build-windows.sh` lo detectan y lo corrigen solos.
- **rustc muy viejo (< 1.92)**: `rustup update stable`.
- **Falta `makensis`** al compilar Windows: `sudo apt install nsis`.
- La primera compilación tarda varios minutos (compila las crates de Tauri).

## Seguridad
El sistema implementa una estrategia de seguridad robusta:

JWT (JSON Web Tokens): Autenticación stateless.

Role-Based Access Control (RBAC):

El token incluye Claims con el rol del usuario.

Backend: `SecurityFilterChain` protege endpoints críticos.

Frontend: `Guards` y decodificación de token (`jwt-decode`) para proteger rutas y adaptar el menú de navegación.

CORS: Configurado para permitir verbos GET, POST, PUT, DELETE, OPTIONS desde el cliente Angular, sin credenciales (la auth va en la cabecera `Authorization`).

JWT: la clave se lee siempre de `JWT_SECRET` (entorno); no hay claves hardcodeadas en el repo. La app de escritorio (Tauri) aplica una CSP que limita scripts/estilos/conexiones a los orígenes del propio sistema ([`SEGURIDAD.md`](SEGURIDAD.md)).

**Admin inicial:** no hay cuenta por defecto. En un despliegue nuevo, define
`ADMIN_EMAIL` y `ADMIN_PASSWORD` en tu `.env` (nunca en el repo) y el backend
creará ese único usuario `ADMIN` al arrancar; luego puedes vaciar ambas
variables. Detalle y resto de reglas de seguridad: ver [`SEGURIDAD.md`](SEGURIDAD.md).

---

## Roadmap
El desarrollo continúa hacia la independencia de conexión y uso de escritorio.

[x] Empaquetado Desktop: Integración con Tauri 2 para generar ejecutable .exe/AppImage (ver sección "App de escritorio").

[ ] Base de Datos Local: Implementación de SQLite para almacenamiento local.

[ ] Sincronización: Mecanismo de sincronización Offline-First (Local -> Nube).

[ ] Edición Masiva: Tabla tipo Excel para carga rápida de notas por lote.

**Pasos para aplicar:**
1. Reiniciar el backend para que cargue la nueva clave
2. Limpiar el localStorage del navegador si había tokens previos
3. Loguearse de nuevo con las credenciales provisionadas por entorno (ver arriba)

---

# Autor: Gabriel Ernesto Diaz Galdamez
