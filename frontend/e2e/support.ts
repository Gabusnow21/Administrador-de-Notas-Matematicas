// Nota: no se importa '@cypress/angular/support' porque el paquete no está
// instalado; los specs visitan la app real y no usan mount() de componentes.

declare global {
  namespace Cypress {
    interface Chainable {
      login(username: string, password: string): Chainable<void>;
      loginViaApi(username: string, password: string): Chainable<void>;
      logout(): Chainable<void>;
    }
  }
}

Cypress.Commands.add('login', (username: string, password: string) => {
  cy.visit('/login');
  cy.get('input[type="email"]').clear().type(username);
  cy.get('input[type="password"]').clear().type(password);
  cy.get('button[type="submit"]').click();
  cy.url().should('include', '/dashboard');
});

Cypress.Commands.add('loginViaApi', (username: string, password: string) => {
  cy.request({
    method: 'POST',
    url: `${Cypress.env('apiUrl')}/auth/login`,
    body: { username, password }
  }).then((response) => {
    window.localStorage.setItem('authToken', response.body.token);
  });
});

Cypress.Commands.add('logout', () => {
  window.localStorage.clear();
  cy.visit('/login');
});

// En modo headless (Electron sin display) las animaciones CSS no avanzan y los
// elementos animados quedan en su estado inicial (opacity: 0), lo que hace
// fallar las aserciones de visibilidad. Se neutralizan animaciones y
// transiciones en cada visita para que las pruebas sean deterministas.
Cypress.Commands.overwrite('visit', (originalFn, url, options = {}) => {
  const onBeforeLoad = options.onBeforeLoad;
  options.onBeforeLoad = (win) => {
    if (onBeforeLoad) {
      onBeforeLoad(win);
    }
    const style = win.document.createElement('style');
    style.textContent =
      '* { animation-duration: 0s !important; animation-delay: 0s !important; ' +
      'transition-duration: 0s !important; transition-delay: 0s !important; }';
    win.document.head.appendChild(style);
  };
  return originalFn(url, options);
});
