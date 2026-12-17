package dev.gabus.controller;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;

import dev.gabus.auth.PasswordPolicy;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import dev.gabus.auth.RegisterRequest;
import dev.gabus.dto.Administracion.UsuarioDesactivadoDTO;
import dev.gabus.dto.Usuario.Role;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.BajaLogicaService;
import dev.gabus.service.EscuelaService;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/usuarios")
@RequiredArgsConstructor
public class UsuarioController {
    
    private final UsuarioRepository usuarioRepository;
    private final PasswordEncoder passwordEncoder;
    private final BajaLogicaService bajaLogicaService;
    private final EscuelaService escuelaService;

    private Usuario getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return usuarioRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new RuntimeException("Usuario no encontrado"));
    }

    // 1. Listar todos los usuarios activos
    @GetMapping
    public ResponseEntity<List<Usuario>> getAll() {
        return ResponseEntity.ok(usuarioRepository.findByActivoTrue());
    }

    // Datos del usuario autenticado (el docente necesita su id para su plantilla)
    @GetMapping("/me")
    public ResponseEntity<Usuario> getMe() {
        return ResponseEntity.ok(getCurrentUser());
    }

    @GetMapping("/teachers")
    public ResponseEntity<List<Usuario>> getTeachers() {
        return ResponseEntity.ok(usuarioRepository.findByRoleAndActivoTrue(Role.USER));
    }

    @GetMapping("/inactivos")
    public ResponseEntity<List<UsuarioDesactivadoDTO>> getInactivos() {
        return ResponseEntity.ok(bajaLogicaService.listarProfesoresDesactivados(getCurrentUser()));
    }

    // 2. Crear un usuario nuevo (Desde el panel de Admin)
    @PostMapping
    public ResponseEntity<?> create(@RequestBody RegisterRequest request) {
        Usuario actual = getCurrentUser();
        if (actual.getRole() == null || !actual.getRole().esAdministrador()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Solo un administrador puede crear usuarios."));
        }

        PasswordPolicy.validar(request.getPassword());

        Role rolSolicitado = request.getRole() != null ? request.getRole() : Role.USER;
        if (rolSolicitado == Role.SUPER_ADMIN && actual.getRole() != Role.SUPER_ADMIN) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Solo SUPER_ADMIN puede crear otro SUPER_ADMIN."));
        }

        // 1. Verificar si ya existe
        var existente = usuarioRepository.findByUsername(request.getUsername());
        
        if (existente.isPresent()) {
            // Si el usuario fue desactivado, no se reutiliza el correo: debe restaurarse.
            if (!existente.get().isActivo()) {
                return ResponseEntity.status(HttpStatus.CONFLICT)
                        .body(Map.of("message", "Existe un usuario desactivado con ese correo. Restáurelo o use otro correo."));
            }
            // ESTRATEGIA DE SYNC: Si ya existe, lo devolvemos como si lo acabáramos de crear.
            // Esto permite que el frontend actualice su ID local y marque como 'synced'.
            return ResponseEntity.ok(existente.get());
        }

        // 2. Si no existe, lo creamos
        var escuela = resolverEscuela(actual, request.getEscuelaId());
        var user = Usuario.builder()
                .nombre(request.getNombre())
                .apellido(request.getApellido())
                .username(request.getUsername())
                .password(passwordEncoder.encode(request.getPassword()))
                .role(rolSolicitado) // validado por PasswordPolicy antes de guardar
                // El usuario creado pertenece a la escuela del admin (o a la
                // escuela elegida por un SUPER_ADMIN en la cabecera).
                .escuela(escuela)
                .escuelaId(escuela != null ? escuela.getId() : null)
                .build();
        
        return ResponseEntity.ok(usuarioRepository.save(user));
    }

    /**
     * Escuela destino: el SUPER_ADMIN puede elegirla explícitamente; el resto
     * siempre crea usuarios en su propia escuela (o en el contexto activo).
     */
    private dev.gabus.dto.Escuela.Escuela resolverEscuela(Usuario actual, Long escuelaId) {
        if (actual.getRole() == Role.SUPER_ADMIN && escuelaId != null) {
            return escuelaService.obtener(escuelaId)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.NOT_FOUND, "Escuela no encontrada."));
        }
        return escuelaService.escuelaPara(actual);
    }

    /**
     * Asigna un usuario a una escuela (solo SUPER_ADMIN). Permite preparar
     * administradores y docentes para cada tenant.
     */
    @PatchMapping("/{id}/escuela")
    public ResponseEntity<?> asignarEscuela(
            @PathVariable Long id,
            @RequestBody Map<String, Long> body,
            Authentication authentication) {

        boolean superAdmin = authentication != null
                && authentication.isAuthenticated()
                && authentication.getAuthorities().stream()
                        .anyMatch(a -> "SUPER_ADMIN".equals(a.getAuthority()));
        if (!superAdmin) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Solo SUPER_ADMIN puede asignar escuelas."));
        }

        Long escuelaId = body.get("escuelaId");
        return usuarioRepository.findById(id)
                .map(usuario -> {
                    var escuela = escuelaId == null ? null : escuelaService.obtener(escuelaId).orElse(null);
                    if (escuelaId != null && escuela == null) {
                        return ResponseEntity.status(HttpStatus.NOT_FOUND)
                                .body(Map.of("message", "Escuela no encontrada."));
                    }
                    usuario.setEscuela(escuela);
                    // La columna es de solo lectura; se sincroniza en memoria
                    // para que la respuesta refleje la asignación.
                    usuario.setEscuelaId(escuelaId);
                    usuarioRepository.save(usuario);
                    return ResponseEntity.ok(usuario);
                })
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    // 3. Desactivar usuario (borrado lógico, solo ADMIN)
    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        bajaLogicaService.desactivarProfesor(id, getCurrentUser());
        return ResponseEntity.noContent().build();
    }

    // 4. Restaurar usuario desactivado (solo ADMIN)
    @PatchMapping("/{id}/restaurar")
    public ResponseEntity<Usuario> restaurar(@PathVariable Long id) {
        return ResponseEntity.ok(bajaLogicaService.restaurarProfesor(id, getCurrentUser()));
    }

    @PutMapping("/{id}")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody RegisterRequest request) {
        Usuario actual = getCurrentUser();
        if (actual.getRole() == null || !actual.getRole().esAdministrador()) {
            return ResponseEntity.status(HttpStatus.FORBIDDEN)
                    .body(Map.of("message", "Solo un administrador puede editar usuarios."));
        }

        return usuarioRepository.findByIdAndActivoTrue(id).map(usuario -> {
            if (usuario.getRole() == Role.SUPER_ADMIN && actual.getRole() != Role.SUPER_ADMIN) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body(Map.of("message", "Solo SUPER_ADMIN puede editar a un SUPER_ADMIN."));
            }
            if (request.getRole() == Role.SUPER_ADMIN && actual.getRole() != Role.SUPER_ADMIN) {
                return ResponseEntity.status(HttpStatus.FORBIDDEN)
                        .body(Map.of("message", "Solo SUPER_ADMIN puede asignar ese rol."));
            }

            usuario.setNombre(request.getNombre());
            usuario.setApellido(request.getApellido());
            usuario.setUsername(request.getUsername());
            
            // Actualizar Rol
            if (request.getRole() != null) {
                usuario.setRole(request.getRole());
            }

            // El SUPER_ADMIN puede mover al usuario de escuela desde el editor
            // (null = dejarlo sin escuela).
            if (actual.getRole() == Role.SUPER_ADMIN) {
                var escuela = request.getEscuelaId() == null
                        ? null
                        : escuelaService.obtener(request.getEscuelaId())
                                .orElseThrow(() -> new ResponseStatusException(
                                        HttpStatus.NOT_FOUND, "Escuela no encontrada."));
                usuario.setEscuela(escuela);
                usuario.setEscuelaId(escuela != null ? escuela.getId() : null);
            }

            // Actualizar Password SOLO si viene texto (no vacío)
            if (request.getPassword() != null && !request.getPassword().isBlank()) {
                PasswordPolicy.validar(request.getPassword());
                usuario.setPassword(passwordEncoder.encode(request.getPassword()));
            }

            return ResponseEntity.ok(usuarioRepository.save(usuario));
        }).orElse(ResponseEntity.notFound().build());
    }
    
}
