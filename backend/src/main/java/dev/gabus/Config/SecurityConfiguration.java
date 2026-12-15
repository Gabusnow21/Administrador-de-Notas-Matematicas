package dev.gabus.Config;

import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import lombok.RequiredArgsConstructor;
import dev.gabus.Config.RateLimitFilter;

@Configuration
@EnableWebSecurity
@RequiredArgsConstructor
public class SecurityConfiguration {

    private final JwtAuthenticationFilter jwtAuthFilter;
    private final AuthenticationProvider authenticationProvider;

    // Inyectamos la URL desde application.properties
    // Si no existe la variable, por defecto usa localhost:4200
    @Value("${application.cors.allowed-origin:http://localhost:4200}")
    private String allowedOrigin;

    private final RateLimitFilter rateLimitFilter;

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
    http
        // 1. Desactivar CSRF (Causa #1 del error 403 en Post)
        .csrf(AbstractHttpConfigurer::disable)
        
        // 2. Configurar CORS (usando el Bean que definimos abajo)
        .cors(cors -> cors.configurationSource(corsConfigurationSource()))
        
        // 3. Configurar Permisos de Rutas
        .authorizeHttpRequests(auth -> auth
            .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
            
            .requestMatchers("/api/auth/**").permitAll()
            
            .requestMatchers("/api/tickets/**").permitAll()
            
            // La plantilla del reporte requiere sesión: la vista pública usa
            // /api/tickets/reporte-config/{nie}, que resuelve el ámbito del estudiante.
            
            .requestMatchers("/").permitAll()
            .requestMatchers("/error").permitAll()
            
            .anyRequest().authenticated()
        )
        
        // 4. Gestión de sesión Stateless (No guardar cookies)
        .sessionManagement(session -> session
            .sessionCreationPolicy(SessionCreationPolicy.STATELESS)
        )
        
        .authenticationProvider(authenticationProvider)
        .addFilterBefore(rateLimitFilter, UsernamePasswordAuthenticationFilter.class)
        .addFilterBefore(jwtAuthFilter, UsernamePasswordAuthenticationFilter.class);

    return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
    CorsConfiguration configuration = new CorsConfiguration();
    
    configuration.setAllowedOriginPatterns(List.of(
        "https://gestor.edumathsv.work",
        "http://localhost:4200",
        "http://localhost:4201",
        // WebView de la app desktop (Tauri 2): Linux/macOS y Windows.
        "tauri://localhost",
        "https://tauri.localhost",
        "http://tauri.localhost"
    ));
    
    configuration.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS", "PATCH"));
    configuration.setAllowedHeaders(List.of("Authorization", "Content-Type", "X-Requested-With", "Accept", "Origin", "Access-Control-Request-Method", "Access-Control-Request-Headers"));
    // La auth es JWT por cabecera Authorization (sin cookies): no se exponen
    // credenciales a otros orígenes.
    configuration.setAllowCredentials(false);

    UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
    source.registerCorsConfiguration("/**", configuration);
    return source;
    }
}