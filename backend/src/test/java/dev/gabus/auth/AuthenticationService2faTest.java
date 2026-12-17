package dev.gabus.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.server.ResponseStatusException;

import dev.gabus.Config.JwtService;
import dev.gabus.dto.Usuario.Role;
import dev.gabus.dto.Usuario.TwoFactorRecoveryCode;
import dev.gabus.dto.Usuario.TwoFactorRecoveryCodeRepository;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.EscuelaService;
import dev.gabus.service.TotpService;

class AuthenticationService2faTest {

    private UsuarioRepository repository;
    private JwtService jwtService;
    private AuthenticationManager authenticationManager;
    private TwoFactorRecoveryCodeRepository recoveryRepo;
    private PasswordEncoder encoder = new BCryptPasswordEncoder();
    private TotpService totp;
    private AuthenticationService service;

    private final List<TwoFactorRecoveryCode> codigosGuardados = new ArrayList<>();

    @BeforeEach
    void setUp() {
        repository = mock(UsuarioRepository.class);
        jwtService = mock(JwtService.class);
        authenticationManager = mock(AuthenticationManager.class);
        recoveryRepo = mock(TwoFactorRecoveryCodeRepository.class);
        totp = new TotpService(Base64.getEncoder()
                .encodeToString("secreto-solo-para-tests-2fa-1234567890".getBytes(java.nio.charset.StandardCharsets.UTF_8)));
        service = new AuthenticationService(
                repository, encoder, jwtService, authenticationManager,
                mock(EscuelaService.class), totp, recoveryRepo);

        when(repository.save(any(Usuario.class))).thenAnswer(inv -> inv.getArgument(0));
        when(jwtService.generateToken(any())).thenReturn("jwt-normal");
        when(jwtService.generateChallengeToken(any())).thenReturn("challenge-token");
        when(authenticationManager.authenticate(any())).thenReturn(mock(Authentication.class));
        when(recoveryRepo.findByUsuarioIdAndUsedFalse(any()))
                .thenAnswer(inv -> codigosGuardados.stream().filter(c -> !c.isUsed()).toList());
        when(recoveryRepo.save(any(TwoFactorRecoveryCode.class)))
                .thenAnswer(inv -> {
                    TwoFactorRecoveryCode c = inv.getArgument(0);
                    codigosGuardados.add(c);
                    return c;
                });
    }

    private Usuario usuario(Role role) {
        return Usuario.builder()
                .id(1L).nombre("Admin").apellido("Test").username("admin@test.local")
                .password(encoder.encode("clave-segura-123")).role(role).activo(true).build();
    }

    private Usuario usuarioCon2fa() {
        Usuario u = usuario(Role.SUPER_ADMIN);
        u.setTwoFactorEnabled(true);
        u.setTwoFactorSecret(totp.cifrarSecreto(totp.generarSecreto()));
        return u;
    }

    @Test
    void loginSuperAdminCon2faPideSegundoPaso() {
        Usuario u = usuarioCon2fa();
        when(repository.findByUsername("admin@test.local")).thenReturn(Optional.of(u));

        var resp = service.authenticate(new AuthenticationRequest("admin@test.local", "clave-segura-123"));

        assertThat(resp.getStatus()).isEqualTo("2FA_REQUIRED");
        assertThat(resp.getChallengeToken()).isEqualTo("challenge-token");
        assertThat(resp.getToken()).isNull();
    }

    @Test
    void loginUsuarioNormalRecibeTokenDirecto() {
        when(repository.findByUsername("admin@test.local")).thenReturn(Optional.of(usuario(Role.USER)));

        var resp = service.authenticate(new AuthenticationRequest("admin@test.local", "clave-segura-123"));

        assertThat(resp.getToken()).isEqualTo("jwt-normal");
        assertThat(resp.getStatus()).isNull();
    }

