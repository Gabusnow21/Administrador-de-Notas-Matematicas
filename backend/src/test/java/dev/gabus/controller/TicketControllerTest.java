package dev.gabus.controller;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.Base64;
import java.util.Map;
import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import dev.gabus.dto.Actividad.ActividadRepository;
import dev.gabus.dto.Calificacion.CalificacionRepository;
import dev.gabus.dto.Estudiante.Estudiante;
import dev.gabus.dto.Estudiante.EstudianteRepository;
import dev.gabus.dto.Materia.MateriaRepository;
import dev.gabus.dto.Reporte.ReporteService;
import dev.gabus.dto.Ticket.TicketVerifyRequest;
import dev.gabus.dto.Trimestre.TrimestreRepository;
import dev.gabus.service.ReporteConfiguracionService;
import dev.gabus.service.TicketTokenService;

/**
 * Flujo público de boletas: sin verificar NIE + apellidos no se entrega
 * ningún dato; el token emitido solo autoriza a su propio NIE.
 */
class TicketControllerTest {

    private static final String NIE = "10179258";

    private EstudianteRepository estudiantes;
    private TicketController controller;
    private TicketTokenService tokens;

    @BeforeEach
    void setUp() {
        estudiantes = mock(EstudianteRepository.class);
        String secretoTests = Base64.getEncoder()
                .encodeToString("secreto-solo-para-tests-de-ticket-123456".getBytes(java.nio.charset.StandardCharsets.UTF_8));
        tokens = new TicketTokenService(secretoTests);
        controller = new TicketController(
                estudiantes,
                mock(ReporteService.class),
                mock(ReporteConfiguracionService.class),
                mock(CalificacionRepository.class),
                mock(ActividadRepository.class),
                mock(MateriaRepository.class),
                mock(TrimestreRepository.class),
                tokens);

        Estudiante estudiante = Estudiante.builder()
                .nombres("María José")
                .apellidos("Pérez García")
                .codigoProgreso(NIE)
                .build();
        when(estudiantes.findByCodigoProgresoAndActivoTrue(NIE)).thenReturn(Optional.of(estudiante));
    }

    @Test
    void verificarApellidosValidosEmiteTokenSinDatosDelEstudiante() {
        var respuesta = controller.verificar(NIE, new TicketVerifyRequest("perez  garcia", null));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        Map<?, ?> cuerpo = (Map<?, ?>) respuesta.getBody();
        String token = (String) cuerpo.get("token");
        assertThat(token).isNotBlank();
        assertThat(tokens.validar(token, NIE)).isTrue();
        assertThat(cuerpo).hasSize(2);
        assertThat(cuerpo.containsKey("token")).isTrue();
        assertThat(cuerpo.containsKey("expiresInSeconds")).isTrue();
    }

    @Test
    void verificarApellidosIncorrectosEs401Generico() {
        var respuesta = controller.verificar(NIE, new TicketVerifyRequest("Otro Apellido", null));
        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(((Map<?, ?>) respuesta.getBody()).get("message")).isEqualTo("Datos no válidos");
    }

    @Test
    void verificarNieInexistenteDaElMismo401Generico() {
        when(estudiantes.findByCodigoProgresoAndActivoTrue("99999999")).thenReturn(Optional.empty());
        var respuesta = controller.verificar("99999999", new TicketVerifyRequest("Pérez García", null));
        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(((Map<?, ?>) respuesta.getBody()).get("message")).isEqualTo("Datos no válidos");
    }

    @Test
    void datosSinTokenSon401() {
        var respuesta = controller.getBoletaData(NIE, null);
        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void datosConTokenDeOtroNieSon401() {
        var respuesta = controller.getBoletaData(NIE, tokens.emitir("87654321"));
        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void datosConTokenValidoPasan() {
        var respuesta = controller.getBoletaData(NIE, tokens.emitir(NIE));
        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void descargaYConfiguracionSinTokenSon401() {
        assertThat(controller.downloadBoleta(NIE, null).getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
        assertThat(controller.getReporteConfig(NIE, "token-falso").getStatusCode())
                .isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void conFechaRegistradaSeExigeLaFechaAunqueApellidosSeanCorrectos() {
        Estudiante conFecha = Estudiante.builder()
                .nombres("María José")
                .apellidos("Pérez García")
                .codigoProgreso(NIE)
                .fechaNacimiento(java.time.LocalDate.of(2015, 3, 4))
                .build();
        when(estudiantes.findByCodigoProgresoAndActivoTrue(NIE)).thenReturn(Optional.of(conFecha));

        var ok = controller.verificar(NIE, new TicketVerifyRequest(null, java.time.LocalDate.of(2015, 3, 4)));
        assertThat(ok.getStatusCode()).isEqualTo(HttpStatus.OK);

        var mal = controller.verificar(NIE,
                new TicketVerifyRequest("Pérez García", java.time.LocalDate.of(2015, 3, 5)));
        assertThat(mal.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);

        var sinFecha = controller.verificar(NIE, new TicketVerifyRequest("Pérez García", null));
        assertThat(sinFecha.getStatusCode()).isEqualTo(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void normalizacionDeApellidos() {
        assertThat(TicketController.apellidosCoinciden("  PÉREZ   garcía ", "Pérez García")).isTrue();
        assertThat(TicketController.apellidosCoinciden("Pérez", "Pérez García")).isFalse();
    }
}
