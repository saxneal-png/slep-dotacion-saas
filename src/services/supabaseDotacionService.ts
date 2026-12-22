import { supabase, isSupabaseEnabled } from './supabaseClient';
import {
  Establecimiento,
  SalaInfraestructura,
  CursoSae,
  Docente,
  AsignacionHoraria,
  AsistenteEducacion,
  PlanEstudioCurricular
} from '../types';
import { UsuarioSistema } from '../types/authTypes';
import { SLEP_VALLE_DIGUILLIN_SCHOOLS } from '../data/slepSchoolsCatalog';
import {
  normalizarFuentesFinanciamientoDocente,
  normalizarFuentesFinanciamientoAsistente
} from './auditoriaDocenteService';

/**
 * Normaliza y sanea cadenas de fecha para compatibilidad con tipo DATE de PostgreSQL (YYYY-MM-DD o null)
 */
export function sanitizeDbDate(d: string | null | undefined): string | null {
  if (!d) return null;
  const trimmed = d.trim();
  if (!trimmed || trimmed.toLowerCase() === 'indefinido' || trimmed.toLowerCase() === 'null') {
    return null;
  }
  // DD-MM-YYYY o DD/MM/YYYY
  const ddmmyyyy = trimmed.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (ddmmyyyy) {
    const day = ddmmyyyy[1].padStart(2, '0');
    const month = ddmmyyyy[2].padStart(2, '0');
    const year = ddmmyyyy[3];
    return `${year}-${month}-${day}`;
  }
  // YYYY-MM-DD
  const yyyymmdd = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (yyyymmdd) {
    const year = yyyymmdd[1];
    const month = yyyymmdd[2].padStart(2, '0');
    const day = yyyymmdd[3].padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return null;
}

/**
 * Mapeo de tipos y entidades entre TypeScript y Supabase PostgreSQL
 */

export function mapEstablecimientoToDb(est: Establecimiento, incluirColumnasMovilidad: boolean = true) {
  const base: Record<string, any> = {
    rbd: est.rbd.trim(),
    id: est.id || `est-${est.rbd.trim()}`,
    nombre: est.nombre,
    comuna: est.comuna,
    tipo: est.tipo || 'ESCUELA',
    tipo_perfil: est.tipoPerfil || 'ESCUELA_BASICA',
    modalidades_autorizadas_json: est.modalidadesAutorizadas || [],
    codigo_junji: est.codigoJunji || null,
    nombre_fantasia: est.nombreFantasia || null,
    localidad: est.localidad || null,
    direccion: est.direccion || null,
    horario_apertura: est.horarioApertura || null,
    horario_cierre: est.horarioCierre || null,
    horario_extension_inicio: est.horarioExtensionInicio || null,
    horario_extension_cierre: est.horarioExtensionCierre || null,
    regimen: est.regimen || 'JEC',
    porcentaje_prioritarios: est.porcentajePrioritarios ?? 75.0,
    director: est.director || null,
    asesor_uatp: est.asesorUatp || null,
    telefono: est.telefono || null,
    email: est.email || null,
    subvencion_sep_mensual: est.subvencionSepMensual || 0,
    subvencion_pro_retencion: est.subvencionProRetencion || 0,
    cupo_horas_pie_diferencial: est.cupoHorasPieDiferencial || 0,
    cupo_horas_pie_asistentes: est.cupoHorasPieAsistentes || 0,
    estado_planificacion: (est as any).estadoPlanificacion || 'BORRADOR'
  };

  if (incluirColumnasMovilidad) {
    base.accesibilidad = est.accesibilidad || 'urbano';
    base.condiciones_dificiles_pct = Number(est.condicionesDificilesPct || 0);
  }

  return base;
}

export function mapEstablecimientoFromDb(row: any): Establecimiento {
  let modalidadesAutorizadas: string[] | undefined;
  try {
    const raw = row.modalidades_autorizadas_json;
    if (typeof raw === 'string' && raw.trim()) {
      modalidadesAutorizadas = JSON.parse(raw);
    } else if (Array.isArray(raw)) {
      modalidadesAutorizadas = raw;
    }
  } catch (_) {}

  return {
    id: row.id || `est-${row.rbd}`,
    rbd: row.rbd,
    nombre: row.nombre,
    comuna: row.comuna,
    tipo: row.tipo || undefined,
    tipoPerfil: row.tipo_perfil || undefined,
    modalidadesAutorizadas,
    codigoJunji: row.codigo_junji || undefined,
    nombreFantasia: row.nombre_fantasia || undefined,
    localidad: row.localidad || undefined,
    direccion: row.direccion || undefined,
    horarioApertura: row.horario_apertura || undefined,
    horarioCierre: row.horario_cierre || undefined,
    horarioExtensionInicio: row.horario_extension_inicio || undefined,
    horarioExtensionCierre: row.horario_extension_cierre || undefined,
    regimen: row.regimen,
    porcentajePrioritarios: Number(row.porcentaje_prioritarios ?? 75),
    accesibilidad: row.accesibilidad ? (String(row.accesibilidad) as Establecimiento['accesibilidad']) : 'urbano',
    condicionesDificilesPct: Number(row.condiciones_dificiles_pct || 0),
    director: row.director || undefined,
    asesorUatp: row.asesor_uatp || undefined,
    telefono: row.telefono || undefined,
    email: row.email || undefined,
    subvencionSepMensual: Number(row.subvencion_sep_mensual || 0),
    subvencionProRetencion: Number(row.subvencion_pro_retencion || 0),
    cupoHorasPieDiferencial: Number(row.cupo_horas_pie_diferencial || 0),
    cupoHorasPieAsistentes: Number(row.cupo_horas_pie_asistentes || 0)
  };
}

export function mapSalaToDb(sala: SalaInfraestructura) {
  return {
    id: sala.id,
    rbd: sala.rbd.trim(),
    pabellon: sala.pabellon || null,
    nombre_sala: sala.nombreSala,
    superficie_m2: sala.superficieM2 || 45,
    tipo: sala.tipo,
    aforo_maximo: sala.aforoMaximo || 35
  };
}

export function mapSalaFromDb(row: any): SalaInfraestructura {
  return {
    id: row.id,
    rbd: row.rbd,
    pabellon: row.pabellon || undefined,
    nombreSala: row.nombre_sala,
    superficieM2: Number(row.superficie_m2 || 0),
    tipo: row.tipo,
    aforoMaximo: Number(row.aforo_maximo || 0)
  };
}

export function mapCursoToDb(curso: CursoSae) {
  return {
    id: curso.id,
    rbd: curso.rbd.trim(),
    periodo: curso.periodo || 2027,
    nivel: curso.nivel,
    letra: curso.letra || 'A',
    regimen: curso.regimen || 'JEC',
    regimen_proporcion: curso.regimenProporcion || '65_35',
    sala_id: curso.salaId || null,
    cupo_sae: curso.cupoSae ?? 35,
    matricula_proyectada: curso.matriculaProyectada ?? 30,
    alumnos_neet: curso.alumnosNeet ?? 0,
    alumnos_neep: curso.alumnosNeep ?? 0,
    talleres_jec_json: curso.talleresJec ? JSON.stringify(curso.talleresJec) : '[]',
    es_multigrado: Boolean(curso.esMultigrado),
    es_combinado: Boolean(curso.esCombinado),
    tipo_modalidad: curso.tipoModalidad || 'REGULAR',
    grados_combinados_json: curso.gradosCombinados ? JSON.stringify(curso.gradosCombinados) : '[]',
    especialidad_tp: curso.especialidadTp || null,
    plan_estudio_id: curso.planEstudioId || null,
    edad_meses_minima: curso.edadMesesMinima ?? null,
    edad_meses_maxima: curso.edadMesesMaxima ?? null,
    codigo_grupo_jisc: curso.codigoGrupoJisc || null,
    horario_jornada: curso.horarioJornada || null,
    tiene_extension_horaria: Boolean(curso.tieneExtensionHoraria),
    matricula_extension: curso.matriculaExtension ?? 0,
    jornada_nivel: curso.jornadaNivel || 'COMPLETA'
  };
}

export function mapCursoFromDb(row: any): CursoSae {
  let talleres: any[] = [];
  try {
    talleres = typeof row.talleres_jec_json === 'string' ? JSON.parse(row.talleres_jec_json) : (row.talleres_jec_json || []);
  } catch (_) {}

  let grados: string[] = [];
  try {
    grados = typeof row.grados_combinados_json === 'string' ? JSON.parse(row.grados_combinados_json) : (row.grados_combinados_json || []);
  } catch (_) {}

  return {
    id: row.id,
    rbd: row.rbd,
    periodo: Number(row.periodo || 2027),
    nivel: row.nivel,
    letra: row.letra,
    regimen: row.regimen,
    regimenProporcion: row.regimen_proporcion,
    salaId: row.sala_id || undefined,
    cupoSae: Number(row.cupo_sae || 0),
    matriculaProyectada: Number(row.matricula_proyectada || 0),
    alumnosNeet: Number(row.alumnos_neet || 0),
    alumnosNeep: Number(row.alumnos_neep || 0),
    talleresJec: talleres,
    esMultigrado: Boolean(row.es_multigrado),
    esCombinado: Boolean(row.es_combinado),
    tipoModalidad: row.tipo_modalidad,
    gradosCombinados: grados,
    especialidadTp: row.especialidad_tp || undefined,
    planEstudioId: row.plan_estudio_id || undefined,
    edadMesesMinima: row.edad_meses_minima !== null && row.edad_meses_minima !== undefined ? Number(row.edad_meses_minima) : undefined,
    edadMesesMaxima: row.edad_meses_maxima !== null && row.edad_meses_maxima !== undefined ? Number(row.edad_meses_maxima) : undefined,
    codigoGrupoJisc: row.codigo_grupo_jisc || undefined,
    horarioJornada: row.horario_jornada || undefined,
    tieneExtensionHoraria: Boolean(row.tiene_extension_horaria),
    matriculaExtension: row.matricula_extension !== null && row.matricula_extension !== undefined ? Number(row.matricula_extension) : undefined,
    jornadaNivel: row.jornada_nivel || undefined
  };
}

/**
 * Calidades jurídicas aceptadas por la restricción CHECK histórica de PostgreSQL
 * (calidad_juridica IN ('TITULAR', 'CONTRATA')). Cualquier otra calidad
 * (p. ej. POSTULANDO_A_TITULARIDAD) se envía como CONTRATA y su valor real se
 * preserva en metadatos dentro de funciones_no_aula_json para no perder información.
 */
const CALIDADES_REMOTAS_PERMITIDAS = new Set(['TITULAR', 'CONTRATA', 'REEMPLAZANTE']);

/** Redondea horas a entero para columnas INTEGER de PostgreSQL (evita error 22P02). */
function toIntHoras(v: any): number {
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

/** Elimina ids duplicados dentro de un lote (evita error 21000 "ON CONFLICT ... a second time"). */
export function deduplicarPorId<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const it of items) {
    if (it && it.id) map.set(it.id, it);
  }
  return Array.from(map.values());
}

