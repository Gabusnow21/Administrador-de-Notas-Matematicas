package dev.gabus.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;

import dev.gabus.auth.RegisterRequest;
import dev.gabus.dto.Escuela.Escuela;
import dev.gabus.dto.Usuario.Role;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.BajaLogicaService;
import dev.gabus.service.EscuelaService;

class UsuarioControllerTest {

    private UsuarioRepository usuarioRepository;
    private EscuelaService escuelaService;
    private UsuarioController controller;

    private final Escuela escuelaA = Escuela.builder().id(1L).nombre("A").codigo("A").build();
    private final Escuela escuelaB = Escuela.builder().id(2L).nombre("B").codigo("B").build();

    @BeforeEach
    void setUp() {
        usuarioRepository = mock(UsuarioRepository.class);
        escuelaService = mock(EscuelaService.class);
        PasswordEncoder passwordEncoder = mock(PasswordEncoder.class);
        when(passwordEncoder.encode(any())).thenReturn("hash");
        controller = new UsuarioController(
                usuarioRepository, passwordEncoder, mock(BajaLogicaService.class), escuelaService);

        when(usuarioRepository.save(any(Usuario.class)))
                .thenAnswer(invocacion -> invocacion.getArgument(0));
        when(escuelaService.obtener(2L)).thenReturn(Optional.of(escuelaB));
        when(escuelaService.escuelaPara(any(Usuario.class))).thenReturn(escuelaA);
    }

    @AfterEach
    void tearDown() {
        SecurityContextHolder.clearContext();
    }

    private void autenticar(Role role, String username) {
        Usuario actual = Usuario.builder()
                .id(99L).nombre("Actual").apellido("Prueba")
                .username(username).role(role).escuelaId(1L).build();
        when(usuarioRepository.findByUsername(username)).thenReturn(Optional.of(actual));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, null, actual.getAuthorities()));
    }

    private RegisterRequest request(String username, Role role, Long escuelaId) {
        RegisterRequest req = new RegisterRequest();
        req.setNombre("Nuevo");
        req.setApellido("Usuario");
        req.setUsername(username);
        req.setPassword("clave-segura-123");
        req.setRole(role);
        req.setEscuelaId(escuelaId);
        return req;
    }

    @Test
    void superAdminCreaUnAdminEnLaEscuelaElegida() {
        autenticar(Role.SUPER_ADMIN, "super@test.local");
        when(usuarioRepository.findByUsername("nuevo@test.local")).thenReturn(Optional.empty());

        var respuesta = controller.create(request("nuevo@test.local", Role.ADMIN, 2L));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        Usuario creado = (Usuario) respuesta.getBody();
        assertThat(creado).isNotNull();
        assertThat(creado.getRole()).isEqualTo(Role.ADMIN);
        assertThat(creado.getEscuelaId()).isEqualTo(2L);
        assertThat(creado.getEscuela()).isEqualTo(escuelaB);
    }

    @Test
    void adminCreaUsuariosEnSuPropiaEscuela() {
        autenticar(Role.ADMIN, "admin@test.local");
        when(usuarioRepository.findByUsername("prof@test.local")).thenReturn(Optional.empty());

        var respuesta = controller.create(request("prof@test.local", Role.USER, 2L));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        Usuario creado = (Usuario) respuesta.getBody();
        assertThat(creado.getEscuelaId()).isEqualTo(1L);
        assertThat(creado.getEscuela()).isEqualTo(escuelaA);
    }

    @Test
    void adminNoPuedeCrearSuperAdmin() {
        autenticar(Role.ADMIN, "admin@test.local");

        var respuesta = controller.create(request("otro@test.local", Role.SUPER_ADMIN, null));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    void usuarioNormalNoPuedeCrearUsuarios() {
        autenticar(Role.USER, "prof@test.local");

        var respuesta = controller.create(request("otro@test.local", Role.USER, null));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }
}
