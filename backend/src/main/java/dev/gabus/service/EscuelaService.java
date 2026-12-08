package dev.gabus.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import dev.gabus.dto.Escuela.Escuela;
import dev.gabus.dto.Escuela.EscuelaRepository;
import dev.gabus.dto.Estudiante.EstudianteRepository;
import dev.gabus.dto.Grado.GradoRepository;
import dev.gabus.dto.Trimestre.TrimestreRepository;
import dev.gabus.dto.Usuario.UsuarioRepository;

/**
 * Etapa 1 del modelo multi-escuela: asegura la existencia de la escuela por
 * defecto y completa {@code escuela_id} en los registros históricos.
 *
 * <p>Es idempotente: si no hay filas con {@code escuela_id} nulo no escribe
 * nada, por lo que puede ejecutarse en cada arranque sin coste apreciable.</p>
 */
@Service
public class EscuelaService {

    private static final Logger log = LoggerFactory.getLogger(EscuelaService.class);

    private final EscuelaRepository escuelaRepository;
    private final UsuarioRepository usuarioRepository;
    private final GradoRepository gradoRepository;
    private final EstudianteRepository estudianteRepository;
    private final TrimestreRepository trimestreRepository;

    public EscuelaService(
            EscuelaRepository escuelaRepository,
            UsuarioRepository usuarioRepository,
            GradoRepository gradoRepository,
            EstudianteRepository estudianteRepository,
            TrimestreRepository trimestreRepository) {
        this.escuelaRepository = escuelaRepository;
        this.usuarioRepository = usuarioRepository;
        this.gradoRepository = gradoRepository;
        this.estudianteRepository = estudianteRepository;
        this.trimestreRepository = trimestreRepository;
    }

    /** Obtiene (o crea) la escuela marcada con el código {@code DEFAULT}. */
    @Transactional
    public Escuela obtenerOCrearEscuelaPorDefecto() {
        return escuelaRepository.findByCodigo(Escuela.CODIGO_POR_DEFECTO)
                .orElseGet(() -> {
                    Escuela escuela = Escuela.builder()
                            .nombre(Escuela.NOMBRE_POR_DEFECTO)
                            .codigo(Escuela.CODIGO_POR_DEFECTO)
                            .activo(true)
                            .build();
                    Escuela guardada = escuelaRepository.save(escuela);
                    log.info("Escuela por defecto creada con id {}", guardada.getId());
                    return guardada;
                });
    }

    /**
     * Asigna la escuela por defecto a todos los registros que aún no tienen
     * {@code escuela_id}. Devuelve cuántas filas se actualizaron en total.
     */
    @Transactional
    public int completarEscuelaPorDefecto() {
        Escuela escuela = obtenerOCrearEscuelaPorDefecto();

        int usuarios = usuarioRepository.asignarEscuelaPorDefecto(escuela);
        int grados = gradoRepository.asignarEscuelaPorDefecto(escuela);
        int estudiantes = estudianteRepository.asignarEscuelaPorDefecto(escuela);
        int trimestres = trimestreRepository.asignarEscuelaPorDefecto(escuela);

        int total = usuarios + grados + estudiantes + trimestres;
        if (total > 0) {
            log.info(
                    "Backfill multi-escuela: {} usuarios, {} grados, {} estudiantes, {} trimestres -> escuela {}",
                    usuarios, grados, estudiantes, trimestres, escuela.getId());
        } else {
            log.debug("Backfill multi-escuela: sin registros pendientes.");
        }
        return total;
    }

    /** Indica si quedan registros sin escuela asignada (útil para monitoreo). */
    @Transactional(readOnly = true)
    public boolean hayRegistrosSinEscuela() {
        return usuarioRepository.countByEscuelaIsNull() > 0
                || gradoRepository.countByEscuelaIsNull() > 0
                || estudianteRepository.countByEscuelaIsNull() > 0
                || trimestreRepository.countByEscuelaIsNull() > 0;
    }
}
