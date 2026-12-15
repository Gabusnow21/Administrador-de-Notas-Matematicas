# Seguridad — reglas del proyecto

Este documento resume las decisiones de seguridad vigentes. **No contiene
ningún secreto**: las claves reales viven solo en el `.env` de cada despliegue
(que no se versiona, ver `.gitignore`).

## Secretos y configuración

- **Nunca** versionar `.env`, scripts que exporten secretos (`setup_env.sh`
  está en `.gitignore`) ni claves reales en código o en `*.properties`.
- `JWT_SECRET` es **obligatorio en todos los perfiles** (dev y prod) y se lee
  del entorno (`application.properties`). No hay clave de desarrollo
  hardcodeada: el perfil `dev` ya no trae ninguna.
  Generar con: `openssl rand -base64 64`
- Las credenciales de BD llegan por entorno (`DB_PASSWORD`, `JWT_SECRET`,
  `JDBC_DATABASE_URL`, …) en los `docker-compose*.yml`.
- En CI se usa una clave JWT **desechable y no real**, solo para correr tests.

### Historial de git (acción del operador)

En un commit antiguo del repo público se versionó un `.env` con valores
reales. Esos archivos ya no están trackeados, pero **siguen en el historial**:
cualquiera puede recuperarlos. Por tanto:

1. Rotar `JWT_SECRET` y la contraseña de BD en el VPS si aún coincidieran con
   los valores históricos. (Verificado dic 2026: los `.env` actuales difieren
   de los históricos.)
2. Opcional pero recomendado: purgar el historial con `git filter-repo` y
   force-push de todas las ramas. Es un trabajo destructivo: acordarlo antes.

## Admin inicial (bootstrap)

- No existe ninguna cuenta por defecto ni contraseña de ejemplo en el código.
- En un despliegue nuevo, el operador define `ADMIN_EMAIL` y `ADMIN_PASSWORD`
  en el `.env` del servidor; al arrancar, el backend crea **un único** usuario
  `ADMIN` (en la escuela por defecto) solo si no existe ya.
- Sin ambas variables, no se crea ninguna cuenta. Tras el primer arranque
  exitoso, vaciar ambas variables.
- El resto de usuarios se crean desde la app (`SUPER_ADMIN`, o `ADMIN` dentro
  de su propia escuela). Ver `GabusApplication.initAdmin()` y su test.

## CORS y credenciales

- Orígenes permitidos: el dominio web, `localhost:4200/4201` (dev) y los
  orígenes del WebView de Tauri (`tauri://localhost`, `https://tauri.localhost`,
  `http://tauri.localhost`).
- `allowCredentials=false`: la autenticación es JWT en la cabecera
  `Authorization` (sin cookies), así que ningún origen recibe credenciales.
  Cubierto por `SecurityConfigurationCorsTest`.

## App de escritorio (Tauri)

- La CSP del WebView está definida en `frontend/src-tauri/tauri.conf.json`
  (`app.security.csp`): scripts/estilos solo propios (+ Google Fonts),
  imágenes `data:`/`blob:`, y conexiones limitadas a la API
  (`gestor.edumathsv.work`, y `localhost` en dev) más el HMR de Angular.
- `'unsafe-eval'`/`'unsafe-inline'` se mantienen porque el mismo CSP aplica
  al servidor de desarrollo de Angular; aun así quedan bloqueados los
  orígenes externos arbitrarios para scripts y conexiones.
- Permisos Tauri mínimos: solo `core:default` (`capabilities/default.json`),
  sin filesystem, shell ni HTTP desde Rust.

## Riesgo conocido (pendiente de decisión)

- El flujo público de boletas (`/api/tickets/**`) no requiere sesión: basta
  conocer el NIE de un estudiante. Es intencional para el trámite sin cuenta,
  pero permite enumeración (con rate-limit por IP). Mitigación a evaluar:
  pedir un segundo dato del estudiante. No implementado aún.
