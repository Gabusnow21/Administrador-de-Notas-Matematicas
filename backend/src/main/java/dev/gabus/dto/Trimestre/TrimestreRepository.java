package dev.gabus.dto.Trimestre;

import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import dev.gabus.dto.Escuela.Escuela;

public interface TrimestreRepository extends JpaRepository<Trimestre, Long> {
    //Busca trimestres por anioEscolar 
    List<Trimestre> findByAnioEscolar(int anioEscolar);

    // --- Migración multi-escuela (etapa 1) ---
    long countByEscuelaIsNull();

    @Modifying(clearAutomatically = true)
    @Query("update Trimestre t set t.escuela = :escuela where t.escuela is null")
    int asignarEscuelaPorDefecto(@Param("escuela") Escuela escuela);
}
