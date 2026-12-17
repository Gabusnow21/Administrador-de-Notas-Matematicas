package dev.gabus.dto.Ticket;

import java.time.LocalDate;

/**
 * Verificación pública de boleta (POST /api/tickets/verify/{nie}).
 *
 * <p>Segundo factor: si el estudiante tiene fecha de nacimiento registrada
 * se exige esa fecha; si no, se exige coincidencia de apellidos (respaldo
 * transitorio). El NIE viaja en la ruta para permitir rate-limit por NIE.</p>
 */
public record TicketVerifyRequest(String apellidos, LocalDate fechaNacimiento) {
}
