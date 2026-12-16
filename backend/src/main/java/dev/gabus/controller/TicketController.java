package dev.gabus.controller;

import java.util.List;
import java.util.Map;

import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.gabus.dto.Actividad.Actividad;
import dev.gabus.dto.Actividad.ActividadRepository;
import dev.gabus.dto.Estudiante.Estudiante;
import dev.gabus.dto.Estudiante.EstudianteRepository;
import dev.gabus.dto.Materia.Materia;
import dev.gabus.dto.Materia.MateriaRepository;
import dev.gabus.dto.Reporte.ReporteService;
import dev.gabus.dto.Ticket.BoletaDataDTO;
import dev.gabus.dto.Ticket.TicketVerifyRequest;
import dev.gabus.dto.Trimestre.Trimestre;
import dev.gabus.dto.Trimestre.TrimestreRepository;
import dev.gabus.dto.Calificacion.Calificacion;
import dev.gabus.dto.Calificacion.CalificacionRepository;
import dev.gabus.service.ReporteConfiguracionService;
import dev.gabus.service.TicketTokenService;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/tickets")
@RequiredArgsConstructor
public class TicketController {

    private final EstudianteRepository estudianteRepository;
    private final ReporteService reporteService;
    private final ReporteConfiguracionService reporteConfiguracionService;
    private final CalificacionRepository calificacionRepository;
    private final ActividadRepository actividadRepository;
    private final MateriaRepository materiaRepository;
    private final TrimestreRepository trimestreRepository;
    private final TicketTokenService ticketTokenService;

    /**
     * Verificación pública: NIE + apellidos. Si coinciden, emite un token
     * temporal que autoriza datos/descarga/configuración de ese NIE.
     * La respuesta de error es genérica (no distingue NIE inexistente de
     * apellidos incorrectos) y nunca devuelve datos del estudiante.
     */
    @PostMapping("/verify")
    public ResponseEntity<?> verificar(@RequestBody TicketVerifyRequest solicitud) {
        String nie = solicitud != null ? solicitud.nie() : null;
        String apellidos = solicitud != null ? solicitud.apellidos() : null;
        if (nie == null || nie.length() != 8 || apellidos == null || apellidos.isBlank()) {
            return sinAutorizacion();
        }
        return estudianteRepository.findByCodigoProgresoAndActivoTrue(nie)
                .filter(est -> apellidosCoinciden(apellidos, est.getApellidos()))
                .<ResponseEntity<?>>map(est -> ResponseEntity.ok(Map.of(
                        "token", ticketTokenService.emitir(nie),
                        "expiresInSeconds", TicketTokenService.TTL_SEGUNDOS
                )))
                .orElseGet(this::sinAutorizacion);
    }

    private ResponseEntity<?> sinAutorizacion() {
        return ResponseEntity.status(401).body(Map.of("message", "Datos no válidos"));
    }

    private boolean tokenValido(String token, String nie) {
        return ticketTokenService.validar(token, nie);
    }

    static boolean apellidosCoinciden(String ingresados, String registrados) {
        byte[] a = normalizar(ingresados).getBytes(java.nio.charset.StandardCharsets.UTF_8);
        byte[] b = normalizar(registrados).getBytes(java.nio.charset.StandardCharsets.UTF_8);
        return java.security.MessageDigest.isEqual(a, b);
    }

    /** Minúsculas, sin diacríticos y con espacios colapsados. */
    static String normalizar(String texto) {
        if (texto == null) {
            return "";
        }
        String sinDiacriticos = java.text.Normalizer.normalize(texto, java.text.Normalizer.Form.NFD)
                .replaceAll("\\p{M}+", "");
        return sinDiacriticos.trim().replaceAll("\\s+", " ").toLowerCase(java.util.Locale.ROOT);
    }