export function mapDocenteToDb(
  docente: Docente,
  incluirColumnaRequiere: boolean = false,
  incluirColumnasVacanteNn: boolean = true,
  incluirColumnasMovilidad: boolean = true
) {
  let funcionesArr: any[] = [];
  if (docente.funcionesNoAula && Array.isArray(docente.funcionesNoAula)) {
    funcionesArr = docente.funcionesNoAula.map(f => ({ ...f }));
  }
  if (docente.requiereAutorizacionDocente) {
    funcionesArr.push({ __metaRequiereAutorizacionDocente: true });
  }

  const calidadOriginal = String(docente.calidadJuridica || 'TITULAR').toUpperCase();
  const calidadRemota = CALIDADES_REMOTAS_PERMITIDAS.has(calidadOriginal) ? calidadOriginal : 'CONTRATA';
  if (calidadRemota !== calidadOriginal) {
    funcionesArr.push({ __metaCalidadJuridica: calidadOriginal });
  }

  const horasContratoNorm = Math.max(1, Math.min(44, toIntHoras(docente.horasContrato || 44)));
  const fuentesNorm = normalizarFuentesFinanciamientoDocente(
    horasContratoNorm,
    calidadOriginal,
    Number(docente.horasSubvencionGeneralTitular || 0),
    Number(docente.horasSubvencionGeneralContrata || 0),
    Number(docente.horasSepTitular || 0),
    Number(docente.horasSepContrata || 0),
    Number(docente.horasPieTitular || 0),
    Number(docente.horasPieContrata || 0)
  );

  const base: any = {
    id: docente.id,
    rbd: docente.rbd.trim(),
    periodo: docente.periodo || 2027,
    run: docente.run,
    nombres: docente.nombres,
    apellidos: docente.apellidos,
    titulo: docente.titulo || null,
    calidad_juridica: calidadRemota,
    estamento: docente.estamento || 'DOCENTE_AULA',
    horas_contrato: horasContratoNorm,
    horas_subvencion_general_titular: fuentesNorm.subvGenTitular,
    horas_subvencion_general_contrata: fuentesNorm.subvGenContrata,
    horas_sep_titular: fuentesNorm.sepTitular,
    horas_sep_contrata: fuentesNorm.sepContrata,
    horas_pie_titular: fuentesNorm.pieTitular,
    horas_pie_contrata: fuentesNorm.pieContrata,
    horas_directivas: toIntHoras(docente.horasDirectivas),
    horas_inspector_general: docente.horasInspectorGeneral || 0,
    horas_tecnico_pedagogica: toIntHoras(docente.horasTecnicoPedagogicas),
    horas_coordinacion: toIntHoras(docente.horasCoordinacion),
    tipo_coordinacion: docente.tipoCoordinacion || null,
    horas_taller_sep: docente.horasTallerSep || 0,
    horas_trabajo_colaborativo: docente.horasTrabajoColaborativo || 0,
    horas_coordinacion_pie: docente.horasCoordinacionPie || 0,
    horas_convivencia_escolar: docente.horasConvivenciaEscolar || 0,
    horas_extraescolar: docente.horasExtraescolar || 0,
    cargo_institucional: docente.cargoInstitucional || null,
    horas_aula: toIntHoras(docente.horasAula),
    horas_ingles: toIntHoras(docente.horasIngles),
    funcion_principal: docente.funcionPrincipal || null,
    funcion_secundaria: docente.funcionSecundaria || null,
    asignatura_principal: docente.asignaturaPrincipal || null,
    aplica_articulo_69: Boolean(docente.aplicaArticulo69),
    funciones_no_aula_json: funcionesArr.length > 0 ? JSON.stringify(funcionesArr) : '[]',
    horas_vigentes_anterior: docente.horasVigentesAnterior || 0,
    propuesta_gdp: docente.propuestaGdp || 'Continuidad',
    remuneracion_mensual_app: docente.remuneracionMensualApp || 0,
    fecha_inicio_contrato: sanitizeDbDate(docente.fechaInicioContrato) || '2026-03-01',
    fecha_termino_contrato: sanitizeDbDate(docente.fechaTerminoContrato) || (docente.calidadJuridica === 'TITULAR' ? null : '2027-02-28'),
    accion_pme_sep: docente.accionPmeSep || null,
    horas_pro_retencion: docente.horasProRetencion || 0,
    descripcion_funcion_gdp: docente.descripcionFuncionGdp || null,
    estado_sancion_gdp: docente.estadoSancionGdp || 'Pendiente',
    horas_aprobadas_gdp: docente.horasAprobadasGdp || 0,
    situacion_final_gdp: docente.situacionFinalGdp || 'Vigente',
    observaciones_director: docente.observacionesDirector || null,
    observaciones_slep: docente.observacionesSlep || null,
    reemplazo_de_run: docente.reemplazoDeRun || null
  };

  if (incluirColumnaRequiere) {
    base.requiere_autorizacion_docente = Boolean(docente.requiereAutorizacionDocente);
  }

  if (incluirColumnasVacanteNn) {
    base.es_vacante_nn = Boolean(docente.esVacanteNn);
    base.tipo_vacante = docente.tipoVacante || null;
    base.justificacion_vacante = docente.justificacionVacante || null;
    base.origen_egreso_id = docente.origenEgresoId || null;
    base.vacante_condicional = Boolean(docente.vacanteCondicional);
    if (docente.estadoNecesidad) {
      base.estado_necesidad = docente.estadoNecesidad;
    }
    if (docente.motivoEstadoNecesidad) {
      base.motivo_estado_necesidad = docente.motivoEstadoNecesidad;
    }
  }

  if (incluirColumnasMovilidad) {
    base.tramo_carrera_docente = docente.tramoCarreraDocente || null;
    base.habilitacion_seremi_rbd = docente.habilitacionSeremiRbd || null;
    base.habilitacion_seremi_asignatura = docente.habilitacionSeremiAsignatura || null;
  }

  return base;
}

export function mapDocenteFromDb(row: any): Docente {
  let funcionesNoAula: any[] = [];
  try {
    funcionesNoAula = typeof row.funciones_no_aula_json === 'string' 
      ? JSON.parse(row.funciones_no_aula_json) 
      : (row.funciones_no_aula_json || []);
  } catch (_) {}

  const metaItem = Array.isArray(funcionesNoAula)
    ? funcionesNoAula.find((f: any) => f && f.__metaRequiereAutorizacionDocente !== undefined)
    : undefined;
  const requiere = row.requiere_autorizacion_docente !== undefined && row.requiere_autorizacion_docente !== null
    ? Boolean(row.requiere_autorizacion_docente)
    : (metaItem ? Boolean(metaItem.__metaRequiereAutorizacionDocente) : false);

  const metaCalidad = Array.isArray(funcionesNoAula)
    ? funcionesNoAula.find((f: any) => f && f.__metaCalidadJuridica !== undefined)
    : undefined;

  const cleanFunciones = Array.isArray(funcionesNoAula)
    ? funcionesNoAula.filter((f: any) => !f || (f.__metaRequiereAutorizacionDocente === undefined && f.__metaCalidadJuridica === undefined))
    : [];

  const horasContratoNum = Number(row.horas_contrato || 0);
  const calidadResuelta = (metaCalidad ? metaCalidad.__metaCalidadJuridica : row.calidad_juridica);
  const fuentesNorm = normalizarFuentesFinanciamientoDocente(
    horasContratoNum,
    calidadResuelta,
    Number(row.horas_subvencion_general_titular || 0),
    Number(row.horas_subvencion_general_contrata || 0),
    Number(row.horas_sep_titular || 0),
    Number(row.horas_sep_contrata || 0),
    Number(row.horas_pie_titular || 0),
    Number(row.horas_pie_contrata || 0)
  );

  return {
    id: row.id,
    rbd: row.rbd,
    periodo: Number(row.periodo || 2027),
    run: row.run,
    nombres: row.nombres,
    apellidos: row.apellidos,
    titulo: row.titulo || undefined,
    calidadJuridica: calidadResuelta,
    estamento: row.estamento,
    horasContrato: horasContratoNum,
    horasSubvencionGeneralTitular: fuentesNorm.subvGenTitular,
    horasSubvencionGeneralContrata: fuentesNorm.subvGenContrata,
    horasSepTitular: fuentesNorm.sepTitular,
    horasSepContrata: fuentesNorm.sepContrata,
    horasPieTitular: fuentesNorm.pieTitular,
    horasPieContrata: fuentesNorm.pieContrata,
    horasDirectivas: Number(row.horas_directivas || 0),
    horasInspectorGeneral: Number(row.horas_inspector_general || 0),
    horasTecnicoPedagogicas: Number(row.horas_tecnico_pedagogica || 0),
    horasCoordinacion: Number(row.horas_coordinacion || 0),
    tipoCoordinacion: row.tipo_coordinacion || undefined,
    horasTallerSep: Number(row.horas_taller_sep || 0),
    horasTrabajoColaborativo: Number(row.horas_trabajo_colaborativo || 0),
    horasCoordinacionPie: Number(row.horas_coordinacion_pie || 0),
    horasConvivenciaEscolar: Number(row.horas_convivencia_escolar || 0),
    horasExtraescolar: Number(row.horas_extraescolar || 0),
    cargoInstitucional: row.cargo_institucional || undefined,
    horasAula: Number(row.horas_aula || 0),
    horasIngles: Number(row.horas_ingles || 0),
    funcionPrincipal: row.funcion_principal || undefined,
    funcionSecundaria: row.funcion_secundaria || undefined,
    asignaturaPrincipal: row.asignatura_principal || undefined,
    aplicaArticulo69: Boolean(row.aplica_articulo_69),
    requiereAutorizacionDocente: requiere,
    funcionesNoAula: cleanFunciones,
    horasVigentesAnterior: Number(row.horas_vigentes_anterior || 0),
    propuestaGdp: row.propuesta_gdp || undefined,
    remuneracionMensualApp: Number(row.remuneracion_mensual_app || 0),
    fechaInicioContrato: row.fecha_inicio_contrato || undefined,
    fechaTerminoContrato: row.fecha_termino_contrato || undefined,
    accionPmeSep: row.accion_pme_sep || undefined,
    horasProRetencion: Number(row.horas_pro_retencion || 0),
    descripcionFuncionGdp: row.descripcion_funcion_gdp || undefined,
    estadoSancionGdp: row.estado_sancion_gdp || undefined,
    horasAprobadasGdp: Number(row.horas_aprobadas_gdp || 0),
    situacionFinalGdp: row.situacion_final_gdp || undefined,
    observacionesDirector: row.observaciones_director || undefined,
    observacionesSlep: row.observaciones_slep || undefined,
    reemplazoDeRun: row.reemplazo_de_run || undefined,
    esVacanteNn: Boolean(row.es_vacante_nn),
    tipoVacante: row.tipo_vacante ? (String(row.tipo_vacante) as Docente['tipoVacante']) : undefined,
    justificacionVacante: row.justificacion_vacante ? String(row.justificacion_vacante) : undefined,
    origenEgresoId: row.origen_egreso_id ? String(row.origen_egreso_id) : undefined,
    vacanteCondicional: Boolean(row.vacante_condicional),
    tramoCarreraDocente: row.tramo_carrera_docente ? (String(row.tramo_carrera_docente) as Docente['tramoCarreraDocente']) : undefined,
    habilitacionSeremiRbd: row.habilitacion_seremi_rbd ? String(row.habilitacion_seremi_rbd) : undefined,
    habilitacionSeremiAsignatura: row.habilitacion_seremi_asignatura ? String(row.habilitacion_seremi_asignatura) : undefined,
    estadoNecesidad: row.estado_necesidad ? (String(row.estado_necesidad) as Docente['estadoNecesidad']) : undefined,
    motivoEstadoNecesidad: row.motivo_estado_necesidad ? String(row.motivo_estado_necesidad) : undefined
  };
}

export function mapAsignacionToDb(asig: AsignacionHoraria) {
  return {
    id: asig.id,
    rbd: asig.rbd.trim(),
    curso_id: asig.cursoId,
    docente_id: asig.docenteId,
    co_docente_id: asig.coDocenteId || null,
    tiene_co_docente: Boolean(asig.tieneCoDocente),
    es_taller_jec: Boolean(asig.esTallerJec),
    asignatura: asig.asignatura,
    horas_pedagogicas_aula: asig.horasPedagogicasAula || 0,
    horas_cronologicas_pie: asig.horasCronologicasPie || 0,
    horas_colaborativas: asig.horasColaborativas || 0,
    tipo_apoyo: asig.tipoApoyo || null,
    periodo: asig.periodo || 2027,
    es_taller_sep: Boolean(asig.esTallerSep),
    es_trabajo_colaborativo: Boolean(asig.esTrabajoColaborativo),
    es_proporcion_docente: Boolean(asig.esProporcionDocente),
    es_co_docencia: Boolean(asig.esCoDocencia),
    es_agrupacion_flexible: Boolean(asig.esAgrupacionFlexible),
    cursos_compartidos_json: asig.cursosCompartidosIds ? JSON.stringify(asig.cursosCompartidosIds) : '[]',
    es_diferenciado_compartido: Boolean(asig.esDiferenciadoCompartido),
    codigo_asignatura: asig.codigoAsignatura || null,
    ambito_curricular: asig.ambitoCurricular || null
  };
}

export function mapAsignacionFromDb(row: any): AsignacionHoraria {
  let compartidos: string[] = [];
  try {
    compartidos = typeof row.cursos_compartidos_json === 'string'
      ? JSON.parse(row.cursos_compartidos_json)
      : (row.cursos_compartidos_json || []);
  } catch (_) {}

  return {
    id: row.id,
    rbd: row.rbd,
    cursoId: row.curso_id,
    docenteId: row.docente_id,
    coDocenteId: row.co_docente_id || undefined,
    tieneCoDocente: Boolean(row.tiene_co_docente),
    esTallerJec: Boolean(row.es_taller_jec),
    asignatura: row.asignatura,
    horasPedagogicasAula: Number(row.horas_pedagogicas_aula || 0),
    horasCronologicasPie: Number(row.horas_cronologicas_pie || 0),
    horasColaborativas: Number(row.horas_colaborativas || 0),
    tipoApoyo: row.tipo_apoyo || undefined,
    periodo: Number(row.periodo || 2027),
    esTallerSep: Boolean(row.es_taller_sep),
    esTrabajoColaborativo: Boolean(row.es_trabajo_colaborativo),
    esProporcionDocente: Boolean(row.es_proporcion_docente),
    esCoDocencia: Boolean(row.es_co_docencia),
    esAgrupacionFlexible: Boolean(row.es_agrupacion_flexible),
    cursosCompartidosIds: compartidos,
    esDiferenciadoCompartido: Boolean(row.es_diferenciado_compartido),
    codigoAsignatura: row.codigo_asignatura || undefined,
    ambitoCurricular: row.ambito_curricular || undefined
  };
}

