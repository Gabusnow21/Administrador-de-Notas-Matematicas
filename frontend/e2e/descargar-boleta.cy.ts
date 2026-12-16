/// <reference types="cypress" />

const NIE = '10179258';
const APELLIDOS = 'Pérez García';
const TOKEN = 'token-de-prueba';

const BOLETA_DATA = {
  estudiante: { nombres: 'María José', apellidos: APELLIDOS, codigoProgreso: NIE },
  calificaciones: [],
  actividades: [],
  materias: [],
  trimestres: [],
};

describe('Descargar boleta pública (NIE + apellidos)', () => {
  beforeEach(() => {
    cy.visit('/descargar-boleta');
  });

  it('muestra el buscador por NIE y el campo de apellidos', () => {
    cy.contains('h2', 'Descargar Boleta').should('be.visible');
    cy.get('#nieInput').should('be.visible');
    cy.get('#apellidosInput').should('be.visible');
    cy.get('button[type="submit"]').should('exist');
  });

  it('permite escribir el NIE y los apellidos', () => {
    cy.get('#nieInput').type(NIE).should('have.value', NIE);
    cy.get('#apellidosInput').type(APELLIDOS).should('have.value', APELLIDOS);
  });

  it('flujo completo: verifica, pide datos con token y no muestra error', () => {
    cy.intercept('POST', '**/tickets/verify', (req) => {
      expect(req.body).to.deep.equal({ nie: NIE, apellidos: APELLIDOS });
      req.reply({ token: TOKEN, expiresInSeconds: 600 });
    }).as('verify');

    cy.intercept('GET', `**/tickets/data/${NIE}`, (req) => {
      expect(req.headers['x-ticket-token']).to.eq(TOKEN);
      req.reply(BOLETA_DATA);
    }).as('data');

    cy.intercept('GET', `**/tickets/reporte-config/${NIE}`, (req) => {
      expect(req.headers['x-ticket-token']).to.eq(TOKEN);
      req.reply({});
    }).as('config');

    cy.get('#nieInput').type(NIE);
    cy.get('#apellidosInput').type(APELLIDOS);
    cy.get('button[type="submit"]').click();

    cy.wait('@verify').its('response.statusCode').should('eq', 200);
    cy.wait('@data').its('response.statusCode').should('eq', 200);
    cy.wait('@config').its('response.statusCode').should('eq', 200);
    cy.contains('Datos no válidos').should('not.exist');
  });

  it('con datos incorrectos muestra error genérico (401)', () => {
    cy.intercept('POST', '**/tickets/verify', {
      statusCode: 401,
      body: { message: 'Datos no válidos' },
    }).as('verify401');

    cy.get('#nieInput').type(NIE);
    cy.get('#apellidosInput').type('Apellido Incorrecto');
    cy.get('button[type="submit"]').click();

    cy.wait('@verify401').its('response.statusCode').should('eq', 401);
    cy.contains('Datos no válidos').should('be.visible');
  });
});
