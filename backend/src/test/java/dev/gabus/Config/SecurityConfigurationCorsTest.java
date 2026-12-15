package dev.gabus.Config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.web.cors.CorsConfiguration;

class SecurityConfigurationCorsTest {

    @Test
    void permiteOrigenesWebYDesktop() {
        SecurityConfiguration config = new SecurityConfiguration(
                null, null, mockRateLimitFilter());

        CorsConfiguration cors = config.corsConfigurationSource()
                .getCorsConfiguration(new org.springframework.mock.web.MockHttpServletRequest());

        assertThat(cors).isNotNull();
        List<String> origenes = cors.getAllowedOriginPatterns();
        assertThat(origenes).contains(
                "https://gestor.edumathsv.work",
                "http://localhost:4200",
                "tauri://localhost",
                "https://tauri.localhost",
                "http://tauri.localhost");
    }

    private RateLimitFilter mockRateLimitFilter() {
        // Solo se necesita una instancia; el test no ejercita el filtro.
        return new RateLimitFilter();
    }
}
