package dev.gabus.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import dev.gabus.dto.Configuracion.ReporteConfiguracion;
import dev.gabus.dto.Configuracion.ReporteConfiguracionRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.catchThrowableOfType;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class ReporteConfiguracionServiceTest {

    private ReporteConfiguracionRepository repository;
    private ReporteConfiguracionService service;
    private final ObjectMapper mapper = new ObjectMapper();

    @BeforeEach
    void setUp() {
        repository = mock(ReporteConfiguracionRepository.class);
        when(repository.findById(anyString())).thenReturn(Optional.empty());
        when(repository.save(any(ReporteConfiguracion.class)))
                .thenAnswer(invocacion -> invocacion.getArgument(0));

        service = new ReporteConfiguracionService(repository, mapper);
    }

    private void guardarEnRepo(String clave, String json) {
        when(repository.findById(clave))
                .thenReturn(Optional.of(ReporteConfiguracion.builder()
                        .clave(clave)
                        .valorJson(json)
                        .build()));
    }

    // ------------------------------------------------------------------
    // Claves por ámbito
    // ------------------------------------------------------------------

    @Test
    void construyeClavesPorAmbito() {
        assertThat(service.claveGlobal()).isEqualTo("REPORTE_BOLETA");
        assertThat(service.claveEscuela(2L)).isEqualTo("REPORTE_BOLETA:escuela:2");
        assertThat(service.claveGrado(3L)).isEqualTo("REPORTE_BOLETA:grado:3");
        assertThat(service.claveUsuario(9L)).isEqualTo("REPORTE_BOLETA:usuario:9");

        assertThat(service.esEscuela(service.claveEscuela(2L))).isTrue();
        assertThat(service.esEscuela(service.claveGrado(3L))).isFalse();
        assertThat(service.escuelaIdDeClave(service.claveEscuela(2L))).isEqualTo(2L);

        assertThat(service.esGrado(service.claveGrado(3L))).isTrue();
        assertThat(service.esGrado(service.claveUsuario(9L))).isFalse();
        assertThat(service.gradoIdDeClave(service.claveGrado(3L))).isEqualTo(3L);

        assertThat(service.esUsuario(service.claveUsuario(9L))).isTrue();
        assertThat(service.esUsuario(service.claveGlobal())).isFalse();
        assertThat(service.usuarioIdDeClave(service.claveUsuario(9L))).isEqualTo(9L);
    }

    // ------------------------------------------------------------------
    // Resolución por capas
    // ------------------------------------------------------------------

    @Test
    void resuelveGlobalEscuelaGradoDocenteEnOrden() {
        guardarEnRepo("REPORTE_BOLETA",
                "{\"encabezado\":{\"codigo\":\"G\",\"titulo\":\"Global\"},"
                        + "\"estilos\":{\"tamanoFuente\":12},\"materias\":{\"decimales\":2}}");
        guardarEnRepo("REPORTE_BOLETA:escuela:2",
                "{\"encabezado\":{\"codigo\":\"E2\"},\"materias\":{\"decimales\":1}}");
        guardarEnRepo("REPORTE_BOLETA:grado:1",
                "{\"encabezado\":{\"codigo\":\"G1\"}}");
        guardarEnRepo("REPORTE_BOLETA:usuario:7",
                "{\"encabezado\":{\"titulo\":\"Docente\"}}");

        ObjectNode resultado = service.resolver(2L, 1L, 7L);

        assertThat(resultado.at("/encabezado/codigo").asText()).isEqualTo("G1");
        assertThat(resultado.at("/encabezado/titulo").asText()).isEqualTo("Docente");
        assertThat(resultado.at("/estilos/tamanoFuente").asInt()).isEqualTo(12);
        assertThat(resultado.at("/materias/decimales").asInt()).isEqualTo(1);
    }

    @Test
    void resolverAmbitoDeEscuelaIncluyeLaGlobal() {
        guardarEnRepo("REPORTE_BOLETA", "{\"encabezado\":{\"codigo\":\"G\"}}");
        guardarEnRepo("REPORTE_BOLETA:escuela:2", "{\"encabezado\":{\"titulo\":\"Escuela\"}}");

        ObjectNode resultado = service.resolverAmbito(service.claveEscuela(2L));

        assertThat(resultado.at("/encabezado/codigo").asText()).isEqualTo("G");
        assertThat(resultado.at("/encabezado/titulo").asText()).isEqualTo("Escuela");
    }

    @Test
    void resuelveGlobalGradoDocenteEnOrden() {
        guardarEnRepo("REPORTE_BOLETA",
                "{\"encabezado\":{\"codigo\":\"G\",\"titulo\":\"Global\"},"
                        + "\"estilos\":{\"tamanoFuente\":12},\"materias\":{\"decimales\":2}}");
        guardarEnRepo("REPORTE_BOLETA:grado:1",
                "{\"encabezado\":{\"codigo\":\"G1\"},\"materias\":{\"decimales\":1}}");
        guardarEnRepo("REPORTE_BOLETA:usuario:7",
                "{\"encabezado\":{\"titulo\":\"Docente\"}}");

        ObjectNode resultado = service.resolver(1L, 7L);

        // El grado pisa a la global; el docente pisa al grado.
        assertThat(resultado.at("/encabezado/codigo").asText()).isEqualTo("G1");
        assertThat(resultado.at("/encabezado/titulo").asText()).isEqualTo("Docente");
        // Lo no definido en capas específicas se hereda.
        assertThat(resultado.at("/estilos/tamanoFuente").asInt()).isEqualTo(12);
        assertThat(resultado.at("/materias/decimales").asInt()).isEqualTo(1);
    }

    @Test
    void reemplazaArreglosEnLugarDeFusionarlos() {
        guardarEnRepo("REPORTE_BOLETA", "{\"conducta\":{\"bloques\":[1,2,3]}}");
        guardarEnRepo("REPORTE_BOLETA:grado:1", "{\"conducta\":{\"bloques\":[9]}}");

        ObjectNode resultado = service.resolver(1L, null);

        assertThat(resultado.at("/conducta/bloques")).hasSize(1);
        assertThat(resultado.at("/conducta/bloques/0").asInt()).isEqualTo(9);
    }

    @Test
    void omiteCapasInexistentes() {
        guardarEnRepo("REPORTE_BOLETA", "{\"encabezado\":{\"codigo\":\"G\"}}");

        ObjectNode resultado = service.resolver(99L, 99L);

        assertThat(resultado.at("/encabezado/codigo").asText()).isEqualTo("G");
        assertThat(resultado.size()).isEqualTo(1);
    }

    @Test
    void resolverAmbitoDevuelveLaCapaEfectiva() {
        guardarEnRepo("REPORTE_BOLETA", "{\"encabezado\":{\"codigo\":\"G\"},\"pie\":{\"texto\":\"Global\"}}");
        guardarEnRepo("REPORTE_BOLETA:grado:1", "{\"encabezado\":{\"codigo\":\"G1\"}}");

        ObjectNode global = service.resolverAmbito(service.claveGlobal());
        ObjectNode grado = service.resolverAmbito(service.claveGrado(1L));
        ObjectNode docente = service.resolverAmbito(service.claveUsuario(5L));

        assertThat(global.at("/encabezado/codigo").asText()).isEqualTo("G");
        assertThat(grado.at("/encabezado/codigo").asText()).isEqualTo("G1");
        assertThat(grado.at("/pie/texto").asText()).isEqualTo("Global");
        // Sin capa propia de docente, devuelve la global.
        assertThat(docente.at("/encabezado/codigo").asText()).isEqualTo("G");
    }

    // ------------------------------------------------------------------
    // Guardado
    // ------------------------------------------------------------------

    @Test
    void guardaUnObjetoJsonValido() {
        ObjectNode config = mapper.createObjectNode();
        config.putObject("encabezado").put("codigo", "X");

        ObjectNode guardado = service.guardar("REPORTE_BOLETA:grado:1", config);

        assertThat(guardado).isEqualTo(config);
        verify(repository).save(any(ReporteConfiguracion.class));
    }

    @Test
    void rechazaConfiguracionesQueNoSeanObjeto() {
        ResponseStatusException ex = catchThrowableOfType(
                () -> service.guardar("REPORTE_BOLETA", mapper.createArrayNode()),
                ResponseStatusException.class);

        assertThat(ex).isNotNull();
        assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    void rechazaConfiguracionesMayoresA2MB() {
        ObjectNode config = mapper.createObjectNode();
        config.put("relleno", "x".repeat(2 * 1024 * 1024 + 16));

        ResponseStatusException ex = catchThrowableOfType(
                () -> service.guardar("REPORTE_BOLETA", config),
                ResponseStatusException.class);

        assertThat(ex).isNotNull();
        assertThat(ex.getStatusCode()).isEqualTo(HttpStatus.PAYLOAD_TOO_LARGE);
    }
}
