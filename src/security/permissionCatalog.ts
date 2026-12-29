import { AccionPermiso, PermisoKey, RolId } from '../types/authTypes';

export type GrupoPermiso =
  | 'territorial'
  | 'establecimiento'
  | 'datos'
  | 'procesos'
  | 'ia'
  | 'administracion';

export interface ModuloPermiso {
  id: string;
  nombre: string;
  descripcion: string;
  grupo: GrupoPermiso;
  acciones: AccionPermiso[];
  /** Funciones de alto impacto (borrado masivo, traspasos, BD). Se destacan en la UI. */
  critico?: boolean;
  /** Solo el super usuario puede tenerlo. No es delegable. */
  reservadoSuperUsuario?: boolean;
}

export const GRUPOS_PERMISOS: { id: GrupoPermiso; nombre: string; descripcion: string }[] = [
  { id: 'territorial', nombre: 'Gestión Territorial', descripcion: 'Vistas multi-establecimiento del territorio SLEP' },
  { id: 'establecimiento', nombre: 'Espacio del Establecimiento', descripcion: 'Dotación, currículum y recursos de cada colegio' },
  { id: 'datos', nombre: 'Datos, Ingesta y Reportes', descripcion: 'Importaciones, exportaciones y descargas' },
  { id: 'procesos', nombre: 'Procesos Críticos', descripcion: 'Operaciones masivas e irreversibles' },
  { id: 'ia', nombre: 'Inteligencia Artificial', descripcion: 'Asistentes Gemini y Copilot' },
  { id: 'administracion', nombre: 'Administración del Sistema', descripcion: 'Configuración, usuarios y seguridad' }
];

export const ACCIONES_ETIQUETAS: Record<AccionPermiso, string> = {
  ver: 'Ver',
  crear: 'Crear',
  editar: 'Editar',
  eliminar: 'Eliminar',
  importar: 'Importar',
  exportar: 'Exportar',
  ejecutar: 'Ejecutar'
};

export const ACCIONES_ORDEN: AccionPermiso[] = ['ver', 'crear', 'editar', 'eliminar', 'importar', 'exportar', 'ejecutar'];

