# Plan: Integración Tauri Desktop - Empaquetado .exe y AppImage

## Resumen Ejecutivo

Integrar **Tauri 2.x** en el proyecto Angular 21 existente para generar ejecutables nativos para **Windows (.exe NSIS)** y **Linux (AppImage/Deb)**. La app funcionará en **modo offline-first**利用ando la infraestructura Dexie/IndexedDB ya existente, con sincronización manual al backend desplegado en el VPS.

**Tiempo estimado**: 3-4 horas de implementación

**Estado (dic 2026)**: integración implementada en rama `feature/tauri-desktop`
— dependencias, scaffold, environments `desktop`/`desktop-dev`, scripts de
build, bundles por plataforma, iconos desde `Edumath-login.png` y CORS. La
ruta usa hash solo cuando se detecta Tauri o el environment desktop, para
no afectar la web/SSR. El cross-compile Windows desde Linux usa target GNU
(mingw + NSIS), no MSVC.

**Validado**: build Linux (AppImage/deb) compilado y ejecutado correctamente
por el usuario en su máquina (Rust 1.100 vía rustup + WebKitGTK 4.1). El
environment desktop de desarrollo apunta al backend local
(`http://localhost:8081/api`, `environment.desktop.ts`); el de producción
(`environment.desktop.prod.ts`) apunta a `https://gestor.edumathsv.work/api`.
Los scripts de build usan `frontend/scripts/preflight.sh` (arregla el PATH de
Cargo y verifica rustc >= 1.92) y hay diagnóstico con `pnpm tauri:doctor`.
Pendiente: probar el instalador Windows NSIS en una máquina Windows.

---

## Arquitectura Objetivo

```
┌─────────────────────────────────────────────────────┐
│              APP DESKTOP (Tauri)                    │
│  ┌───────────────────────────────────────────────┐  │
│  │  Angular 21 + Dexie (IndexedDB local)         │  │
│  │  ┌─────────────┐    ┌──────────────────────┐  │  │
│  │  │ SyncService │───→│ LocalDbService       │  │  │
│  │  │ (push/pull) │    │ (7 tablas + status)  │  │  │
│  │  └──────┬──────┘    └──────────────────────┘  │  │
│  └─────────┼─────────────────────────────────────┘  │
└────────────┼────────────────────────────────────────┘
             │ HTTPS (cuando hay internet)
             ▼
┌────────────────────────────────────────┐
│  Nginx (VPS - gestor.edumathsv.work)  │
│  location /api/ → proxy_pass backend   │
└────────────────────────────────────────┘
             │
             ▼
┌────────────────────────────────────────┐
│  Spring Boot (backend:8080)           │
│  PostgreSQL                           │
└────────────────────────────────────────┘
```

---

## Fase 0: Prerrequisitos del Sistema (Linux Ubuntu/Dependencias)

```bash
# Dependencias del sistema para Tauri en Linux
sudo apt update
sudo apt install libwebkit2gtk-4.1-dev \
  build-essential \
  curl \
  wget \
  file \
  libxdo-dev \
  libssl-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev

# Instalar Rust
curl --proto '=https' --tlsv1.2 https://sh.rustup.rs -sSf | sh
source $HOME/.cargo/env

# Verificar
rustc --version
cargo --version
```

---

## Fase 1: Instalación de Dependencias Tauri

**Archivo modificado**: `frontend/package.json`

```bash
cd frontend

# CLI de Tauri (devDependency)
pnpm add -D @tauri-apps/cli@latest

# API de Tauri (dependency, para llamar desde Angular)
pnpm add @tauri-apps/api@latest
```

Scripts a agregar en `package.json`:

```json
{
  "scripts": {
    "tauri": "tauri",
    "tauri:dev": "tauri dev",
    "tauri:build": "tauri build",
    "tauri:build:win": "bash scripts/build-windows.sh",
    "tauri:build:linux": "bash scripts/build-linux.sh"
  }
}
```

---

## Fase 2: Inicialización de Tauri

Ejecutar:

```bash
cd frontend
pnpm tauri init
```

Respuestas al wizard:

```
✔ What is your app name? EduMath
✔ What should the window title be? EduMath - Administrador de Notas
✔ Where are your web assets located? ../dist/frontend/browser
✔ What is the url of your dev server? http://localhost:4200
✔ What is your frontend dev command? pnpm start
✔ What is your frontend build command? pnpm ng build --configuration desktop
```

### Archivos generados en `src-tauri/`:

```
frontend/src-tauri/
├── tauri.conf.json           # Configuración principal
├── Cargo.toml                # Dependencias Rust
├── capabilities/
│   └── default.json          # Permisos de seguridad
├── icons/                    # Iconos de la app
│   ├── 32x32.png
│   ├── 128x128.png
│   ├── 128x128@2x.png
│   ├── icon.icns
│   └── icon.ico
└── src/
    ├── main.rs               # Entry point Rust
    └── lib.rs                # Lógica backend
```

