package dev.gabus.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import dev.gabus.dto.Configuracion.ConfiguracionSistema;
import dev.gabus.dto.Configuracion.ConfiguracionSistemaRepository;
import dev.gabus.dto.Escuela.EscuelaRepository;
import dev.gabus.dto.Estudiante.Estudiante;
import dev.gabus.dto.Estudiante.EstudianteRepository;
import dev.gabus.dto.Grado.Grado;
import dev.gabus.dto.Grado.GradoRepository;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.ReporteConfiguracionService;
import dev.gabus.tenant.TenantContext;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

@RestController
@RequestMapping("/api/configuracion")
public class ConfiguracionController {

    private static final String TOKEN_NAME_KEY = "TOKEN_NAME";

    private final ConfiguracionSistemaRepository configuracionRepository;
    private final ReporteConfiguracionService reporteConfiguracionService;
    private final UsuarioRepository usuarioRepository;
    private final GradoRepository gradoRepository;
    private final EstudianteRepository estudianteRepository;
    private final EscuelaRepository escuelaRepository;
    private final ObjectMapper objectMapper;

    public ConfiguracionController(
            ConfiguracionSistemaRepository configuracionRepository,
            ReporteConfiguracionService reporteConfiguracionService,
            UsuarioRepository usuarioRepository,
            GradoRepository gradoRepository,
            EstudianteRepository estudianteRepository,
            EscuelaRepository escuelaRepository,
            ObjectMapper objectMapper) {
        this.configuracionRepository = configuracionRepository;
        this.reporteConfiguracionService = reporteConfiguracionService;
        this.usuarioRepository = usuarioRepository;
        this.gradoRepository = gradoRepository;
        this.estudianteRepository = estudianteRepository;
        this.escuelaRepository = escuelaRepository;
        this.objectMapper = objectMapper;
    }

    // Obtener el nombre del token
    @GetMapping("/token-name")
    public ResponseEntity<String> getTokenName() {
        Optional<ConfiguracionSistema> config = configuracionRepository.findById(TOKEN_NAME_KEY);
        // Devuelve el valor si existe, o "Quiros" como default si no está configurado
        return ResponseEntity.ok(config.map(ConfiguracionSistema::getValue).orElse("Quiros"));
    }

    // Actualizar el nombre del token (requiere rol de Admin, se añadirá seguridad después)
    @PostMapping("/token-name")
    public ResponseEntity<ConfiguracionSistema> setTokenName(@RequestBody String tokenName) {
        ConfiguracionSistema config = configuracionRepository.findById(TOKEN_NAME_KEY)
                .orElse(new ConfiguracionSistema(TOKEN_NAME_KEY, tokenName));
        config.setValue(tokenName);
        configuracionRepository.save(config);
        return ResponseEntity.ok(config);
    }

    // Endpoint genérico para obtener todas las configuraciones
    @GetMapping
    public List<ConfiguracionSistema> getAllConfiguraciones() {
        return configuracionRepository.findAll();
    }

    // ==============================================================
    // Configuración de la plantilla del reporte (boleta)
    // ==============================================================

    /**
     * Devuelve la plantilla del reporte para un ámbito:
     * {@code global}, {@code grado:{id}} o {@code usuario:{id}}.
     *
     * <p>Si el ámbito no tiene plantilla propia se devuelve la efectiva
     * (global + capas heredadas) para que el editor parta de los valores
     * vigentes. La lectura de la plantilla global está disponible para
     * cualquier usuario autenticado; los ámbitos de grado solo para el
     * docente asignado y los de docente solo para él mismo.</p>
     */
    @GetMapping(value = "/reporte-boleta", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<JsonNode> obtenerReporteBoleta(
            @RequestParam(defaultValue = "global") String ambito,
            Authentication authentication) {

        String clave = claveDesdeAmbito(ambito);

        if (!puedeLeer(clave, authentication)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "No tienes permisos para consultar esta plantilla.");
        }

        ObjectNode propio = reporteConfiguracionService.obtener(clave);
        if (propio.size() > 0) {
            return ResponseEntity.ok(propio);
        }

        return ResponseEntity.ok(reporteConfiguracionService.resolverAmbito(clave));
    }