    @GetMapping("/download/{nie}")
    public ResponseEntity<byte[]> downloadBoleta(@PathVariable String nie,
            @RequestHeader(value = TicketTokenService.HEADER, required = false) String token) {
        if (nie == null || nie.length() != 8) {
            return ResponseEntity.badRequest().build();
        }
        if (!tokenValido(token, nie)) {
            return ResponseEntity.status(401).build();
        }
        try {
            Estudiante estudiante = estudianteRepository.findByCodigoProgresoAndActivoTrue(nie)
                    .orElse(null);
            if (estudiante == null) {
                return ResponseEntity.notFound().build();
            }

            byte[] pdfBytes = reporteService.generarBoletin(estudiante.getId());
            String fileName = "boleta_" + nie + ".pdf";

            return ResponseEntity.ok()
                    .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"" + fileName + "\"")
                    .contentType(MediaType.APPLICATION_PDF)
                    .body(pdfBytes);
        } catch (Exception e) {
            return ResponseEntity.internalServerError().build();
        }
    }

    // Entrega los datos del estudiante por NIE para que el frontend
    // genere el boletin completo (notas + conducta) con jsPDF.
    @GetMapping("/data/{nie}")
    public ResponseEntity<?> getBoletaData(@PathVariable String nie,
            @RequestHeader(value = TicketTokenService.HEADER, required = false) String token) {
        if (nie == null || nie.length() != 8) {
            return ResponseEntity.badRequest().build();
        }
        if (!tokenValido(token, nie)) {
            return sinAutorizacion();
        }
        try {
            Estudiante estudiante = estudianteRepository.findByCodigoProgresoAndActivoTrue(nie)
                    .orElse(null);
            if (estudiante == null) {
                return ResponseEntity.notFound().build();
            }

            List<Calificacion> calificaciones = calificacionRepository.findByEstudianteId(estudiante.getId());

            List<Long> actividadIds = calificaciones.stream()
                    .map(c -> c.getActividad().getId())
                    .distinct()
                    .toList();

            List<Actividad> actividades = actividadRepository.findAllById(actividadIds);

            List<Long> materiaIds = actividades.stream()
                    .map(a -> a.getMateria().getId())
                    .distinct()
                    .toList();

            List<Long> trimestreIds = actividades.stream()
                    .map(a -> a.getTrimestre().getId())
                    .distinct()
                    .toList();

            BoletaDataDTO datos = new BoletaDataDTO(
                new BoletaDataDTO.EstudianteDTO(
                    estudiante.getNombres(),
                    estudiante.getApellidos(),
                    estudiante.getCodigoProgreso()
                ),
                calificaciones.stream()
                    .map(c -> new BoletaDataDTO.CalificacionDTO(c.getNota(), c.getActividad().getId()))
                    .toList(),
                actividades.stream()
                    .map(a -> new BoletaDataDTO.ActividadDTO(
                        a.getId(),
                        a.getNombre(),
                        a.getPonderacion(),
                        a.getMateria().getId(),
                        a.getTrimestre().getId()
                    ))
                    .toList(),
                materiaRepository.findAllById(materiaIds).stream()
                    .map((Materia m) -> new BoletaDataDTO.MateriaDTO(m.getId(), m.getNombre()))
                    .toList(),
                trimestreRepository.findAllById(trimestreIds).stream()
                    .map((Trimestre t) -> new BoletaDataDTO.TrimestreDTO(t.getId()))
                    .toList()
            );

            return ResponseEntity.ok(datos);
        } catch (Exception e) {
            return ResponseEntity.internalServerError().build();
        }
    }

    /**
     * Plantilla del reporte efectiva para el estudiante (por NIE), usada por la
     * vista pública de padres: global → escuela → grado → docente del grado.
     * No expone plantillas de otros docentes ni datos sensibles.
     */
    @GetMapping("/reporte-config/{nie}")
    public ResponseEntity<?> getReporteConfig(@PathVariable String nie,
            @RequestHeader(value = TicketTokenService.HEADER, required = false) String token) {
        if (nie == null || nie.length() != 8) {
            return ResponseEntity.badRequest().build();
        }
        if (!tokenValido(token, nie)) {
            return sinAutorizacion();
        }

        Estudiante estudiante = estudianteRepository.findByCodigoProgresoAndActivoTrue(nie)
                .orElse(null);
        if (estudiante == null) {
            return ResponseEntity.notFound().build();
        }

        Long gradoId = estudiante.getGrado() != null ? estudiante.getGrado().getId() : null;
        Long escuelaId = estudiante.getGrado() != null && estudiante.getGrado().getEscuela() != null
                ? estudiante.getGrado().getEscuela().getId()
                : null;
        Long profesorId = estudiante.getGrado() != null && estudiante.getGrado().getProfesor() != null
                ? estudiante.getGrado().getProfesor().getId()
                : null;

        // El NIE resuelve la escuela del estudiante: la plantilla pública se
        // limita a esa capa y no expone configuraciones de otras escuelas.
        return ResponseEntity.ok(reporteConfiguracionService.resolver(escuelaId, gradoId, profesorId));
    }
}
