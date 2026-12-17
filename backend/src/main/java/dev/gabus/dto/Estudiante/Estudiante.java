package dev.gabus.dto.Estudiante;

import org.hibernate.annotations.Filter;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import java.time.LocalDate;
import java.time.LocalDateTime;

import dev.gabus.dto.Escuela.Escuela;
import dev.gabus.dto.Grado.Grado;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "estudiante", indexes = {
    @Index(name = "idx_codigo_progreso", columnList = "codigo_progreso", unique = true)
})
@Filter(name = "escuelaFilter", condition = "escuela_id = :escuelaId")
public class Estudiante {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String nombres;

    @Column(nullable = false)
    private String apellidos;

    @Column(name="email", nullable = true, unique = true)
    private String email;

    @Column(name="codigo_progreso", unique = true, nullable = false, length = 8)
    private String codigoProgreso;

    /** Segundo factor del flujo público de boletas. Nullable: sin fecha registrada
     *  la verificación pública usa los apellidos como respaldo. */
    @Column(name = "fecha_nacimiento")
    private LocalDate fechaNacimiento;

    @Column(unique = true)
    private String nfcId;

    @Column(nullable = false)
    @Builder.Default
    private Integer saldoTokens = 0;

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "grado_id", nullable = false)
    @JsonIgnoreProperties({"hibernateLazyInitializer", "handler","profesor"})
    private Grado grado;

    /** Escuela (tenant). Nullable hasta completar la migración multi-escuela. */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "escuela_id", nullable = false)
    @JsonIgnore
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private Escuela escuela;

    // --- Borrado lógico ---
    @Column(nullable = false, columnDefinition = "boolean default true")
    @Builder.Default
    private boolean activo = true;

    @Column(name = "fecha_eliminacion")
    private LocalDateTime fechaEliminacion;

    @Column(name = "eliminado_por")
    private Long eliminadoPor;

}