/** Catálogo maestro de funciones del SaaS. Fuente única de verdad para matriz, guards y pruebas. */
export const CATALOGO_PERMISOS: ModuloPermiso[] = [
  // ── Territorial ──
  { id: 'colegios_asesorados', nombre: 'Colegios Asesorados', descripcion: 'Panel de establecimientos asesorados', grupo: 'territorial', acciones: ['ver'] },
  { id: 'cartera', nombre: 'Cartera Territorial', descripcion: 'Cartera de colegios y reasignación de asesores', grupo: 'territorial', acciones: ['ver', 'editar'] },
  { id: 'consolidador', nombre: 'Consolidado Master', descripcion: 'Consolidado territorial de dotación e inconsistencias', grupo: 'territorial', acciones: ['ver', 'exportar'] },
  { id: 'estadisticas', nombre: 'Estadísticas', descripcion: 'Indicadores y estadísticas de horas', grupo: 'territorial', acciones: ['ver', 'exportar'] },
  { id: 'auditor_conciliacion', nombre: 'Auditor y Conciliador (Solo Lectura)', descripcion: 'Cruce mensual Excel RR. HH. vs. SaaS 2027 sin modificar tablas productivas', grupo: 'territorial', acciones: ['ver', 'exportar'] },
  { id: 'monitoreo_actividad', nombre: 'Actividad en Tiempo Real', descripcion: 'Visualización de usuarios y escuelas activas en la plataforma', grupo: 'territorial', acciones: ['ver'] },
  { id: 'mesa_movilidad', nombre: 'Mesa de Movilidad Territorial', descripcion: 'Simulación de calces, vacantes NN y movilidad docente (solo nivel central)', grupo: 'territorial', acciones: ['ver', 'crear', 'editar', 'eliminar', 'ejecutar'], critico: true },
  { id: 'solicitudes_dotacion', nombre: 'Solicitudes y Sanción GDP / Art. 69', descripcion: 'Revisión técnica UATP (Editar) y sanción definitiva GDP (Ejecutar) sobre aumentos, disminuciones, no continuidad y Art. 69', grupo: 'territorial', acciones: ['ver', 'editar', 'ejecutar'], critico: true },
  { id: 'gdp_validador', nombre: 'Validación Egresos GDP', descripcion: 'Registro y validación jurídica de egresos proyectados y vacantes condicionales', grupo: 'territorial', acciones: ['ver', 'editar', 'ejecutar'], critico: true },

  // ── Establecimiento ──
  { id: 'workflow', nombre: 'Espacio Escolar', descripcion: 'Acceso general al espacio de trabajo del establecimiento', grupo: 'establecimiento', acciones: ['ver'] },
  { id: 'balanza', nombre: 'Pestaña: Balanza & Diagnóstico', descripcion: 'Visualización de superávit y déficit horario', grupo: 'establecimiento', acciones: ['ver'] },
  { id: 'docentes', nombre: 'Pestaña: Nómina Docente (Ley 20.903)', descripcion: 'Nómina docente, vacantes y asignaciones horarias', grupo: 'establecimiento', acciones: ['ver', 'editar', 'eliminar'] },
  { id: 'necesidades_docentes', nombre: 'Pestaña: Necesidades Docentes', descripcion: 'Borradores, envío, retroceso y cancelación de vacantes docentes', grupo: 'establecimiento', acciones: ['ver', 'editar'] },
  { id: 'asistentes', nombre: 'Pestaña: Asistentes de la Educación', descripcion: 'Ley 21.109, duplas SEP y PIE', grupo: 'establecimiento', acciones: ['ver', 'editar', 'eliminar'] },
  { id: 'curriculum', nombre: 'Pestaña: Cursos y Currículum', descripcion: 'Cursos, mallas y demanda curricular', grupo: 'establecimiento', acciones: ['ver', 'crear', 'editar', 'eliminar'] },
  { id: 'planes_estudio', nombre: 'Planes de Estudio', descripcion: 'Catálogo de planes MINEDUC y EPJA', grupo: 'establecimiento', acciones: ['ver', 'editar'] },
  { id: 'pie', nombre: 'Pestaña: Auditoría PIE (Dec. 170)', descripcion: 'Cuadre de horas Dto. 170', grupo: 'establecimiento', acciones: ['ver', 'editar'] },
  { id: 'salas_sae', nombre: 'Pestaña: Salas & Aforo SAE (Dec. 548)', descripcion: 'Infraestructura y aforos Dto. 548', grupo: 'establecimiento', acciones: ['ver', 'editar', 'eliminar'] },
  { id: 'jardin_vtf', nombre: 'Pestaña: Gestión Jardín VTF (D.S. 115)', descripcion: 'Niveles BCEP, coeficientes y dotación de jardines infantiles', grupo: 'establecimiento', acciones: ['ver', 'editar'] },

  // ── Datos ──
  { id: 'sige', nombre: 'Ingesta SIGE', descripcion: 'Carga de nóminas oficiales MINEDUC', grupo: 'datos', acciones: ['ver', 'importar'] },
  { id: 'analizador', nombre: 'Analizador de Dotación', descripcion: 'Análisis masivo de planillas de dotación', grupo: 'datos', acciones: ['ver', 'importar', 'exportar'] },
  { id: 'matriz_excel', nombre: 'Importar Matriz Excel', descripcion: 'Importación de matriz de dotación desde Excel', grupo: 'datos', acciones: ['importar'] },
  { id: 'establecimiento_slep', nombre: 'Archivos .slep', descripcion: 'Importar / exportar dotación por establecimiento', grupo: 'datos', acciones: ['importar', 'exportar'] },
  { id: 'centro_descargas', nombre: 'Centro de Descargas', descripcion: 'Reportes Excel y fichas', grupo: 'datos', acciones: ['ver', 'exportar'] },
  { id: 'planillas_dep', nombre: 'Planillas DEP (PAL / GDP)', descripcion: 'Exportación de planillas oficiales DEP', grupo: 'datos', acciones: ['exportar'] },

  // ── Procesos críticos ──
  { id: 'traspaso_periodos', nombre: 'Traspaso de Periodos', descripcion: 'Proyección interanual 2026 → 2027', grupo: 'procesos', acciones: ['ejecutar'], critico: true },
  { id: 'vaciar_dotacion', nombre: 'Vaciar / Reconciliar Dotación', descripcion: 'Purga y reconciliación masiva de datos', grupo: 'procesos', acciones: ['ejecutar'], critico: true },

  // ── IA ──
  { id: 'copilot', nombre: 'Copilot de Dotación', descripcion: 'Asistente IA conversacional', grupo: 'ia', acciones: ['ejecutar'] },
  { id: 'gemini_export', nombre: 'Asistente Gemini de Exportación', descripcion: 'Análisis IA al exportar matrices', grupo: 'ia', acciones: ['ejecutar'] },

  // ── Administración ──
  { id: 'config_normativa', nombre: 'Parámetros Normativos MINEDUC', descripcion: 'Motor normativo y planes de estudio base', grupo: 'administracion', acciones: ['ver', 'editar'] },
  { id: 'config_ia_ui', nombre: 'Configuración IA e Interfaz', descripcion: 'Perfil, Gemini y preferencias de interfaz', grupo: 'administracion', acciones: ['ver', 'editar'] },
  { id: 'base_datos', nombre: 'Base de Datos y Respaldos', descripcion: 'Respaldos SQLite, sincronización y restablecimiento', grupo: 'administracion', acciones: ['ver', 'ejecutar'], critico: true },
  { id: 'usuarios', nombre: 'Gestión de Usuarios', descripcion: 'Cuentas, contraseñas y asignaciones', grupo: 'administracion', acciones: ['ver', 'editar', 'eliminar'], critico: true },
  { id: 'roles', nombre: 'Roles y Permisos', descripcion: 'Matriz de permisos por rol', grupo: 'administracion', acciones: ['ver', 'editar'], critico: true, reservadoSuperUsuario: true }
];

