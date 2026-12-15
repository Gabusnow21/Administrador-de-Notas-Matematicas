const API = '**/api';

function token(role: 'SUPER_ADMIN' | 'ADMIN' | 'USER', nombre = 'Usuario Prueba'): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      sub: `${role.toLowerCase()}@test.local`,
      role,
      nombre,
      exp: 9999999999,
    }),
  );
  return `${header}.${payload}.fake_signature`;
}

function entrarComo(role: 'SUPER_ADMIN' | 'ADMIN' | 'USER'): void {
  cy.window().then((win) => {
    win.localStorage.setItem('authToken', token(role));
  });
}

const ESCUELAS = [
  { id: 1, nombre: 'Colegio A', codigo: 'A', activo: true },
  { id: 2, nombre: 'Colegio B', codigo: 'B', activo: true },
];

const USUARIOS = [
  {
    id: 1,
    nombre: 'Admin',
    apellido: 'A',
    username: 'admina@test.local',
    role: 'ADMIN',
    escuelaId: 1,
    activo: true,
  },
  {
    id: 2,
    nombre: 'Admin',
    apellido: 'B',
    username: 'adminb@test.local',
    role: 'ADMIN',
    escuelaId: 2,
    activo: true,
  },
];

function interceptarCatalogos(): void {
  cy.intercept('GET', `${API}/escuelas`, { body: ESCUELAS });
  cy.intercept('GET', `${API}/escuelas/mia`, { body: ESCUELAS[0] });
  cy.intercept('GET', `${API}/usuarios`, { body: USUARIOS });
  cy.intercept('GET', `${API}/usuarios/inactivos`, { body: [] });
  cy.intercept('GET', `${API}/usuarios/teachers`, { body: [] });
  cy.intercept('GET', `${API}/usuarios/me`, { body: USUARIOS[0] });
  cy.intercept('GET', `${API}/grados`, { body: [] });
  cy.intercept('GET', `${API}/configuracion/reporte-boleta*`, { body: {} });
}

describe('Multi-escuela', () => {
  beforeEach(() => {
    interceptarCatalogos();
  });

  it('el SUPER_ADMIN ve Escuelas y el selector de escuela activa', () => {
    entrarComo('SUPER_ADMIN');
    cy.visit('/dashboard');

    cy.get('a[href="/configuracion/escuelas"]').should('exist');
    cy.get('#escuelaActiva').should('be.visible');
    cy.get('#escuelaActiva option').should('have.length', 3); // Todas + A + B
  });

  it('el SUPER_ADMIN crea un usuario con rol y escuela elegidos', () => {
    let cuerpo: Record<string, unknown> | null = null;
    cy.intercept('POST', `${API}/usuarios`, (req) => {
      cuerpo = req.body;
      req.reply({ ...(req.body as object), id: 9, activo: true });
    }).as('crearUsuario');

    entrarComo('SUPER_ADMIN');
    cy.visit('/configuracion/usuarios');

    cy.contains('button', 'Nuevo Usuario').click();
    cy.get('input[name="nombre"]').type('Docente');
    cy.get('input[name="apellido"]').type('Nuevo');
    cy.get('input[name="email"]').type('docente.nuevo@test.local');
    cy.get('input[name="pass"]').type('1234');
    cy.get('select[name="role"]').select('ADMIN');
    cy.get('select[name="escuelaId"]').select('Colegio B');
    cy.contains('button', 'Guardar').click();

    cy.wait('@crearUsuario').then(() => {
      expect(cuerpo).to.not.be.null;
      expect(cuerpo!['role']).to.eq('ADMIN');
      expect(cuerpo!['escuelaId']).to.eq(2);
    });
  });

  it('el listado muestra la escuela de cada usuario al SUPER_ADMIN', () => {
    entrarComo('SUPER_ADMIN');
    cy.visit('/configuracion/usuarios');

    cy.contains('.user-role', 'Colegio A').should('be.visible');
    cy.contains('.user-role', 'Colegio B').should('be.visible');
  });

  it('el SUPER_ADMIN filtra usuarios por escuela', () => {
    entrarComo('SUPER_ADMIN');
    cy.visit('/configuracion/usuarios');

    cy.get('#filtroEscuelaUsuarios').select('Colegio B');

    cy.contains('.user-row', 'adminb@test.local').should('be.visible');
    cy.contains('.user-row', 'admina@test.local').should('not.exist');
  });

  it('el ADMIN trabaja por defecto en la plantilla de su escuela', () => {
    entrarComo('ADMIN');
    cy.visit('/configuracion/reportes');

    cy.get('#tipoAmbito').should('have.value', 'escuela');
    cy.get('#tipoAmbito option').should('contain', 'Mi escuela');
    cy.get('#tipoAmbito option[value="global"]').should('not.exist');
    cy.contains('Editando:').should('contain', 'Colegio A');
  });
});
