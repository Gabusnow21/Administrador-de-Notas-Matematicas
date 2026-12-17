package dev.gabus.auth;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/**
 * Política mínima de contraseñas (decisión de producto): mínimo 8 caracteres.
 * La defensa principal contra fuerza bruta es BCrypt + bloqueo por intentos;
 * no se exige complejidad ni caducidad para no bloquear a los docentes.
 */
public final class PasswordPolicy {

    public static final int MIN_LONGITUD = 8;

    private PasswordPolicy() {
    }

    public static void validar(String password) {
        if (password == null || password.length() < MIN_LONGITUD) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "La contraseña debe tener al menos " + MIN_LONGITUD + " caracteres.");
        }
    }

    public static boolean esValida(String password) {
        return password != null && password.length() >= MIN_LONGITUD;
    }
}
