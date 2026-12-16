package dev.gabus.dto.Ticket;

/**
 * Verificación pública de boleta: el NIE identifica al estudiante y los
 * apellidos actúan como segundo factor conocido por la familia.
 */
public record TicketVerifyRequest(String nie, String apellidos) {
}
