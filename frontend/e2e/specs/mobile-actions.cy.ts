const API = '**/api';

function tokenAdmin(): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = btoa(
    JSON.stringify({
      sub: 'admin@test.local',
      role: 'ADMIN',
      nombre: 'Administrador Prueba',
      exp: 9999999999,
    }),
  );
  return `${header}.${payload}.fake_signature`;
}

function entrarComoAdmin(): void {
  cy.window().then((win) => {
    win.localStorage.setItem('authToken', tokenAdmin());
  });
}

function abrirKebab(contenedor: string): void {
  cy.get(contenedor).find('.action-menu-trigger').click();
  cy.get('app-bottom-sheet [role="dialog"]').should('be.visible');
}

describe('Acciones móviles agrupadas', () => {
  beforeEach(() => {
    cy.viewport(390, 844);
    entrarComoAdmin();
  });

  it('edita una materia desde la tarjeta y el bottom sheet', () => {
    cy.intercept('GET', `${API}/materias`, {
      body: [{ id: 1, nombre: 'Matemáticas', descripcion: 'Números y operaciones' }],
    }).as('materias');

    cy.visit('/configuracion/materias');
    cy.wait('@materias');
    cy.contains('.mobile-list-card', 'Matemáticas').should('be.visible');

    abrirKebab('.mobile-list-card');
    cy.contains('.action-menu-item', 'Editar materia').click();

    cy.get('app-bottom-sheet [role="dialog"]').should('be.visible');
    cy.get('app-bottom-sheet [role="dialog"]').find('#materiaNombre-movil').should('have.value', 'Matemáticas');
    cy.get('app-bottom-sheet [role="dialog"]').find('#materiaDescripcion-movil').should('have.value', 'Números y operaciones');

    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.lte(391);
    });
  });

  it('abre el formulario de trimestre sin perder la lista', () => {
    cy.intercept('GET', `${API}/trimestres`, {
      body: [
        {
          id: 1,
          nombre: 'Primer Trimestre',
          anioEscolar: 2026,
          fechaInicio: '2026-01-15',
          fechaFin: '2026-04-15',
          activo: true,
        },
      ],
    }).as('trimestres');

    cy.visit('/configuracion/trimestres');
    cy.wait('@trimestres');
    cy.contains('.mobile-list-card', 'Primer Trimestre').should('be.visible');

    cy.contains('button', 'Nuevo trimestre').click();
    cy.get('app-bottom-sheet [role="dialog"]').should('be.visible');
    cy.get('app-bottom-sheet [role="dialog"]').find('#trimestreNombre-movil').should('be.visible');
    cy.get('body').type('{esc}');
    cy.get('app-bottom-sheet [role="dialog"]').should('not.exist');
    cy.contains('.mobile-list-card', 'Primer Trimestre').should('be.visible');
  });

  it('gestiona actividades y sub-actividades desde tarjetas y sheets', () => {
    cy.intercept('GET', `${API}/materias`, {
      body: [{ id: 1, nombre: 'Matemáticas', descripcion: 'Números' }],
    });
    cy.intercept('GET', `${API}/trimestres`, {
      body: [
        {
          id: 1,
          nombre: 'Primer Trimestre',
          anioEscolar: 2026,
          fechaInicio: '2026-01-15',
          fechaFin: '2026-04-15',
          activo: true,
        },
      ],
    });
    cy.intercept('GET', `${API}/actividades?*`, {
      body: [
        {
          id: 10,
          nombre: 'Examen 1',
          descripcion: 'Evaluación parcial',
          ponderacion: 20,
          materiaId: 1,
          trimestreId: 1,
          subActividades: [
            {
              id: 11,
              parentId: 10,
              nombre: 'Ejercicios en clase',
              descripcion: 'Práctica guiada',
              ponderacion: 10,
              materiaId: 1,
              trimestreId: 1,
            },
          ],
        },
      ],
    }).as('actividades');

    cy.visit('/configuracion/actividades');
    cy.get('#filtroMateria').select('Matemáticas');
    cy.get('#filtroTrimestre').select('Primer Trimestre');
    cy.wait('@actividades');

    cy.contains('.mobile-list-card', 'Examen 1').should('be.visible');
    cy.contains('.mobile-list-card', '1 sub-actividades').should('be.visible');

    abrirKebab('.mobile-list-card');
    cy.contains('.action-menu-item', 'Sub-actividades (1)').click();
    cy.get('app-bottom-sheet [role="dialog"]').should('be.visible');
    cy.contains('.subactivity-mobile-list', 'Ejercicios en clase').should('be.visible');

    cy.get('.subactivity-mobile-list .action-menu-trigger').click();
    cy.contains('.action-menu-item', 'Editar sub-actividad').should('be.visible');
    cy.contains('.action-menu-item', 'Eliminar sub-actividad').should('be.visible');

    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.lte(391);
    });
  });

  it('reordena contactos y abre acciones de conducta en móvil', () => {
    cy.intercept('GET', `${API}/grados`, { body: [] });
    cy.intercept('GET', `${API}/usuarios/me`, {
      body: { id: 1, nombre: 'Admin', apellido: 'Prueba', username: 'admin@test.local', role: 'ADMIN' },
    });
    cy.intercept('GET', `${API}/usuarios/teachers`, { body: [] });
    cy.intercept('GET', `${API}/configuracion/reporte-boleta*`, { body: {} }).as('config');

    cy.visit('/configuracion/reportes');
    cy.wait('@config');

    cy.get('.contacto-mobile-card').should('have.length', 3);
    cy.get('.contacto-mobile-card').first().find('.action-menu-trigger').click();
    cy.contains('.action-menu-item', 'Subir línea').should('be.disabled');
    cy.contains('.action-menu-item', 'Bajar línea').click();

    cy.get('.contacto-mobile-card')
      .first()
      .find('input')
      .should('have.value', 'Final barrio la Cruz, La Palma Chalatenango.');
    cy.get('.mobile-save-bar').should('be.visible');
    cy.get('.mobile-save-bar').contains('button', 'Guardar').should('not.be.disabled');

    cy.contains('[role="tab"]', 'Conducta').click();
    cy.get('.item-mobile-card').first().should('be.visible');
    cy.get('.item-mobile-card').first().find('.action-menu-trigger').click();
    cy.get('app-bottom-sheet [role="dialog"]').should('be.visible');
    cy.contains('.action-menu-item', 'Subir ítem').should('be.disabled');
    cy.contains('.action-menu-item', 'Bajar ítem').should('be.enabled');
    cy.contains('.action-menu-item', 'Eliminar ítem').should('be.visible');

    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.lte(391);
    });
  });
});
