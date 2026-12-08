const FAKE_TOKEN =
  'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0QGV4YW1wbGUuY29tIiwicm9sZSI6IlVTRVIiLCJub21icmUiOiJVc3VhcmlvIFRlc3QiLCJleHAiOjk5OTk5OTk5OTl9.fake_signature';

function loginConToken(): void {
  cy.window().then((win) => {
    win.localStorage.setItem('authToken', FAKE_TOKEN);
  });
}

function openThemePanel(): void {
  cy.get('.theme-open-btn').click();
  cy.get('.theme-panel').should('be.visible');
}

describe('Tema y Apariencia', () => {
  beforeEach(() => {
    loginConToken();
    cy.visit('/dashboard');
    cy.url().should('include', '/dashboard');
  });

  it('aplica el modo oscuro y persiste tras recargar', () => {
    openThemePanel();
    cy.contains('.theme-mode-btn', 'Oscuro').click();

    cy.get('html')
      .should('have.attr', 'data-theme', 'dark')
      .and('have.attr', 'data-bs-theme', 'dark')
      .and('have.attr', 'style')
      .and('contain', '--navbar-bg:');

    cy.window().then((win) => {
      const saved = JSON.parse(win.localStorage.getItem('edumath:theme') ?? '{}');
      expect(saved.mode).to.eq('dark');
    });

    cy.reload();
    cy.get('html').should('have.attr', 'data-theme', 'dark');
  });

  it('aplica una paleta escolar a navbar y sidebar', () => {
    openThemePanel();
    cy.contains('.theme-mode-btn', 'Oscuro').click();
    cy.get('[aria-label="Paleta Pizarra"]').click();

    cy.document().then((doc) => {
      // Variante oscura de Pizarra: navbar #22483d, sidebar #1b3830.
      expect(doc.documentElement.style.getPropertyValue('--navbar-bg')).to.eq('#22483d');
      expect(doc.documentElement.style.getPropertyValue('--sidebar-bg')).to.eq('#1b3830');
    });

    cy.window().then((win) => {
      const saved = JSON.parse(win.localStorage.getItem('edumath:theme') ?? '{}');
      expect(saved.palette).to.eq('pizarra');
    });
  });

  it('permite personalizar navbar y sidebar por separado', () => {
    openThemePanel();
    cy.get('#themeSeparateSwitch').check();
    cy.get('#themeNavbarColor').should('be.visible');

    cy.get('#themeNavbarColor').invoke('val', '#ffcc00').trigger('input');

    cy.document().then((doc) => {
      expect(doc.documentElement.style.getPropertyValue('--navbar-bg')).to.eq('#ffcc00');
      // Fondo claro => texto oscuro automático en la navbar.
      expect(doc.documentElement.style.getPropertyValue('--navbar-fg')).to.eq('#111827');
    });

    cy.window().then((win) => {
      const saved = JSON.parse(win.localStorage.getItem('edumath:theme') ?? '{}');
      expect(saved.separateChrome).to.eq(true);
      expect(saved.navbarColor).to.eq('#ffcc00');
    });
  });

  it('cierra el panel con Escape', () => {
    openThemePanel();
    cy.get('body').type('{esc}');
    cy.get('.theme-panel').should('not.exist');
  });

  it('en móvil: Más abre el sidebar bloqueando scroll y un enlace lo cierra', () => {
    cy.viewport(390, 844);
    cy.visit('/dashboard');

    cy.get('.bottom-nav-more').click();
    cy.get('.sidebar').should('have.class', 'expanded');
    cy.document().then((doc) => {
      expect(doc.body.style.overflow).to.eq('hidden');
    });

    cy.get('.sidebar a[href="/dashboard"]').first().click();
    cy.get('.sidebar').should('not.have.class', 'expanded');
    cy.document().then((doc) => {
      expect(doc.body.style.overflow).to.eq('');
    });
  });
});