    @Test
    void loginConCuentaBloqueadaEs429SinIntentarAutenticar() {
        Usuario u = usuario(Role.SUPER_ADMIN);
        u.setLockedUntil(LocalDateTime.now().plusMinutes(10));
        when(repository.findByUsername("admin@test.local")).thenReturn(Optional.of(u));

        assertThatThrownBy(() -> service.authenticate(new AuthenticationRequest("admin@test.local", "x")))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.TOO_MANY_REQUESTS));
        verify(authenticationManager, never()).authenticate(any());
    }

    @Test
    void quintoFalloBloqueaLaCuenta() {
        Usuario u = usuario(Role.USER);
        u.setFailedLoginAttempts(4);
        when(repository.findByUsername("admin@test.local")).thenReturn(Optional.of(u));
        when(authenticationManager.authenticate(any())).thenThrow(new BadCredentialsException("bad"));

        assertThatThrownBy(() -> service.authenticate(new AuthenticationRequest("admin@test.local", "mal")))
                .isInstanceOf(BadCredentialsException.class);

        assertThat(u.getLockedUntil()).isNotNull();
        assertThat(u.getFailedLoginAttempts()).isZero();
    }

    @Test
    void verify2faConCodigoTotpEmiteToken() {
        Usuario u = usuarioCon2fa();
        String secretoPlano = totp.descifrarSecreto(u.getTwoFactorSecret());
        String codigo = totp.codigoPara(secretoPlano, System.currentTimeMillis() / 1000);
        when(jwtService.isChallengeToken("challenge-token")).thenReturn(true);
        when(jwtService.extractUsername("challenge-token")).thenReturn("admin@test.local");
        when(repository.findByUsername("admin@test.local")).thenReturn(Optional.of(u));

        var resp = service.verify2fa("challenge-token", codigo);

        assertThat(resp.getToken()).isEqualTo("jwt-normal");
    }

    @Test
    void verify2faConCodigoDeRecuperacionLoConsume() {
        Usuario u = usuarioCon2fa();
        codigosGuardados.add(TwoFactorRecoveryCode.builder()
                .id(9L).usuario(u).codeHash(encoder.encode("ABCD2345")).used(false)
                .createdAt(LocalDateTime.now()).build());
        when(jwtService.isChallengeToken("challenge-token")).thenReturn(true);
        when(jwtService.extractUsername("challenge-token")).thenReturn("admin@test.local");
        when(repository.findByUsername("admin@test.local")).thenReturn(Optional.of(u));

        var resp = service.verify2fa("challenge-token", "abcd-2345");

        assertThat(resp.getToken()).isEqualTo("jwt-normal");
        assertThat(codigosGuardados.get(0).isUsed()).isTrue();
    }

    @Test
    void verify2faCodigoIncorrectoEs401YSumaIntento() {
        Usuario u = usuarioCon2fa();
        when(jwtService.isChallengeToken("challenge-token")).thenReturn(true);
        when(jwtService.extractUsername("challenge-token")).thenReturn("admin@test.local");
        when(repository.findByUsername("admin@test.local")).thenReturn(Optional.of(u));

        assertThatThrownBy(() -> service.verify2fa("challenge-token", "000000"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED));
        assertThat(u.getFailedLoginAttempts()).isEqualTo(1);
    }

    @Test
    void verify2faSinChallengeValidoEs401() {
        when(jwtService.isChallengeToken("jwt-normal")).thenReturn(false);
        assertThatThrownBy(() -> service.verify2fa("jwt-normal", "123456"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED));
    }

    @Test
    void registroConPasswordCortaEs400() {
        var req = new RegisterRequest();
        req.setNombre("A"); req.setApellido("B");
        req.setUsername("nuevo@test.local"); req.setPassword("corta");
        assertThatThrownBy(() -> service.register(req))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
    }

    @Test
    void enable2faEntregaCodigosDeRecuperacionHasheados() {
        Usuario u = usuario(Role.SUPER_ADMIN);
        service.setup2fa(u);
        String secretoPlano = totp.descifrarSecreto(u.getTwoFactorSecret());
        String codigo = totp.codigoPara(secretoPlano, System.currentTimeMillis() / 1000);

        var resp = service.enable2fa(u, codigo);

        assertThat(u.isTwoFactorEnabled()).isTrue();
        assertThat(resp.get("recoveryCodes")).hasSize(8);
        assertThat(codigosGuardados).hasSize(8);
        assertThat(codigosGuardados.get(0).getCodeHash()).isNotEqualTo("cualquiera");
    }

    @Test
    void cambioPasswordExigeActualCorrectaYMinimo() {
        Usuario u = usuario(Role.USER);
        assertThatThrownBy(() -> service.changePassword(u, "incorrecta", "nueva-clave-123"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED));
        assertThatThrownBy(() -> service.changePassword(u, "clave-segura-123", "corta"))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        e -> assertThat(e.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        service.changePassword(u, "clave-segura-123", "nueva-clave-123");
        assertThat(encoder.matches("nueva-clave-123", u.getPassword())).isTrue();
    }
}
