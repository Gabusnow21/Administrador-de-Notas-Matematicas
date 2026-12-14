package dev.gabus.controller;

import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import dev.gabus.dto.Trimestre.Trimestre;
import dev.gabus.dto.Trimestre.TrimestreRepository;
import dev.gabus.dto.Usuario.Usuario;
import dev.gabus.dto.Usuario.UsuarioRepository;
import dev.gabus.service.EscuelaService;
import lombok.RequiredArgsConstructor;

@RestController
@RequestMapping("/api/trimestres")
@RequiredArgsConstructor
public class TrimestreController {
    private final TrimestreRepository trimestreRepository;
    private final UsuarioRepository usuarioRepository;
    private final EscuelaService escuelaService;

    private Usuario getCurrentUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return usuarioRepository.findByUsername(auth.getName())
                .orElseThrow(() -> new RuntimeException("Usuario no encontrado"));
    }

    @GetMapping
    public ResponseEntity<List<Trimestre>> getAll() {
        return ResponseEntity.ok(trimestreRepository.findAll());
    }

    // Obtener trimestres por año (ej. 2024)
    @GetMapping("/anio/{anio}")
    public ResponseEntity<List<Trimestre>> getByAnio(@PathVariable int anio) {
        return ResponseEntity.ok(trimestreRepository.findByAnioEscolar(anio));
    }

    @PostMapping
    public ResponseEntity<Trimestre> create(@RequestBody Trimestre trimestre) {
        trimestre.setEscuela(escuelaService.escuelaPara(getCurrentUser()));
        return ResponseEntity.ok(trimestreRepository.save(trimestre));
    }

    @PutMapping
    public ResponseEntity<Trimestre> update(@RequestBody Trimestre trimestre) {
        // La escuela no se cambia desde el payload.
        if (trimestre.getId() != null) {
            trimestreRepository.findById(trimestre.getId())
                    .ifPresent(existente -> trimestre.setEscuela(existente.getEscuela()));
        }
        return ResponseEntity.ok(trimestreRepository.save(trimestre));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> delete(@PathVariable Long id) {
        if (!trimestreRepository.existsById(id)) {
            return ResponseEntity.notFound().build();
        }
        trimestreRepository.deleteById(id);
        return ResponseEntity.noContent().build();
    }
    
}
