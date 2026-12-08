const FAKE_TOKEN =
  'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0QGV4YW1wbGUuY29tIiwicm9sZSI6IlVTRVIiLCJub21icmUiOiJVc3VhcmlvIFRlc3QiLCJleHAiOjk5OTk5OTk5OTl9.fake_signature';

function loginConToken(): void {
  cy.window().then((win) => {
    win.localStorage.setItem('authToken', FAKE_TOKEN);
  });
}

/**
 * Sin scroll horizontal de página: el ancho del documento nunca debe superar
 * el viewport (+1px de tolerancia por redondeo). Las tablas scrollean dentro
 * de su .table-responsive, no empujan el body.
 */
function assertNoHorizontalOverflow(width: number): void {
  cy.document().then((doc) => {
    const scrollWidth = doc.documentElement.scrollWidth;
    expect(scrollWidth, `scrollWidth@${width}px`).to.be.lte(width + 1);
  });
}

describe('Responsive: sin overflow horizontal', () => {
  const widths = [360, 390, 768, 1024];

  widths.forEach((width) => {
    it(`/dashboard@${width}px`, () => {
      cy.viewport(width, 900);
      loginConToken();
      cy.visit('/dashboard');
      cy.get('.main-content-wrapper').should('exist');
      assertNoHorizontalOverflow(width);
    });
  });

  it('/login@360px', () => {
    cy.viewport(360, 800);
    cy.visit('/login');
    cy.get('.login-container').should('be.visible');
    assertNoHorizontalOverflow(360);
  });

  it('/info-recompensas@360px', () => {
    cy.viewport(360, 800);
    cy.visit('/info-recompensas');
    cy.get('.hero-section').should('be.visible');
    assertNoHorizontalOverflow(360);
  });

  it('/info-recompensas@768px', () => {
    cy.viewport(768, 1024);
    cy.visit('/info-recompensas');
    assertNoHorizontalOverflow(768);
  });
});
