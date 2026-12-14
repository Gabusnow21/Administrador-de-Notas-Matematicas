package dev.gabus.dto.Escuela;

import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

public interface EscuelaRepository extends JpaRepository<Escuela, Long> {

    Optional<Escuela> findByCodigo(String codigo);
}
