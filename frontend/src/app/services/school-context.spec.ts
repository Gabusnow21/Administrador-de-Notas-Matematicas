import { TestBed } from '@angular/core/testing';

import { SCHOOL_CONTEXT_STORAGE, SchoolContextService } from './school-context';

describe('SchoolContextService', () => {
  let service: SchoolContextService;

  beforeEach(() => {
    localStorage.removeItem(SCHOOL_CONTEXT_STORAGE);
    TestBed.configureTestingModule({});
    service = TestBed.inject(SchoolContextService);
  });

  afterEach(() => {
    localStorage.removeItem(SCHOOL_CONTEXT_STORAGE);
  });

  it('empieza sin escuela seleccionada', () => {
    expect(service.escuelaId()).toBeNull();
    expect(service.activa()).toBe(false);
  });

  it('guarda y persiste la escuela seleccionada', () => {
    service.set(3);

    expect(service.escuelaId()).toBe(3);
    expect(service.activa()).toBe(true);
    expect(localStorage.getItem(SCHOOL_CONTEXT_STORAGE)).toBe('3');
  });

  it('clear elimina la selección', () => {
    service.set(3);
    service.clear();

    expect(service.escuelaId()).toBeNull();
    expect(localStorage.getItem(SCHOOL_CONTEXT_STORAGE)).toBeNull();
  });
});
