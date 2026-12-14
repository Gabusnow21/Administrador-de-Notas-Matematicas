package dev.gabus.tenant;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;

class TenantContextTest {

    @AfterEach
    void limpiar() {
        TenantContext.clear();
    }

    @Test
    void guardaYLeeLaEscuelaActual() {
        TenantContext.set(42L);

        assertThat(TenantContext.get()).isEqualTo(42L);
        assertThat(TenantContext.isPresent()).isTrue();
    }

    @Test
    void setNullYClearEliminanElValor() {
        TenantContext.set(42L);
        TenantContext.set(null);
        assertThat(TenantContext.isPresent()).isFalse();

        TenantContext.set(7L);
        TenantContext.clear();
        assertThat(TenantContext.get()).isNull();
    }
}
