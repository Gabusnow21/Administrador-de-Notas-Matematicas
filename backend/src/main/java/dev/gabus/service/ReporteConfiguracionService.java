package dev.gabus.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import dev.gabus.dto.Configuracion.ReporteConfiguracion;
import dev.gabus.dto.Configuracion.ReporteConfiguracionRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

/**
 * Almacenamiento y resolución de plantillas del reporte de boleta.
 *
 * <p>Las plantillas se guardan por ámbito usando claves jerárquicas en
 * {@code reporte_configuracion}:</p>
 * <ul>
 *   <li>{@code REPORTE_BOLETA} → plantilla global del sistema.</li>
 *   <li>{@code REPORTE_BOLETA:escuela:{id}} → plantilla de una escuela.</li>
 *   <li>{@code REPORTE_BOLETA:grado:{id}} → plantilla de un grado.</li>
 *   <li>{@code REPORTE_BOLETA:usuario:{id}} → plantilla de un docente.</li>
 * </ul>
 *
 * <p>La plantilla efectiva se obtiene fusionando las capas de menos a más
 * específica: global → escuela → grado → docente. Las capas no se persisten
 * fusionadas, de modo que un cambio global sigue aplicando donde la capa
 * específica no define un valor.</p>
 */
@Service
@RequiredArgsConstructor
public class ReporteConfiguracionService {

    /** Clave de la plantilla global. */
    public static final String CLAVE_GLOBAL = "REPORTE_BOLETA";

    private static final String PREFIJO = "REPORTE_BOLETA:";
    private static final String PREFIJO_ESCUELA = PREFIJO + "escuela:";
    private static final String PREFIJO_GRADO = PREFIJO + "grado:";
    private static final String PREFIJO_USUARIO = PREFIJO + "usuario:";

    /** Tamaño máximo del JSON de configuración (coincide con el frontend: 2 MB). */
    private static final int MAX_JSON_REPORTE = 2 * 1024 * 1024;

    private final ReporteConfiguracionRepository repository;
    private final ObjectMapper objectMapper;

    // ------------------------------------------------------------------
    // Claves por ámbito
    // ------------------------------------------------------------------

    public String claveGlobal() {
        return CLAVE_GLOBAL;
    }

    public String claveEscuela(Long escuelaId) {
        return PREFIJO_ESCUELA + escuelaId;
    }

    public String claveGrado(Long gradoId) {
        return PREFIJO_GRADO + gradoId;
    }

    public String claveUsuario(Long usuarioId) {
        return PREFIJO_USUARIO + usuarioId;
    }

    /** ¿La clave corresponde a un ámbito por escuela? */
    public boolean esEscuela(String clave) {
        return clave != null && clave.startsWith(PREFIJO_ESCUELA);
    }

    /** Id de la escuela codificado en la clave (null si no aplica). */
    public Long escuelaIdDeClave(String clave) {
        return esEscuela(clave) ? Long.parseLong(clave.substring(PREFIJO_ESCUELA.length())) : null;
    }

    /** ¿La clave corresponde a un ámbito por grado? */
    public boolean esGrado(String clave) {
        return clave != null && clave.startsWith(PREFIJO_GRADO);
    }

    /** Id del grado codificado en la clave (null si no aplica). */
    public Long gradoIdDeClave(String clave) {
        return esGrado(clave) ? Long.parseLong(clave.substring(PREFIJO_GRADO.length())) : null;
    }

    /** ¿La clave corresponde a un ámbito por docente? */
    public boolean esUsuario(String clave) {
        return clave != null && clave.startsWith(PREFIJO_USUARIO);
    }

    /** Id del docente codificado en la clave (null si no aplica). */
    public Long usuarioIdDeClave(String clave) {
        return esUsuario(clave) ? Long.parseLong(clave.substring(PREFIJO_USUARIO.length())) : null;
    }

    // ------------------------------------------------------------------
    // Lectura / escritura
    // ------------------------------------------------------------------

    /** Configuración almacenada para una clave; objeto vacío si no existe o está corrupta. */
    public ObjectNode obtener(String clave) {
        String json = repository.findById(clave)
                .map(ReporteConfiguracion::getValorJson)
                .orElse(null);

        if (json == null || json.isBlank()) {
            return objectMapper.createObjectNode();
        }

        try {
            JsonNode nodo = objectMapper.readTree(json);
            return nodo.isObject() ? (ObjectNode) nodo : objectMapper.createObjectNode();
        } catch (JsonProcessingException e) {
            return objectMapper.createObjectNode();
        }
    }

    /** Guarda la configuración de una clave validando que sea un objeto JSON acotado. */
    public ObjectNode guardar(String clave, JsonNode config) {
        if (config == null || !config.isObject() || config.size() == 0) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "La configuración debe ser un objeto JSON.");
        }

        String json;
        try {
            json = objectMapper.writeValueAsString(config);
        } catch (JsonProcessingException e) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST, "La configuración no es JSON válido.");
        }

        if (json.length() > MAX_JSON_REPORTE) {
            throw new ResponseStatusException(
                    HttpStatus.PAYLOAD_TOO_LARGE, "La configuración supera el tamaño máximo de 2 MB.");
        }

        ReporteConfiguracion registro = repository.findById(clave)
                .orElseGet(() -> ReporteConfiguracion.builder().clave(clave).build());
        registro.setValorJson(json);
        repository.save(registro);

        return (ObjectNode) config;
    }

    // ------------------------------------------------------------------
    // Resolución por capas
    // ------------------------------------------------------------------

    /**
     * Plantilla efectiva: global → escuela → grado → docente.
     * Las capas nulas o inexistentes se omiten.
     */
    public ObjectNode resolver(Long escuelaId, Long gradoId, Long usuarioId) {
        ObjectNode resultado = obtener(claveGlobal()).deepCopy();
        if (escuelaId != null) {
            fusionar(resultado, obtener(claveEscuela(escuelaId)));
        }
        if (gradoId != null) {
            fusionar(resultado, obtener(claveGrado(gradoId)));
        }
        if (usuarioId != null) {
            fusionar(resultado, obtener(claveUsuario(usuarioId)));
        }
        return resultado;
    }

    /** Compatibilidad: resolución sin capa de escuela. */
    public ObjectNode resolver(Long gradoId, Long usuarioId) {
        return resolver(null, gradoId, usuarioId);
    }

    /**
     * Plantilla efectiva de un ámbito concreto.
     * Para el ámbito global devuelve la capa global; para grado/docente,
     * la global fusionada con esa capa.
     */
    public ObjectNode resolverAmbito(String clave) {
        if (clave == null || CLAVE_GLOBAL.equals(clave)) {
            return obtener(CLAVE_GLOBAL);
        }
        if (esEscuela(clave)) {
            return resolver(escuelaIdDeClave(clave), null, null);
        }
        if (esGrado(clave)) {
            return resolver(null, gradoIdDeClave(clave), null);
        }
        if (esUsuario(clave)) {
            return resolver(null, null, usuarioIdDeClave(clave));
        }
        return obtener(CLAVE_GLOBAL);
    }

    /** Fusiona recursivamente la capa sobre la base (los arreglos se reemplazan). */
    private void fusionar(ObjectNode base, ObjectNode capa) {
        capa.fields().forEachRemaining(entrada -> {
            JsonNode valor = entrada.getValue();
            JsonNode actual = base.get(entrada.getKey());
            if (valor.isObject() && actual != null && actual.isObject()) {
                fusionar((ObjectNode) actual, (ObjectNode) valor);
            } else {
                base.set(entrada.getKey(), valor);
            }
        });
    }
}
