package dev.gabus.dto.Usuario;

public enum Role {
    /** Administra todas las escuelas (multi-tenant); exento del filtro. */
    SUPER_ADMIN,
    ADMIN,
    USER,//  PROFESOR
    ESTUDIANTE,
    INVITADO 
}
