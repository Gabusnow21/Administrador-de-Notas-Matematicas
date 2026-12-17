package dev.gabus.auth;

import java.util.List;
import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
public class AuthenticationController {
    private final AuthenticationService service;
    private final UsuarioRepository usuarioRepository;

    public record Verify2faRequest(String challengeToken, String code) {
    }

    public record CodeRequest(String code) {
    }

    public record ChangePasswordRequest(String currentPassword, String newPassword) {
    }

    @PostMapping("/register")
    public ResponseEntity<Usuario> register(
            @RequestBody RegisterRequest request
    ) {
        return ResponseEntity.ok(service.register(request));
    }

    @PostMapping("/login")
    public ResponseEntity<AuthenticationResponse> authenticate(
            @RequestBody AuthenticationRequest request
    ) {
        return ResponseEntity.ok(service.authenticate(request));
    }

    @PostMapping("/verify-2fa")
    public ResponseEntity<AuthenticationResponse> verify2fa(
            @RequestBody Verify2faRequest request
    ) {
        return ResponseEntity.ok(service.verify2fa(request.challengeToken(), request.code()));
    }

    @PostMapping("/2fa/setup")
    public ResponseEntity<Map<String, String>> setup2fa() {
        return ResponseEntity.ok(service.setup2fa(currentUser()));
    }

    @PostMapping("/2fa/enable")
    public ResponseEntity<Map<String, List<String>>> enable2fa(
            @RequestBody CodeRequest request
    ) {
        return ResponseEntity.ok(service.enable2fa(currentUser(), request.code()));
    }

    @PostMapping("/2fa/disable")
    public ResponseEntity<Void> disable2fa(@RequestBody CodeRequest request) {
        service.disable2fa(currentUser(), request.code());
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/change-password")
    public ResponseEntity<Void> changePassword(@RequestBody ChangePasswordRequest request) {
        service.changePassword(currentUser(), request.currentPassword(), request.newPassword());
        return ResponseEntity.noContent().build();
    }

    private Usuario currentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return usuarioRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new IllegalStateException("Usuario no encontrado"));
    }
}
