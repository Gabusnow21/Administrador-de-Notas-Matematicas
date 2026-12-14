package dev.gabus.dto.Escuela;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDateTime;

import org.junit.jupiter.api.Test;

class EscuelaTest {

    @Test
    void completaCodigoYCreadoEnAntesDePersistir() {
        Escuela escuela = Escuela.builder()
                .nombre("Colegio Prueba")
                .codigo(null)
                .creadoEn(null)
                .build();

        escuela.completarValoresPorDefecto();

        assertThat(escuela.getCodigo()).isEqualTo(Escuela.CODIGO_POR_DEFECTO);
        assertThat(escuela.getCreadoEn()).isNotNull();
    }

    @Test
    void respetaValoresExistentes() {
        LocalDateTime creado = LocalDateTime.of(2026, 1, 15, 8, 0);
        Escuela escuela = Escuela.builder()
                .nombre("Colegio Prueba")
                .codigo("CEC-01")
                .creadoEn(creado)
                .build();

        escuela.completarValoresPorDefecto();

        assertThat(escuela.getCodigo()).isEqualTo("CEC-01");
        assertThat(escuela.getCreadoEn()).isEqualTo(creado);
    }

    @Test
    void laEscuelaEstaActivaPorDefecto() {
        Escuela escuela = Escuela.builder().nombre("X").codigo("X").build();
        assertThat(escuela.isActivo()).isTrue();
    }
}
