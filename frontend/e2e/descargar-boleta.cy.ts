/// <reference types="cypress" />

describe('Descargar boleta pública (smoke)', () => {
  beforeEach(() => {
    cy.visit('/descargar-boleta');
  });

  it('muestra el buscador por NIE', () => {
    cy.contains('h2', 'Descargar Boleta').should('be.visible');
    cy.get('#nieInput').should('be.visible');
    cy.get('button[type="submit"]').should('exist');
  });

  it('permite escribir el NIE del estudiante', () => {
    cy.get('#nieInput').type('10179258').should('have.value', '10179258');
  });
});
