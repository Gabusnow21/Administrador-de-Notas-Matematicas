package dev.gabus.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.List;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import dev.gabus.dto.Escuela.Escuela;
import dev.gabus.dto.Usuario.Role;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.EscuelaService;

class EscuelaControllerTest {

    private EscuelaService escuelaService;
    private UsuarioRepository usuarioRepository;
    private EscuelaController controller;

    private final Escuela escuela = Escuela.builder()
            .id(1L).nombre("Colegio A").codigo("A").activo(true).build();

    @BeforeEach
    void setUp() {
        escuelaService = mock(EscuelaService.class);
        usuarioRepository = mock(UsuarioRepository.class);
        controller = new EscuelaController(escuelaService, usuarioRepository);
        when(escuelaService.listar()).thenReturn(List.of(escuela));
    }

    private Authentication auth(Role role, String username) {
        Usuario usuario = Usuario.builder()
                .id(1L).nombre("Usuario").apellido("Prueba")
                .username(username).role(role).escuelaId(1L).build();
        when(usuarioRepository.findByUsername(username)).thenReturn(Optional.of(usuario));
        return new UsernamePasswordAuthenticationToken(
                usuario.getUsername(), null, usuario.getAuthorities());
    }

    @Test
    void soloSuperAdminPuedeListarEscuelas() {
        Authentication admin = auth(Role.ADMIN, "admin@test.local");
        assertThatThrownBy(() -> controller.listar(admin))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));

        Authentication superAdmin = auth(Role.SUPER_ADMIN, "super@test.local");
        assertThat(controller.listar(superAdmin).getBody()).containsExactly(escuela);
    }

    @Test
    void superAdminPuedeCrearUnaEscuela() {
        Escuela nueva = Escuela.builder().nombre("Nueva").codigo("NEW").build();
        when(escuelaService.crear(any(Escuela.class))).thenReturn(nueva);

        var respuesta = controller.crear(nueva, auth(Role.SUPER_ADMIN, "super@test.local"));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.CREATED);
        assertThat(respuesta.getBody()).isEqualTo(nueva);
        verify(escuelaService).crear(nueva);
    }

    @Test
    void cualquierUsuarioPuedeConsultarSuEscuela() {
        when(escuelaService.escuelaPara(any(Usuario.class))).thenReturn(escuela);

        var respuesta = controller.miEscuela(auth(Role.USER, "docente@test.local"));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody()).isEqualTo(escuela);
    }

    @Test
    void miEscuelaDevuelve404SinEscuela() {
        when(escuelaService.escuelaPara(any(Usuario.class))).thenReturn(null);

        var respuesta = controller.miEscuela(auth(Role.USER, "docente@test.local"));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }
}