---

## Fase 3: Archivos a Crear

### 3.1 `frontend/src/app/environments/environment.desktop.ts`

```typescript
export const environment = {
  production: false,
  apiUrl: 'https://gestor.edumathsv.work/api',
  isDesktop: true,
  auth: {
    domain: 'AUTH0_DOMAIN',
    clientId: 'AUTH0_CLIENT_ID',
    authorizationParams: {
      audience: 'API_IDENTIFIER',
      redirect_uri: window.location.origin,
    },
    namespace: 'https://minibooking.com/roles',
  },
};
```

### 3.2 `frontend/src/app/environments/environment.desktop.prod.ts`

```typescript
export const environment = {
  production: true,
  apiUrl: 'https://gestor.edumathsv.work/api',
  isDesktop: true,
};
```

### 3.3 `frontend/src/app/utils/platform.ts`

```typescript
import { invoke } from '@tauri-apps/api/core';

export async function isTauri(): Promise<boolean> {
  return typeof window !== 'undefined' && '__TAURI__' in window;
}

export function isTauriSync(): boolean {
  return typeof window !== 'undefined' && '__TAURI__' in window;
}
```

### 3.4 `frontend/scripts/build-windows.sh`

```bash
#!/bin/bash
set -e

echo "=== EduMath Desktop Build ==="
echo "Building for Windows (x86_64-pc-windows-msvc)..."

cd "$(dirname "$0")/.."

# Build Angular
pnpm ng build --configuration desktop

# Build Tauri para Windows
pnpm tauri build --target x86_64-pc-windows-msvc

echo "=== Build completo ==="
echo "Instalador en: src-tauri/target/x86_64-pc-windows-msvc/release/bundle/"
```

### 3.5 `frontend/scripts/build-linux.sh`

```bash
#!/bin/bash
set -e

echo "=== EduMath Desktop Build ==="
echo "Building for Linux (x86_64-unknown-linux-gnu)..."

cd "$(dirname "$0")/.."

# Build Angular
pnpm ng build --configuration desktop

# Build Tauri para Linux
pnpm tauri build --target x86_64-unknown-linux-gnu

echo "=== Build completo ==="
echo "AppImage en: src-tauri/target/x86_64-unknown-linux-gnu/release/bundle/"
```

---

## Fase 4: Archivos a Modificar

### 4.1 `frontend/angular.json` — Agregar configuración `desktop`

Agregar dentro de `configurations`:

```json
"desktop": {
  "optimization": true,
  "extractLicenses": true,
  "sourceMap": false,
  "fileReplacements": [
    {
      "replace": "src/app/environments/environment.ts",
      "with": "src/app/environments/environment.desktop.prod.ts"
    }
  ],
  "outputHashing": "all"
}
```

### 4.2 `frontend/src-tauri/tauri.conf.json` — Configuración final

```json
{
  "$schema": "https://raw.githubusercontent.com/tauri-apps/tauri/dev/crates/tauri-cli/schema.json",
  "productName": "EduMath",
  "version": "1.0.0",
  "identifier": "com.edumath.desktop",
  "build": {
    "frontendDist": "../dist/frontend/browser",
    "devUrl": "http://localhost:4200",
    "beforeDevCommand": "pnpm start",
    "beforeBuildCommand": "pnpm ng build --configuration desktop"
  },
  "app": {
    "windows": [
      {
        "title": "EduMath - Administrador de Notas",
        "width": 1280,
        "height": 800,
        "minWidth": 1024,
        "minHeight": 600,
        "resizable": true,
        "fullscreen": false
      }
    ],
    "security": {
      "csp": null
    }
  },
  "bundle": {
    "active": true,
    "targets": ["nsis", "appimage", "deb"],
    "icon": [
      "icons/32x32.png",
      "icons/128x128.png",
      "icons/128x128@2x.png",
      "icons/icon.icns",
      "icons/icon.ico"
    ],
    "windows": {
      "nsis": {
        "installMode": "both",
        "displayLanguageSelector": false
      }
    },
    "linux": {
      "appimage": {
        "bundleMediaFramework": false
      },
      "deb": {
        "depends": ["libwebkit2gtk-4.1-0", "libgtk-3-0"]
      }
    }
  }
}
```

### 4.3 `frontend/src/app/app.config.ts` — Agregar HashLocationStrategy

```typescript
// Agregar import
import { withHashLocation } from '@angular/router';

// En providers, cambiar:
provideRouter(routes, withHashLocation()),
```

Esto es necesario para que las rutas de Angular funcionen correctamente en el WebView de Tauri.

---

## Fase 5: CORS en Backend Spring Boot

Agregar configuración CORS para permitir requests desde el WebView de Tauri:

