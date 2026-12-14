import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import {
  AMBITO_GLOBAL,
  CONFIGURACION_REPORTE_POR_DEFECTO,
  LOGO_MAX_BYTES,
  LOGO_MAX_PX,
  BloqueConducta,
  ReporteConfig,
  ReporteConfigService,
  clonarConfig,
  validarConfig,
} from '../../services/reporte-config.service';
import { Reporte } from '../../services/reporte';
import { Grado, GradoService } from '../../services/grado';
import { Usuario, UsuarioService } from '../../services/usuario';
import { logoDerecha, logoIzquierda } from '../../services/reporte-assets';
import { ToastService } from '../../services/toast.service';
import { BoletaData } from '../../services/ticket.service';
import { Escuela, EscuelaService } from '../../services/escuela';
import { AuthService } from '../../services/auth';
import { ActionMenuComponent, ActionMenuItem } from '../shared/action-menu/action-menu';

type Pestana = 'encabezado' | 'estudiante' | 'materias' | 'conducta' | 'avanzado' | 'vista-previa';
type LadoLogo = 'logoIzquierda' | 'logoDerecha';
type TipoAmbito = 'global' | 'escuela' | 'grado' | 'usuario';

interface EntradaPestana {
  id: Pestana;
  etiqueta: string;
  icono: string;
}

