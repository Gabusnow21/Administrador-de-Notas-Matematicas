package dev.gabus.Config;

import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import dev.gabus.service.EscuelaService;

/**
 * Ejecuta el backfill de la escuela por defecto al arrancar, después de que
 * {@code initAdmin} haya creado el usuario administrador inicial.
 */
@Component
@Order(2)
public class EscuelaBackfillRunner implements ApplicationRunner {

    private final EscuelaService escuelaService;

    public EscuelaBackfillRunner(EscuelaService escuelaService) {
        this.escuelaService = escuelaService;
    }

    @Override
    public void run(ApplicationArguments args) {
        escuelaService.completarEscuelaPorDefecto();
    }
}
