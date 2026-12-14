package dev.gabus;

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

	@Bean
	@Order(1) // Antes del backfill de escuela (EscuelaBackfillRunner @Order(2))
	public CommandLineRunner initAdmin(
			UsuarioRepository usuarioRepository,
			PasswordEncoder passwordEncoder,
			EscuelaService escuelaService) {
		return args -> {
			String emailAdmin = "admin@ejemplo.com";
			if (usuarioRepository.findByUsername(emailAdmin).isEmpty()) {
				// Se resuelve la escuela aquí para que el admin quede asignado
				// aunque el runner de backfill se ejecute en otro orden.
				Escuela escuela = escuelaService.obtenerOCrearEscuelaPorDefecto();
				Usuario admin = Usuario.builder()
						.nombre("Admin")
						.apellido("Sistema")
						.username(emailAdmin)
						.password(passwordEncoder.encode("1234"))
						.role(Role.ADMIN)
						.escuela(escuela)
						.build();
				usuarioRepository.save(admin);
				System.out.println("Usuario ADMIN creado por defecto: " + emailAdmin);
			}
		};
	}

}
