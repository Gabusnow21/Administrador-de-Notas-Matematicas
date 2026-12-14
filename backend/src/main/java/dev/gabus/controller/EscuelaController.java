package dev.gabus.controller;

import java.util.List;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import dev.gabus.dto.Escuela.Escuela;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.EscuelaService;
import lombok.RequiredArgsConstructor;

/**
 * Gestión de escuelas (multi-tenant).
 *
 * <p>El CRUD completo está reservado a {@code SUPER_ADMIN}. Cualquier usuario
 * autenticado puede consultar su propia escuela con {@code GET /mia}.</p>
 */
@RestController
@RequestMapping("/api/escuelas")
@RequiredArgsConstructor
public class EscuelaController {

    private final EscuelaService escuelaService;
    private final UsuarioRepository usuarioRepository;

    @GetMapping
    public ResponseEntity<List<Escuela>> listar(Authentication authentication) {
        exigirSuperAdmin(authentication);
        return ResponseEntity.ok(escuelaService.listar());
    }

    /** Escuela del usuario autenticado (o del contexto elegido por SUPER_ADMIN). */
    @GetMapping("/mia")
    public ResponseEntity<Escuela> miEscuela(Authentication authentication) {
        Usuario usuario = usuarioActual(authentication);
        Escuela escuela = escuelaService.escuelaPara(usuario);
        if (escuela == null) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok(escuela);
    }

    @GetMapping("/{id}")
    public ResponseEntity<Escuela> obtener(@PathVariable Long id, Authentication authentication) {
        exigirSuperAdmin(authentication);
        return escuelaService.obtener(id)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<Escuela> crear(@RequestBody Escuela escuela, Authentication authentication) {
        exigirSuperAdmin(authentication);
        return ResponseEntity.status(HttpStatus.CREATED).body(escuelaService.crear(escuela));
    }

    @PutMapping("/{id}")
    public ResponseEntity<Escuela> actualizar(
            @PathVariable Long id,
            @RequestBody Escuela escuela,
            Authentication authentication) {
        exigirSuperAdmin(authentication);
        return ResponseEntity.ok(escuelaService.actualizar(id, escuela));
    }

    // ------------------------------------------------------------------

    private void exigirSuperAdmin(Authentication authentication) {
        boolean superAdmin = authentication != null
                && authentication.isAuthenticated()
                && authentication.getAuthorities().stream()
                        .anyMatch(a -> "SUPER_ADMIN".equals(a.getAuthority()));
        if (!superAdmin) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "Solo SUPER_ADMIN puede gestionar escuelas.");
        }
    }

    private Usuario usuarioActual(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Sesión requerida.");
        }
        return usuarioRepository.findByUsername(authentication.getName())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED, "Usuario no encontrado."));
    }
}
