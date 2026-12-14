package dev.gabus.tenant;

/**
 * Escuela (tenant) activa en la petición actual.
 *
 * <p>La establece {@link TenantInterceptor} después de autenticar y la limpia
 * al terminar la petición. Permite que servicios y pruebas consulten el
 * tenant sin depender del {@code SecurityContext}.</p>
 */
public final class TenantContext {

    private static final ThreadLocal<Long> ESCUELA_ACTUAL = new ThreadLocal<>();

    private TenantContext() {
    }

    public static void set(Long escuelaId) {
        if (escuelaId == null) {
            ESCUELA_ACTUAL.remove();
        } else {
            ESCUELA_ACTUAL.set(escuelaId);
        }
    }

    public static Long get() {
        return ESCUELA_ACTUAL.get();
    }

    public static boolean isPresent() {
        return ESCUELA_ACTUAL.get() != null;
    }

    public static void clear() {
        ESCUELA_ACTUAL.remove();
    }
}