    /**
     * Plantilla efectiva para el estudiante según el docente autenticado:
     * global → grado del estudiante → plantilla del docente.
     * Es el flujo de generación de boletas del profesor.
     */
    @GetMapping(value = "/reporte-boleta/para-estudiante/{estudianteId}", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<JsonNode> obtenerReporteParaEstudiante(
            @PathVariable Long estudianteId,
            Authentication authentication) {

        Usuario usuario = usuarioActual(authentication);
        if (usuario == null) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "No tienes permisos para consultar esta plantilla.");
        }

        Estudiante estudiante = estudianteRepository.findById(estudianteId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND, "Estudiante no encontrado."));

        Long gradoId = estudiante.getGrado() != null ? estudiante.getGrado().getId() : null;
        Long escuelaId = estudiante.getGrado() != null && estudiante.getGrado().getEscuela() != null
                ? estudiante.getGrado().getEscuela().getId()
                : usuario.getEscuelaId();

        if (!esSuperAdmin(authentication)
                && usuario.getEscuelaId() != null
                && escuelaId != null
                && !usuario.getEscuelaId().equals(escuelaId)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "El estudiante pertenece a otra escuela.");
        }

        return ResponseEntity.ok(reporteConfiguracionService.resolver(escuelaId, gradoId, usuario.getId()));
    }

    /**
     * Capas de plantilla que necesita el docente para trabajar sin conexión:
     * global, su propia capa y la de cada grado que imparte (crudas, sin
     * fusionar). El cliente las combina igual que el servidor.
     */
    @GetMapping(value = "/reporte-boleta/resueltos", produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<JsonNode> obtenerResueltos(Authentication authentication) {
        Usuario usuario = usuarioActual(authentication);
        if (usuario == null) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "No tienes permisos para consultar esta plantilla.");
        }

        List<Grado> grados = esAdmin(authentication)
                ? gradoRepository.findAll()
                : gradoRepository.findByProfesorId(usuario.getId());

        ObjectNode respuesta = objectMapper.createObjectNode();
        respuesta.set("global", reporteConfiguracionService.obtener(reporteConfiguracionService.claveGlobal()));

        Long escuelaId = TenantContext.get() != null ? TenantContext.get() : usuario.getEscuelaId();
        if (escuelaId != null) {
            respuesta.set("escuela", reporteConfiguracionService.obtener(reporteConfiguracionService.claveEscuela(escuelaId)));
        }

        respuesta.set("usuario", reporteConfiguracionService.obtener(reporteConfiguracionService.claveUsuario(usuario.getId())));

        ObjectNode capasGrados = objectMapper.createObjectNode();
        for (Grado grado : grados) {
            capasGrados.set(
                    String.valueOf(grado.getId()),
                    reporteConfiguracionService.obtener(reporteConfiguracionService.claveGrado(grado.getId())));
        }
        respuesta.set("grados", capasGrados);
        respuesta.put("actualizadoEn", System.currentTimeMillis());

        return ResponseEntity.ok(respuesta);
    }

    /**
     * Guarda la plantilla de un ámbito. El ADMIN puede editar cualquiera;
     * un docente solo su plantilla y las de los grados donde es profesor.
     */
    @PutMapping(
            value = "/reporte-boleta",
            consumes = MediaType.APPLICATION_JSON_VALUE,
            produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<?> guardarReporteBoleta(
            @RequestBody JsonNode config,
            @RequestParam(defaultValue = "global") String ambito,
            Authentication authentication) {

        String clave = claveDesdeAmbito(ambito);

        if (!puedeEscribir(clave, authentication)) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN, "No tienes permisos para editar esta plantilla.");
        }

        return ResponseEntity.ok(reporteConfiguracionService.guardar(clave, config));
    }

    // ------------------------------------------------------------------
    // Ámbitos y autorización
    // ------------------------------------------------------------------

    /** Traduce el parámetro de ámbito a la clave de almacenamiento. */
    private String claveDesdeAmbito(String ambito) {
        if (ambito == null || ambito.isBlank() || "global".equalsIgnoreCase(ambito)) {
            return reporteConfiguracionService.claveGlobal();
        }

        String[] partes = ambito.split(":");
        if (partes.length == 2) {
            try {
                long id = Long.parseLong(partes[1]);
                if ("escuela".equals(partes[0])) {
                    return reporteConfiguracionService.claveEscuela(id);
                }
                if ("grado".equals(partes[0])) {
                    return reporteConfiguracionService.claveGrado(id);
                }
                if ("usuario".equals(partes[0])) {
                    return reporteConfiguracionService.claveUsuario(id);
                }
            } catch (NumberFormatException e) {
                // Se resuelve como ámbito inválido abajo.
            }
        }

        throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "Ámbito inválido. Use global, escuela:{id}, grado:{id} o usuario:{id}.");
    }

    private boolean esSuperAdmin(Authentication authentication) {
        return authentication != null
                && authentication.isAuthenticated()
                && authentication.getAuthorities().stream()
                        .anyMatch(a -> "SUPER_ADMIN".equals(a.getAuthority()));
    }

    /** ADMIN o SUPER_ADMIN. */
    private boolean esAdmin(Authentication authentication) {
        return esSuperAdmin(authentication)
                || (authentication != null
                        && authentication.isAuthenticated()
                        && authentication.getAuthorities().stream()
                                .anyMatch(a -> "ADMIN".equals(a.getAuthority())));
    }

    private Usuario usuarioActual(Authentication authentication) {
        if (authentication == null || authentication.getName() == null) {
            return null;
        }
        return usuarioRepository.findByUsername(authentication.getName()).orElse(null);
    }

    private boolean puedeLeer(String clave, Authentication authentication) {
        if (esSuperAdmin(authentication)) {
            return true;
        }
        Usuario usuario = usuarioActual(authentication);
        if (usuario == null) {
            return false;
        }
        // La plantilla global se puede consultar (solo lectura) para previsualizar.
        if (reporteConfiguracionService.claveGlobal().equals(clave)) {
            return true;
        }
        if (esAdmin(authentication)) {
            return esDeSuEscuela(clave, usuario);
        }
        // El docente puede leer su escuela (para heredar) y sus ámbitos.
        if (reporteConfiguracionService.esEscuela(clave)) {
            return usuario.getEscuelaId() != null
                    && usuario.getEscuelaId().equals(reporteConfiguracionService.escuelaIdDeClave(clave));
        }
        return esSuAmbito(clave, usuario);
    }

    private boolean puedeEscribir(String clave, Authentication authentication) {
        if (esSuperAdmin(authentication)) {
            return true;
        }
        Usuario usuario = usuarioActual(authentication);
        if (usuario == null) {
            return false;
        }
        // La plantilla global la edita el SUPER_ADMIN. En modo de una sola
        // escuela se mantiene el comportamiento histórico del ADMIN.
        if (reporteConfiguracionService.claveGlobal().equals(clave)) {
            return esAdmin(authentication) && escuelaRepository.count() <= 1;
        }
        if (esAdmin(authentication)) {
            return esDeSuEscuela(clave, usuario);
        }
        return esSuAmbito(clave, usuario);
    }

    /**
     * El ADMIN solo gestiona plantillas dentro de su escuela: la de la
     * escuela, las de sus grados y las de sus docentes.
     */
    private boolean esDeSuEscuela(String clave, Usuario usuario) {
        // Modo de una sola escuela: el ADMIN conserva el acceso histórico.
        if (escuelaRepository.count() <= 1) {
            return true;
        }
        Long propia = usuario.getEscuelaId();
        if (propia == null) {
            return false;
        }
        if (reporteConfiguracionService.esEscuela(clave)) {
            return propia.equals(reporteConfiguracionService.escuelaIdDeClave(clave));
        }
        if (reporteConfiguracionService.esGrado(clave)) {
            Long gradoId = reporteConfiguracionService.gradoIdDeClave(clave);
            return gradoRepository.findById(gradoId)
                    .map(grado -> grado.getEscuela() != null
                            && propia.equals(grado.getEscuela().getId()))
                    .orElse(false);
        }
        if (reporteConfiguracionService.esUsuario(clave)) {
            Long usuarioId = reporteConfiguracionService.usuarioIdDeClave(clave);
            return usuarioRepository.findById(usuarioId)
                    .map(objetivo -> propia.equals(objetivo.getEscuelaId()))
                    .orElse(false);
        }
        return false;
    }

    /** El docente solo gestiona su propia plantilla y la de sus grados. */
    private boolean esSuAmbito(String clave, Usuario usuario) {
        if (reporteConfiguracionService.esUsuario(clave)) {
            return usuario.getId().equals(reporteConfiguracionService.usuarioIdDeClave(clave));
        }
        if (reporteConfiguracionService.esGrado(clave)) {
            Long gradoId = reporteConfiguracionService.gradoIdDeClave(clave);
            return gradoRepository.findById(gradoId)
                    .map(grado -> grado.getProfesor() != null
                            && usuario.getId().equals(grado.getProfesor().getId()))
                    .orElse(false);
        }
        return false;
    }
}
