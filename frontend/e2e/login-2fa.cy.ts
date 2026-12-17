/// <reference types="cypress" />

function jwtSuperAdmin(): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(JSON.stringify({
    sub: 'superadmin@test.local',
    role: 'SUPER_ADMIN',
    nombre: 'Super Admin',
    exp: 9999999999,
  }));
  return `${header}.${payload}.fake_signature`;
}

describe('Login: toggle de tema y segundo paso 2FA', () => {
  beforeEach(() => {
    // API simulada: todo lo demás responde vacío sin red.
    cy.intercept('**/api/**', { statusCode: 200, body: [] });
    cy.visit('/login');
  });

  it('el botón de tema alterna el atributo data-bs-theme del documento', () => {
    cy.get('button[aria-label*="modo"]').should('be.visible');
    cy.document().then((doc) => {
      const antes = doc.documentElement.dataset['bsTheme'];
      cy.get('button[aria-label*="modo"]').click();
      cy.document().should(($doc) => {
        expect($doc.documentElement.dataset['bsTheme']).to.not.eq(antes);
      });
    });
  });

  it('con 2FA_REQUIRED pide el código y el token de sesión llega tras verificar', () => {
    cy.intercept('POST', '**/auth/login', {
      statusCode: 200,
      body: { status: '2FA_REQUIRED', challengeToken: 'challenge-de-prueba' },
    }).as('login');

    cy.intercept('POST', '**/auth/verify-2fa', (req) => {
      expect(req.body).to.deep.equal({ challengeToken: 'challenge-de-prueba', code: '123456' });
      req.reply({ token: jwtSuperAdmin() });
    }).as('verify2fa');

    cy.get('#floatingInput').type('superadmin@test.local');
    cy.get('#floatingPassword').type('clave-segura-123');
    cy.contains('button', 'Iniciar Sesión').click();

    cy.wait('@login').its('response.statusCode').should('eq', 200);
    cy.get('#twoFactorCode').should('be.visible');

    cy.get('#twoFactorCode').type('123456');
    cy.contains('button', 'Verificar código').click();

    cy.wait('@verify2fa').its('response.statusCode').should('eq', 200);
    cy.window().its('localStorage.authToken').should('exist');
  });

  it('con código 2FA incorrecto muestra error genérico y no guarda sesión', () => {
    cy.intercept('POST', '**/auth/login', {
      statusCode: 200,
      body: { status: '2FA_REQUIRED', challengeToken: 'challenge-de-prueba' },
    });
    cy.intercept('POST', '**/auth/verify-2fa', {
      statusCode: 401,
      body: { message: 'Código inválido.' },
    }).as('verify401');

    cy.get('#floatingInput').type('superadmin@test.local');
    cy.get('#floatingPassword').type('clave-segura-123');
    cy.contains('button', 'Iniciar Sesión').click();
    cy.get('#twoFactorCode').type('000000');
    cy.contains('button', 'Verificar código').click();

    cy.wait('@verify401').its('response.statusCode').should('eq', 401);
    cy.contains('Código inválido o expirado').should('be.visible');
    cy.window().its('localStorage.authToken').should('not.exist');
  });
});
