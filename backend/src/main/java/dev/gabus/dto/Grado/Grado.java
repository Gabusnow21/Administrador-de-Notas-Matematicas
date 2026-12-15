package dev.gabus.dto.Grado;

import org.hibernate.annotations.Filter;

import com.fasterxml.jackson.annotation.JsonIgnore;

import dev.gabus.dto.Escuela.Escuela;
import dev.gabus.dto.Usuario.Usuario;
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
@Table(name = "grado", uniqueConstraints = {
    // Un grado se repite por escuela, no dentro de la misma escuela.
    @UniqueConstraint(name = "uk_grado_nivel_seccion_escuela", columnNames = {"nivel", "seccion", "escuela_id"})
})
@Filter(name = "escuelaFilter", condition = "escuela_id = :escuelaId")
public class Grado {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String nivel; // Ejemplo: "7mo Grado", "8vo Grado", "1er Año"

    @Column(nullable = false)
    private String seccion; // Ejemplo: "A", "B", "Única"

    // (Opcional) Podemos añadir el año escolar si quieres mantener un historial
    @Column(name = "anio_escolar", nullable = false)
    private int anioEscolar; // Ejemplo: 2024, 2025

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "profesor_id")
    @JsonIgnore
    private Usuario profesor;

    /** Escuela (tenant). Nullable hasta completar la migración multi-escuela. */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "escuela_id", nullable = false)
    @JsonIgnore
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private Escuela escuela;

    // Más adelante, aquí podemos añadir la relación con Estudiantes
    // @OneToMany(mappedBy = "grado")
    // private List<Estudiante> estudiantes;
    
}
