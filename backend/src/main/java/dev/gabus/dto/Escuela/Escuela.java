package dev.gabus.dto.Escuela;

import java.time.LocalDateTime;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import org.hibernate.annotations.FilterDef;
import org.hibernate.annotations.ParamDef;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

/**
 * Centro escolar (tenant). Etapa 1 del modelo multi-escuela: existe la tabla
 * y las entidades académicas apuntan a ella de forma opcional. El filtrado
 * por escuela y la UI de gestión llegan en etapas posteriores.
 */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
@Entity
@Table(name = "escuela", uniqueConstraints = {
    @UniqueConstraint(name = "uk_escuela_codigo", columnNames = {"codigo"})
})
@FilterDef(
        name = "escuelaFilter",
        applyToLoadByKey = true,
        parameters = {@ParamDef(name = "escuelaId", type = Long.class)})
@FilterDef(
        name = "escuelaFilterUsuario",
        applyToLoadByKey = true,
        parameters = {@ParamDef(name = "escuelaId", type = Long.class)})
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class Escuela {

    /** Código de la escuela por defecto usada para el backfill inicial. */
    public static final String CODIGO_POR_DEFECTO = "DEFAULT";
    public static final String NOMBRE_POR_DEFECTO = "Escuela por defecto";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 150)
    private String nombre;

    /** Identificador corto y estable (ej. "CECMADRE", "DEFAULT"). */
    @Column(nullable = false, length = 32)
    private String codigo;

    /** Logo izquierdo como dataURL/base64; TEXT porque supera 255 caracteres. */
    @Column(name = "logo_izquierda", columnDefinition = "TEXT")
    private String logoIzquierda;

    @Column(name = "logo_derecha", columnDefinition = "TEXT")
    private String logoDerecha;

    /** Líneas de contacto en JSON (mismo formato que la plantilla de reporte). */
    @Column(name = "lineas_contacto", columnDefinition = "TEXT")
    private String lineasContacto;

    @Column(nullable = false, columnDefinition = "boolean default true")
    @Builder.Default
    private boolean activo = true;

    @Column(name = "creado_en", nullable = false)
    @Builder.Default
    private LocalDateTime creadoEn = LocalDateTime.now();

    @PrePersist
    void completarValoresPorDefecto() {
        if (creadoEn == null) {
            creadoEn = LocalDateTime.now();
        }
        if (codigo == null || codigo.isBlank()) {
            codigo = CODIGO_POR_DEFECTO;
        }
    }
}
