package dev.gabus.dto.Usuario;

import java.util.List;

import org.springframework.data.jpa.repository.JpaRepository;

public interface TwoFactorRecoveryCodeRepository extends JpaRepository<TwoFactorRecoveryCode, Long> {

    List<TwoFactorRecoveryCode> findByUsuarioIdAndUsedFalse(Long usuarioId);

    void deleteByUsuarioId(Long usuarioId);
}
