package dev.gabus.tenant;

import org.hibernate.Filter;
import org.hibernate.Session;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.lang.NonNull;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

import dev.gabus.dto.Usuario.Role;
import dev.gabus.dto.Usuario.Usuario;
import jakarta.persistence.EntityManager;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Activa el filtro Hibernate {@code escuelaFilter} para la escuela del usuario
 * autenticado. Es la etapa 2 del modelo multi-escuela y está apagado por
 * defecto ({@code app.tenant.enabled=false}).
 *
 * <p>Se ejecuta como interceptor MVC (no como filtro servlet) para que el
 * {@code EntityManager} de Open-EntityManager-In-View ya esté disponible y la
 * transacción del controlador/servicio use la misma sesión filtrada.</p>
 *
 * <p>Sin autenticación (flujo público de padres/boletas) no se filtra: esa
 * resolución por NIE → estudiante → escuela llega en una etapa posterior.
 * {@code SUPER_ADMIN} también queda exento.</p>
 */
@Component
public class TenantInterceptor implements HandlerInterceptor {

    public static final String FILTRO_ESCUELA = "escuelaFilter";
    public static final String PARAM_ESCUELA = "escuelaId";

    private static final Logger log = LoggerFactory.getLogger(TenantInterceptor.class);

    private final EntityManager entityManager;
    private final boolean habilitado;

    public TenantInterceptor(
            EntityManager entityManager,
            @Value("${app.tenant.enabled:false}") boolean habilitado) {
        this.entityManager = entityManager;
        this.habilitado = habilitado;
    }

    @Override
    public boolean preHandle(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull Object handler) {

        if (!habilitado) {
            return true;
        }

        Long escuelaId = escuelaDelUsuarioAutenticado();
        if (escuelaId == null) {
            // Sin sesión, sin escuela o SUPER_ADMIN: no se filtra.
            return true;
        }

        try {
            Session session = entityManager.unwrap(Session.class);
            Filter filtro = session.enableFilter(FILTRO_ESCUELA);
            filtro.setParameter(PARAM_ESCUELA, escuelaId);
            TenantContext.set(escuelaId);
        } catch (RuntimeException ex) {
            // Si Open-EntityManager-In-View está desactivado no hay sesión que
            // filtrar: se avisa sin romper la petición (el flag sigue apagado
            // por defecto hasta la etapa 4).
            log.warn("No se pudo activar el filtro multi-escuela: {}", ex.getMessage());
        }

        return true;
    }

    @Override
    public void afterCompletion(
            @NonNull HttpServletRequest request,
            @NonNull HttpServletResponse response,
            @NonNull Object handler,
            Exception ex) {
        TenantContext.clear();
    }

    /** Escuela del usuario autenticado, o {@code null} si no aplica. */
    private Long escuelaDelUsuarioAutenticado() {
        Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
        if (authentication == null || !authentication.isAuthenticated()) {
            return null;
        }

        Object principal = authentication.getPrincipal();
        if (!(principal instanceof Usuario usuario)) {
            return null;
        }

        if (usuario.getRole() == Role.SUPER_ADMIN) {
            return null;
        }

        Long escuelaId = usuario.getEscuelaId();
        if (escuelaId == null) {
            log.warn("Usuario {} sin escuela asignada; se omite el filtro.", usuario.getUsername());
        }
        return escuelaId;
    }
}
