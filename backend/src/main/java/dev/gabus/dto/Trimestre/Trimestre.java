package dev.gabus.dto.Trimestre;

import java.time.LocalDate;

import org.hibernate.annotations.Filter;

import com.fasterxml.jackson.annotation.JsonIgnore;

import dev.gabus.dto.Escuela.Escuela;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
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
@Table(name = "trimestre", uniqueConstraints = {
    // Un trimestre se repite por escuela, no dentro de la misma escuela.
    @UniqueConstraint(name = "uk_trimestre_nombre_anio_escuela", columnNames = {"nombre", "anio_escolar", "escuela_id"})
})
@Filter(name = "escuelaFilter", condition = "escuela_id = :escuelaId")
public class Trimestre {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 50)
    private String nombre; // Ejemplo: "Trimestre 1", "Trimestre 2", "Trimestre 3"

    @Column(name = "anio_escolar", nullable = false)
    private int anioEscolar; // Ejemplo: 2024, 2025

    @Column(name = "fecha_inicio", nullable = false)
    private LocalDate fechaInicio; // Fecha de inicio del trimestre

    @Column(name = "fecha_fin", nullable = false)
    private LocalDate fechaFin; // Fecha de cierre del trimestre

    // (Opcional) Para saber si el trimestre está cerrado para notas
    @Builder.Default
    @Column(name = "esta_activo", nullable = false)
    private boolean activo = true;

    /** Escuela (tenant). Nullable hasta completar la migración multi-escuela. */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "escuela_id", nullable = false)
    @JsonIgnore
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private Escuela escuela;

}
