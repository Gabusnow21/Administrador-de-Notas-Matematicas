package dev.gabus.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import dev.gabus.dto.Configuracion.ConfiguracionSistemaRepository;
import dev.gabus.dto.Configuracion.ReporteConfiguracion;
import dev.gabus.dto.Configuracion.ReporteConfiguracionRepository;
import dev.gabus.dto.Escuela.Escuela;
import dev.gabus.dto.Escuela.EscuelaRepository;
import dev.gabus.dto.Estudiante.Estudiante;
import dev.gabus.dto.Estudiante.EstudianteRepository;
import dev.gabus.dto.Grado.Grado;
import dev.gabus.dto.Grado.GradoRepository;
import dev.gabus.dto.Usuario.Role;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.ReporteConfiguracionService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

/**
 * Pruebas de la matriz de autorización de las plantillas por ámbito.
 * Sin contexto Spring: se instancia el controlador con mocks.
 */
class ConfiguracionControllerTest {

    private ReporteConfiguracionRepository reporteRepository;
    private UsuarioRepository usuarioRepository;
    private GradoRepository gradoRepository;
    private EstudianteRepository estudianteRepository;
    private EscuelaRepository escuelaRepository;
    private ConfiguracionController controller;
    private final ObjectMapper mapper = new ObjectMapper();

    private Usuario admin;
    private Usuario docente;
    private Grado gradoPropio;
    private Grado gradoAjeno;

    @BeforeEach
    void setUp() {
        reporteRepository = mock(ReporteConfiguracionRepository.class);
        usuarioRepository = mock(UsuarioRepository.class);
        gradoRepository = mock(GradoRepository.class);
        estudianteRepository = mock(EstudianteRepository.class);
        escuelaRepository = mock(EscuelaRepository.class);

        when(reporteRepository.findById(anyString())).thenReturn(Optional.empty());
        when(reporteRepository.save(any(ReporteConfiguracion.class)))
                .thenAnswer(invocacion -> invocacion.getArgument(0));

        ReporteConfiguracionService service = new ReporteConfiguracionService(reporteRepository, mapper);
        controller = new ConfiguracionController(
                mock(ConfiguracionSistemaRepository.class),
                service,
                usuarioRepository,
                gradoRepository,
                estudianteRepository,
                escuelaRepository,
                mapper);

        admin = Usuario.builder()
                .id(1L).nombre("Admin").apellido("Prueba")
                .username("admin@test.local").role(Role.ADMIN)
                .build();
        docente = Usuario.builder()
                .id(7L).nombre("Docente").apellido("Prueba")
                .username("docente@test.local").role(Role.USER)
                .build();
        Usuario otro = Usuario.builder()
                .id(8L).nombre("Otro").apellido("Docente")
                .username("otro@test.local").role(Role.USER)
                .build();

        gradoPropio = Grado.builder()
                .id(1L).nivel("7mo").seccion("A").anioEscolar(2026)
                .profesor(docente)
                .build();
        gradoAjeno = Grado.builder()
                .id(2L).nivel("8vo").seccion("B").anioEscolar(2026)
                .profesor(otro)
                .build();

        when(usuarioRepository.findByUsername(admin.getUsername())).thenReturn(Optional.of(admin));
        when(usuarioRepository.findByUsername(docente.getUsername())).thenReturn(Optional.of(docente));
        when(gradoRepository.findById(1L)).thenReturn(Optional.of(gradoPropio));
        when(gradoRepository.findById(2L)).thenReturn(Optional.of(gradoAjeno));
    }

    private Authentication autenticacion(Usuario usuario) {
        return new UsernamePasswordAuthenticationToken(
                usuario.getUsername(), null, usuario.getAuthorities());
    }

    private ObjectNode configValida() {
        ObjectNode config = mapper.createObjectNode();
        config.putObject("encabezado").put("codigo", "X");
        return config;
    }

    // ------------------------------------------------------------------
    // Escritura (PUT)
    // ------------------------------------------------------------------

