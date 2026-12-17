package dev.gabus.auth;

import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import dev.gabus.Config.JwtService;
import dev.gabus.dto.Usuario.Role;
import dev.gabus.dto.Usuario.TwoFactorRecoveryCode;
import dev.gabus.dto.Usuario.TwoFactorRecoveryCodeRepository;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.EscuelaService;
import dev.gabus.service.TotpService;
import lombok.RequiredArgsConstructor;

@Service
@RequiredArgsConstructor
public class AuthenticationService {

    /** Intentos fallidos consecutivos antes del bloqueo temporal. */
    static final int MAX_INTENTOS = 5;
    static final long BLOQUEO_MINUTOS = 15;

    private static final String ALFABETO_RECUPERACION = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final UsuarioRepository repository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;
    private final AuthenticationManager authenticationManager;
    private final EscuelaService escuelaService;
    private final TotpService totpService;
    private final TwoFactorRecoveryCodeRepository recoveryCodeRepository;

    public Usuario register(RegisterRequest request) {
        PasswordPolicy.validar(request.getPassword());
        var existente = repository.findByUsername(request.getUsername());
        if (existente.isPresent()) {
            if (!existente.get().isActivo()) {
                throw new ResponseStatusException(HttpStatus.CONFLICT,
                        "Existe un usuario desactivado con ese correo. Restáurelo o use otro correo.");
            }
            throw new ResponseStatusException(HttpStatus.CONFLICT,
                    "El correo ya está registrado.");
        }

        var user = Usuario.builder()
                .nombre(request.getNombre())
                .apellido(request.getApellido())
                .username(request.getUsername())
                .password(passwordEncoder.encode(request.getPassword()))
                .role(Role.USER)
                .escuela(escuelaService.obtenerOCrearEscuelaPorDefecto())
                .build();

        return repository.save(user);
    }

    public AuthenticationResponse authenticate(AuthenticationRequest request) {
        var usuarioOpt = repository.findByUsername(request.getUsername());
        usuarioOpt.ifPresent(this::rechazarSiBloqueado);

        try {
            authenticationManager.authenticate(
                    new UsernamePasswordAuthenticationToken(
                            request.getUsername(),
                            request.getPassword()
                    )
            );
        } catch (AuthenticationException e) {
            usuarioOpt.ifPresent(this::registrarIntentoFallido);
            throw e;
        }

        var user = usuarioOpt.orElseThrow(() ->
                new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Credenciales inválidas."));
        limpiarIntentos(user);

        // Segundo paso solo para SUPER_ADMIN con 2FA activo.
        if (user.getRole() == Role.SUPER_ADMIN && user.isTwoFactorEnabled()) {
            return AuthenticationResponse.builder()
                    .status("2FA_REQUIRED")
                    .challengeToken(jwtService.generateChallengeToken(user))
                    .build();
        }

        return AuthenticationResponse.builder()
                .token(jwtService.generateToken(user))
                .build();
    }

    /** Segundo paso del login: código TOTP o código de recuperación (un solo uso). */
    public AuthenticationResponse verify2fa(String challengeToken, String codigo) {
        String username;
        try {
            if (challengeToken == null || !jwtService.isChallengeToken(challengeToken)) {
                throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token de verificación inválido o expirado.");
            }
            username = jwtService.extractUsername(challengeToken);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token de verificación inválido o expirado.");
        }

        Usuario user = repository.findByUsername(username)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Token de verificación inválido o expirado."));
        rechazarSiBloqueado(user);
        if (!user.isTwoFactorEnabled()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "La verificación en dos pasos no está activa.");
        }

        if (!codigoValido(user, codigo)) {
            registrarIntentoFallido(user);
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Código inválido.");
        }

        limpiarIntentos(user);
        return AuthenticationResponse.builder()
                .token(jwtService.generateToken(user))
                .build();
    }

    /** Inicia la inscripción 2FA: genera y guarda (cifrado) un secreto nuevo. */
    public Map<String, String> setup2fa(Usuario user) {
        String secretoPlano = totpService.generarSecreto();
        user.setTwoFactorSecret(totpService.cifrarSecreto(secretoPlano));
        repository.save(user);
        return Map.of(
                "secret", secretoPlano,
                "uri", totpService.uriOtpAuth(secretoPlano, user.getUsername()));
    }

