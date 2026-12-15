package dev.gabus;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;

import dev.gabus.dto.Escuela.Escuela;
import dev.gabus.dto.Usuario.Role;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.EscuelaService;

/**
 * El admin inicial solo se crea desde variables de entorno
 * (ADMIN_EMAIL / ADMIN_PASSWORD). Sin ellas no debe crearse ninguna cuenta.
 */
class GabusApplicationAdminBootstrapTest {

    private final UsuarioRepository repo = mock(UsuarioRepository.class);
    private final PasswordEncoder encoder = mock(PasswordEncoder.class);
    private final EscuelaService escuelas = mock(EscuelaService.class);
    private final GabusApplication app = new GabusApplication();

    @Test
    void sinEmailNoCreaAdmin() throws Exception {
        CommandLineRunner runner = app.initAdmin(repo, encoder, escuelas, "", "secreto-de-prueba");
        runner.run();
        verify(repo, never()).save(any());
    }

    @Test
    void sinPasswordNoCreaAdmin() throws Exception {
        CommandLineRunner runner = app.initAdmin(repo, encoder, escuelas, "admin@test.local", "");
        runner.run();
        verify(repo, never()).save(any());
    }

    @Test
    void conEmailYPasswordCreaAdminCodificado() throws Exception {
        when(repo.findByUsername("admin@test.local")).thenReturn(Optional.empty());
        when(escuelas.obtenerOCrearEscuelaPorDefecto()).thenReturn(mock(Escuela.class));
        when(encoder.encode("secreto-de-prueba")).thenReturn("hash");

        CommandLineRunner runner = app.initAdmin(repo, encoder, escuelas, "admin@test.local", "secreto-de-prueba");
        runner.run();

        ArgumentCaptor<Usuario> captor = ArgumentCaptor.forClass(Usuario.class);
        verify(repo).save(captor.capture());
        Usuario creado = captor.getValue();
        org.assertj.core.api.Assertions.assertThat(creado.getUsername()).isEqualTo("admin@test.local");
        org.assertj.core.api.Assertions.assertThat(creado.getPassword()).isEqualTo("hash");
        org.assertj.core.api.Assertions.assertThat(creado.getRole()).isEqualTo(Role.ADMIN);
    }

    @Test
    void siYaExisteNoLoRecrea() throws Exception {
        when(repo.findByUsername("admin@test.local")).thenReturn(Optional.of(new Usuario()));
        CommandLineRunner runner = app.initAdmin(repo, encoder, escuelas, "admin@test.local", "secreto-de-prueba");
        runner.run();
        verify(repo, never()).save(any());
    }
}