    @Test
    void adminPuedeEditarCualquierAmbito() {
        assertThat(controller.guardarReporteBoleta(configValida(), "global", autenticacion(admin))
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.guardarReporteBoleta(configValida(), "grado:1", autenticacion(admin))
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.guardarReporteBoleta(configValida(), "usuario:7", autenticacion(admin))
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void docenteNoPuedeEditarLaGlobal() {
        assertThatThrownBy(() -> controller.guardarReporteBoleta(configValida(), "global", autenticacion(docente)))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void docentePuedeEditarSuPropiaPlantilla() {
        assertThat(controller.guardarReporteBoleta(configValida(), "usuario:7", autenticacion(docente))
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void docenteNoPuedeEditarLaPlantillaDeOtroDocente() {
        assertThatThrownBy(() -> controller.guardarReporteBoleta(configValida(), "usuario:8", autenticacion(docente)))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void docentePuedeEditarLosGradosDondeEsProfesor() {
        assertThat(controller.guardarReporteBoleta(configValida(), "grado:1", autenticacion(docente))
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void docenteNoPuedeEditarGradosAjenos() {
        assertThatThrownBy(() -> controller.guardarReporteBoleta(configValida(), "grado:2", autenticacion(docente)))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void rechazaAmbitosInvalidos() {
        assertThatThrownBy(() -> controller.guardarReporteBoleta(configValida(), "foo", autenticacion(admin)))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));

        assertThatThrownBy(() -> controller.guardarReporteBoleta(configValida(), "grado:abc", autenticacion(admin)))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST));
    }

    // ------------------------------------------------------------------
    // Lectura (GET)
    // ------------------------------------------------------------------

    @Test
    void adminSoloEditaPlantillasDeSuEscuelaCuandoHayVarias() {
        when(escuelaRepository.count()).thenReturn(2L);

        Escuela escuelaA = Escuela.builder().id(1L).nombre("A").codigo("A").build();
        Escuela escuelaB = Escuela.builder().id(2L).nombre("B").codigo("B").build();
        Usuario adminA = Usuario.builder()
                .id(10L).nombre("Admin").apellido("A").username("adminA@test.local")
                .role(Role.ADMIN).escuelaId(1L).build();
        Usuario docenteA = Usuario.builder()
                .id(7L).nombre("Docente").apellido("A").username("docenteA@test.local")
                .role(Role.USER).escuelaId(1L).build();
        Usuario docenteB = Usuario.builder()
                .id(8L).nombre("Docente").apellido("B").username("docenteB@test.local")
                .role(Role.USER).escuelaId(2L).build();
        Grado gradoA = Grado.builder().id(10L).nivel("7mo").seccion("A").anioEscolar(2026)
                .profesor(docenteA).escuela(escuelaA).build();
        Grado gradoB = Grado.builder().id(11L).nivel("8vo").seccion("B").anioEscolar(2026)
                .profesor(docenteB).escuela(escuelaB).build();

        when(usuarioRepository.findByUsername(adminA.getUsername())).thenReturn(Optional.of(adminA));
        when(usuarioRepository.findById(7L)).thenReturn(Optional.of(docenteA));
        when(usuarioRepository.findById(8L)).thenReturn(Optional.of(docenteB));
        when(gradoRepository.findById(10L)).thenReturn(Optional.of(gradoA));
        when(gradoRepository.findById(11L)).thenReturn(Optional.of(gradoB));

        Authentication authA = autenticacion(adminA);

        assertThat(controller.guardarReporteBoleta(configValida(), "escuela:1", authA)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.guardarReporteBoleta(configValida(), "grado:10", authA)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.guardarReporteBoleta(configValida(), "usuario:7", authA)
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThatThrownBy(() -> controller.guardarReporteBoleta(configValida(), "global", authA))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThatThrownBy(() -> controller.guardarReporteBoleta(configValida(), "escuela:2", authA))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThatThrownBy(() -> controller.guardarReporteBoleta(configValida(), "grado:11", authA))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
        assertThatThrownBy(() -> controller.guardarReporteBoleta(configValida(), "usuario:8", authA))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void superAdminPuedeEditarCualquierEscuelaYLaGlobal() {
        when(escuelaRepository.count()).thenReturn(2L);
        Usuario superAdmin = Usuario.builder()
                .id(99L).nombre("Super").apellido("Admin").username("super@test.local")
                .role(Role.SUPER_ADMIN).build();
        when(usuarioRepository.findByUsername(superAdmin.getUsername()))
                .thenReturn(Optional.of(superAdmin));

        Authentication auth = autenticacion(superAdmin);

        assertThat(controller.guardarReporteBoleta(configValida(), "global", auth)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.guardarReporteBoleta(configValida(), "escuela:1", auth)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(controller.guardarReporteBoleta(configValida(), "escuela:2", auth)
                .getStatusCode()).isEqualTo(HttpStatus.OK);
    }

    @Test
    void docentePuedeLeerLaGlobalPeroNoOtrosAmbitosAjenos() {
        assertThat(controller.obtenerReporteBoleta("global", autenticacion(docente))
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(controller.obtenerReporteBoleta("usuario:7", autenticacion(docente))
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThatThrownBy(() -> controller.obtenerReporteBoleta("usuario:8", autenticacion(docente)))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void devuelveLaPlantillaEfectivaCuandoElAmbitoNoTienePropia() {
        when(reporteRepository.findById("REPORTE_BOLETA"))
                .thenReturn(Optional.of(ReporteConfiguracion.builder()
                        .clave("REPORTE_BOLETA")
                        .valorJson("{\"encabezado\":{\"codigo\":\"GLOBAL\"}}")
                        .build()));

        ResponseEntity<JsonNode> respuesta = controller.obtenerReporteBoleta("grado:1", autenticacion(admin));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody().at("/encabezado/codigo").asText()).isEqualTo("GLOBAL");
    }

    // ------------------------------------------------------------------
    // Resolución para el docente autenticado
    // ------------------------------------------------------------------

    @Test
    void resuelveLaPlantillaParaElEstudianteYElDocenteAutenticado() {
        when(reporteRepository.findById("REPORTE_BOLETA"))
                .thenReturn(Optional.of(ReporteConfiguracion.builder()
                        .clave("REPORTE_BOLETA")
                        .valorJson("{\"encabezado\":{\"codigo\":\"GLOBAL\",\"titulo\":\"Global\"}}")
                        .build()));
        when(reporteRepository.findById("REPORTE_BOLETA:grado:1"))
                .thenReturn(Optional.of(ReporteConfiguracion.builder()
                        .clave("REPORTE_BOLETA:grado:1")
                        .valorJson("{\"encabezado\":{\"codigo\":\"GRADO\"}}")
                        .build()));
        when(reporteRepository.findById("REPORTE_BOLETA:usuario:7"))
                .thenReturn(Optional.of(ReporteConfiguracion.builder()
                        .clave("REPORTE_BOLETA:usuario:7")
                        .valorJson("{\"encabezado\":{\"titulo\":\"Docente\"}}")
                        .build()));

        Estudiante estudiante = Estudiante.builder().id(10L).grado(gradoPropio).build();
        when(estudianteRepository.findById(10L)).thenReturn(Optional.of(estudiante));

        ResponseEntity<JsonNode> respuesta =
                controller.obtenerReporteParaEstudiante(10L, autenticacion(docente));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody().at("/encabezado/codigo").asText()).isEqualTo("GRADO");
        assertThat(respuesta.getBody().at("/encabezado/titulo").asText()).isEqualTo("Docente");
    }

    @Test
    void devuelve404SiElEstudianteNoExiste() {
        when(estudianteRepository.findById(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> controller.obtenerReporteParaEstudiante(99L, autenticacion(docente)))
                .isInstanceOfSatisfying(ResponseStatusException.class,
                        ex -> assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND));
    }

    // ------------------------------------------------------------------
    // Capas para trabajo sin conexión
    // ------------------------------------------------------------------

    @Test
    void docenteDescargaSoloLasCapasDeSusGrados() {
        when(reporteRepository.findById("REPORTE_BOLETA"))
                .thenReturn(Optional.of(ReporteConfiguracion.builder()
                        .clave("REPORTE_BOLETA")
                        .valorJson("{\"encabezado\":{\"codigo\":\"GLOBAL\"}}")
                        .build()));
        when(reporteRepository.findById("REPORTE_BOLETA:usuario:7"))
                .thenReturn(Optional.of(ReporteConfiguracion.builder()
                        .clave("REPORTE_BOLETA:usuario:7")
                        .valorJson("{\"encabezado\":{\"titulo\":\"Docente\"}}")
                        .build()));
        when(reporteRepository.findById("REPORTE_BOLETA:grado:1"))
                .thenReturn(Optional.of(ReporteConfiguracion.builder()
                        .clave("REPORTE_BOLETA:grado:1")
                        .valorJson("{\"encabezado\":{\"codigo\":\"GRADO\"}}")
                        .build()));
        when(gradoRepository.findByProfesorId(7L)).thenReturn(java.util.List.of(gradoPropio));

        ResponseEntity<JsonNode> respuesta = controller.obtenerResueltos(autenticacion(docente));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        JsonNode cuerpo = respuesta.getBody();
        assertThat(cuerpo.at("/global/encabezado/codigo").asText()).isEqualTo("GLOBAL");
        assertThat(cuerpo.at("/usuario/encabezado/titulo").asText()).isEqualTo("Docente");
        assertThat(cuerpo.at("/grados/1/encabezado/codigo").asText()).isEqualTo("GRADO");
        // No incluye grados de otros docentes.
        assertThat(cuerpo.at("/grados/2").isMissingNode()).isTrue();
        assertThat(cuerpo.has("actualizadoEn")).isTrue();
    }

    @Test
    void adminDescargaLasCapasDeTodosLosGrados() {
        when(gradoRepository.findAll()).thenReturn(java.util.List.of(gradoPropio, gradoAjeno));

        ResponseEntity<JsonNode> respuesta = controller.obtenerResueltos(autenticacion(admin));

        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(respuesta.getBody().at("/grados/1").isMissingNode()).isFalse();
        assertThat(respuesta.getBody().at("/grados/2").isMissingNode()).isFalse();
    }
}