export function mapAsistenteToDb(ast: AsistenteEducacion) {
  const horasContratoAst = ast.horasContrato ?? 44;
  const fuentes = normalizarFuentesFinanciamientoAsistente(
    horasContratoAst,
    Number(ast.horasSubvencionGeneralIndefinido || 0),
    Number(ast.horasSubvencionGeneralPlazoFijo || 0),
    Number(ast.horasSepIndefinido || 0),
    Number(ast.horasSepPlazoFijo || 0),
    Number(ast.horasPieIndefinido || 0),
    Number(ast.horasPiePlazoFijo || 0),
    Number(ast.horasHonorarios || 0)
  );
  return {
    id: ast.id,
    rbd: ast.rbd.trim(),
    periodo: ast.periodo || 2027,
    run: ast.run,
    nombres: ast.nombres,
    apellidos: ast.apellidos,
    cargo_funcion: ast.cargoFuncion,
    estamento: ast.estamento,
    horas_contrato: horasContratoAst,
    horas_subvencion_general_indefinido: fuentes.subvGenIndefinido,
    horas_subvencion_general_plazo_fijo: fuentes.subvGenPlazoFijo,
    horas_sep_indefinido: fuentes.sepIndefinido,
    horas_sep_plazo_fijo: fuentes.sepPlazoFijo,
    horas_pie_indefinido: fuentes.pieIndefinido,
    horas_pie_plazo_fijo: fuentes.piePlazoFijo,
    horas_honorarios: fuentes.honorarios,
    es_dupla_psicosocial: Boolean(ast.esDuplaPsicosocial),
    es_equipo_pie: Boolean(ast.esEquipoPie),
    es_tecnico_parvulo: Boolean(ast.esTecnicoParvulo),
    es_auxiliar_servicio: Boolean(ast.esAuxiliarServicio),
    es_inspector_patio: Boolean(ast.esInspectorPatio),
    observaciones: ast.observaciones || null,
    activo: ast.activo !== false,
    horas_vigentes_anterior: ast.horasVigentesAnterior || 0,
    propuesta_gdp: ast.propuestaGdp || 'Continuidad',
    remuneracion_mensual_app: ast.remuneracionMensualApp || 0,
    fecha_inicio_contrato: sanitizeDbDate(ast.fechaInicioContrato) || '2026-03-01',
    fecha_termino_contrato: sanitizeDbDate(ast.fechaTerminoContrato) || null,
    accion_pme_sep: ast.accionPmeSep || null,
    horas_pro_retencion: ast.horasProRetencion || 0,
    descripcion_funcion_gdp: ast.descripcionFuncionGdp || null,
    estado_sancion_gdp: ast.estadoSancionGdp || 'Pendiente',
    horas_aprobadas_gdp: ast.horasAprobadasGdp || 0,
    situacion_final_gdp: ast.situacionFinalGdp || 'Vigente',
    observaciones_director: ast.observacionesDirector || null,
    observaciones_slep: ast.observacionesSlep || null,
    es_reemplazo: Boolean(ast.esReemplazo),
    reemplazo_de_run: ast.reemplazoDeRun || null,
    ...(ast.esVacanteNn !== undefined ? { es_vacante_nn: Boolean(ast.esVacanteNn) } : {}),
    ...(ast.tipoVacante ? { tipo_vacante: ast.tipoVacante } : {}),
    ...(ast.justificacionVacante ? { justificacion_vacante: ast.justificacionVacante } : {}),
    ...(ast.estadoNecesidad ? { estado_necesidad: ast.estadoNecesidad } : {}),
    ...(ast.motivoEstadoNecesidad ? { motivo_estado_necesidad: ast.motivoEstadoNecesidad } : {})
  };
}

export function mapAsistenteFromDb(row: any): AsistenteEducacion {
  const horasContratoAst = Number(row.horas_contrato || 0);
  const fuentes = normalizarFuentesFinanciamientoAsistente(
    horasContratoAst,
    Number(row.horas_subvencion_general_indefinido || 0),
    Number(row.horas_subvencion_general_plazo_fijo || 0),
    Number(row.horas_sep_indefinido || 0),
    Number(row.horas_sep_plazo_fijo || 0),
    Number(row.horas_pie_indefinido || 0),
    Number(row.horas_pie_plazo_fijo || 0),
    Number(row.horas_honorarios || 0)
  );
  return {
    id: row.id,
    rbd: row.rbd,
    periodo: Number(row.periodo || 2027),
    run: row.run,
    nombres: row.nombres,
    apellidos: row.apellidos,
    cargoFuncion: row.cargo_funcion,
    estamento: row.estamento,
    horasContrato: horasContratoAst,
    horasSubvencionGeneralIndefinido: fuentes.subvGenIndefinido,
    horasSubvencionGeneralPlazoFijo: fuentes.subvGenPlazoFijo,
    horasSepIndefinido: fuentes.sepIndefinido,
    horasSepPlazoFijo: fuentes.sepPlazoFijo,
    horasPieIndefinido: fuentes.pieIndefinido,
    horasPiePlazoFijo: fuentes.piePlazoFijo,
    horasHonorarios: fuentes.honorarios,
    esDuplaPsicosocial: Boolean(row.es_dupla_psicosocial),
    esEquipoPie: Boolean(row.es_equipo_pie),
    esTecnicoParvulo: Boolean(row.es_tecnico_parvulo),
    esAuxiliarServicio: Boolean(row.es_auxiliar_servicio),
    esInspectorPatio: Boolean(row.es_inspector_patio),
    observaciones: row.observaciones || undefined,
    activo: Boolean(row.activo),
    horasVigentesAnterior: Number(row.horas_vigentes_anterior || 0),
    propuestaGdp: row.propuesta_gdp || undefined,
    remuneracionMensualApp: Number(row.remuneracion_mensual_app || 0),
    fechaInicioContrato: row.fecha_inicio_contrato || undefined,
    fechaTerminoContrato: row.fecha_termino_contrato || undefined,
    accionPmeSep: row.accion_pme_sep || undefined,
    horasProRetencion: Number(row.horas_pro_retencion || 0),
    descripcionFuncionGdp: row.descripcion_funcion_gdp || undefined,
    estadoSancionGdp: row.estado_sancion_gdp || undefined,
    horasAprobadasGdp: Number(row.horas_aprobadas_gdp || 0),
    situacionFinalGdp: row.situacion_final_gdp || undefined,
    observacionesDirector: row.observaciones_director || undefined,
    observacionesSlep: row.observaciones_slep || undefined,
    esReemplazo: Boolean(row.es_reemplazo),
    reemplazoDeRun: row.reemplazo_de_run || undefined,
    esVacanteNn: Boolean(row.es_vacante_nn),
    tipoVacante: row.tipo_vacante ? (String(row.tipo_vacante) as AsistenteEducacion['tipoVacante']) : undefined,
    justificacionVacante: row.justificacion_vacante ? String(row.justificacion_vacante) : undefined,
    estadoNecesidad: row.estado_necesidad ? (String(row.estado_necesidad) as AsistenteEducacion['estadoNecesidad']) : undefined,
    motivoEstadoNecesidad: row.motivo_estado_necesidad ? String(row.motivo_estado_necesidad) : undefined
  };
}

/**
 * Servicio Central de Sincronización y Persistencia con Supabase PostgreSQL
 */
export class SupabaseDotacionService {
  // Banderas para rastrear soporte de columnas opcionales/nuevas en PostgreSQL
  private static soportaColumnasEstablecimientoVtf: boolean = true;
  private static soportaColumnasEstablecimientoMovilidad: boolean = true;
  private static soportaColumnaRequiereAutorizacion: boolean = false;
  private static soportaColumnasVacanteNn: boolean = true;
  private static soportaColumnasDocenteMovilidad: boolean = true;
  private static soportaColumnaHonorarios: boolean = true;

  private static esErrorColumnaFaltante(error: any): boolean {
    return Boolean(error) && (error.code === 'PGRST204' || error.code === '42703');
  }

  private static esErrorRls(error: any): boolean {
    if (!error) return false;
    const msg = String(error.message || error || '').toLowerCase();
    return error.code === '42501' || msg.includes('row-level security') || msg.includes('código rls 42501');
  }

  private static formatSupabaseError(contexto: string, error: any, rbds?: string[]): string {
    if (this.esErrorRls(error)) {
      const cleanRbds = Array.from(new Set((rbds || []).map(r => (r || '').trim()).filter(Boolean)));
      const rbdInfo =
        cleanRbds.length === 1
          ? `el establecimiento RBD ${cleanRbds[0]}`
          : cleanRbds.length > 1
            ? `los establecimientos (${cleanRbds.slice(0, 5).join(', ')}${cleanRbds.length > 5 ? ', ...' : ''})`
            : 'este establecimiento';
      return `Sin permisos de escritura en la nube para ${rbdInfo}. Verifique que el establecimiento pertenezca a su cartera o equipo supervisado en Usuarios y que no exista una Pausa UATP activa. (Código RLS 42501)`;
    }
    return `Error Supabase ${contexto}: ${error?.message || error}`;
  }

  private static stripDocenteVacanteNnColumns(row: Record<string, any>): Record<string, any> {
    const {
      es_vacante_nn: _ev,
      tipo_vacante: _tv,
      justificacion_vacante: _jv,
      origen_egreso_id: _oe,
      vacante_condicional: _vc,
      ...rest
    } = row;
    return rest;
  }

  private static stripDocenteMovilidadColumns(row: Record<string, any>): Record<string, any> {
    const {
      tramo_carrera_docente: _tcd,
      habilitacion_seremi_rbd: _hsr,
      habilitacion_seremi_asignatura: _hsa,
      ...rest
    } = row;
    return rest;
  }

  private static esErrorColumnaVacanteNn(error: any): boolean {
    if (!this.esErrorColumnaFaltante(error)) return false;
    const msg = String(error.message || '');
    return (
      msg.includes('es_vacante_nn') ||
      msg.includes('tipo_vacante') ||
      msg.includes('justificacion_vacante') ||
      msg.includes('origen_egreso_id') ||
      msg.includes('vacante_condicional')
    );
  }

  private static esErrorColumnaDocenteMovilidad(error: any): boolean {
    if (!this.esErrorColumnaFaltante(error)) return false;
    const msg = String(error.message || '');
    return (
      msg.includes('tramo_carrera_docente') ||
      msg.includes('habilitacion_seremi_rbd') ||
      msg.includes('habilitacion_seremi_asignatura')
    );
  }

  private static handleDocenteMissingColumnError(
    error: any
  ): ((row: Record<string, any>) => Record<string, any>) | null {
    if (!this.esErrorColumnaFaltante(error)) return null;
    const msg = String(error.message || '');
    if (msg.includes('requiere_autorizacion_docente') && this.soportaColumnaRequiereAutorizacion) {
      this.soportaColumnaRequiereAutorizacion = false;
      return ({ requiere_autorizacion_docente: _req, ...rest }) => rest;
    }
    if (this.esErrorColumnaVacanteNn(error) && this.soportaColumnasVacanteNn) {
      this.soportaColumnasVacanteNn = false;
      return row => this.stripDocenteVacanteNnColumns(row);
    }
    if (this.esErrorColumnaDocenteMovilidad(error) && this.soportaColumnasDocenteMovilidad) {
      this.soportaColumnasDocenteMovilidad = false;
      return row => this.stripDocenteMovilidadColumns(row);
    }
    return null;
  }

  private static payloadAsistente(ast: AsistenteEducacion): any {
    const p: any = mapAsistenteToDb(ast);
    if (!this.soportaColumnaHonorarios) delete p.horas_honorarios;
    return p;
  }

  private static esErrorColumnaHonorarios(error: any): boolean {
    return Boolean(error) && String(error.message || '').includes('horas_honorarios');
  }

  /**
   * Recupera TODAS las filas de una tabla en Supabase aplicando paginación exhaustiva
   * secuencial por bloques (range), evitando truncamiento al límite por defecto de PostgREST (1.000 filas).
   * Garantiza recuperar el 100% de la información remota sin importar cuántas filas existan.
   */
  static async fetchAllRows<T = any>(
    tableName: string,
    filterFn?: (query: any) => any,
    batchSize: number = 1000
  ): Promise<T[]> {
    if (!isSupabaseEnabled()) return [];
    let allRows: T[] = [];
    let from = 0;
    while (true) {
      let q = supabase.from(tableName).select('*').range(from, from + batchSize - 1);
      if (filterFn) {
        q = filterFn(q);
      }
      const { data, error } = await q;
      if (error) {
        console.error(`[SupabaseDotacionService] Error recuperando filas de ${tableName} [range ${from}..${from + batchSize - 1}]:`, error);
        throw error;
      }
      if (!data || data.length === 0) break;
      allRows = allRows.concat(data as T[]);
      if (data.length < batchSize) break;
      from += batchSize;
    }
    return allRows;
  }

