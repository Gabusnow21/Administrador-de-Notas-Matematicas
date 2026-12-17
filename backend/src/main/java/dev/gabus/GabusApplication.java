package dev.gabus;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.context.annotation.Bean;
import org.springframework.core.annotation.Order;
import org.springframework.security.crypto.password.PasswordEncoder;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;

import dev.gabus.dto.Escuela.Escuela;
import dev.gabus.dto.Usuario.Role;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.EscuelaService;

@SpringBootApplication
@EnableScheduling
public class GabusApplication {

	private static final Logger log = LoggerFactory.getLogger(GabusApplication.class);

	public static void main(String[] args) {
		SpringApplication.run(GabusApplication.class, args);
	}

	public ObjectMapper objectMapper() {
        ObjectMapper mapper = new ObjectMapper();
        // Esto evita el error "No serializer found for class ... ByteBuddyInterceptor"
        mapper.configure(SerializationFeature.FAIL_ON_EMPTY_BEANS, false);
        return mapper;
    }

	/**
	 * Repara migraciones fallidas (por ejemplo, un V1 que falló en el VPS)
	 * antes de reintentar. Evita tener que borrar a mano la fila fallida de
	 * flyway_schema_history en cada despliegue.
	 */
	@Bean
	public FlywayMigrationStrategy flywayMigrationStrategy() {
		return flyway -> {
			flyway.repair();
			flyway.migrate();
		};
	}

	/**
	 * Crea el usuario administrador inicial SOLO si se configura por entorno
	 * ({@code ADMIN_EMAIL} y {@code ADMIN_PASSWORD}, ver
	 * {@code app.bootstrap-admin.*} en application.properties). Sin esas
	 * variables no se crea ninguna cuenta: en despliegues nuevos el primer
	 * acceso debe provisionarse de forma controlada por el operador.
	 * Nunca se registran credenciales en logs.
	 */
	@Bean
	@Order(1) // Antes del backfill de escuela (EscuelaBackfillRunner @Order(2))
	public CommandLineRunner initAdmin(
			UsuarioRepository usuarioRepository,
			PasswordEncoder passwordEncoder,
			EscuelaService escuelaService,
			@Value("${app.bootstrap-admin.email:}") String emailAdmin,
			@Value("${app.bootstrap-admin.password:}") String passwordAdmin) {
		return args -> {
			if (emailAdmin == null || emailAdmin.isBlank()) {
				log.info("Bootstrap de admin omitido: ADMIN_EMAIL no configurado.");
				return;
			}
			if (passwordAdmin == null || passwordAdmin.isBlank()) {
				log.warn("Bootstrap de admin omitido: ADMIN_EMAIL configurado pero ADMIN_PASSWORD vacío.");
				return;
			}
			if (!dev.gabus.auth.PasswordPolicy.esValida(passwordAdmin)) {
				log.warn("Bootstrap de admin omitido: ADMIN_PASSWORD no cumple el mínimo de 8 caracteres.");
				return;
			}
			if (usuarioRepository.findByUsername(emailAdmin).isEmpty()) {
				// Se resuelve la escuela aquí para que el admin quede asignado
				// aunque el runner de backfill se ejecute en otro orden.
				Escuela escuela = escuelaService.obtenerOCrearEscuelaPorDefecto();
				Usuario admin = Usuario.builder()
						.nombre("Admin")
						.apellido("Sistema")
						.username(emailAdmin)
						.password(passwordEncoder.encode(passwordAdmin))
						.role(Role.ADMIN)
						.escuela(escuela)
						.build();
				usuarioRepository.save(admin);
				log.info("Usuario ADMIN inicial creado desde variables de entorno.");
			}
		};
	}

}
