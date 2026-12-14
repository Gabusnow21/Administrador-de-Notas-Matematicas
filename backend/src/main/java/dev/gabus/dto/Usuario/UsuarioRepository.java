package dev.gabus.dto.Usuario;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import dev.gabus.dto.Escuela.Escuela;

import java.util.List;
import java.util.Optional;

public interface UsuarioRepository extends JpaRepository<Usuario, Long> {
    //Accede a los datos de los usuarios en la base de datos: SELECT * FROM _usuario WHERE username = ?
    Optional<Usuario> findByUsername(String username);
    List<Usuario> findByRole(Role role);

    // --- Borrado lógico ---
    List<Usuario> findByActivoTrue();
    List<Usuario> findByRoleAndActivoTrue(Role role);
    List<Usuario> findByRoleAndActivoFalseOrderByApellidoAscNombreAsc(Role role);
    Optional<Usuario> findByUsernameAndActivoTrue(String username);
    Optional<Usuario> findByIdAndActivoTrue(Long id);

    // --- Migración multi-escuela (etapa 1) ---
    long countByEscuelaIsNull();

    @Modifying(clearAutomatically = true)
    @Query("update Usuario u set u.escuela = :escuela where u.escuela is null")
    int asignarEscuelaPorDefecto(@Param("escuela") Escuela escuela);
}
