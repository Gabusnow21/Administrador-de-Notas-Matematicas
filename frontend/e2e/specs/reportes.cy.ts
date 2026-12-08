/// <reference types="cypress" />

/**
 * Smoke del módulo de reportes por ámbito.
 *
 * Requiere la BD local con estos usuarios (seed de desarrollo):
 *   - admin@ejemplo.com / 1234        (ADMIN)
 *   - prueba-noadmin@test.com / 1234  (USER = docente)
 *
 * Se usa cy.session para iniciar sesión una sola vez por usuario y evitar
 * chocar con el rate limit de /api/auth/login (5/min por IP).
 */
function iniciarSesion(usuario: string, contrasena: string): void {
  cy.session(usuario, () => {
    cy.login(usuario, contrasena);
  });
}

describe('Reportes por ámbito', () => {
  describe('Administrador', () => {
    beforeEach(() => {
      iniciarSesion('admin@ejemplo.com', '1234');
    });

    it('muestra el selector de ámbito y las pestañas del editor', () => {
      cy.visit('/configuracion/reportes');

      cy.contains('h1', 'Configuración del Reporte').should('be.visible');
      cy.get('#tipoAmbito').should('be.visible').and('have.value', 'global');
      cy.contains('button', 'Guardar configuración').should('be.disabled');
      cy.contains('button', 'Vista previa').should('be.visible');
    });

    it('permite cambiar a la plantilla por grado', () => {
      cy.visit('/configuracion/reportes');

      cy.get('#tipoAmbito').select('grado');

      cy.get('#gradoAmbito').should('be.visible');
      cy.contains('Editando:').should('be.visible');
      cy.contains('Esta plantilla parte de la global').should('be.visible');
    });

    it('permite cambiar a la plantilla por docente', () => {
      cy.visit('/configuracion/reportes');

      cy.get('#tipoAmbito').select('usuario');

      cy.get('#docenteAmbito').should('be.visible');
      cy.contains('Editando:').should('be.visible');
    });
  });

  describe('Docente', () => {
    it('accede a "Mi reporte" sin selector global', () => {
      iniciarSesion('prueba-noadmin@test.com', '1234');

      cy.visit('/mis-reportes');

      cy.contains('h1', 'Mi reporte').should('be.visible');
      cy.contains('Mi plantilla').should('be.visible');
      // El docente no elige ámbitos globales.
      cy.get('#tipoAmbito').should('not.exist');
    });
  });
});