export const k = (modulo: string, accion: AccionPermiso): PermisoKey => `${modulo}.${accion}` as PermisoKey;

/** Todas las claves válidas del catálogo. */
export const TODAS_LAS_CLAVES: PermisoKey[] = CATALOGO_PERMISOS.flatMap(m => m.acciones.map(a => k(m.id, a)));

const CLAVES_SET = new Set<string>(TODAS_LAS_CLAVES);

export function esClaveValida(key: string): key is PermisoKey {
  return CLAVES_SET.has(key);
}

export function getModulo(id: string): ModuloPermiso | undefined {
  return CATALOGO_PERMISOS.find(m => m.id === id);
}

export function esClaveReservada(key: PermisoKey): boolean {
  const [mod] = key.split('.');
  return !!getModulo(mod)?.reservadoSuperUsuario;
}

// ── Helpers para construir la matriz por defecto ──
const todo = (...mods: string[]): PermisoKey[] =>
  mods.flatMap(id => (getModulo(id)?.acciones || []).map(a => k(id, a)));
const solo = (accion: AccionPermiso, ...mods: string[]): PermisoKey[] =>
  mods.filter(id => getModulo(id)?.acciones.includes(accion)).map(id => k(id, accion));

const MODS_TERRITORIAL = ['colegios_asesorados', 'cartera', 'consolidador', 'estadisticas', 'auditor_conciliacion'];
const MODS_ESTABLECIMIENTO = ['workflow', 'salas_sae', 'curriculum', 'planes_estudio', 'docentes', 'necesidades_docentes', 'asistentes', 'pie', 'balanza', 'jardin_vtf'];
const MODS_DATOS = ['sige', 'analizador', 'matriz_excel', 'establecimiento_slep', 'centro_descargas', 'planillas_dep'];

