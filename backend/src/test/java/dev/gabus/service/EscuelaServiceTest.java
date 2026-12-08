package dev.gabus.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Optional;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import dev.gabus.dto.Escuela.Escuela;
import dev.gabus.dto.Escuela.EscuelaRepository;
import dev.gabus.dto.Estudiante.EstudianteRepository;
import dev.gabus.dto.Grado.GradoRepository;
import dev.gabus.dto.Trimestre.TrimestreRepository;
import dev.gabus.dto.Usuario.UsuarioRepository;

class EscuelaServiceTest {

    private EscuelaRepository escuelaRepository;
    private UsuarioRepository usuarioRepository;
    private GradoRepository gradoRepository;
    private EstudianteRepository estudianteRepository;
    private TrimestreRepository trimestreRepository;
    private EscuelaService service;

    @BeforeEach
    void setUp() {
        escuelaRepository = mock(EscuelaRepository.class);
        usuarioRepository = mock(UsuarioRepository.class);
        gradoRepository = mock(GradoRepository.class);
        estudianteRepository = mock(EstudianteRepository.class);
        trimestreRepository = mock(TrimestreRepository.class);
        service = new EscuelaService(
                escuelaRepository,
                usuarioRepository,
                gradoRepository,
                estudianteRepository,
                trimestreRepository);
    }

    @Test
    void creaLaEscuelaPorDefectoCuandoNoExiste() {
        when(escuelaRepository.findByCodigo(Escuela.CODIGO_POR_DEFECTO)).thenReturn(Optional.empty());
        when(escuelaRepository.save(any(Escuela.class))).thenAnswer(invocacion -> {
            Escuela escuela = invocacion.getArgument(0);
            escuela.setId(1L);
            return escuela;
        });

        Escuela escuela = service.obtenerOCrearEscuelaPorDefecto();

        assertThat(escuela.getId()).isEqualTo(1L);
        assertThat(escuela.getCodigo()).isEqualTo(Escuela.CODIGO_POR_DEFECTO);
        assertThat(escuela.getNombre()).isEqualTo(Escuela.NOMBRE_POR_DEFECTO);
        assertThat(escuela.isActivo()).isTrue();
        verify(escuelaRepository).save(any(Escuela.class));
    }

    @Test
    void reutilizaLaEscuelaPorDefectoExistente() {
        Escuela existente = Escuela.builder()
                .id(5L)
                .nombre("Colegio Central")
                .codigo(Escuela.CODIGO_POR_DEFECTO)
                .build();
        when(escuelaRepository.findByCodigo(Escuela.CODIGO_POR_DEFECTO))
                .thenReturn(Optional.of(existente));

        Escuela escuela = service.obtenerOCrearEscuelaPorDefecto();

        assertThat(escuela.getId()).isEqualTo(5L);
        verify(escuelaRepository, never()).save(any(Escuela.class));
    }

    @Test
    void backfillAsignaLaEscuelaEnLasCuatroEntidadesYSumaElTotal() {
        Escuela porDefecto = Escuela.builder()
                .id(1L)
                .nombre(Escuela.NOMBRE_POR_DEFECTO)
                .codigo(Escuela.CODIGO_POR_DEFECTO)
                .build();
        when(escuelaRepository.findByCodigo(Escuela.CODIGO_POR_DEFECTO))
                .thenReturn(Optional.of(porDefecto));
        when(usuarioRepository.asignarEscuelaPorDefecto(porDefecto)).thenReturn(4);
        when(gradoRepository.asignarEscuelaPorDefecto(porDefecto)).thenReturn(2);
        when(estudianteRepository.asignarEscuelaPorDefecto(porDefecto)).thenReturn(10);
        when(trimestreRepository.asignarEscuelaPorDefecto(porDefecto)).thenReturn(3);

        int total = service.completarEscuelaPorDefecto();

        assertThat(total).isEqualTo(19);
        verify(usuarioRepository).asignarEscuelaPorDefecto(porDefecto);
        verify(gradoRepository).asignarEscuelaPorDefecto(porDefecto);
        verify(estudianteRepository).asignarEscuelaPorDefecto(porDefecto);
        verify(trimestreRepository).asignarEscuelaPorDefecto(porDefecto);
    }

    @Test
    void backfillEsIdempotenteCuandoNoHayRegistrosPendientes() {
        Escuela porDefecto = Escuela.builder()
                .id(1L)
                .nombre(Escuela.NOMBRE_POR_DEFECTO)
                .codigo(Escuela.CODIGO_POR_DEFECTO)
                .build();
        when(escuelaRepository.findByCodigo(Escuela.CODIGO_POR_DEFECTO))
                .thenReturn(Optional.of(porDefecto));
        when(usuarioRepository.asignarEscuelaPorDefecto(porDefecto)).thenReturn(0);
        when(gradoRepository.asignarEscuelaPorDefecto(porDefecto)).thenReturn(0);
        when(estudianteRepository.asignarEscuelaPorDefecto(porDefecto)).thenReturn(0);
        when(trimestreRepository.asignarEscuelaPorDefecto(porDefecto)).thenReturn(0);

        assertThat(service.completarEscuelaPorDefecto()).isZero();
    }

    @Test
    void detectaSiQuedanRegistrosSinEscuela() {
        when(usuarioRepository.countByEscuelaIsNull()).thenReturn(0L);
        when(gradoRepository.countByEscuelaIsNull()).thenReturn(0L);
        when(estudianteRepository.countByEscuelaIsNull()).thenReturn(1L);
        when(trimestreRepository.countByEscuelaIsNull()).thenReturn(0L);

        assertThat(service.hayRegistrosSinEscuela()).isTrue();

        when(estudianteRepository.countByEscuelaIsNull()).thenReturn(0L);
        assertThat(service.hayRegistrosSinEscuela()).isFalse();
    }
}
