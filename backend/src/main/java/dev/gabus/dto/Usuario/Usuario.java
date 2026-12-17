package dev.gabus.dto.Usuario;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.List;

import org.hibernate.annotations.Filter;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import com.fasterxml.jackson.annotation.JsonIgnore;

import dev.gabus.dto.Escuela.Escuela;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.EqualsAndHashCode;
import lombok.NoArgsConstructor;
import lombok.ToString;

@Data // Genera getters, setters, toString, equals, hashCode (de Lombok)
@Builder // Patrón de diseño Builder (de Lombok)
@NoArgsConstructor // Constructor sin argumentos (de Lombok)
@AllArgsConstructor // Constructor con todos los argumentos (de Lombok)
@Entity // Indica que esta clase es una entidad JPA
@Table(name = "_usuario", uniqueConstraints = {@UniqueConstraint(columnNames = {"username"})}) // Define la tabla y asegura que el username sea único
@Filter(name = "escuelaFilterUsuario", condition = "escuela_id = :escuelaId")
public class Usuario implements UserDetails {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String nombre;

    @Column(nullable = false)
    private String apellido;

    @Column(nullable = false)
    private String username; // Usaremos el email como username

    @Column(nullable = false)
    @com.fasterxml.jackson.annotation.JsonIgnore
    private String password; // Contraseña hasheada

    @Enumerated(EnumType.STRING) // Guarda el rol como texto (ej. "ADMIN") en lugar de un número
    private Role role;

    /**
     * Escuela (tenant) del usuario. Nullable durante la migración: el backfill
     * asigna la escuela por defecto a los registros existentes.
     */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "escuela_id", nullable = false)
    @JsonIgnore
    @ToString.Exclude
    @EqualsAndHashCode.Exclude
    private Escuela escuela;

    /**
     * Copia de solo lectura de {@code escuela_id}. Permite conocer el tenant
     * del usuario autenticado sin forzar la carga de la relación LAZY (el
     * principal de Spring Security queda detached al terminar el filtro JWT).
     */
    @Column(name = "escuela_id", insertable = false, updatable = false, nullable = false)
    private Long escuelaId;

    // --- 2FA (TOTP, solo SUPER_ADMIN por ahora) y bloqueo por intentos ---
    @Column(name = "two_factor_enabled", nullable = false, columnDefinition = "boolean default false")
    @Builder.Default
    private boolean twoFactorEnabled = false;

    /** Secreto TOTP cifrado (AES-GCM); nunca se serializa. */
    @Column(name = "two_factor_secret")
    @com.fasterxml.jackson.annotation.JsonIgnore
    private String twoFactorSecret;

    @Column(name = "failed_login_attempts", nullable = false, columnDefinition = "integer default 0")
    @Builder.Default
    private int failedLoginAttempts = 0;

    @Column(name = "locked_until")
    private java.time.LocalDateTime lockedUntil;

    // --- Borrado lógico ---
    @Column(nullable = false, columnDefinition = "boolean default true")
    @Builder.Default
    private boolean activo = true;

    @Column(name = "fecha_eliminacion")
    private LocalDateTime fechaEliminacion;

    @Column(name = "eliminado_por")
    private Long eliminadoPor;

    // Métodos de UserDetails (Spring Security)
    
    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        // Devuelve una lista con la autoridad/rol de este usuario
        if (role == null) {
            return List.of(new SimpleGrantedAuthority(Role.USER.name()));
        }
        return List.of(new SimpleGrantedAuthority(role.name()));
    }

    @Override
    public boolean isAccountNonExpired() {
        return true; // La cuenta nunca expira
    }

    @Override
    public boolean isAccountNonLocked() {
        return lockedUntil == null || lockedUntil.isBefore(java.time.LocalDateTime.now());
    }

    @Override
    public boolean isCredentialsNonExpired() {
        return true; // Las credenciales nunca expiran
    }

    @Override
    public boolean isEnabled() {
        return activo; // El borrado lógico deshabilita el acceso
    }
    
}