/** Matriz por defecto (propuesta aprobada en el plan de implementación). */
export const PERMISOS_POR_DEFECTO: Record<RolId, PermisoKey[]> = {
  super_usuario: [...TODAS_LAS_CLAVES],

  subdirector_uatp: [
    ...todo(...MODS_TERRITORIAL),
    ...todo('mesa_movilidad', 'solicitudes_dotacion', 'gdp_validador'),
    ...solo('ver', ...MODS_ESTABLECIMIENTO),
    k('sige', 'ver'),
    k('analizador', 'ver'), k('analizador', 'exportar'),
    k('establecimiento_slep', 'exportar'),
    ...todo('centro_descargas', 'planillas_dep'),
    ...todo('copilot', 'gemini_export'),
    k('config_normativa', 'ver'), k('config_ia_ui', 'ver'), k('base_datos', 'ver'), k('usuarios', 'ver')
  ],

  coordinador_uatp: [
    ...todo(...MODS_TERRITORIAL),
    k('mesa_movilidad', 'ver'), k('mesa_movilidad', 'crear'), k('mesa_movilidad', 'editar'),
    k('solicitudes_dotacion', 'ver'), k('solicitudes_dotacion', 'editar'),
    ...todo(...MODS_ESTABLECIMIENTO),
    ...todo(...MODS_DATOS),
    ...todo('traspaso_periodos', 'vaciar_dotacion'),
    ...todo('copilot', 'gemini_export')
  ],

  asesor_uatp: [
    ...solo('ver', ...MODS_TERRITORIAL),
    k('monitoreo_actividad', 'ver'),
    k('mesa_movilidad', 'ver'), k('mesa_movilidad', 'crear'), k('mesa_movilidad', 'editar'),
    k('solicitudes_dotacion', 'ver'), k('solicitudes_dotacion', 'editar'),
    ...todo(...MODS_ESTABLECIMIENTO),
    ...todo(...MODS_DATOS),
    ...todo('traspaso_periodos'),
    ...todo('copilot', 'gemini_export')
  ],

  gdp_validador: [
    k('colegios_asesorados', 'ver'),
    k('consolidador', 'ver'), k('consolidador', 'exportar'),
    k('estadisticas', 'ver'), k('estadisticas', 'exportar'),
    k('auditor_conciliacion', 'ver'), k('auditor_conciliacion', 'exportar'),
    k('mesa_movilidad', 'ver'), k('mesa_movilidad', 'crear'), k('mesa_movilidad', 'editar'),
    ...todo('solicitudes_dotacion', 'gdp_validador'),
    ...solo('ver', ...MODS_ESTABLECIMIENTO),
    k('sige', 'ver'),
    k('analizador', 'ver'), k('analizador', 'exportar'),
    k('establecimiento_slep', 'exportar'),
    ...todo('centro_descargas', 'planillas_dep')
  ],

  director_establecimiento: [
    k('workflow', 'ver'),
    k('salas_sae', 'ver'), k('salas_sae', 'editar'),
    k('curriculum', 'ver'), k('curriculum', 'editar'),
    k('planes_estudio', 'ver'),
    k('docentes', 'ver'), k('docentes', 'editar'),
    k('necesidades_docentes', 'ver'), k('necesidades_docentes', 'editar'),
    k('asistentes', 'ver'), k('asistentes', 'editar'),
    k('pie', 'ver'), k('pie', 'editar'),
    k('balanza', 'ver'),
    k('jardin_vtf', 'ver'), k('jardin_vtf', 'editar'),
    ...todo('centro_descargas', 'planillas_dep')
  ],

  jefe_utp_establecimiento: [
    k('workflow', 'ver'),
    k('salas_sae', 'ver'),
    k('curriculum', 'ver'), k('curriculum', 'editar'),
    k('planes_estudio', 'ver'), k('planes_estudio', 'editar'),
    k('docentes', 'ver'),
    k('necesidades_docentes', 'ver'),
    k('asistentes', 'ver'),
    k('pie', 'ver'),
    k('balanza', 'ver'),
    k('jardin_vtf', 'ver'),
    ...todo('centro_descargas', 'planillas_dep')
  ]
};

/** Roles autorizados para crear/combinar cursos en establecimientos. */
export const ROLES_PUEDEN_CREAR_CURSOS: RolId[] = ['super_usuario', 'coordinador_uatp', 'asesor_uatp'];

