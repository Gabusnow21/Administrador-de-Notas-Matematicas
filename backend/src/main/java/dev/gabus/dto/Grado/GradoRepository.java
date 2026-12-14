package dev.gabus.dto.Grado;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import dev.gabus.dto.Escuela.Escuela;

public interface GradoRepository extends JpaRepository<Grado, Long> {
    List<Grado> findByProfesorId(Long profesorId);
    List<Grado> findByProfesorUsername(String username);

    // --- Migración multi-escuela (etapa 1) ---
    long countByEscuelaIsNull();

    @Modifying(clearAutomatically = true)
    @Query("update Grado g set g.escuela = :escuela where g.escuela is null")
    int asignarEscuelaPorDefecto(@Param("escuela") Escuela escuela);
}