  /**
   * Verifica que los establecimientos existan en la tabla remota `establecimientos`.
   * Si alguno falta, lo crea a partir del catálogo oficial SLEP para evitar violaciones de clave foránea.
   */
  /**
   * Garantiza que los establecimientos referenciados existan en Supabase antes de insertar registros dependientes.
   * IMPORTANTE: No crea colegios eliminados ni sintetiza colegios fantasma que no pertenezcan al catálogo SLEP oficial.
   */
  static async asegurarEstablecimientosExisten(rbds: string[]): Promise<void> {
    if (!isSupabaseEnabled() || !rbds.length) return;
    const cleanRbds = [...new Set(rbds.map(r => r ? r.trim() : '').filter(Boolean))];
    if (!cleanRbds.length) return;

    try {
      const { listarRbdsEliminados } = await import('../database/repositories/establecimientosRepo');
      const eliminados = await listarRbdsEliminados();

      // Filtrar RBDs que han sido eliminados expresamente por el Super Usuario
      const candidatos = cleanRbds.filter(r => !eliminados.has(r));
      if (!candidatos.length) return;

      const { data: existentes, error } = await supabase
        .from('establecimientos')
        .select('rbd')
        .in('rbd', candidatos);

      if (error) {
        console.warn('[SupabaseDotacionService] Aviso verificando establecimientos existentes:', error);
        return;
      }

      const existentesSet = new Set((existentes || []).map(e => String(e.rbd)));
      const faltantes = candidatos.filter(r => !existentesSet.has(r));

      // ÚNICAMENTE auto-crear si el colegio pertenece oficialmente al catálogo oficial SLEP.
      // NUNCA auto-crear colegios con nombres genéricos tipo 'ESTABLECIMIENTO RBD...' para evitar contaminación fantasma.
      const permitidosParaCrear = faltantes.filter(rbd => SLEP_VALLE_DIGUILLIN_SCHOOLS.some(s => s.rbd === rbd));

      if (permitidosParaCrear.length > 0) {
        const nuevosEstablecimientos: Establecimiento[] = permitidosParaCrear.map(rbd => {
          const info = SLEP_VALLE_DIGUILLIN_SCHOOLS.find(s => s.rbd === rbd)!;
          return {
            id: `est-${rbd}`,
            rbd,
            nombre: info.nombre,
            comuna: info.comuna || 'Chillán',
            regimen: 'JEC',
            porcentajePrioritarios: 75.0,
            director: info.director || undefined,
            asesorUatp: 'UATP SLEP Valle Diguillín'
          };
        });

        await this.guardarEstablecimientosBatch(nuevosEstablecimientos);
      }
    } catch (err) {
      if (this.esErrorRls(err)) {
        throw err;
      }
      console.warn('[SupabaseDotacionService] Error asegurando establecimientos:', err);
    }
  }

  private static stripEstablecimientoVtfColumns(row: Record<string, any>): Record<string, any> {
    const {
      tipo_perfil: _tp,
      codigo_junji: _cj,
      localidad: _loc,
      horario_apertura: _ha,
      horario_cierre: _hc,
      horario_extension_cierre: _he,
      ...rest
    } = row;
    return rest;
  }

  private static stripEstablecimientoMovilidadColumns(row: Record<string, any>): Record<string, any> {
    const {
      accesibilidad: _acc,
      condiciones_dificiles_pct: _cdp,
      ...rest
    } = row;
    return rest;
  }

  private static esErrorColumnaEstablecimientoMovilidad(error: any): boolean {
    if (!this.esErrorColumnaFaltante(error)) return false;
    const msg = String(error.message || '');
    return msg.includes('accesibilidad') || msg.includes('condiciones_dificiles_pct');
  }

  private static buildEstablecimientoPayload(est: Establecimiento): Record<string, any> {
    const payload = mapEstablecimientoToDb(est, this.soportaColumnasEstablecimientoMovilidad);
    return this.soportaColumnasEstablecimientoVtf ? payload : this.stripEstablecimientoVtfColumns(payload);
  }

  private static handleEstablecimientoMissingColumnError(
    error: any,
    strippedMovilidad: boolean,
    strippedVtf: boolean
  ): { strip: (row: Record<string, any>) => Record<string, any>; kind: 'movilidad' | 'vtf' } | null {
    if (!this.esErrorColumnaFaltante(error)) return null;
    if (this.esErrorColumnaEstablecimientoMovilidad(error) && !strippedMovilidad) {
      this.soportaColumnasEstablecimientoMovilidad = false;
      return { strip: r => this.stripEstablecimientoMovilidadColumns(r), kind: 'movilidad' };
    }
    if (!strippedVtf && this.soportaColumnasEstablecimientoVtf) {
      this.soportaColumnasEstablecimientoVtf = false;
      return { strip: r => this.stripEstablecimientoVtfColumns(r), kind: 'vtf' };
    }
    if (!strippedMovilidad && this.soportaColumnasEstablecimientoMovilidad) {
      this.soportaColumnasEstablecimientoMovilidad = false;
      return { strip: r => this.stripEstablecimientoMovilidadColumns(r), kind: 'movilidad' };
    }
    return null;
  }

  private static stripCursoVtfColumns(row: Record<string, any>): Record<string, any> {
    const {
      edad_meses_minima: _emin,
      edad_meses_maxima: _emax,
      codigo_grupo_jisc: _cg,
      horario_jornada: _hj,
      tiene_extension_horaria: _teh,
      matricula_extension: _me,
      jornada_nivel: _jn,
      ...rest
    } = row;
    return rest;
  }

  // Establecimientos
  static async guardarEstablecimiento(est: Establecimiento): Promise<void> {
    if (!isSupabaseEnabled()) return;
    let payload = this.buildEstablecimientoPayload(est);
    let strippedMovilidad = !this.soportaColumnasEstablecimientoMovilidad;
    let strippedVtf = !this.soportaColumnasEstablecimientoVtf;

    for (let attempt = 0; attempt < 3; attempt++) {
      const { error } = await supabase
        .from('establecimientos')
        .upsert(payload, { onConflict: 'rbd' });
      if (!error) return;

      const handler = this.handleEstablecimientoMissingColumnError(error, strippedMovilidad, strippedVtf);
      if (handler) {
        payload = handler.strip(payload);
        if (handler.kind === 'movilidad') strippedMovilidad = true;
        if (handler.kind === 'vtf') strippedVtf = true;
        continue;
      }

      console.error('Error Supabase guardarEstablecimiento:', error);
      throw new Error(this.formatSupabaseError('guardarEstablecimiento', error, [est.rbd]));
    }
  }

  static async guardarEstablecimientosBatch(establecimientos: Establecimiento[]): Promise<void> {
    if (!isSupabaseEnabled() || !establecimientos.length) return;
    const chunkSize = 250;
    for (let i = 0; i < establecimientos.length; i += chunkSize) {
      let chunk = establecimientos.slice(i, i + chunkSize).map(e => this.buildEstablecimientoPayload(e));
      let strippedMovilidad = !this.soportaColumnasEstablecimientoMovilidad;
      let strippedVtf = !this.soportaColumnasEstablecimientoVtf;

      for (let attempt = 0; attempt < 3; attempt++) {
        const { error } = await supabase
          .from('establecimientos')
          .upsert(chunk, { onConflict: 'rbd' });
        if (!error) break;

        const handler = this.handleEstablecimientoMissingColumnError(error, strippedMovilidad, strippedVtf);
        if (handler) {
          chunk = chunk.map(handler.strip);
          if (handler.kind === 'movilidad') strippedMovilidad = true;
          if (handler.kind === 'vtf') strippedVtf = true;
          continue;
        }

        console.error('Error Supabase guardarEstablecimientosBatch:', error);
        throw new Error(this.formatSupabaseError('guardarEstablecimientosBatch', error, establecimientos.map(e => e.rbd)));
      }
    }
  }

  static async obtenerEstablecimientos(): Promise<Establecimiento[]> {
    if (!isSupabaseEnabled()) return [];
    try {
      const rows = await this.fetchAllRows('establecimientos', q => q.order('nombre'));
      const { listarRbdsEliminados } = await import('../database/repositories/establecimientosRepo');
      const eliminados = await listarRbdsEliminados();
      return rows
        .map(mapEstablecimientoFromDb)
        .filter(e => !eliminados.has(e.rbd));
    } catch (error) {
      console.error('Error Supabase obtenerEstablecimientos:', error);
      return [];
    }
  }

  static async eliminarEstablecimiento(rbd: string): Promise<void> {
    if (!isSupabaseEnabled()) return;
    const clean = rbd.replace(/^est-/, '').trim();

    // 1. Registrar en lista de eliminados en Supabase para sincronización inter-usuarios
    try {
      await supabase.from('establecimientos_eliminados').upsert({
        rbd: clean,
        eliminado_por: 'Super Usuario',
        fecha: new Date().toISOString()
      }, { onConflict: 'rbd' });
    } catch {}

    // 2. Cascada relacional en Supabase para evitar errores de claves foráneas o datos huérfanos
    try {
      await Promise.allSettled([
        supabase.from('asignaciones_horarias').delete().eq('rbd', clean),
        supabase.from('asistentes_educacion').delete().eq('rbd', clean),
        supabase.from('docentes').delete().eq('rbd', clean),
        supabase.from('cursos_sae').delete().eq('rbd', clean),
        supabase.from('salas_infraestructura').delete().eq('rbd', clean),
        supabase.from('cartera_asesorias').delete().eq('rbd', clean)
      ]);
    } catch (errCascade) {
      console.warn('[SupabaseDotacionService] Aviso cascada al eliminar establecimiento:', errCascade);
    }

    // 3. Eliminar establecimiento
    const { error } = await supabase.from('establecimientos').delete().eq('rbd', clean);
    if (error) console.error('Error Supabase eliminarEstablecimiento:', error);
  }

  // Salas
  static async guardarSala(sala: SalaInfraestructura): Promise<void> {
    if (!isSupabaseEnabled()) return;
    await this.asegurarEstablecimientosExisten([sala.rbd]);
    const { error } = await supabase.from('salas_infraestructura').upsert(mapSalaToDb(sala), { onConflict: 'id' });
    if (error) {
      console.error('Error Supabase guardarSala:', error);
      throw new Error(this.formatSupabaseError('guardarSala', error, [sala.rbd]));
    }
  }

  static async eliminarSala(id: string): Promise<void> {
    if (!isSupabaseEnabled()) return;
    const { error } = await supabase.from('salas_infraestructura').delete().eq('id', id);
    if (error) console.error('Error Supabase eliminarSala:', error);
  }

  // Cursos
  static async guardarCurso(curso: CursoSae): Promise<void> {
    if (!isSupabaseEnabled()) return;
    await this.asegurarEstablecimientosExisten([curso.rbd]);
    const payload = mapCursoToDb(curso);
    let { error } = await supabase.from('cursos_sae').upsert(payload, { onConflict: 'id' });
    if (error?.code === 'PGRST204') {
      ({ error } = await supabase.from('cursos_sae').upsert(this.stripCursoVtfColumns(payload), { onConflict: 'id' }));
    }
    if (error) {
      console.error('Error Supabase guardarCurso:', error);
      throw new Error(this.formatSupabaseError('guardarCurso', error, [curso.rbd]));
    }
  }

  static async guardarCursosBatch(cursos: CursoSae[]): Promise<void> {
    if (!isSupabaseEnabled() || !cursos.length) return;
    await this.asegurarEstablecimientosExisten(cursos.map(c => c.rbd));
    const chunkSize = 250;
    for (let i = 0; i < cursos.length; i += chunkSize) {
      const chunk = cursos.slice(i, i + chunkSize).map(mapCursoToDb);
      let { error } = await supabase.from('cursos_sae').upsert(chunk, { onConflict: 'id' });
      if (error?.code === 'PGRST204') {
        ({ error } = await supabase.from('cursos_sae').upsert(chunk.map(r => this.stripCursoVtfColumns(r)), { onConflict: 'id' }));
      }
      if (error) {
        console.error('Error Supabase guardarCursosBatch:', error);
        throw new Error(this.formatSupabaseError('guardarCursosBatch', error, cursos.map(c => c.rbd)));
      }
    }
  }

  static async eliminarCurso(id: string): Promise<void> {
    if (!isSupabaseEnabled()) return;
    const { error } = await supabase.from('cursos_sae').delete().eq('id', id);
    if (error) console.error('Error Supabase eliminarCurso:', error);
  }

  // Docentes
  /**
   * Actualiza `establecimientos.updated_at` en Supabase para que otros clientes detecten
   * cambios en docentes, asignaciones o asistentes durante el chequeo condicional.
   */
  private static async marcarEstablecimientoActualizado(rbds: string[]): Promise<void> {
    if (!isSupabaseEnabled()) return;
    const unicos = Array.from(new Set(rbds.map(r => String(r || '').trim()).filter(Boolean)));
    if (unicos.length === 0) return;
    try {
      await supabase
        .from('establecimientos')
        .update({ updated_at: new Date().toISOString() })
        .in('rbd', unicos);
    } catch {
      // No bloquear la escritura principal si el timestamp no se pudo actualizar
    }
  }