/** Roles autorizados para agregar, editar y eliminar asignaturas del plan de estudio de cursos. */
export const ROLES_PUEDEN_EDITAR_ASIGNATURAS_PLAN: RolId[] = [
  'super_usuario',
  'asesor_uatp',
  'director_establecimiento'
];

export function puedeEditarAsignaturasPlanCurso(
  rol: RolId | null | undefined,
  todosLosRoles: RolId[] = []
): boolean {
  const efectivos = rol ? [rol, ...todosLosRoles] : todosLosRoles;
  return efectivos.some(r => ROLES_PUEDEN_EDITAR_ASIGNATURAS_PLAN.includes(r));
}

/** Roles pertenecientes al nivel central (habilitados para módulos territoriales restringidos). */
export const ROLES_SOLO_NIVEL_CENTRAL: RolId[] = [
  'super_usuario',
  'subdirector_uatp',
  'coordinador_uatp',
  'asesor_uatp',
  'gdp_validador'
];

/** Módulos estrictamente invisibles y prohibidos para roles de establecimiento. */
export const MODULOS_INVISIBLES_ESTABLECIMIENTO = new Set(['mesa_movilidad', 'solicitudes_dotacion', 'gdp_validador', 'auditor_conciliacion']);

/**
 * Normaliza un conjunto de permisos aplicando las reglas de dependencia:
 * - cualquier acción distinta de `ver` implica `ver` (si el módulo tiene `ver`);
 * - se descartan claves inválidas y duplicadas;
 * - las claves reservadas solo se conservan para el super usuario;
 * - `curriculum.crear` está restringido exclusivamente a asesores, coordinadores y super usuario;
 * - módulos en `MODULOS_INVISIBLES_ESTABLECIMIENTO` se descartan para roles fuera de `ROLES_SOLO_NIVEL_CENTRAL`.
 */
export function normalizarPermisos(rolId: RolId, permisos: string[]): PermisoKey[] {
  const set = new Set<PermisoKey>();
  const esNivelCentral = ROLES_SOLO_NIVEL_CENTRAL.includes(rolId);
  for (const p of permisos) {
    if (!esClaveValida(p)) continue;
    if (rolId !== 'super_usuario' && esClaveReservada(p)) continue;
    if (p === 'curriculum.crear' && !ROLES_PUEDEN_CREAR_CURSOS.includes(rolId)) continue;
    const [mod, accion] = p.split('.') as [string, AccionPermiso];
    if (!esNivelCentral && MODULOS_INVISIBLES_ESTABLECIMIENTO.has(mod)) continue;
    set.add(p);
    if (accion !== 'ver' && getModulo(mod)?.acciones.includes('ver')) {
      set.add(k(mod, 'ver'));
    }
  }
  return TODAS_LAS_CLAVES.filter(c => set.has(c));
}

/** Mapa vista de la app → permiso requerido para acceder (guard de navegación). */
export const PERMISO_POR_VISTA: Record<string, PermisoKey> = {
  colegios_asesorados: 'colegios_asesorados.ver',
  cartera: 'cartera.ver',
  consolidador: 'consolidador.ver',
  estadisticas: 'estadisticas.ver',
  auditor_conciliacion: 'auditor_conciliacion.ver',
  mesa_movilidad: 'mesa_movilidad.ver',
  workflow: 'workflow.ver',
  salas_sae: 'salas_sae.ver',
  curriculum: 'curriculum.ver',
  planes_estudio: 'planes_estudio.ver',
  docentes: 'docentes.ver',
  asistentes: 'asistentes.ver',
  pie: 'pie.ver',
  balanza: 'balanza.ver',
  sige: 'sige.ver',
  analizador: 'analizador.ver'
};

/** Permisos que habilitan la vista de Configuraciones (basta con uno). */
export const PERMISOS_CONFIGURACIONES: PermisoKey[] = [
  'config_normativa.ver', 'config_ia_ui.ver', 'base_datos.ver', 'usuarios.ver', 'roles.ver'
];