    /** Activa la 2FA tras validar un código; entrega los códigos de recuperación (única vez). */
    public Map<String, List<String>> enable2fa(Usuario user, String codigo) {
        String secretoPlano = totpService.descifrarSecreto(user.getTwoFactorSecret());
        if (secretoPlano == null || !totpService.verificar(secretoPlano, codigo)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Código inválido.");
        }
        recoveryCodeRepository.deleteByUsuarioId(user.getId());

        List<String> codigos = new ArrayList<>();
        for (int i = 0; i < 8; i++) {
            String canonico = generarCodigoRecuperacion();
            codigos.add(canonico.substring(0, 4) + "-" + canonico.substring(4));
            recoveryCodeRepository.save(TwoFactorRecoveryCode.builder()
                    .usuario(user)
                    .codeHash(passwordEncoder.encode(canonico))
                    .used(false)
                    .createdAt(LocalDateTime.now())
                    .build());
        }

        user.setTwoFactorEnabled(true);
        repository.save(user);
        return Map.of("recoveryCodes", codigos);
    }

    /** Desactiva la 2FA exigiendo un código válido (TOTP o recuperación). */
    public void disable2fa(Usuario user, String codigo) {
        if (!codigoValido(user, codigo)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Código inválido.");
        }
        user.setTwoFactorEnabled(false);
        user.setTwoFactorSecret(null);
        repository.save(user);
        recoveryCodeRepository.deleteByUsuarioId(user.getId());
    }

    public void changePassword(Usuario user, String currentPassword, String newPassword) {
        PasswordPolicy.validar(newPassword);
        if (!passwordEncoder.matches(currentPassword, user.getPassword())) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "La contraseña actual no coincide.");
        }
        user.setPassword(passwordEncoder.encode(newPassword));
        repository.save(user);
    }

    private boolean codigoValido(Usuario user, String codigo) {
        // 1) Código de recuperación (se consume al usarlo).
        String canonico = normalizarCodigoRecuperacion(codigo);
        if (canonico != null) {
            for (TwoFactorRecoveryCode rec : recoveryCodeRepository.findByUsuarioIdAndUsedFalse(user.getId())) {
                if (passwordEncoder.matches(canonico, rec.getCodeHash())) {
                    rec.setUsed(true);
                    recoveryCodeRepository.save(rec);
                    return true;
                }
            }
        }
        // 2) Código TOTP de la app autenticadora.
        String secretoPlano = totpService.descifrarSecreto(user.getTwoFactorSecret());
        return secretoPlano != null && totpService.verificar(secretoPlano, codigo);
    }

    static String normalizarCodigoRecuperacion(String codigo) {
        if (codigo == null) {
            return null;
        }
        String limpio = codigo.replaceAll("[\\s-]", "").toUpperCase(Locale.ROOT);
        return limpio.matches("[A-Z2-9]{8}") ? limpio : null;
    }

    private String generarCodigoRecuperacion() {
        StringBuilder sb = new StringBuilder(8);
        for (int i = 0; i < 8; i++) {
            sb.append(ALFABETO_RECUPERACION.charAt(RANDOM.nextInt(ALFABETO_RECUPERACION.length())));
        }
        return sb.toString();
    }

    private void rechazarSiBloqueado(Usuario user) {
        if (user.getLockedUntil() != null && user.getLockedUntil().isAfter(LocalDateTime.now())) {
            throw new ResponseStatusException(HttpStatus.TOO_MANY_REQUESTS,
                    "Cuenta bloqueada temporalmente por intentos fallidos. Inténtalo en unos minutos.");
        }
    }

    private void registrarIntentoFallido(Usuario user) {
        int intentos = user.getFailedLoginAttempts() + 1;
        if (intentos >= MAX_INTENTOS) {
            user.setLockedUntil(LocalDateTime.now().plusMinutes(BLOQUEO_MINUTOS));
            user.setFailedLoginAttempts(0);
        } else {
            user.setFailedLoginAttempts(intentos);
        }
        repository.save(user);
    }

    private void limpiarIntentos(Usuario user) {
        if (user.getFailedLoginAttempts() != 0 || user.getLockedUntil() != null) {
            user.setFailedLoginAttempts(0);
            user.setLockedUntil(null);
            repository.save(user);
        }
    }
}