```java
@Configuration
public class CorsConfig implements WebMvcConfigurer {
    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**")
            .allowedOrigins(
                "https://gestor.edumathsv.work",
                "tauri://localhost",        // Tauri Linux/macOS
                "https://tauri.localhost"   // Tauri Windows
            )
            .allowedMethods("GET", "POST", "PUT", "DELETE")
            .allowCredentials(true);
    }
}
```

---

## Fase 6: Cross-Compilation para Windows (.exe)

Para generar `.exe` desde Linux:

```bash
# Instalar targets de Rust para Windows
rustup target add x86_64-pc-windows-msvc

# Build del ejecutable Windows
cd frontend
pnpm tauri build --target x86_64-pc-windows-msvc
```

**Nota**: NSIS cross-compilation funciona desde Linux. Para `.msi` se necesita Windows nativo.

---

## Estructura Final del Proyecto

```
frontend/
├── src-tauri/                    # NUEVO - Directorio Tauri
│   ├── tauri.conf.json
│   ├── Cargo.toml
│   ├── capabilities/
│   │   └── default.json
│   ├── icons/
│   │   ├── 32x32.png
│   │   ├── 128x128.png
│   │   ├── icon.icns
│   │   └── icon.ico
│   └── src/
│       ├── main.rs
│       └── lib.rs
├── scripts/                      # NUEVO - Scripts de build
│   ├── build-windows.sh
│   └── build-linux.sh
├── src/app/
│   ├── environments/
│   │   ├── environment.ts
│   │   ├── environment.prod.ts
│   │   ├── environment.local.ts
│   │   ├── environment.desktop.ts      # NUEVO
│   │   └── environment.desktop.prod.ts # NUEVO
│   └── utils/
│       └── platform.ts                 # NUEVO
├── angular.json                  # MODIFICADO
└── package.json                  # MODIFICADO
```

---

## Archivos que NO se modifican

| Archivo | Razón |
|---------|-------|
| `docker-compose.yml` | Backend sin cambios |
| `docker-compose.local.yml` | Backend sin cambios |
| `backend/` | Solo agregar CORS |
| `proxy-global/traefik.yml` | Sin cambios |
| `frontend/src/app/services/sync.ts` | Ya está completo |
| `frontend/src/app/services/local-db.ts` | Dexie funciona en Tauri |
| `frontend/nginx.conf` | Ya tiene proxy reverso |
| `frontend/src/app/guards/` | Sin cambios |
| `frontend/src/app/interceptors/` | Sin cambios |

---

## Flujo de Sincronización Desktop

```
1. App desktop inicia
   └→ SyncService.verificarBackend()
       ├→ Backend alcanzable → sincronizar()
       └→ Backend no alcanzable → modo offline silencioso

2. Usuario trabaja offline
   └→ Datos se guardan en Dexie con syncStatus: 'create'|'update'|'delete'

3. Usuario presiona "Sincronizar" (botón manual)
   └→ SyncService.sincronizar()
       ├→ Push: sube cambios pendientes al backend
       └→ Pull: descarga datos nuevos del backend

4. Si se restaura internet automáticamente
   └→ initNetworkListeners() detecta 'online' event
       └→ sincronizar() automático (ya implementado en sync.ts:78-88)
```

---

## Orden de Implementación

| Paso | Acción | Tiempo est. |
|------|--------|-------------|
| 1 | Instalar prerrequisitos (Rust, webkit2gtk) | 15 min |
| 2 | Instalar dependencias Tauri (cli + api) | 5 min |
| 3 | Ejecutar `pnpm tauri init` | 5 min |
| 4 | Crear environments desktop | 5 min |
| 5 | Modificar angular.json (config desktop) | 5 min |
| 6 | Configurar tauri.conf.json | 10 min |
| 7 | Modificar app.config.ts (HashLocationStrategy) | 5 min |
| 8 | Crear utils/platform.ts | 5 min |
| 9 | Agregar CORS en backend Spring Boot | 10 min |
| 10 | Crear scripts de build | 5 min |
| 11 | Probar `pnpm tauri dev` | 15 min |
| 12 | Probar `pnpm tauri build` (Linux) | 20 min |
| 13 | Cross-compile Windows .exe desde Linux | 30 min |
| **Total** | | **~3-4 horas** |

---

## Comandos de Build

### Desarrollo

```bash
cd frontend
pnpm tauri dev
```

### Build Linux

```bash
cd frontend
pnpm tauri build
# Output: src-tauri/target/x86_64-unknown-linux-gnu/release/bundle/
```

### Build Windows (desde Linux)

```bash
cd frontend
pnpm tauri build --target x86_64-pc-windows-msvc
# Output: src-tauri/target/x86_64-pc-windows-msvc/release/bundle/
```

---

## Referencias

- [Tauri 2.x Docs](https://v2.tauri.app/)
- [Tauri + Angular Template](https://github.com/belnadris/angular-tauri)
- [Tauri Prerequisites](https://v2.tauri.app/start/prerequisites/)
- [Tauri Windows Installer](https://v2.tauri.app/distribute/windows-installer/)
