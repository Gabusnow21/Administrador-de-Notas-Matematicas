package dev.gabus.dto.Usuario;

public enum Role {
    /** Administra todas las escuelas (multi-tenant); exento del filtro. */
    SUPER_ADMIN,
    ADMIN,
    USER,//  PROFESOR
    ESTUDIANTE,
    INVITADO;

    /** ADMIN o SUPER_ADMIN: permisos administrativos. */
    public boolean esAdministrador() {
        return this == ADMIN || this == SUPER_ADMIN;
    }
}