  static async guardarDocente(docente: Docente): Promise<void> {
    if (!isSupabaseEnabled()) return;
    await this.asegurarEstablecimientosExisten([docente.rbd]);

    let payload = mapDocenteToDb(
      docente,
      this.soportaColumnaRequiereAutorizacion,
      this.soportaColumnasVacanteNn,
      this.soportaColumnasDocenteMovilidad
    );

    const maxAttempts = 4;
    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      const { error } = await supabase.from('docentes').upsert(payload, { onConflict: 'id' });
      if (!error) {
        await this.marcarEstablecimientoActualizado([docente.rbd]);
        return;
      }

      if (attempt < maxAttempts - 1) {
        const stripper = this.handleDocenteMissingColumnError(error);
        if (stripper) {
          payload = stripper(payload);
          continue;
        }
      }
      console.error('[SupabaseDotacionService] Error guardarDocente:', error);
      throw new Error(this.formatSupabaseError('guardarDocente', error, [docente.rbd]));
    }
  }

  static async guardarDocentesBatch(docentesEntrada: Docente[]): Promise<void> {
    if (!isSupabaseEnabled() || !docentesEntrada.length) return;
    const docentes = deduplicarPorId(docentesEntrada);
    await this.asegurarEstablecimientosExisten(docentes.map(d => d.rbd));

    const chunkSize = 250;
    const maxAttempts = 4;
    for (let i = 0; i < docentes.length; i += chunkSize) {
      const slice = docentes.slice(i, i + chunkSize);
      let chunk: Record<string, any>[] = slice.map(d =>
        mapDocenteToDb(
          d,
          this.soportaColumnaRequiereAutorizacion,
          this.soportaColumnasVacanteNn,
          this.soportaColumnasDocenteMovilidad
        )
      );

      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const { error } = await supabase.from('docentes').upsert(chunk, { onConflict: 'id' });
        if (!error) break;

        if (attempt < maxAttempts - 1) {
          const stripper = this.handleDocenteMissingColumnError(error);
          if (stripper) {
            chunk = chunk.map(stripper);
            continue;
          }
        }
        console.error('[SupabaseDotacionService] Error guardarDocentesBatch:', error);
        throw new Error(this.formatSupabaseError('guardarDocentesBatch', error, slice.map(d => d.rbd)));
      }
    }
    await this.marcarEstablecimientoActualizado(docentes.map(d => d.rbd));
  }

  static async eliminarDocente(id: string): Promise<void> {
    if (!isSupabaseEnabled()) return;
    const { data, error } = await supabase.from('docentes').delete().eq('id', id).select('rbd');
    if (error) {
      console.error('Error Supabase eliminarDocente:', error);
    } else if (data && data.length > 0) {
      await this.marcarEstablecimientoActualizado(data.map((r: any) => r.rbd));
    }
  }

  // Asignaciones Horarias
  static async guardarAsignacion(asignacion: AsignacionHoraria): Promise<void> {
    if (!isSupabaseEnabled()) return;
    await this.asegurarEstablecimientosExisten([asignacion.rbd]);
    const { error } = await supabase.from('asignaciones_horarias').upsert(mapAsignacionToDb(asignacion), { onConflict: 'id' });
    if (error) {
      console.error('Error Supabase guardarAsignacion:', error);
      throw new Error(this.formatSupabaseError('guardarAsignacion', error, [asignacion.rbd]));
    }
    await this.marcarEstablecimientoActualizado([asignacion.rbd]);
  }

  static async guardarAsignacionesBatch(asignaciones: AsignacionHoraria[]): Promise<void> {
    if (!isSupabaseEnabled() || !asignaciones.length) return;
    await this.asegurarEstablecimientosExisten(asignaciones.map(a => a.rbd));
    const chunkSize = 250;
    for (let i = 0; i < asignaciones.length; i += chunkSize) {
      const chunk = asignaciones.slice(i, i + chunkSize).map(mapAsignacionToDb);
      const { error } = await supabase.from('asignaciones_horarias').upsert(chunk, { onConflict: 'id' });
      if (error) {
        console.error('Error Supabase guardarAsignacionesBatch:', error);
        throw new Error(this.formatSupabaseError('guardarAsignacionesBatch', error, asignaciones.map(a => a.rbd)));
      }
    }
    await this.marcarEstablecimientoActualizado(asignaciones.map(a => a.rbd));
  }

  static async eliminarAsignacion(id: string): Promise<void> {
    if (!isSupabaseEnabled()) return;
    const { data, error } = await supabase.from('asignaciones_horarias').delete().eq('id', id).select('rbd');
    if (error) {
      console.error('Error Supabase eliminarAsignacion:', error);
      throw new Error(this.formatSupabaseError('eliminarAsignacion', error, []));
    }
    if (data && data.length > 0) {
      await this.marcarEstablecimientoActualizado(data.map((r: any) => r.rbd));
    }
  }

  // Asistentes de la Educación
  static async guardarAsistente(asistente: AsistenteEducacion): Promise<void> {
    if (!isSupabaseEnabled()) return;
    await this.asegurarEstablecimientosExisten([asistente.rbd]);
    let { error } = await supabase.from('asistentes_educacion').upsert(this.payloadAsistente(asistente), { onConflict: 'id' });
    if (error && this.soportaColumnaHonorarios && this.esErrorColumnaHonorarios(error)) {
      console.warn('[SupabaseDotacionService] Columna horas_honorarios ausente en Supabase. Aplique la migración 20261102182500_add_horas_honorarios.sql. Reintentando sin la columna.');
      this.soportaColumnaHonorarios = false;
      ({ error } = await supabase.from('asistentes_educacion').upsert(this.payloadAsistente(asistente), { onConflict: 'id' }));
    }
    if (error) {
      console.error('Error Supabase guardarAsistente:', error);
      throw new Error(`Error Supabase guardarAsistente: ${error.message}`);
    }
  }

  static async guardarAsistentesBatch(asistentesEntrada: AsistenteEducacion[]): Promise<void> {
    if (!isSupabaseEnabled() || !asistentesEntrada.length) return;
    const asistentes = deduplicarPorId(asistentesEntrada);
    await this.asegurarEstablecimientosExisten(asistentes.map(a => a.rbd));
    const chunkSize = 250;
    for (let i = 0; i < asistentes.length; i += chunkSize) {
      const slice = asistentes.slice(i, i + chunkSize);
      let { error } = await supabase.from('asistentes_educacion').upsert(slice.map(a => this.payloadAsistente(a)), { onConflict: 'id' });
      if (error && this.soportaColumnaHonorarios && this.esErrorColumnaHonorarios(error)) {
        console.warn('[SupabaseDotacionService] Columna horas_honorarios ausente en Supabase. Aplique la migración 20261102182500_add_horas_honorarios.sql. Reintentando sin la columna.');
        this.soportaColumnaHonorarios = false;
        ({ error } = await supabase.from('asistentes_educacion').upsert(slice.map(a => this.payloadAsistente(a)), { onConflict: 'id' }));
      }
      if (error) {
        console.error('Error Supabase guardarAsistentesBatch:', error);
        throw new Error(`Error Supabase guardarAsistentesBatch: ${error.message}`);
      }
    }
  }

  static async eliminarAsistente(id: string): Promise<void> {
    if (!isSupabaseEnabled()) return;
    const { error } = await supabase.from('asistentes_educacion').delete().eq('id', id);
    if (error) console.error('Error Supabase eliminarAsistente:', error);
  }

  static async limpiarAsignacionesDeColegio(rbd: string, periodo: number = 2027): Promise<void> {
    if (!isSupabaseEnabled()) return;
    const cleanRbd = rbd.trim();
    await supabase
      .from('asignaciones_horarias')
      .delete()
      .eq('rbd', cleanRbd)
      .eq('periodo', periodo);
    await this.marcarEstablecimientoActualizado([cleanRbd]);
  }

  static async eliminarAsistentesColegioPeriodo(rbd: string, periodo: number = 2027): Promise<void> {
    if (!isSupabaseEnabled()) return;
    const cleanRbd = rbd.trim();
    await supabase
      .from('asistentes_educacion')
      .delete()
      .eq('rbd', cleanRbd)
      .eq('periodo', periodo);
  }

  static async borrarDotacionPeriodo(periodo: number, rbd?: string): Promise<void> {
    if (!isSupabaseEnabled()) return;
    let qAsig = supabase.from('asignaciones_horarias').delete().eq('periodo', periodo);
    let qCur = supabase.from('cursos_sae').delete().eq('periodo', periodo);
    let qDoc = supabase.from('docentes').delete().eq('periodo', periodo);
    let qAst = supabase.from('asistentes_educacion').delete().eq('periodo', periodo);

    if (rbd) {
      const cleanRbd = rbd.trim();
      qAsig = qAsig.eq('rbd', cleanRbd);
      qCur = qCur.eq('rbd', cleanRbd);
      qDoc = qDoc.eq('rbd', cleanRbd);
      qAst = qAst.eq('rbd', cleanRbd);
    }

    await qAsig;
    await qCur;
    await qDoc;
    await qAst;
  }

  /**
   * Obtiene la dotación completa de un RBD y Periodo desde Supabase
   */
  static async obtenerDotacionColegio(rbd: string, periodo: number = 2027) {
    if (!isSupabaseEnabled()) {
      return { establecimiento: null, cursos: [], docentes: [], asignaciones: [], asistentes: [] };
    }
    const cleanRbd = rbd.trim();

    const [estRes, cursosRows, docRows, asigRows, astRows] = await Promise.all([
      supabase.from('establecimientos').select('*').eq('rbd', cleanRbd).maybeSingle(),
      this.fetchAllRows('cursos_sae', q => q.eq('rbd', cleanRbd).eq('periodo', periodo)),
      this.fetchAllRows('docentes', q => q.eq('rbd', cleanRbd).eq('periodo', periodo)),
      this.fetchAllRows('asignaciones_horarias', q => q.eq('rbd', cleanRbd).eq('periodo', periodo)),
      this.fetchAllRows('asistentes_educacion', q => q.eq('rbd', cleanRbd).eq('periodo', periodo))
    ]);

    return {
      establecimiento: estRes.data ? mapEstablecimientoFromDb(estRes.data) : null,
      cursos: cursosRows.map(mapCursoFromDb),
      docentes: docRows.map(mapDocenteFromDb),
      asignaciones: asigRows.map(mapAsignacionFromDb),
      asistentes: astRows.map(mapAsistenteFromDb)
    };
  }

  /**
   * Guarda y sincroniza selectivamente en Supabase los apartados específicos de un colegio,
   * permitiendo a múltiples usuarios trabajar en la misma escuela sin sobrescribir
   * el trabajo que otros realizaron en otras secciones (p. ej., un usuario en Asistentes
   * y otro en Docentes o Cursos).
   */
  static async sincronizarApartadoColegioASupabase(
    rbd: string,
    periodo: number = 2027,
    apartados: Array<'docentes' | 'asistentes' | 'cursos' | 'salas' | 'asignaciones' | 'establecimiento'>
  ): Promise<{
    establecimientoActualizado: boolean;
    salasSincronizadas: number;
    cursosSincronizados: number;
    docentesSincronizados: number;
    asignacionesSincronizadas: number;
    asistentesSincronizados: number;
  }> {
    if (!isSupabaseEnabled()) {
      throw new Error('Supabase no está configurado o no está disponible.');
    }
    const cleanRbd = rbd.trim();
    if (!cleanRbd) throw new Error('RBD de colegio inválido');

    const result = {
      establecimientoActualizado: false,
      salasSincronizadas: 0,
      cursosSincronizados: 0,
      docentesSincronizados: 0,
      asignacionesSincronizadas: 0,
      asistentesSincronizados: 0
    };

    if (apartados.includes('establecimiento')) {
      const { obtenerEstablecimientoPorRbd } = await import('../database/repositories/establecimientosRepo');
      const est = await obtenerEstablecimientoPorRbd(cleanRbd);
      if (est) {
        await this.guardarEstablecimiento(est);
        result.establecimientoActualizado = true;
      }
    }

    if (apartados.includes('salas')) {
      const { listarSalas } = await import('../database/repositories/salasRepo');
      const salas = await listarSalas(cleanRbd);
      if (salas.length) {
        for (const s of salas) {
          await this.guardarSala({ ...s, rbd: cleanRbd });
        }
      }
      result.salasSincronizadas = salas.length;
    }

    if (apartados.includes('cursos')) {
      const { listarCursos } = await import('../database/repositories/cursosRepo');
      const cursos = await listarCursos(cleanRbd, periodo);
      if (cursos.length) {
        await this.guardarCursosBatch(cursos.map(c => ({ ...c, rbd: cleanRbd, periodo })));
      }
      result.cursosSincronizados = cursos.length;
    }

    if (apartados.includes('docentes')) {
      const { listarDocentes } = await import('../database/repositories/docentesRepo');
      const docentes = await listarDocentes(cleanRbd, periodo);
      if (docentes.length) {
        await this.guardarDocentesBatch(docentes.map(d => ({ ...d, rbd: cleanRbd, periodo })));
      }
      result.docentesSincronizados = docentes.length;
    }

    if (apartados.includes('asignaciones')) {
      const { listarAsignaciones } = await import('../database/repositories/asignacionesRepo');
      const asignaciones = await listarAsignaciones(cleanRbd, periodo);
      if (asignaciones.length) {
        await this.guardarAsignacionesBatch(asignaciones.map(a => ({ ...a, rbd: cleanRbd, periodo })));
      }
      result.asignacionesSincronizadas = asignaciones.length;
    }

    if (apartados.includes('asistentes')) {
      const { listarAsistentes } = await import('../database/repositories/asistentesRepo');
      const asistentes = await listarAsistentes(cleanRbd, periodo);
      if (asistentes.length) {
        await this.guardarAsistentesBatch(asistentes.map(ast => ({ ...ast, rbd: cleanRbd, periodo })));
      }
      result.asistentesSincronizados = asistentes.length;
    }

    // Actualizar updated_at del establecimiento para notificar a otras sesiones de la modificación
    const nowIso = new Date().toISOString();
    try {
      await supabase.from('establecimientos').update({ updated_at: nowIso }).eq('rbd', cleanRbd);
      if (typeof window !== 'undefined') {
        localStorage.setItem(`slep_last_sync_v2_${cleanRbd}_${periodo}`, nowIso);
      }
    } catch (_) {}

    return result;
  }

  /**
   * Guarda y sincroniza en Supabase EXCLUSIVAMENTE la escuela/RBD activa en el periodo dado.
   * Diseñado para trabajo concurrente multi-usuario: no toca ni sobrescribe datos de otras escuelas.
   */
  static async sincronizarColegioASupabase(
    rbd: string,
    periodo: number = 2027
  ): Promise<{
    establecimientoActualizado: boolean;
    salasSincronizadas: number;
    cursosSincronizados: number;
    docentesSincronizados: number;
    asignacionesSincronizadas: number;
    asistentesSincronizados: number;
  }> {
    if (!isSupabaseEnabled()) {
      throw new Error('Supabase no está configurado o no está disponible.');
    }
    const cleanRbd = rbd.trim();
    if (!cleanRbd) throw new Error('RBD de colegio inválido');

    const { getDb } = await import('../database/dbCore');
    const { obtenerEstablecimientoPorRbd } = await import('../database/repositories/establecimientosRepo');
    const { listarSalas } = await import('../database/repositories/salasRepo');
    const { listarCursos } = await import('../database/repositories/cursosRepo');
    const { listarDocentes } = await import('../database/repositories/docentesRepo');
    const { listarAsignaciones } = await import('../database/repositories/asignacionesRepo');
    const { listarAsistentes } = await import('../database/repositories/asistentesRepo');

    // 1. Obtener datos locales estrictamente limitados a este RBD y Periodo
    const est = await obtenerEstablecimientoPorRbd(cleanRbd);
    const salas = await listarSalas(cleanRbd);
    const cursos = await listarCursos(cleanRbd, periodo);
    const docentes = await listarDocentes(cleanRbd, periodo);
    const asignaciones = await listarAsignaciones(cleanRbd, periodo);
    const asistentes = await listarAsistentes(cleanRbd, periodo);

    // 2. Persistir Establecimiento si existe
    if (est) {
      await this.guardarEstablecimiento(est);
    }

    // 3. Persistir Salas de esta escuela
    if (salas.length) {
      for (const s of salas) {
        await this.guardarSala({ ...s, rbd: cleanRbd });
      }
    }

    // 4. Persistir Cursos de esta escuela
    if (cursos.length) {
      await this.guardarCursosBatch(cursos.map(c => ({ ...c, rbd: cleanRbd, periodo })));
    }

    // 5. Persistir Docentes de esta escuela
    if (docentes.length) {
      await this.guardarDocentesBatch(docentes.map(d => ({ ...d, rbd: cleanRbd, periodo })));
    }

    // 6. Persistir Asignaciones Horarias de esta escuela
    if (asignaciones.length) {
      await this.guardarAsignacionesBatch(asignaciones.map(a => ({ ...a, rbd: cleanRbd, periodo })));
    }

    // 7. Persistir Asistentes de la Educación de esta escuela
    if (asistentes.length) {
      await this.guardarAsistentesBatch(asistentes.map(ast => ({ ...ast, rbd: cleanRbd, periodo })));
    }

    // Actualizar updated_at del establecimiento para notificar a otras sesiones
    const nowIso = new Date().toISOString();
    try {
      await supabase.from('establecimientos').update({ updated_at: nowIso }).eq('rbd', cleanRbd);
      if (typeof window !== 'undefined') {
        localStorage.setItem(`slep_last_sync_v2_${cleanRbd}_${periodo}`, nowIso);
      }
    } catch (_) {}

    return {
      establecimientoActualizado: Boolean(est),
      salasSincronizadas: salas.length,
      cursosSincronizados: cursos.length,
      docentesSincronizados: docentes.length,
      asignacionesSincronizadas: asignaciones.length,
      asistentesSincronizados: asistentes.length
    };
  }

  /**
   * Descarga la dotación completa de un RBD y Periodo desde Supabase PostgreSQL
   * e hidrata de forma atómica la base de datos local SQLite (IndexedDB).
   * Opcionalmente permite filtrar solo apartados específicos para no sobrescribir
   * el trabajo local en curso de otras pestañas.
   * Soporta Conditional Fetching (forceSync = false) para no transferir datos si la copia local ya está al día.
   */
  /**
   * Sincroniza únicamente el catálogo de establecimientos y la lista de eliminados desde la nube.
   * Si `esAlcanceGlobal` es true y la nube devuelve >= 100 establecimientos, ejecuta Diff & Prune
   * local eliminando colegios fantasma que ya no existen en Supabase.
   */
  static async sincronizarCatalogoEstablecimientosDesdeNube(
    esAlcanceGlobal: boolean = false
  ): Promise<{ sincronizados: number; eliminadosPurgados: number }> {
    if (!isSupabaseEnabled()) {
      return { sincronizados: 0, eliminadosPurgados: 0 };
    }

    const { listarRbdsEliminados, registrarRbdEliminado, guardarEstablecimiento } = await import(
      '../database/repositories/establecimientosRepo'
    );
    const { getDb, persistDb } = await import('../database/dbCore');
    const db = await getDb();

    // 1. Consultar y aplicar lista remota de establecimientos eliminados
    const eliminadosSet = await listarRbdsEliminados();
    let eliminadosPurgados = 0;

    try {
      const { data: delData } = await supabase.from('establecimientos_eliminados').select('rbd');
      if (delData && delData.length) {
        for (const d of delData) {
          const remRbd = String(d.rbd || '').trim();
          if (remRbd) {
            eliminadosSet.add(remRbd);
            await registrarRbdEliminado(remRbd, 'Sincronizacion Remota');
          }
        }
      }
    } catch {}

    // 2. Descargar catálogo de establecimientos desde Supabase
    const estRows = await this.fetchAllRows('establecimientos');

    let sincronizados = 0;
    const rbdsValidosRemotos = new Set<string>();

    db.run('PRAGMA foreign_keys = OFF;');
    try {
      // Purgar localmente todos los RBDs marcados como eliminados
      for (const delRbd of eliminadosSet) {
        db.run('DELETE FROM asignaciones_horarias WHERE rbd = ?', [delRbd]);
        db.run('DELETE FROM docentes WHERE rbd = ?', [delRbd]);
        db.run('DELETE FROM cursos_sae WHERE rbd = ?', [delRbd]);
        db.run('DELETE FROM asistentes_educacion WHERE rbd = ?', [delRbd]);
        db.run('DELETE FROM salas_infraestructura WHERE rbd = ?', [delRbd]);
        const resAntes = db.exec('SELECT COUNT(*) FROM establecimientos WHERE rbd = ?', [delRbd]);
        const existia = resAntes.length && Number(resAntes[0].values[0]?.[0] || 0) > 0;
        if (existia) {
          db.run('DELETE FROM establecimientos WHERE rbd = ?', [delRbd]);
          eliminadosPurgados++;
        }
      }

      // Guardar establecimientos válidos sin desmarcar eliminados (skipCloudSync = true)
      for (const row of estRows) {
        const rbdClean = String(row.rbd || '').trim();
        if (!rbdClean || eliminadosSet.has(rbdClean)) continue;

        if (
          row.nombre &&
          String(row.nombre).startsWith('ESTABLECIMIENTO RBD') &&
          !SLEP_VALLE_DIGUILLIN_SCHOOLS.some(s => s.rbd === rbdClean)
        ) {
          continue;
        }

        rbdsValidosRemotos.add(rbdClean);
        await guardarEstablecimiento(mapEstablecimientoFromDb(row), true);
        sincronizados++;
      }

      // 3. Diff & Prune global (evita colegios fantasma acumulados en IndexedDB)
      if (esAlcanceGlobal && estRows.length >= 100) {
        const localRes = db.exec('SELECT rbd FROM establecimientos');
        if (localRes.length && localRes[0].values.length) {
          for (const row of localRes[0].values) {
            const localRbd = String(row[0] || '').trim();
            if (!localRbd || rbdsValidosRemotos.has(localRbd)) continue;
            db.run('DELETE FROM asignaciones_horarias WHERE rbd = ?', [localRbd]);
            db.run('DELETE FROM docentes WHERE rbd = ?', [localRbd]);
            db.run('DELETE FROM cursos_sae WHERE rbd = ?', [localRbd]);
            db.run('DELETE FROM asistentes_educacion WHERE rbd = ?', [localRbd]);
            db.run('DELETE FROM salas_infraestructura WHERE rbd = ?', [localRbd]);
            db.run('DELETE FROM establecimientos WHERE rbd = ?', [localRbd]);
            eliminadosPurgados++;
          }
        }
      }
    } finally {
      db.run('PRAGMA foreign_keys = ON;');
    }

    await persistDb(true);
    return { sincronizados, eliminadosPurgados };
  }

  static async descargarEIntegrarColegioDesdeSupabase(
    rbd: string,
    periodo: number = 2027,
    apartados?: Array<'docentes' | 'asistentes' | 'cursos' | 'salas' | 'asignaciones' | 'establecimiento'>,
    forceSync: boolean = false,
    forzar: boolean = false
  ): Promise<{
    hayDatosRemotos: boolean;
    sinCambiosRemotos?: boolean;
    establecimientoActualizado: boolean;
    salasDescargadas: number;
    cursosDescargados: number;
    docentesDescargados: number;
    asignacionesDescargadas: number;
    asistentesDescargados: number;
  }> {
    if (!isSupabaseEnabled()) {
      return {
        hayDatosRemotos: false,
        sinCambiosRemotos: true,
        establecimientoActualizado: false,
        salasDescargadas: 0,
        cursosDescargados: 0,
        docentesDescargados: 0,
        asignacionesDescargadas: 0,
        asistentesDescargados: 0
      };
    }
    const cleanRbd = rbd.trim();
    if (!cleanRbd) throw new Error('RBD de colegio inválido');

    // Verificar si el colegio fue eliminado por el Super Usuario para no re-descargarlo
    const { esRbdEliminado } = await import('../database/repositories/establecimientosRepo');
    if (await esRbdEliminado(cleanRbd)) {
      console.log(`[SupabaseDotacionService] Omitiendo descarga de colegio eliminado: ${cleanRbd}`);
      return {
        hayDatosRemotos: false,
        sinCambiosRemotos: true,
        establecimientoActualizado: false,
        salasDescargadas: 0,
        cursosDescargados: 0,
        docentesDescargados: 0,
        asignacionesDescargadas: 0,
        asistentesDescargados: 0
      };
    }

    const incluyeTodos = !apartados || apartados.length === 0;

    // Conditional Fetching de Alto Rendimiento:
    // Si no se fuerza la descarga y se solicita el colegio completo, verificar si updated_at cambió en la nube
    if (!forceSync && !forzar && incluyeTodos) {
      try {
        const { data: checkRow } = await supabase
          .from('establecimientos')
          .select('updated_at')
          .eq('rbd', cleanRbd)
          .maybeSingle();

        const localSyncKey = `slep_last_sync_v2_${cleanRbd}_${periodo}`;
        const lastLocalSync = typeof window !== 'undefined' ? localStorage.getItem(localSyncKey) : null;

        if (checkRow?.updated_at && lastLocalSync) {
          const remoteTime = new Date(checkRow.updated_at).getTime();
          const localTime = new Date(lastLocalSync).getTime();
          if (localTime >= remoteTime) {
            return {
              hayDatosRemotos: false,
              sinCambiosRemotos: true,
              establecimientoActualizado: false,
              salasDescargadas: 0,
              cursosDescargados: 0,
              docentesDescargados: 0,
              asignacionesDescargadas: 0,
              asistentesDescargados: 0
            };
          }
        }
      } catch (errCheck) {
        console.warn('[descargarEIntegrarColegioDesdeSupabase] Fallback chequeo condicional:', errCheck);
      }
    }

    const fetchEst = incluyeTodos || apartados.includes('establecimiento');
    const fetchSalas = incluyeTodos || apartados.includes('salas');
    const fetchCursos = incluyeTodos || apartados.includes('cursos');
    const fetchDoc = incluyeTodos || apartados.includes('docentes');
    const fetchAsig = incluyeTodos || apartados.includes('asignaciones');
    const fetchAst = incluyeTodos || apartados.includes('asistentes');

    // 1. Consultar datos en Supabase según los apartados solicitados
    const [estRes, salasData, cursosData, docData, asigData, astData] = await Promise.all([
      fetchEst ? supabase.from('establecimientos').select('*').eq('rbd', cleanRbd).maybeSingle() : Promise.resolve({ data: null }),
      fetchSalas ? this.fetchAllRows('salas_infraestructura', q => q.eq('rbd', cleanRbd)) : Promise.resolve([]),
      fetchCursos ? this.fetchAllRows('cursos_sae', q => q.eq('rbd', cleanRbd).eq('periodo', periodo)) : Promise.resolve([]),
      fetchDoc ? this.fetchAllRows('docentes', q => q.eq('rbd', cleanRbd).eq('periodo', periodo)) : Promise.resolve([]),
      fetchAsig ? this.fetchAllRows('asignaciones_horarias', q => q.eq('rbd', cleanRbd).eq('periodo', periodo)) : Promise.resolve([]),
      fetchAst ? this.fetchAllRows('asistentes_educacion', q => q.eq('rbd', cleanRbd).eq('periodo', periodo)) : Promise.resolve([])
    ]);

    const tieneRegistros = Boolean(
      cursosData.length > 0 ||
      docData.length > 0 ||
      asigData.length > 0 ||
      astData.length > 0 ||
      salasData.length > 0
    );

    if (!tieneRegistros && !estRes.data) {
      return {
        hayDatosRemotos: false,
        establecimientoActualizado: false,
        salasDescargadas: 0,
        cursosDescargados: 0,
        docentesDescargados: 0,
        asignacionesDescargadas: 0,
        asistentesDescargados: 0
      };
    }

    // 2. Importar repositorios locales
    const { guardarEstablecimiento } = await import('../database/repositories/establecimientosRepo');
    const { guardarSalasBatch } = await import('../database/repositories/salasRepo');
    const { guardarCursosBatch } = await import('../database/repositories/cursosRepo');
    const { guardarDocentesBatch } = await import('../database/repositories/docentesRepo');
    const { guardarAsignacionesBatch } = await import('../database/repositories/asignacionesRepo');
    const { guardarAsistentesBatch } = await import('../database/repositories/asistentesRepo');
    const { getDb, persistDb } = await import('../database/dbCore');
    const db = await getDb();

    let estActualizado = false;
    let salasCount = 0;
    let cursosCount = 0;
    let docCount = 0;
    let asigCount = 0;
    let astCount = 0;

    // Desactivamos temporalmente las foreign keys durante la hidratación masiva desde la nube
    // para evitar fallos de orden referencial o asignaciones huérfanas históricas.
    db.run('PRAGMA foreign_keys = OFF;');

    try {
      // 3. Integrar Establecimiento (skipCloudSync = true para evitar bucles de re-subida)
      if (fetchEst && estRes.data) {
        const estObj = mapEstablecimientoFromDb(estRes.data);
        await guardarEstablecimiento(estObj, true);
        estActualizado = true;
      }

      // 4. Integrar Salas con Diff & Prune (eliminar de SQLite salas que ya no existan en Supabase)
      if (fetchSalas) {
        const remoteSalaIds = salasData.map(r => r.id).filter(Boolean);
        if (remoteSalaIds.length > 0) {
          const placeholders = remoteSalaIds.map(() => '?').join(',');
          db.run(`DELETE FROM salas_infraestructura WHERE rbd = ? AND id NOT IN (${placeholders})`, [cleanRbd, ...remoteSalaIds]);
        } else {
          db.run('DELETE FROM salas_infraestructura WHERE rbd = ?', [cleanRbd]);
        }
        if (salasData.length > 0) {
          const salasObj = salasData.map(mapSalaFromDb);
          await guardarSalasBatch(salasObj, true);
          salasCount = salasObj.length;
        }
      }

      // 5. Integrar Cursos con Diff & Prune (eliminar de SQLite cursos que ya no existan en Supabase)
      if (fetchCursos) {
        const remoteCursoIds = cursosData.map(r => r.id).filter(Boolean);
        if (remoteCursoIds.length > 0) {
          const placeholders = remoteCursoIds.map(() => '?').join(',');
          db.run(`DELETE FROM cursos_sae WHERE rbd = ? AND periodo = ? AND id NOT IN (${placeholders})`, [cleanRbd, periodo, ...remoteCursoIds]);
        } else {
          db.run('DELETE FROM cursos_sae WHERE rbd = ? AND periodo = ?', [cleanRbd, periodo]);
        }
        if (cursosData.length > 0) {
          const cursosObj = cursosData.map(mapCursoFromDb);
          await guardarCursosBatch(cursosObj, true);
          cursosCount = cursosObj.length;
        }
      }

      // 6. Integrar Docentes con Diff & Prune (eliminar de SQLite docentes que ya no existan en Supabase)
      if (fetchDoc) {
        const remoteDocIds = docData.map(r => r.id).filter(Boolean);
        if (remoteDocIds.length > 0) {
          const placeholders = remoteDocIds.map(() => '?').join(',');
          db.run(`DELETE FROM docentes WHERE rbd = ? AND periodo = ? AND id NOT IN (${placeholders})`, [cleanRbd, periodo, ...remoteDocIds]);
        } else {
          db.run('DELETE FROM docentes WHERE rbd = ? AND periodo = ?', [cleanRbd, periodo]);
        }
        if (docData.length > 0) {
          const docentesObj = docData.map(mapDocenteFromDb);
          await guardarDocentesBatch(docentesObj, true);
          docCount = docentesObj.length;
        }
      }

      // 7. Integrar Asignaciones con Diff & Prune (eliminar de SQLite asignaciones que ya no existan en Supabase)
      if (fetchAsig) {
        const remoteAsigIds = asigData.map(r => r.id).filter(Boolean);
        if (remoteAsigIds.length > 0) {
          const placeholders = remoteAsigIds.map(() => '?').join(',');
          db.run(`DELETE FROM asignaciones_horarias WHERE rbd = ? AND periodo = ? AND id NOT IN (${placeholders})`, [cleanRbd, periodo, ...remoteAsigIds]);
        } else {
          db.run('DELETE FROM asignaciones_horarias WHERE rbd = ? AND periodo = ?', [cleanRbd, periodo]);
        }
        if (asigData.length > 0) {
          const asigsObj = asigData.map(mapAsignacionFromDb);
          await guardarAsignacionesBatch(asigsObj, true);
          asigCount = asigsObj.length;
        }
      }

      // 8. Integrar Asistentes (con reemplazar = true que ya ejecuta su propia purga)
      if (fetchAst) {
        if (astData.length > 0) {
          const asistentesObj = astData.map(mapAsistenteFromDb);
          await guardarAsistentesBatch(asistentesObj, cleanRbd, periodo, true, true);
          astCount = asistentesObj.length;
        } else {
          db.run('DELETE FROM asistentes_educacion WHERE rbd = ? AND periodo = ?', [cleanRbd, periodo]);
        }
      }

      // 9. Saneamiento de integridad referencial: purgar asignaciones huérfanas en SQLite
      // que apunten a cursos o docentes inexistentes tras la sincronización (preservando talleres transversales / sin curso)
      db.run(
        `DELETE FROM asignaciones_horarias 
         WHERE rbd = ? AND periodo = ? 
           AND (
             (curso_id IS NOT NULL AND curso_id NOT IN ('TRANSVERSAL', 'SIN_CURSO', '') AND curso_id NOT IN (SELECT id FROM cursos_sae WHERE rbd = ? AND periodo = ?))
             OR (docente_id IS NOT NULL AND docente_id NOT IN ('SIN_DOCENTE', '') AND docente_id NOT IN (SELECT id FROM docentes WHERE rbd = ? AND periodo = ?))
           )`,
        [cleanRbd, periodo, cleanRbd, periodo, cleanRbd, periodo]
      );
    } finally {
      // Siempre restablecer el chequeo de foreign keys en SQLite
      db.run('PRAGMA foreign_keys = ON;');
    }

    // Persistir estado consolidado en IndexedDB
    await persistDb(true);

    if (typeof window !== 'undefined') {
      const remoteIso = estRes.data?.updated_at || new Date().toISOString();
      localStorage.setItem(`slep_last_sync_v2_${cleanRbd}_${periodo}`, remoteIso);
    }

    return {
      hayDatosRemotos: true,
      establecimientoActualizado: estActualizado,
      salasDescargadas: salasCount,
      cursosDescargados: cursosCount,
      docentesDescargados: docCount,
      asignacionesDescargadas: asigCount,
      asistentesDescargados: astCount
    };
  }

  /**
   * Descarga la cartera territorial completa (todos los establecimientos y dotación del periodo)
   * desde Supabase PostgreSQL e hidrata la base de datos local SQLite.
   * Crucial para que el Consolidador Master, Estadísticas y Cartera muestren la realidad centralizada.
   */
  static async descargarTodaLaCarteraDesdeSupabase(periodo: number = 2027): Promise<{
    hayDatosRemotos: boolean;
    establecimientosDescargados: number;
    salasDescargadas: number;
    cursosDescargados: number;
    docentesDescargados: number;
    asignacionesDescargadas: number;
    asistentesDescargados: number;
  }> {
    if (!isSupabaseEnabled()) {
      return {
        hayDatosRemotos: false,
        establecimientosDescargados: 0,
        salasDescargadas: 0,
        cursosDescargados: 0,
        docentesDescargados: 0,
        asignacionesDescargadas: 0,
        asistentesDescargados: 0
      };
    }

    const [estRows, salasRows, cursosRows, docRows, asigRows, astRows] = await Promise.all([
      this.fetchAllRows('establecimientos', q => q.order('nombre')),
      this.fetchAllRows('salas_infraestructura'),
      this.fetchAllRows('cursos_sae', q => q.eq('periodo', periodo)),
      this.fetchAllRows('docentes', q => q.eq('periodo', periodo)),
      this.fetchAllRows('asignaciones_horarias', q => q.eq('periodo', periodo)),
      this.fetchAllRows('asistentes_educacion', q => q.eq('periodo', periodo))
    ]);

    const hayDatos = Boolean(
      estRows.length > 0 ||
      cursosRows.length > 0 ||
      docRows.length > 0
    );

    if (!hayDatos) {
      return {
        hayDatosRemotos: false,
        establecimientosDescargados: 0,
        salasDescargadas: 0,
        cursosDescargados: 0,
        docentesDescargados: 0,
        asignacionesDescargadas: 0,
        asistentesDescargados: 0
      };
    }

    const { listarRbdsEliminados, registrarRbdEliminado, guardarEstablecimiento } = await import('../database/repositories/establecimientosRepo');
    const { guardarSala } = await import('../database/repositories/salasRepo');
    const { guardarCurso } = await import('../database/repositories/cursosRepo');
    const { guardarDocentesBatch } = await import('../database/repositories/docentesRepo');
    const { guardarAsignacionesBatch } = await import('../database/repositories/asignacionesRepo');
    const { guardarAsistentesBatch } = await import('../database/repositories/asistentesRepo');
    const { getDb, persistDb } = await import('../database/dbCore');
    const db = await getDb();

    // 1. Sincronizar lista de colegios eliminados para mantener consistencia inter-usuarios
    let eliminadosRemotos: string[] = [];
    try {
      const { data: delData } = await supabase.from('establecimientos_eliminados').select('rbd');
      if (delData && delData.length) {
        eliminadosRemotos = delData.map(d => String(d.rbd).trim());
      }
    } catch {}

    const eliminadosSet = await listarRbdsEliminados();
    for (const remRbd of eliminadosRemotos) {
      if (remRbd) {
        eliminadosSet.add(remRbd);
        await registrarRbdEliminado(remRbd, 'Sincronizacion Remota');
      }
    }

    // Desactivamos temporalmente las foreign keys durante la hidratación masiva territorial
    // para evitar fallos de orden referencial o asignaciones huérfanas históricas.
    db.run('PRAGMA foreign_keys = OFF;');

    let estCount = 0;
    let salasCount = 0;
    let cursosCount = 0;
    let docCount = 0;
    let asigCount = 0;
    let astCount = 0;

    try {
      const rbdsValidosRemotos = new Set<string>();
      if (estRows.length > 0) {
        for (const row of estRows) {
          const rbdClean = String(row.rbd || '').trim();
          // Omitir colegios eliminados por el Super Usuario
          if (eliminadosSet.has(rbdClean)) continue;

          // Omitir nombres fantasma/sintéticos huérfanos que comiencen con "ESTABLECIMIENTO RBD" y no estén en el catálogo oficial
          if (row.nombre && String(row.nombre).startsWith('ESTABLECIMIENTO RBD') && !SLEP_VALLE_DIGUILLIN_SCHOOLS.some(s => s.rbd === rbdClean)) {
            continue;
          }

          rbdsValidosRemotos.add(rbdClean);
          await guardarEstablecimiento(mapEstablecimientoFromDb(row), true);
          estCount++;
        }
      }

      // Purga de RBDs eliminados de la base local SQLite
      for (const delRbd of eliminadosSet) {
        db.run('DELETE FROM asignaciones_horarias WHERE rbd = ?', [delRbd]);
        db.run('DELETE FROM docentes WHERE rbd = ?', [delRbd]);
        db.run('DELETE FROM cursos_sae WHERE rbd = ?', [delRbd]);
        db.run('DELETE FROM asistentes_educacion WHERE rbd = ?', [delRbd]);
        db.run('DELETE FROM salas_infraestructura WHERE rbd = ?', [delRbd]);
        db.run('DELETE FROM establecimientos WHERE rbd = ?', [delRbd]);
      }

      // Diff & Prune de establecimientos locales ausentes en la nómina remota válida
      if (estRows.length >= 100) {
        const localRes = db.exec('SELECT rbd FROM establecimientos');
        if (localRes.length && localRes[0].values.length) {
          for (const row of localRes[0].values) {
            const localRbd = String(row[0] || '').trim();
            if (!localRbd || rbdsValidosRemotos.has(localRbd)) continue;
            db.run('DELETE FROM asignaciones_horarias WHERE rbd = ?', [localRbd]);
            db.run('DELETE FROM docentes WHERE rbd = ?', [localRbd]);
            db.run('DELETE FROM cursos_sae WHERE rbd = ?', [localRbd]);
            db.run('DELETE FROM asistentes_educacion WHERE rbd = ?', [localRbd]);
            db.run('DELETE FROM salas_infraestructura WHERE rbd = ?', [localRbd]);
            db.run('DELETE FROM establecimientos WHERE rbd = ?', [localRbd]);
          }
        }
      }

      if (salasRows.length > 0) {
        for (const row of salasRows) {
          const rbdClean = String(row.rbd || '').trim();
          if (eliminadosSet.has(rbdClean)) continue;
          await guardarSala(mapSalaFromDb(row), true);
          salasCount++;
        }
      }

      if (cursosRows.length > 0) {
        const rbdsConCursosRemotos = new Set<string>();
        const idsCursosRemotosPorRbd = new Map<string, string[]>();
        for (const row of cursosRows) {
          const rbdClean = String(row.rbd || '').trim();
          if (eliminadosSet.has(rbdClean)) continue;
          rbdsConCursosRemotos.add(rbdClean);
          const list = idsCursosRemotosPorRbd.get(rbdClean) || [];
          if (row.id) list.push(row.id);
          idsCursosRemotosPorRbd.set(rbdClean, list);
          await guardarCurso(mapCursoFromDb(row), true);
          cursosCount++;
        }
        for (const [rbdKey, ids] of idsCursosRemotosPorRbd.entries()) {
          if (ids.length > 0) {
            const ph = ids.map(() => '?').join(',');
            db.run(`DELETE FROM cursos_sae WHERE rbd = ? AND periodo = ? AND id NOT IN (${ph})`, [rbdKey, periodo, ...ids]);
          }
        }
      }

      if (docRows.length > 0) {
        const rowsValidos = docRows.filter(r => !eliminadosSet.has(String(r.rbd || '').trim()));
        const idsPorRbd = new Map<string, string[]>();
        for (const r of rowsValidos) {
          const rbdKey = String(r.rbd || '').trim();
          const list = idsPorRbd.get(rbdKey) || [];
          if (r.id) list.push(r.id);
          idsPorRbd.set(rbdKey, list);
        }
        for (const [rbdKey, ids] of idsPorRbd.entries()) {
          if (ids.length > 0) {
            const ph = ids.map(() => '?').join(',');
            db.run(`DELETE FROM docentes WHERE rbd = ? AND periodo = ? AND id NOT IN (${ph})`, [rbdKey, periodo, ...ids]);
          }
        }
        const docentes = rowsValidos.map(mapDocenteFromDb);
        if (docentes.length > 0) {
          await guardarDocentesBatch(docentes, true);
          docCount = docentes.length;
        }
      }

      if (asigRows.length > 0) {
        const rowsValidos = asigRows.filter(r => !eliminadosSet.has(String(r.rbd || '').trim()));
        const idsPorRbd = new Map<string, string[]>();
        for (const r of rowsValidos) {
          const rbdKey = String(r.rbd || '').trim();
          const list = idsPorRbd.get(rbdKey) || [];
          if (r.id) list.push(r.id);
          idsPorRbd.set(rbdKey, list);
        }
        // Podar asignaciones de todos los RBDs válidos en la nube (incluidos los que quedaron en 0 asignaciones)
        for (const rbdValido of rbdsValidosRemotos) {
          const ids = idsPorRbd.get(rbdValido);
          if (ids && ids.length > 0) {
            const ph = ids.map(() => '?').join(',');
            db.run(`DELETE FROM asignaciones_horarias WHERE rbd = ? AND periodo = ? AND id NOT IN (${ph})`, [rbdValido, periodo, ...ids]);
          } else {
            db.run('DELETE FROM asignaciones_horarias WHERE rbd = ? AND periodo = ?', [rbdValido, periodo]);
          }
        }
        const asignaciones = rowsValidos.map(mapAsignacionFromDb);
        if (asignaciones.length > 0) {
          await guardarAsignacionesBatch(asignaciones, true);
          asigCount = asignaciones.length;
        }
      }

      if (astRows.length > 0) {
        const rowsValidos = astRows.filter(r => !eliminadosSet.has(String(r.rbd || '').trim()));
        const idsPorRbd = new Map<string, string[]>();
        for (const r of rowsValidos) {
          const rbdKey = String(r.rbd || '').trim();
          const list = idsPorRbd.get(rbdKey) || [];
          if (r.id) list.push(r.id);
          idsPorRbd.set(rbdKey, list);
        }
        for (const [rbdKey, ids] of idsPorRbd.entries()) {
          if (ids.length > 0) {
            const ph = ids.map(() => '?').join(',');
            db.run(`DELETE FROM asistentes_educacion WHERE rbd = ? AND periodo = ? AND id NOT IN (${ph})`, [rbdKey, periodo, ...ids]);
          }
        }
        const asistentes = rowsValidos.map(mapAsistenteFromDb);
        if (asistentes.length > 0) {
          await guardarAsistentesBatch(asistentes, undefined, periodo, false, true);
          astCount = asistentes.length;
        }
      }

      // Saneamiento de asignaciones huérfanas en toda la base tras la hidratación (preservando talleres transversales / sin curso)
      db.run(
        `DELETE FROM asignaciones_horarias 
         WHERE periodo = ? 
           AND (
             (curso_id IS NOT NULL AND curso_id NOT IN ('TRANSVERSAL', 'SIN_CURSO', '') AND curso_id NOT IN (SELECT id FROM cursos_sae WHERE periodo = ?))
             OR (docente_id IS NOT NULL AND docente_id NOT IN ('SIN_DOCENTE', '') AND docente_id NOT IN (SELECT id FROM docentes WHERE periodo = ?))
           )`,
        [periodo, periodo, periodo]
      );
    } finally {
      db.run('PRAGMA foreign_keys = ON;');
    }

    await persistDb(true);

    return {
      hayDatosRemotos: true,
      establecimientosDescargados: estCount,
      salasDescargadas: salasCount,
      cursosDescargados: cursosCount,
      docentesDescargados: docCount,
      asignacionesDescargadas: asigCount,
      asistentesDescargados: astCount
    };
  }

  /**
   * Sincroniza y vuelca toda la base de datos local SQLite y catálogo de directores hacia Supabase
   */
  static async sincronizarTodaLaBaseDeDatosASupabase(): Promise<{
    establecimientosSincronizados: number;
    cursosSincronizados: number;
    docentesSincronizados: number;
    asignacionesSincronizados: number;
    asistentesSincronizados: number;
    salasSincronizadas: number;
    usuariosSincronizados: number;
  }> {
    if (!isSupabaseEnabled()) {
      throw new Error('Supabase no está configurado o no está disponible.');
    }

    const { getDb } = await import('../database/dbCore');
    const { listarEstablecimientos, listarRbdsEliminados } = await import('../database/repositories/establecimientosRepo');
    const { listarTodasLasSalas } = await import('../database/repositories/salasRepo');
    const { listarTodosLosCursos } = await import('../database/repositories/cursosRepo');
    const { listarTodosLosDocentesTerritorio } = await import('../database/repositories/docentesRepo');
    const { listarTodasLasAsignaciones } = await import('../database/repositories/asignacionesRepo');
    const { listarTodosLosAsistentesTerritorio } = await import('../database/repositories/asistentesRepo');
    const { listarUsuariosDb } = await import('../database/repositories/usuariosRepo');

    const eliminados = await listarRbdsEliminados();
    const establecimientos = (await listarEstablecimientos()).filter(e => !eliminados.has(e.rbd.trim()));
    const salas = await listarTodasLasSalas();
    const todosCursos = await listarTodosLosCursos(2027);
    const todosDocentes = await listarTodosLosDocentesTerritorio(2027);
    const todasAsigs = await listarTodasLasAsignaciones(2027);

    const db = await getDb();
    const todosAst = await listarTodosLosAsistentesTerritorio(db, 2027);

    const usuarios = await listarUsuariosDb();

    // 0. Sincronizar lista negra de establecimientos eliminados hacia Supabase
    try {
      if (eliminados.size > 0) {
        const delPayload = Array.from(eliminados).map(r => ({
          rbd: r,
          eliminado_por: 'Super Usuario',
          fecha: new Date().toISOString()
        }));
        await supabase.from('establecimientos_eliminados').upsert(delPayload, { onConflict: 'rbd' });
      }
    } catch {}

    // 1. Establecimientos (Entidad Padre Fundamental para evitar errores de Foreign Key 23503)
    if (establecimientos.length) {
      await this.guardarEstablecimientosBatch(establecimientos);
    }

    const estRbdsValidos = new Set(establecimientos.map(e => e.rbd.trim()));

    // 2. Salas
    if (salas.length) {
      const salasValidas = salas.filter(s => estRbdsValidos.has(s.rbd.trim()));
      for (const s of salasValidas) {
        await this.guardarSala(s);
      }
    }

    // 3. Cursos (Filtrados por RBD válido en establecimientos)
    const cursosValidos = todosCursos.filter(c => estRbdsValidos.has(c.rbd.trim()));
    if (cursosValidos.length) {
      await this.guardarCursosBatch(cursosValidos);
    }

    // 4. Docentes (Filtrados por RBD válido en establecimientos)
    const docentesValidos = todosDocentes.filter(d => estRbdsValidos.has(d.rbd.trim()));
    if (docentesValidos.length) {
      await this.guardarDocentesBatch(docentesValidos);
    }

    // 5. Asignaciones Horarias (Filtradas con integridad referencial completa RBD + Curso/Transversal + Docente)
    const cursoIdsValidos = new Set(cursosValidos.map(c => c.id));
    const docenteIdsValidos = new Set(docentesValidos.map(d => d.id));
    const asigsValidas = todasAsigs.filter(a =>
      estRbdsValidos.has(a.rbd.trim()) &&
      (!a.cursoId || a.cursoId === 'TRANSVERSAL' || a.cursoId === 'SIN_CURSO' || cursoIdsValidos.has(a.cursoId)) &&
      (!a.docenteId || a.docenteId === 'SIN_DOCENTE' || docenteIdsValidos.has(a.docenteId))
    );
    if (asigsValidas.length) {
      await this.guardarAsignacionesBatch(asigsValidas);
    }

    // 6. Asistentes de la Educación
    const astValidos = todosAst.filter(a => estRbdsValidos.has(a.rbd.trim()));
    if (astValidos.length) {
      await this.guardarAsistentesBatch(astValidos);
    }

    // 7. Usuarios (Sanitizando duplicados de correo para evitar 23505)
    if (usuarios.length) {
      const seenEmails = new Set<string>();
      const usersDb = usuarios.map(u => {
        let emailVal = u.email ? u.email.trim().toLowerCase() : null;
        if (emailVal && seenEmails.has(emailVal)) {
          emailVal = null;
        } else if (emailVal) {
          seenEmails.add(emailVal);
        }
        return {
          id: u.id,
          username: u.username || u.email || u.id,
          email: emailVal,
          nombre_completo: u.nombreCompleto,
          role: u.role,
          cargo: u.cargo || null,
          rbd_asignado: u.rbdAsignado || null,
          cartera_rbds_json: u.carteraRbds || [],
          asesores_supervisados_json: u.asesoresSupervisados || [],
          comunas_permitidas_json: u.comunasPermitidas || [],
          activo: u.activo !== false,
          debe_cambiar_password: u.debeCambiarPassword ?? false
        };
      });
      await supabase.from('usuarios_sistema').upsert(usersDb, { onConflict: 'id' });
    }

    return {
      establecimientosSincronizados: establecimientos.length,
      salasSincronizadas: salas.length,
      cursosSincronizados: cursosValidos.length,
      docentesSincronizados: docentesValidos.length,
      asignacionesSincronizados: asigsValidas.length,
      asistentesSincronizados: astValidos.length,
      usuariosSincronizados: usuarios.length
    };
  }
}
