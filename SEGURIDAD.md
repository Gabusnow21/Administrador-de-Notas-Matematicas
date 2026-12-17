# Seguridad — reglas del proyecto

Este documento resume las decisiones de seguridad vigentes. **No contiene
ningún secreto**: las claves reales viven solo en el `.env` de cada despliegue
(que no se versiona, ver `.gitignore`).

## Secretos y configuración

- **Nunca** versionar `.env`, scripts que exporten secretos (`setup_env.sh`
  está en `.gitignore`) ni claves reales en código o en `*.properties`.
- Tampoco vuelcos de BD (`*.sql`, salvo las migraciones de Flyway) ni
  `.npmrc` locales (pueden contener tokens): ambos están en `.gitignore`.
  Los respaldos se guardan **fuera** del repo, cifrados si es posible.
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

## Flujo público de boletas por NIE (endurecido)

- Ya no basta conocer el NIE. La vista de padres (`DescargarBoleta`) verifica
  el NIE + **segundo factor** contra `POST /api/tickets/verify/{nie}`:
  - Si el estudiante tiene **fecha de nacimiento registrada** (campo en el
    formulario de alta/edición), se exige esa fecha.
  - Si **no** la tiene registrada, se exige la coincidencia de apellidos
    (respaldo transitorio; ir cargando fechas para dejar de depender de él).
- La respuesta de error es genérica (no distingue el motivo) y **no devuelve
  ningún dato** del estudiante. Los intentos se auditan en el log del backend
  con el NIE enmascarado, sin registrar los valores ingresados.
- Si la verificación coincide, se emite un token temporal firmado
  (HMAC, 10 minutos, ligado a ese NIE) que exige la cabecera
  `X-Ticket-Token` para `/data/{nie}`, `/download/{nie}` y
  `/reporte-config/{nie}`. Sin token válido: `401`.
- El antiguo `GET /check-nie/{nie}` (que filtraba el nombre completo) fue
  eliminado. La verificación tiene doble rate-limit: por IP y por IP+NIE
  (`RateLimitFilter`).
- Implementación: `TicketController`, `TicketTokenService`, migración
  `V3__estudiante_fecha_nacimiento.sql`, `ticket.service.ts`, `DescargarBoleta`,
  formularios de estudiante en `vista-grado`, y sus pruebas (unitarias + E2E).

## Sincronización offline

- Los cambios offline viven en IndexedDB (Dexie) con `syncStatus`
  (`create`/`update`/`delete`) hasta que `SyncService` los sube en orden de
  claves foráneas (usuarios → grados → estudiantes → materias → trimestres →
  actividades → calificaciones), remapeando IDs locales a los del servidor.
- La bajada **nunca pisa cambios pendientes**: grados y catálogos fusionan
  preservando filas con cambios sin subir (`guardarGradosServer`,
  `guardarCatalogos`), igual que estudiantes y calificaciones.
- Un error del servidor **nunca descarta ni marca como sincronizado** un
  cambio: los 4xx quedan pendientes y se cuentan como conflictos (badge en
  el menú, `conflictosCount`); los de red/servidor se reintentan en la
  siguiente pasada (al recuperar conexión o cada verificación del backend).
- El push usa HTTP puro por servicio (`fromSync`), sin escrituras locales
  duplicadas.

## Autenticación: 2FA (SUPER_ADMIN), bloqueo y política de contraseñas

- **2FA TOTP** obligatorio en la práctica para `SUPER_ADMIN` una vez inscrito
  (página Seguridad en el menú): app autenticadora con QR, códigos de
  recuperación hasheados de un solo uso, secreto cifrado en reposo
  (AES-GCM derivado de `JWT_SECRET`, nunca expuesto por la API).
- Login en dos pasos: `POST /api/auth/login` responde `2FA_REQUIRED` con un
  `challengeToken` de 5 minutos (`purpose=2fa`) que **no sirve como sesión**
  (el filtro JWT lo rechaza) y viaja solo en memoria en el frontend.
  Segundo paso: `POST /api/auth/verify-2fa`.
- La cuenta `SUPER_ADMIN` **no puede iniciar sesión offline** (exige conexión
  para aplicar su 2FA). Las sesiones vigentes no se invalidan al activar.
- **Bloqueo**: 5 intentos fallidos (contraseña o código 2FA) → 15 minutos
  (`locked_until` en BD, sobrevive reinicios), además del rate-limit por IP.
- **Política mínima** (decisión de producto): 8 caracteres, sin complejidad
  ni caducidad obligatorias; se valida en registro público, alta/edición de
  usuarios, cambio de contraseña y bootstrap inicial.

## Historial de git purgado

- El `.env` versionado por error fue eliminado de **todo el historial**
  (reescritura con `git filter-repo` y force-push de ramas y tags).
- Pendiente operativo en cada clon existente (p. ej. el del VPS): alinearlo
  con el remoto reescrito (`git fetch` + `git reset --hard origin/<rama>`)
  y borrar cualquier copia local anterior (bundles/backups previos a la
  purga). Los `.env` locales no versionados no se tocan.

## Qué más se agregará por seguridad (hoja de ruta)

En orden de prioridad. Nada de esto contiene valores reales; son tareas:

1. **Segundo factor más fuerte para la boleta pública.** ✅ Hecho (con
   respaldo): campo `fechaNacimiento` (migración V3 + formularios) y la
   verificación lo exige cuando está registrada. **Pendiente:** cargar la
   fecha de todos los estudiantes y, recién entonces, retirar el respaldo
   por apellidos.
2. **Rate-limit por NIE + auditoría.** ✅ Hecho: doble límite por IP y por
   IP+NIE en `verify`, y auditoría en log (NIE enmascarado, sin valores
   ingresados). **Pendiente:** alerta automática ante ráfagas.
3. **CSP sin `unsafe-eval` en producción** Tauri: separar la CSP de dev
   (Angular con live-reload) de la de build, para endurecer producción.
4. **Cabeceras de seguridad web** (HSTS, `X-Content-Type-Options`,
   `Referrer-Policy`, permisos) en backend/proxy, y revisión periódica.
5. **Escaneo continuo**: ✅ Dependabot (npm/Maven/Actions, semanal) y job de
   CI con gitleaks sobre el árbol de trabajo (`.gitleaks.toml` con allowlist
   solo para datos ficticios de pruebas). Pendiente menor: escanear también
   el historial completo en algún trabajo manual ocasional.
6. **Endurecer cuentas privilegiadas**: ✅ 2FA TOTP para `SUPER_ADMIN` (con
   códigos de recuperación), mínimo de 8 caracteres y bloqueo de 15 min
   tras 5 fallos. Pendiente: extender 2FA a `ADMIN` si se decide, y una
   pantalla de «cambiar contraseña» ya existe en Seguridad de la cuenta.
7. **Respaldos**: copias de BD cifradas y fuera del servidor, con restauración
   probada al menos una vez por periodo.
8. **Revisión del índice público/SEO**: minimizar lo que devuelven los
   endpoints sin sesión y auditarlos ante cada cambio de contrato.