@Component({
  selector: 'app-gestion-reportes',
  standalone: true,
  imports: [CommonModule, FormsModule, ActionMenuComponent],
  templateUrl: './gestion-reportes.html',
  styleUrl: './gestion-reportes.css',
})
export class GestionReportes implements OnInit, OnDestroy {
  private configService = inject(ReporteConfigService);
  private reporteService = inject(Reporte);
  private gradosService = inject(GradoService);
  private usuariosService = inject(UsuarioService);
  private escuelaService = inject(EscuelaService);
  private authService = inject(AuthService);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);
  private sanitizer = inject(DomSanitizer);

  readonly LOGO_MAX_PX = LOGO_MAX_PX;
  readonly LOGO_MAX_BYTES = LOGO_MAX_BYTES;
  readonly lados: LadoLogo[] = ['logoIzquierda', 'logoDerecha'];
  readonly logoDefectoIzquierdo = logoIzquierda;
  readonly logoDefectoDerecho = logoDerecha;
  readonly pestanas: EntradaPestana[] = [
    { id: 'encabezado', etiqueta: 'Encabezado', icono: 'bi-building' },
    { id: 'estudiante', etiqueta: 'Estudiante', icono: 'bi-person-badge' },
    { id: 'materias', etiqueta: 'Materias', icono: 'bi-table' },
    { id: 'conducta', etiqueta: 'Conducta', icono: 'bi-clipboard-check' },
    { id: 'avanzado', etiqueta: 'Pie y avanzado', icono: 'bi-sliders' },
    { id: 'vista-previa', etiqueta: 'Vista previa', icono: 'bi-eye' },
  ];

  pestana: Pestana = 'encabezado';
  borrador: ReporteConfig = clonarConfig(CONFIGURACION_REPORTE_POR_DEFECTO);

  /** Modo docente: solo gestiona su plantilla y las de sus grados. */
  modoDocente = false;
  tipoAmbito: TipoAmbito = 'global';
  ambito: string = AMBITO_GLOBAL;
  grados: Grado[] = [];
  docentes: Usuario[] = [];
  gradoId: number | null = null;
  docenteId: number | null = null;
  usuarioActual: Usuario | null = null;

  esSuperAdmin = false;
  escuelas: Escuela[] = [];
  escuelaActual: Escuela | null = null;
  escuelaId: number | null = null;

  cargando = true;
  guardando = false;
  sucio = false;
  procesandoLogo = false;
  errores: string[] = [];

  previewUrl: string | null = null;
  previewSafe: SafeResourceUrl | null = null;
  actualizandoPreview = false;

  ngOnInit(): void {
    this.modoDocente = this.route.snapshot.data['modo'] === 'docente';
    this.inicializar();
  }

  ngOnDestroy(): void {
    this.liberarPreview();
  }

  // ------------------------------------------------------------------
  // Ámbitos (global / grado / docente)
  // ------------------------------------------------------------------

  private async inicializar(): Promise<void> {
    this.cargando = true;
    this.esSuperAdmin = this.authService.isSuperAdmin();
    try {
      const grados = await firstValueFrom(this.gradosService.getGrados());

      if (this.modoDocente) {
        const yo = await firstValueFrom(this.usuariosService.getMe());
        this.usuarioActual = yo;
        this.grados = grados.filter(g => g.profesor?.id === yo.id);
        this.docentes = [];
        this.tipoAmbito = 'usuario';
        this.docenteId = yo.id ?? null;
        this.ambito = yo.id ? `usuario:${yo.id}` : AMBITO_GLOBAL;
      } else {
        this.grados = grados;
        this.docentes = await firstValueFrom(this.usuariosService.getTeachers());

        if (this.esSuperAdmin) {
          this.escuelas = await firstValueFrom(this.escuelaService.listar());
          this.tipoAmbito = 'global';
          this.ambito = AMBITO_GLOBAL;
        } else {
          // El ADMIN trabaja por defecto en la plantilla de su escuela.
          try {
            const mia = await firstValueFrom(this.escuelaService.mia());
            this.escuelaActual = mia;
            this.escuelaId = mia.id ?? null;
            if (this.escuelaId) {
              this.tipoAmbito = 'escuela';
              this.ambito = `escuela:${this.escuelaId}`;
            }
          } catch {
            this.tipoAmbito = 'global';
            this.ambito = AMBITO_GLOBAL;
          }
        }
      }
    } catch {
      this.toast.error('No se pudieron cargar los ámbitos disponibles.');
    }

    await this.cargar();
  }

  /** Nombre legible del grado por id. */
  nombreGrado(id: number | null): string {
    const grado = this.grados.find(g => g.id === id);
    return grado ? `${grado.nivel} ${grado.seccion}` : '';
  }

  get etiquetaAmbito(): string {
    if (this.tipoAmbito === 'escuela') {
      const escuela = this.escuelas.find(e => e.id === this.escuelaId) ?? this.escuelaActual;
      return escuela ? escuela.nombre : 'Escuela';
    }
    if (this.tipoAmbito === 'grado') {
      return this.nombreGrado(this.gradoId) || 'Grado';
    }
    if (this.tipoAmbito === 'usuario') {
      const docente = this.docentes.find(d => d.id === this.docenteId) ?? this.usuarioActual;
      return docente ? `${docente.nombre} ${docente.apellido}` : 'Docente';
    }
    return 'Global (toda la institución)';
  }

  /** La plantilla de un ámbito específico hereda lo no definido de la global. */
  get heredaGlobal(): boolean {
    return this.ambito !== AMBITO_GLOBAL;
  }

  async seleccionarTipoAmbito(tipo: TipoAmbito): Promise<void> {
    if (tipo === this.tipoAmbito) return;

    const previo = { tipo: this.tipoAmbito, ambito: this.ambito };
    this.tipoAmbito = tipo;

    if (tipo === 'global') {
      this.ambito = AMBITO_GLOBAL;
    } else if (tipo === 'escuela') {
      this.escuelaId = this.escuelaId
        ?? (this.esSuperAdmin ? this.escuelas[0]?.id ?? null : this.escuelaActual?.id ?? null);
      this.ambito = this.escuelaId ? `escuela:${this.escuelaId}` : AMBITO_GLOBAL;
    } else if (tipo === 'grado') {
      this.gradoId = this.gradoId ?? this.grados[0]?.id ?? null;
      this.ambito = this.gradoId ? `grado:${this.gradoId}` : AMBITO_GLOBAL;
    } else {
      this.docenteId = this.docenteId ?? this.usuarioActual?.id ?? this.docentes[0]?.id ?? null;
      this.ambito = this.docenteId ? `usuario:${this.docenteId}` : AMBITO_GLOBAL;
    }

    if (!this.confirmarCambioAmbito()) {
      this.tipoAmbito = previo.tipo;
      this.ambito = previo.ambito;
      return;
    }

    await this.cargar();
  }

  async seleccionarEscuela(id: number | string): Promise<void> {
    const escuelaId = Number(id);
    if (!escuelaId || this.ambito === `escuela:${escuelaId}`) return;

    const previo = this.ambito;
    this.ambito = `escuela:${escuelaId}`;
    if (!this.confirmarCambioAmbito()) {
      this.ambito = previo;
      return;
    }
    this.escuelaId = escuelaId;
    this.tipoAmbito = 'escuela';
    await this.cargar();
  }

  async seleccionarGrado(id: number | string): Promise<void> {
    // En modo docente, la opción vacía vuelve a su plantilla personal.
    if (this.modoDocente && (id === '' || id === null || id === undefined)) {
      const previo = this.ambito;
      this.ambito = this.usuarioActual?.id ? `usuario:${this.usuarioActual.id}` : AMBITO_GLOBAL;
      if (!this.confirmarCambioAmbito()) {
        this.ambito = previo;
        return;
      }
      this.tipoAmbito = 'usuario';
      await this.cargar();
      return;
    }

    const gradoId = Number(id);
    if (!gradoId || this.ambito === `grado:${gradoId}`) return;

    const previo = this.ambito;
    this.ambito = `grado:${gradoId}`;
    if (!this.confirmarCambioAmbito()) {
      this.ambito = previo;
      return;
    }
    this.gradoId = gradoId;
    this.tipoAmbito = 'grado';
    await this.cargar();
  }

  async seleccionarDocente(id: number | string): Promise<void> {
    const docenteId = Number(id);
    if (!docenteId || this.ambito === `usuario:${docenteId}`) return;

    const previo = this.ambito;
    this.ambito = `usuario:${docenteId}`;
    if (!this.confirmarCambioAmbito()) {
      this.ambito = previo;
      return;
    }
    this.docenteId = docenteId;
    this.tipoAmbito = 'usuario';
    await this.cargar();
  }

  private confirmarCambioAmbito(): boolean {
    if (!this.sucio) return true;
    return confirm('Tienes cambios sin guardar en esta plantilla. ¿Descartarlos y cambiar de ámbito?');
  }

  // ------------------------------------------------------------------
  // Carga y guardado
  // ------------------------------------------------------------------

  async cargar(): Promise<void> {
    this.cargando = true;
    const config = await this.configService.ensureLoaded(this.ambito);
    this.borrador = clonarConfig(config);
    this.sucio = false;
    this.errores = [];
    this.cargando = false;

    if (this.pestana === 'vista-previa') {
      this.actualizarPreview();
    }
  }

  guardar(): void {
    const errores = validarConfig(this.borrador);
    this.errores = errores;
    if (errores.length > 0) {
      this.toast.error('Corrige los errores de la configuración antes de guardar.');
      return;
    }

    this.guardando = true;
    this.configService.guardar(this.borrador, this.ambito).subscribe({
      next: () => {
        this.guardando = false;
        this.sucio = false;
        this.toast.success(`Configuración guardada (${this.etiquetaAmbito}).`);
      },
      error: (err: unknown) => {
        this.guardando = false;
        const mensaje = err instanceof Error ? err.message : 'No se pudo guardar la configuración.';
        this.toast.error(mensaje);
      },
    });
  }

  restaurarPorDefecto(): void {
    if (!confirm('¿Restaurar la configuración original del reporte? Los cambios no guardados se perderán.')) {
      return;
    }
    this.borrador = clonarConfig(CONFIGURACION_REPORTE_POR_DEFECTO);
    this.sucio = true;
    this.errores = [];
    this.toast.info('Se restauraron los valores por defecto. Guarda para aplicarlos.');
    if (this.pestana === 'vista-previa') {
      this.actualizarPreview();
    }
  }

  recargarDelServidor(): void {
    if (this.sucio && !confirm('Tienes cambios sin guardar. ¿Descartarlos y recargar del servidor?')) {
      return;
    }
    this.configService.recargar(this.ambito).then(config => {
      this.borrador = clonarConfig(config);
      this.sucio = false;
      this.errores = [];
      this.toast.info('Configuración recargada desde el servidor.');
      if (this.pestana === 'vista-previa') {
        this.actualizarPreview();
      }
    });
  }

  marcarSucio(): void {
    this.sucio = true;
  }

  seleccionarPestana(id: Pestana): void {
    this.pestana = id;
    if (id === 'vista-previa') {
      this.actualizarPreview();
    }
  }

  // ------------------------------------------------------------------
  // Logos personalizados (límite de píxeles y peso)
  // ------------------------------------------------------------------

  subirLogo(event: Event, lado: LadoLogo): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    input.value = '';

    if (!archivo) return;

    const tiposPermitidos = ['image/png', 'image/jpeg', 'image/webp'];
    if (!tiposPermitidos.includes(archivo.type)) {
      this.toast.error('Formato no soportado. Usa PNG, JPG o WEBP.');
      return;
    }

    if (archivo.size > LOGO_MAX_BYTES) {
      this.toast.error(`La imagen supera el máximo de ${Math.round(LOGO_MAX_BYTES / 1024 / 1024)} MB.`);
      return;
    }

    this.procesandoLogo = true;
    const lector = new FileReader();
    lector.onload = () => this.procesarImagen(String(lector.result), lado);
    lector.onerror = () => {
      this.procesandoLogo = false;
      this.toast.error('No se pudo leer la imagen.');
    };
    lector.readAsDataURL(archivo);
  }

  private procesarImagen(dataUrl: string, lado: LadoLogo): void {
    const imagen = new Image();
    imagen.onload = () => {
      try {
        let { width, height } = imagen;
        if (width > LOGO_MAX_PX || height > LOGO_MAX_PX) {
          const escala = Math.min(LOGO_MAX_PX / width, LOGO_MAX_PX / height);
          width = Math.max(1, Math.round(width * escala));
          height = Math.max(1, Math.round(height * escala));
        }

        const lienzo = document.createElement('canvas');
        lienzo.width = width;
        lienzo.height = height;
        const contexto = lienzo.getContext('2d');
        if (!contexto) {
          this.toast.error('No se pudo procesar la imagen en este navegador.');
          return;
        }

        contexto.drawImage(imagen, 0, 0, width, height);
        const salida = lienzo.toDataURL('image/png');

        this.borrador.encabezado[lado] = salida;
        this.marcarSucio();
        this.toast.success(`Logo actualizado (${width}×${height} px).`);
      } finally {
        this.procesandoLogo = false;
      }
    };
    imagen.onerror = () => {
      this.procesandoLogo = false;
      this.toast.error('La imagen no es válida.');
    };
    imagen.src = dataUrl;
  }

  limpiarLogo(lado: LadoLogo): void {
    this.borrador.encabezado[lado] = null;
    this.marcarSucio();
    this.toast.info('Se restauró el logo por defecto.');
  }

  esLogoPersonalizado(lado: LadoLogo): boolean {
    return !!this.borrador.encabezado[lado];
  }

  // ------------------------------------------------------------------
  // Encabezado: líneas de contacto
  // ------------------------------------------------------------------

  agregarLineaContacto(): void {
    this.borrador.encabezado.lineasContacto.push({ texto: '', negrita: false });
    this.marcarSucio();
  }

  eliminarLineaContacto(indice: number): void {
    this.borrador.encabezado.lineasContacto.splice(indice, 1);
    this.marcarSucio();
  }

  moverLineaContacto(indice: number, delta: number): void {
    const lista = this.borrador.encabezado.lineasContacto;
    const destino = indice + delta;
    if (destino < 0 || destino >= lista.length) return;
    const [linea] = lista.splice(indice, 1);
    lista.splice(destino, 0, linea);
    this.marcarSucio();
  }

  // ------------------------------------------------------------------
  // Conducta: bloques e ítems
  // ------------------------------------------------------------------

  agregarBloque(): void {
    this.borrador.conducta.bloques.push({
      id: `bloque-${Date.now()}`,
      titulo: 'NUEVO BLOQUE',
      items: [],
    });
    this.marcarSucio();
  }

  eliminarBloque(indice: number): void {
    const bloque = this.borrador.conducta.bloques[indice];
    if (!confirm(`¿Eliminar el bloque "${bloque.titulo}" y sus ${bloque.items.length} ítems?`)) return;
    this.borrador.conducta.bloques.splice(indice, 1);
    this.marcarSucio();
  }

  agregarItem(bloque: BloqueConducta): void {
    bloque.items.push({ numero: this.proximoNumeroItem(), texto: 'Nuevo aspecto a evaluar.' });
    this.marcarSucio();
  }

  eliminarItem(bloque: BloqueConducta, indice: number): void {
    bloque.items.splice(indice, 1);
    this.marcarSucio();
  }

  moverItem(bloque: BloqueConducta, indice: number, delta: number): void {
    const destino = indice + delta;
    if (destino < 0 || destino >= bloque.items.length) return;
    const [item] = bloque.items.splice(indice, 1);
    bloque.items.splice(destino, 0, item);
    this.marcarSucio();
  }

  accionesLineaContacto(indice: number): ActionMenuItem[] {
    const total = this.borrador.encabezado.lineasContacto.length;
    return [
      { id: 'subir', label: 'Subir línea', icon: 'bi-arrow-up', disabled: indice === 0 },
      { id: 'bajar', label: 'Bajar línea', icon: 'bi-arrow-down', disabled: indice === total - 1 },
      { id: 'eliminar', label: 'Eliminar línea', icon: 'bi-trash', tone: 'danger' },
    ];
  }

  ejecutarAccionLineaContacto(accion: string, indice: number): void {
    if (accion === 'subir') this.moverLineaContacto(indice, -1);
    if (accion === 'bajar') this.moverLineaContacto(indice, 1);
    if (accion === 'eliminar') this.eliminarLineaContacto(indice);
  }

  accionesBloque(): ActionMenuItem[] {
    return [
      { id: 'agregar-item', label: 'Agregar ítem', icon: 'bi-plus-lg' },
      { id: 'eliminar', label: 'Eliminar bloque', icon: 'bi-trash', tone: 'danger' },
    ];
  }

  ejecutarAccionBloque(accion: string, indice: number): void {
    const bloque = this.borrador.conducta.bloques[indice];
    if (!bloque) return;
    if (accion === 'agregar-item') this.agregarItem(bloque);
    if (accion === 'eliminar') this.eliminarBloque(indice);
  }

  accionesItem(bloque: BloqueConducta, indice: number): ActionMenuItem[] {
    return [
      { id: 'subir', label: 'Subir ítem', icon: 'bi-arrow-up', disabled: indice === 0 },
      {
        id: 'bajar',
        label: 'Bajar ítem',
        icon: 'bi-arrow-down',
        disabled: indice === bloque.items.length - 1,
      },
      { id: 'eliminar', label: 'Eliminar ítem', icon: 'bi-trash', tone: 'danger' },
    ];
  }

  ejecutarAccionItem(accion: string, bloque: BloqueConducta, indice: number): void {
    if (accion === 'subir') this.moverItem(bloque, indice, -1);
    if (accion === 'bajar') this.moverItem(bloque, indice, 1);
    if (accion === 'eliminar') this.eliminarItem(bloque, indice);
  }

  accionesSecundariasReporte(): ActionMenuItem[] {
    return [
      {
        id: 'restaurar',
        label: 'Restaurar valores por defecto',
        icon: 'bi-arrow-counterclockwise',
        disabled: this.guardando,
      },
      {
        id: 'recargar',
        label: 'Recargar del servidor',
        icon: 'bi-cloud-arrow-down',
        disabled: this.guardando,
      },
    ];
  }

  ejecutarAccionSecundaria(accion: string): void {
    if (accion === 'restaurar') this.restaurarPorDefecto();
    if (accion === 'recargar') this.recargarDelServidor();
  }

  /** Siguiente número libre para un ítem de conducta. */
  proximoNumeroItem(): number {
    const usados = this.borrador.conducta.bloques.flatMap(b => b.items.map(i => i.numero));
    return usados.length === 0 ? 1 : Math.max(...usados) + 1;
  }

  get numerosDuplicados(): number[] {
    const usados = this.borrador.conducta.bloques.flatMap(b => b.items.map(i => i.numero));
    const repetidos = usados.filter((n, i) => usados.indexOf(n) !== i);
    return Array.from(new Set(repetidos));
  }

  // ------------------------------------------------------------------
  // Vista previa
  // ------------------------------------------------------------------

  get orientacionPrevia(): 'portrait' | 'landscape' {
    return this.borrador.estilos.orientacion;
  }

  get aspectoPrevia(): string {
    // Medidas en mm: carta (letter) 215.9×279.4, A4 210×297.
    const carta = this.borrador.estilos.tamanoPagina !== 'a4';
    const ancho = carta ? 215.9 : 210;
    const alto = carta ? 279.4 : 297;
    return this.orientacionPrevia === 'landscape' ? `${alto} / ${ancho}` : `${ancho} / ${alto}`;
  }

  actualizarPreview(): void {
    this.actualizandoPreview = true;
    try {
      const blob = this.reporteService.generarPdfDesdeDatos(this.datosDeMuestra(), clonarConfig(this.borrador));
      this.liberarPreview();
      this.previewUrl = URL.createObjectURL(blob);
      this.previewSafe = this.sanitizer.bypassSecurityTrustResourceUrl(this.previewUrl);
    } catch (error) {
      console.error('Error generando la vista previa', error);
      this.toast.error('No se pudo generar la vista previa.');
    } finally {
      this.actualizandoPreview = false;
    }
  }

  descargarPreview(): void {
    if (!this.previewUrl) {
      this.actualizarPreview();
    }
    const url = this.previewUrl;
    if (!url) return;
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'boleta_vista_previa.pdf';
    document.body.appendChild(enlace);
    enlace.click();
    document.body.removeChild(enlace);
  }

  private liberarPreview(): void {
    if (this.previewUrl) {
      URL.revokeObjectURL(this.previewUrl);
      this.previewUrl = null;
    }
    this.previewSafe = null;
  }

  /** Datos de muestra para la vista previa (materias + conducta). */
  private datosDeMuestra(): BoletaData {
    const materias = [
      { id: 1, nombre: 'Matemáticas' },
      { id: 2, nombre: 'Lenguaje y Comunicación' },
      { id: 3, nombre: 'Ciencias Naturales' },
      { id: 4, nombre: 'Estudios Sociales' },
    ];
    const trimestres = [{ id: 1 }, { id: 2 }, { id: 3 }];
    const actividades: BoletaData['actividades'] = [];
    const calificaciones: BoletaData['calificaciones'] = [];
    let id = 1;

    for (const materia of materias) {
      for (const trimestre of [1, 2, 3]) {
        actividades.push({
          id,
          nombre: `Examen de ${materia.nombre} (T${trimestre})`,
          ponderacion: 10,
          materiaId: materia.id,
          trimestreId: trimestre,
        });
        calificaciones.push({ nota: 6 + ((materia.id + trimestre) % 5), actividadId: id });
        id++;
      }
    }

    for (let numero = 1; numero <= 15; numero++) {
      for (const trimestre of [1, 2, 3]) {
        actividades.push({
          id,
          nombre: `${numero}. Aspecto de conducta de muestra`,
          ponderacion: 5,
          materiaId: 1,
          trimestreId: trimestre,
        });
        calificaciones.push({ nota: numero % 4 === 0 ? 3 : 10, actividadId: id });
        id++;
      }
    }

    return {
      estudiante: {
        nombres: 'María Fernanda',
        apellidos: 'Rodríguez López',
        codigoProgreso: '20241234',
      },
      calificaciones,
      actividades,
      materias,
      trimestres,
    };
  }
}
