import {
  AsignacionHoraria,
  AsistenteEducacion,
  CausalEgresoDocente,
  CursoSae,
  Docente,
  Establecimiento,
  EstadoEscenarioCalce,
  EstadoFlujoMovilidad,
  EstadoResolucionRebote,
  EstamentoAsistente,
  PropuestaCalce,
  SolicitudMovilidad,
  TipoVacanteDocente
} from '../../types';
import {
  clasificarCategoriaEstablecimiento,
  esPropuestaNoContinuidad,
  CategoriaTipoEstablecimiento
} from '../../services/estadisticasHorasService';
import {
  EstamentoAsistenteMotor,
  evaluarCalceAsistenteLey21109,
  evaluarCalceDocenteVacante,
  obtenerPlanPorCurso
} from '@slep/mineduc-engine';
import {
  esRolValidadorGdp,
  esRolConsolidadorMovilidad
} from '../../services/movilidadTerritorialService';

export type SubTabCol1 =
  | 'no_continuidad'
  | 'traslados'
  | 'remanentes'
  | 'asistentes_indefinidos'
  | 'egresos_gdp';

export interface OrigenSeleccionado {
  docenteId: string;
  solicitudMovilidadId?: string;
  nombreDocente: string;
  runDocente: string;
  rbdOrigen: string;
  carrilLabel: string;
  horas: number;
  calidadJuridica: string;
  asignatura?: string;
  aplicaArticulo69?: boolean;
  estamentoPersonal?: 'DOCENTE' | 'ASISTENTE';
  categoriaAsistente?: EstamentoAsistente;
  horasTitulares?: number;
  horasContrata?: number;
}

export interface PreviewNnItem {
  docente: Docente;
  motivos: string[];
  confianza: 'ALTA' | 'MEDIA' | 'BAJA';
  asignacionesCount: number;
}

export interface RemanenteItem {
  docente: Docente;
  establecimiento?: Establecimiento;
  horasContrato: number;
  horasLectivasMax: number;
  horasAsignadas: number;
  horasRemanentes: number;
  horasLibresCronologicas?: number;
}

export interface AsistenteNoContinuidadItem {
  asistente: AsistenteEducacion;
  establecimiento?: Establecimiento;
  horasIndefinidas: number;
  horasPlazoFijo: number;
  razonGdp: string;
}

export interface CasoNoContinuidadItem {
  id: string;
  estamentoTipo: 'DOCENTE' | 'ASISTENTE';
  rbd: string;
  establecimientoNombre: string;
  comuna: string;
  categoriaEscuela: CategoriaTipoEstablecimiento;
  tipoPerfilEscuela: string;
  run: string;
  nombreCompleto: string;
  calidadJuridica: string;
  cargoEspecialidad: string;
  horasContrato: number;
  fuenteFinanciamiento: string;
  propuestaGdp: string;
  situacionFinalGdp: string;
  razon: string;
  tieneRazon: boolean;
  origenDeteccion: 'PROPUESTA_GDP' | 'SOLICITUD_MESA' | 'AMBOS';
}

export interface AsignaturaDirectaVacante {
  asignatura: string;
  cursoNombre: string;
  horasPedagogicas: number;
}

export interface DeficitAsignaturaColegio {
  asignatura: string;
  horasPlan: number;
  horasCubiertas: number;
  horasPorCubrir: number;
}

export interface ResumenAsignaturasVacante {
  directas: AsignaturaDirectaVacante[];
  totalHorasDirectas: number;
  deficitEstablecimiento: DeficitAsignaturaColegio[];
}

export interface StageGateStatus {
  numero: 1 | 2 | 3 | 4 | 5;
  titulo: string;
  subtitulo: string;
  abierta: boolean;
  estadoLabel: string;
  detalle: string;
}

export const FLUJO_MOVILIDAD_SECUENCIA: EstadoFlujoMovilidad[] = [
  'POSTULADO',
  'PRE_ASIGNADO',
  'NOTIFICADO_DIRECCION_ORIGEN',
  'ACEPTADO_CON_FIRMA',
  'CONSOLIDADO'
];

export const ETIQUETAS_FLUJO: Record<
  EstadoFlujoMovilidad,
  { label: string; badgeClass: string }
> = {
  POSTULADO: {
    label: 'Postulado',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-300'
  },
  PRE_ASIGNADO: {
    label: 'Pre-Asignado',
    badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200'
  },
  NOTIFICADO_DIRECCION_ORIGEN: {
    label: 'Notificado Dir. Origen',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300'
  },
  ACEPTADO_CON_FIRMA: {
    label: 'Aceptado con Firma',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200'
  },
  CONSOLIDADO: {
    label: 'Consolidado',
    badgeClass: 'bg-emerald-600 text-white border-emerald-700'
  },
  RESOLUCION_EMITIDA: {
    label: 'Resolución Emitida',
    badgeClass: 'bg-cyan-600 text-white border-cyan-700'
  },
  RECHAZADO: {
    label: 'Rechazado',
    badgeClass: 'bg-rose-50 text-rose-700 border-rose-200'
  }
};

export const ETIQUETAS_ESTADO_ESCENARIO: Record<
  EstadoEscenarioCalce,
  { label: string; badgeClass: string }
> = {
  BORRADOR: {
    label: 'BORRADOR',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200'
  },
  EN_REVISION: {
    label: 'EN_REVISION',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-300'
  },
  APROBADO: {
    label: 'APROBADO',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-300'
  },
  CONSOLIDADO: {
    label: 'CONSOLIDADO',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300'
  },
  RESOLUCION_EMITIDA: {
    label: 'RESOLUCION_EMITIDA',
    badgeClass: 'bg-cyan-600 text-white border-cyan-700'
  },
  DESCARTADO: {
    label: 'DESCARTADO',
    badgeClass: 'bg-slate-200 text-slate-700 border-slate-300'
  }
};

export const ETIQUETAS_RESOLUCION_REBOTE: Record<
  EstadoResolucionRebote,
  { label: string; badgeClass: string }
> = {
  NO_APLICA: {
    label: 'No Aplica',
    badgeClass: 'bg-slate-100 text-slate-600 border-slate-200'
  },
  PENDIENTE: {
    label: 'PENDIENTE',
    badgeClass: 'bg-amber-100 text-amber-900 border-amber-300'
  },
  CUBIERTA_EN_CADENA: {
    label: 'Cubierta en Cadena',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300'
  },
  DERIVADA_A_CONCURSO_GDP: {
    label: 'Derivada a Concurso GDP',
    badgeClass: 'bg-sky-100 text-sky-800 border-sky-300'
  }
};

export const CAUSALES_EGRESO_OPCIONES: Array<{
  id: CausalEgresoDocente;
  label: string;
}> = [
  { id: 'renuncia_voluntaria', label: 'Renuncia Voluntaria' },
  { id: 'art_19s_no_avance', label: 'Art. 19 S Ley 20.903 (No Avance Tramo)' },
  { id: 'incentivo_retiro', label: 'Ley de Incentivo al Retiro' },
  { id: 'salud_incompatible_180d', label: 'Salud Incompatible (>180 días)' },
  { id: 'art_72_otro', label: 'Art. 72 Estatuto Docente (Otra Causal)' }
];

export const ETIQUETAS_TIPO_VACANTE: Record<
  TipoVacanteDocente,
  { label: string; className: string }
> = {
  NN_DETECTADO: {
    label: 'NN Detectado',
    className: 'bg-amber-100 text-amber-900 border-amber-300'
  },
  NECESIDAD_ESCUELA: {
    label: 'Necesidad Escuela',
    className: 'bg-indigo-100 text-indigo-800 border-indigo-300'
  },
  CONDICIONAL_EGRESO: {
    label: 'Condicional Egreso',
    className: 'bg-rose-100 text-rose-800 border-rose-300'
  },
  REBOTE_MOVILIDAD: {
    label: 'NN-Rebote',
    className: 'bg-cyan-100 text-cyan-900 border-cyan-300'
  }
};

export const ETIQUETAS_ESTAMENTO_ASISTENTE: Record<
  EstamentoAsistente,
  { label: string; badgeClass: string }
> = {
  PROFESIONAL: {
    label: 'PROFESIONAL',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200'
  },
  TECNICO: {
    label: 'TECNICO',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200'
  },
  ADMINISTRATIVO: {
    label: 'ADMINISTRATIVO',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200'
  },
  AUXILIAR: {
    label: 'AUXILIAR',
    badgeClass: 'bg-amber-50 text-amber-900 border-amber-200'
  },
  PARADOCENTE_INSPECTORIA: {
    label: 'PARADOCENTE_INSPECTORIA',
    badgeClass: 'bg-purple-50 text-purple-800 border-purple-200'
  }
};

export function inferirFuenteVacante(
  doc: Docente
): 'SUBVENCION_GENERAL' | 'SEP' | 'PIE' {
  const sep = (doc.horasSepTitular || 0) + (doc.horasSepContrata || 0);
  const pie = (doc.horasPieTitular || 0) + (doc.horasPieContrata || 0);
  const sg =
    (doc.horasSubvencionGeneralTitular || 0) +
    (doc.horasSubvencionGeneralContrata || 0);
  if (pie >= sep && pie > sg) return 'PIE';
  if (sep > pie && sep > sg) return 'SEP';
  return 'SUBVENCION_GENERAL';
}

export function inferirFuenteDocente(
  doc: Docente
): 'SUBVENCION_GENERAL' | 'SEP' | 'PIE' | 'MIXTO' {
  const sg =
    (doc.horasSubvencionGeneralTitular || 0) +
    (doc.horasSubvencionGeneralContrata || 0);
  const sep = (doc.horasSepTitular || 0) + (doc.horasSepContrata || 0);
  const pie = (doc.horasPieTitular || 0) + (doc.horasPieContrata || 0);
  const activas = [sg > 0, sep > 0, pie > 0].filter(Boolean).length;
  if (activas > 1) return 'MIXTO';
  if (pie > 0) return 'PIE';
  if (sep > 0) return 'SEP';
  return 'SUBVENCION_GENERAL';
}

export function inferirFuenteAsistente(
  a: AsistenteEducacion
): 'SUBVENCION_GENERAL' | 'SEP' | 'PIE' | 'MIXTO' {
  const sg =
    (a.horasSubvencionGeneralIndefinido || 0) +
    (a.horasSubvencionGeneralPlazoFijo || 0);
  const sep = (a.horasSepIndefinido || 0) + (a.horasSepPlazoFijo || 0);
  const pie = (a.horasPieIndefinido || 0) + (a.horasPiePlazoFijo || 0);
  const activas = [sg > 0, sep > 0, pie > 0].filter(Boolean).length;
  if (activas > 1) return 'MIXTO';
  if (pie > 0) return 'PIE';
  if (sep > 0) return 'SEP';
  return 'SUBVENCION_GENERAL';
}

export function formatearMinutosAHoras(minutos: number): string {
  const minsSeguros = Math.max(0, Math.round(minutos));
  const h = Math.floor(minsSeguros / 60);
  const m = minsSeguros % 60;
  return m > 0 ? `${h}h ${m}m` : `${h}h`;
}

export function calcularDesgloseTitularContrata(doc?: Docente | null): {
  horasTitulares: number;
  horasContrata: number;
  horasTotal: number;
} {
  if (!doc) return { horasTitulares: 0, horasContrata: 0, horasTotal: 0 };
  const total = Math.max(0, Number(doc.horasContrato || 0));
  const titSum =
    Number(doc.horasSubvencionGeneralTitular || 0) +
    Number(doc.horasSepTitular || 0) +
    Number(doc.horasPieTitular || 0);
  const contSum =
    Number(doc.horasSubvencionGeneralContrata || 0) +
    Number(doc.horasSepContrata || 0) +
    Number(doc.horasPieContrata || 0);

  if (titSum > 0 || contSum > 0) {
    const horasTitulares = Math.min(total || titSum + contSum, titSum);
    const horasContrata =
      contSum > 0 ? contSum : Math.max(0, total - horasTitulares);
    return {
      horasTitulares,
      horasContrata,
      horasTotal: total || horasTitulares + horasContrata
    };
  }

  if (doc.calidadJuridica === 'TITULAR') {
    return { horasTitulares: total, horasContrata: 0, horasTotal: total };
  }
  return { horasTitulares: 0, horasContrata: total, horasTotal: total };
}

export function calcularDesgloseAsistente(a?: AsistenteEducacion | null): {
  horasIndefinidas: number;
  horasPlazoFijo: number;
  horasHonorarios: number;
  horasTotal: number;
} {
  if (!a) {
    return {
      horasIndefinidas: 0,
      horasPlazoFijo: 0,
      horasHonorarios: 0,
      horasTotal: 0
    };
  }
  const horasIndefinidas =
    Number(a.horasSubvencionGeneralIndefinido || 0) +
    Number(a.horasSepIndefinido || 0) +
    Number(a.horasPieIndefinido || 0);
  const horasPlazoFijo =
    Number(a.horasSubvencionGeneralPlazoFijo || 0) +
    Number(a.horasSepPlazoFijo || 0) +
    Number(a.horasPiePlazoFijo || 0);
  const horasHonorarios = Number(a.horasHonorarios || 0);
  const horasTotal =
    Number(a.horasContrato || 0) ||
    horasIndefinidas + horasPlazoFijo + horasHonorarios;
  return { horasIndefinidas, horasPlazoFijo, horasHonorarios, horasTotal };
}

export function cumpleFiltroTipoEscuela(
  est: Establecimiento | undefined,
  filtro: string
): boolean {
  if (filtro === 'TODOS') return true;
  if (!est) return false;
  if (filtro.startsWith('CAT:')) {
    const cat = filtro.replace('CAT:', '') as CategoriaTipoEstablecimiento;
    return clasificarCategoriaEstablecimiento(est) === cat;
  }
  return (est.tipoPerfil || '').toUpperCase() === filtro;
}

export function etiquetaCategoriaEscuela(
  cat: CategoriaTipoEstablecimiento
): string {
  if (cat === 'LICEO') return 'Liceo';
  if (cat === 'JARDIN_VTF') return 'Jardín / Sala Cuna VTF';
  return 'Escuela';
}

export function etiquetaEstamentoDocente(estamento?: string): {
  label: string;
  badgeClass: string;
} {
  switch (estamento) {
    case 'DOCENTE_DIFERENCIAL':
      return {
        label: 'Ed. Diferencial (PIE)',
        badgeClass: 'bg-violet-50 text-violet-800 border-violet-200'
      };
    case 'EDUCADORA_PARVULO':
      return {
        label: 'Ed. Párvulos',
        badgeClass: 'bg-pink-50 text-pink-800 border-pink-200'
      };
    case 'PROFESIONAL_PAE':
      return {
        label: 'Profesional PAE',
        badgeClass: 'bg-cyan-50 text-cyan-800 border-cyan-200'
      };
    case 'DIRECTIVO':
      return {
        label: 'Directivo',
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
      };
    case 'TECNICO_PEDAGOGICO':
      return {
        label: 'Técnico-Pedagógico (UTP)',
        badgeClass: 'bg-sky-50 text-sky-800 border-sky-200'
      };
    case 'COORDINADOR_CRA':
      return {
        label: 'Coordinador CRA',
        badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200'
      };
    case 'TECNICO_ESPECIAL':
      return {
        label: 'Técnico Especial',
        badgeClass: 'bg-teal-50 text-teal-800 border-teal-200'
      };
    case 'ASISTENTE_AULA':
      return {
        label: 'Asistente de Aula',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200'
      };
    case 'DOCENTE_AULA':
      return {
        label: 'Docente de Aula',
        badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200'
      };
    default:
      return {
        label: estamento || 'Otro Estamento',
        badgeClass: 'bg-slate-100 text-slate-700 border-slate-200'
      };
  }
}

export function cumpleFiltroEstamento(
  estamento: string | undefined,
  filtro: string
): boolean {
  if (filtro === 'TODOS') return true;
  if (filtro === 'DIRECTIVO_UTP') {
    return (
      estamento === 'DIRECTIVO' ||
      estamento === 'TECNICO_PEDAGOGICO' ||
      estamento === 'COORDINADOR_CRA'
    );
  }
  if (filtro === 'OTRO') {
    return (
      estamento !== 'DOCENTE_AULA' &&
      estamento !== 'DOCENTE_DIFERENCIAL' &&
      estamento !== 'EDUCADORA_PARVULO' &&
      estamento !== 'PROFESIONAL_PAE' &&
      estamento !== 'DIRECTIVO' &&
      estamento !== 'TECNICO_PEDAGOGICO' &&
      estamento !== 'COORDINADOR_CRA'
    );
  }
  return estamento === filtro;
}

export function construirCasosNoContinuidad(params: {
  docentesNoVacantes: Docente[];
  asistentesTerritorio: AsistenteEducacion[];
  solicitudes: SolicitudMovilidad[];
  colegiosByRbd: Map<string, Establecimiento>;
}): CasoNoContinuidadItem[] {
  const {
    docentesNoVacantes,
    asistentesTerritorio,
    solicitudes,
    colegiosByRbd
  } = params;

  const items: CasoNoContinuidadItem[] = [];
  const solicitudesNcPorDocId = new Map<string, SolicitudMovilidad>();
  const solicitudesNcAsistPorId = new Map<string, SolicitudMovilidad>();

  for (const s of solicitudes) {
    if (s.carril === 'NO_CONTINUIDAD_TITULAR') {
      solicitudesNcPorDocId.set(s.docenteId, s);
    } else if (s.carril === 'NO_CONTINUIDAD_ASISTENTE_INDEFINIDO') {
      solicitudesNcAsistPorId.set(s.docenteId, s);
    }
  }

  const docentesProcesados = new Set<string>();
  for (const d of docentesNoVacantes) {
    const sol = solicitudesNcPorDocId.get(d.id);
    const esGdpNc =
      esPropuestaNoContinuidad(d.propuestaGdp) ||
      esPropuestaNoContinuidad(d.situacionFinalGdp);
    if (!esGdpNc && !sol) continue;

    docentesProcesados.add(d.id);
    const est = colegiosByRbd.get(d.rbd);
    const categoriaEscuela = est
      ? clasificarCategoriaEstablecimiento(est)
      : 'ESCUELA';
    const partesRazon = [
      sol?.fundamento?.trim(),
      d.observacionesDirector?.trim(),
      d.observacionesSlep?.trim(),
      d.observacionesPal?.trim()
    ].filter(
      (x, idx, arr): x is string => Boolean(x) && arr.indexOf(x) === idx
    );
    const razon = partesRazon.join(' | ');

    const fuentes: string[] = [];
    if (
      (d.horasSubvencionGeneralTitular || 0) +
        (d.horasSubvencionGeneralContrata || 0) >
      0
    ) {
      fuentes.push('Subv. General');
    }
    if (
      (d.horasSepTitular || 0) +
        (d.horasSepContrata || 0) +
        (d.horasTallerSep || 0) >
      0
    ) {
      fuentes.push('SEP');
    }
    if ((d.horasPieTitular || 0) + (d.horasPieContrata || 0) > 0) {
      fuentes.push('PIE');
    }

    items.push({
      id: `nc-doc-${d.id}`,
      estamentoTipo: 'DOCENTE',
      rbd: d.rbd,
      establecimientoNombre: est?.nombre || `RBD ${d.rbd}`,
      comuna: est?.comuna || 'Sin comuna',
      categoriaEscuela,
      tipoPerfilEscuela: est?.tipoPerfil || categoriaEscuela,
      run: d.run,
      nombreCompleto: `${d.nombres} ${d.apellidos}`.trim(),
      calidadJuridica: d.calidadJuridica,
      cargoEspecialidad:
        d.asignaturaPrincipal || d.cargoInstitucional || d.estamento,
      horasContrato: Number(d.horasContrato || 0),
      fuenteFinanciamiento: fuentes.join(' / ') || 'Subv. General',
      propuestaGdp:
        d.propuestaGdp || (sol ? 'No Continuidad (Mesa)' : 'No Continuidad'),
      situacionFinalGdp: d.situacionFinalGdp || 'Vigente',
      razon: razon || 'Sin razón especificada en propuesta GDP',
      tieneRazon: Boolean(razon),
      origenDeteccion:
        esGdpNc && sol ? 'AMBOS' : sol ? 'SOLICITUD_MESA' : 'PROPUESTA_GDP'
    });
  }

  for (const [docId, sol] of solicitudesNcPorDocId.entries()) {
    if (docentesProcesados.has(docId)) continue;
    const est = colegiosByRbd.get(sol.rbdOrigen);
    const categoriaEscuela = est
      ? clasificarCategoriaEstablecimiento(est)
      : 'ESCUELA';
    const razon = (sol.fundamento || '').trim();
    items.push({
      id: `nc-sol-${sol.id}`,
      estamentoTipo: 'DOCENTE',
      rbd: sol.rbdOrigen,
      establecimientoNombre: est?.nombre || `RBD ${sol.rbdOrigen}`,
      comuna: est?.comuna || sol.comunaOrigen || 'Sin comuna',
      categoriaEscuela,
      tipoPerfilEscuela: est?.tipoPerfil || categoriaEscuela,
      run: sol.runDocente,
      nombreCompleto: sol.nombreDocente,
      calidadJuridica: sol.calidadJuridica,
      cargoEspecialidad: sol.asignaturaPrincipal || 'Docente',
      horasContrato: Number(sol.horasContratoActual || 0),
      fuenteFinanciamiento:
        sol.fuenteActual === 'SUBVENCION_GENERAL'
          ? 'Subv. General'
          : sol.fuenteActual,
      propuestaGdp: 'No Continuidad (Mesa)',
      situacionFinalGdp: sol.estadoFlujo,
      razon: razon || 'Sin razón especificada en solicitud',
      tieneRazon: Boolean(razon),
      origenDeteccion: 'SOLICITUD_MESA'
    });
  }

  for (const a of asistentesTerritorio) {
    const sol = solicitudesNcAsistPorId.get(a.id);
    const esNc =
      esPropuestaNoContinuidad(a.propuestaGdp) ||
      esPropuestaNoContinuidad(a.situacionFinalGdp);
    if (!esNc && !sol) continue;

    const est = colegiosByRbd.get(a.rbd);
    const categoriaEscuela = est
      ? clasificarCategoriaEstablecimiento(est)
      : 'ESCUELA';
    const partesRazon = [
      sol?.fundamento?.trim(),
      a.observacionesDirector?.trim(),
      a.observacionesSlep?.trim(),
      a.observacionesPal?.trim(),
      a.observaciones?.trim()
    ].filter(
      (x, idx, arr): x is string => Boolean(x) && arr.indexOf(x) === idx
    );
    const razon = partesRazon.join(' | ');

    const { horasIndefinidas, horasHonorarios } = calcularDesgloseAsistente(a);
    const calidad =
      horasIndefinidas > 0
        ? 'INDEFINIDO'
        : horasHonorarios > 0 && a.horasContrato <= horasHonorarios
        ? 'HONORARIOS'
        : 'PLAZO FIJO';

    const fuentes: string[] = [];
    if (
      (a.horasSubvencionGeneralIndefinido || 0) +
        (a.horasSubvencionGeneralPlazoFijo || 0) >
      0
    ) {
      fuentes.push('Subv. General');
    }
    if ((a.horasSepIndefinido || 0) + (a.horasSepPlazoFijo || 0) > 0) {
      fuentes.push('SEP');
    }
    if ((a.horasPieIndefinido || 0) + (a.horasPiePlazoFijo || 0) > 0) {
      fuentes.push('PIE');
    }
    if (horasHonorarios > 0) fuentes.push('Honorarios');

    items.push({
      id: `nc-ae-${a.id}`,
      estamentoTipo: 'ASISTENTE',
      rbd: a.rbd,
      establecimientoNombre: est?.nombre || `RBD ${a.rbd}`,
      comuna: est?.comuna || 'Sin comuna',
      categoriaEscuela,
      tipoPerfilEscuela: est?.tipoPerfil || categoriaEscuela,
      run: a.run,
      nombreCompleto: `${a.nombres} ${a.apellidos}`.trim(),
      calidadJuridica: calidad,
      cargoEspecialidad: a.cargoFuncion || a.estamento,
      horasContrato: Number(a.horasContrato || 0),
      fuenteFinanciamiento: fuentes.join(' / ') || 'Subv. General',
      propuestaGdp:
        a.propuestaGdp || (sol ? 'No Continuidad (Mesa)' : 'No Continuidad'),
      situacionFinalGdp: a.situacionFinalGdp || sol?.estadoFlujo || 'Vigente',
      razon: razon || 'Sin razón especificada en propuesta GDP',
      tieneRazon: Boolean(razon),
      origenDeteccion:
        esNc && sol ? 'AMBOS' : sol ? 'SOLICITUD_MESA' : 'PROPUESTA_GDP'
    });
  }

  return items.sort(
    (a, b) =>
      a.establecimientoNombre.localeCompare(b.establecimientoNombre, 'es') ||
      a.nombreCompleto.localeCompare(b.nombreCompleto, 'es')
  );
}

export function calcularAsignaturasPorCubrirPorVacante(params: {
  vacantesNn: Docente[];
  asignacionesTerritorio: AsignacionHoraria[];
  cursosTerritorio: CursoSae[];
}): Map<string, ResumenAsignaturasVacante> {
  const { vacantesNn, asignacionesTerritorio, cursosTerritorio } = params;
  const mapa = new Map<string, ResumenAsignaturasVacante>();
  const cursosPorId = new Map<string, CursoSae>();
  const cursosPorRbd = new Map<string, CursoSae[]>();

  for (const c of cursosTerritorio) {
    cursosPorId.set(c.id, c);
    const arr = cursosPorRbd.get(c.rbd) || [];
    arr.push(c);
    cursosPorRbd.set(c.rbd, arr);
  }

  const vacantesIdsSet = new Set(vacantesNn.map(v => v.id));
  const asigsPorVacanteId = new Map<string, AsignacionHoraria[]>();
  const asigsRealesPorRbd = new Map<string, AsignacionHoraria[]>();

  for (const a of asignacionesTerritorio) {
    if (a.docenteId && vacantesIdsSet.has(a.docenteId)) {
      const arr = asigsPorVacanteId.get(a.docenteId) || [];
      arr.push(a);
      asigsPorVacanteId.set(a.docenteId, arr);
    } else if (a.docenteId && a.docenteId !== 'SIN_DOCENTE') {
      const arr = asigsRealesPorRbd.get(a.rbd) || [];
      arr.push(a);
      asigsRealesPorRbd.set(a.rbd, arr);
    }
  }

  const deficitCachePorRbd = new Map<string, DeficitAsignaturaColegio[]>();
  const obtenerDeficitColegio = (rbd: string): DeficitAsignaturaColegio[] => {
    if (deficitCachePorRbd.has(rbd)) return deficitCachePorRbd.get(rbd)!;
    const cursosCol = cursosPorRbd.get(rbd) || [];
    const asigsCol = asigsRealesPorRbd.get(rbd) || [];
    const planPorAsig = new Map<string, number>();
    const cubiertasPorAsig = new Map<string, number>();

    for (const cur of cursosCol) {
      const plan = obtenerPlanPorCurso(
        cur.nivel,
        cur.regimen,
        cur.especialidadTp
      );
      if (!plan) continue;
      for (const asig of plan.asignaturasBase || []) {
        const nombre = (asig.nombre || '').trim();
        if (!nombre) continue;
        planPorAsig.set(
          nombre,
          (planPorAsig.get(nombre) || 0) + (asig.horasSugeridas || 0)
        );
      }
    }

    for (const a of asigsCol) {
      if (a.esTallerSep || a.esTrabajoColaborativo) continue;
      const nombre = (a.asignatura || '').trim();
      if (!nombre) continue;
      cubiertasPorAsig.set(
        nombre,
        (cubiertasPorAsig.get(nombre) || 0) + (a.horasPedagogicasAula || 0)
      );
    }

    const lista: DeficitAsignaturaColegio[] = [];
    for (const [asigNombre, hrsPlan] of planPorAsig.entries()) {
      const normAsig = asigNombre.toLowerCase();
      let hrsCubiertas = cubiertasPorAsig.get(asigNombre) || 0;
      if (hrsCubiertas === 0) {
        for (const [k, v] of cubiertasPorAsig.entries()) {
          if (
            k.toLowerCase().includes(normAsig) ||
            normAsig.includes(k.toLowerCase())
          ) {
            hrsCubiertas += v;
          }
        }
      }
      const porCubrir = Math.max(0, hrsPlan - hrsCubiertas);
      if (porCubrir > 0) {
        lista.push({
          asignatura: asigNombre,
          horasPlan: hrsPlan,
          horasCubiertas: hrsCubiertas,
          horasPorCubrir: porCubrir
        });
      }
    }
    lista.sort((a, b) => b.horasPorCubrir - a.horasPorCubrir);
    deficitCachePorRbd.set(rbd, lista);
    return lista;
  };

  for (const v of vacantesNn) {
    const asigsDirectas = asigsPorVacanteId.get(v.id) || [];
    const directas: AsignaturaDirectaVacante[] = asigsDirectas.map(a => {
      const cur = cursosPorId.get(a.cursoId);
      return {
        asignatura:
          a.asignatura || v.asignaturaPrincipal || 'Asignatura por definir',
        cursoNombre: cur
          ? `${cur.nivel} ${cur.letra}`
          : a.cursoId === 'TRANSVERSAL'
          ? 'Transversal'
          : 'Curso',
        horasPedagogicas: Number(a.horasPedagogicasAula || 0)
      };
    });
    const totalHorasDirectas = directas.reduce(
      (s, d) => s + d.horasPedagogicas,
      0
    );
    mapa.set(v.id, {
      directas,
      totalHorasDirectas,
      deficitEstablecimiento: obtenerDeficitColegio(v.rbd)
    });
  }

  return mapa;
}

/**
 * Determina si el usuario actual puede ver datos sensibles de una solicitud de movilidad
 * (fundamento y puntajes individuales Ley Karin, Salud y Cuidado de Dependientes).
 *
 * NOTA DE SEGURIDAD: Este enmascarado es únicamente una mitigación de interfaz (UI);
 * la protección real de privacidad y aislamiento por cartera reside en las políticas
 * RLS de filas en PostgreSQL/Supabase (migración 20261122120000_movilidad_rls_privacidad.sql).
 */
export function puedeVerDatosSensiblesMovilidad(
  rol: unknown,
  solicitud: Pick<SolicitudMovilidad, 'creadoPor'>,
  usuarioId?: string,
  usuarioEmail?: string,
  usuarioNombre?: string
): boolean {
  if (esRolValidadorGdp(rol) || esRolConsolidadorMovilidad(rol)) {
    return true;
  }
  const creador = (solicitud.creadoPor || '').trim().toLowerCase();
  if (!creador) return false;
  const candidatos = [usuarioId, usuarioEmail, usuarioNombre]
    .map(v => (v || '').trim().toLowerCase())
    .filter(Boolean);
  return candidatos.includes(creador);
}

export type FiltroCalidadContractual =
  | 'TODAS'
  | 'TITULAR_O_MIXTO'
  | 'SOLO_TITULAR'
  | 'MIXTO'
  | 'SOLO_CONTRATA'
  | 'REEMPLAZANTE';

export type CategoriaCalidadContractual =
  | 'SOLO_TITULAR'
  | 'MIXTO'
  | 'SOLO_CONTRATA'
  | 'REEMPLAZANTE';

export function clasificarCalidadContractual(params: {
  horasTitulares: number;
  horasContrata: number;
  calidadJuridica?: string;
}): CategoriaCalidadContractual {
  const tit = Math.max(0, Number(params.horasTitulares || 0));
  const cont = Math.max(0, Number(params.horasContrata || 0));
  const cj = String(params.calidadJuridica || '').toUpperCase();
  if (cj === 'REEMPLAZANTE' && tit <= 0) {
    return 'REEMPLAZANTE';
  }
  if (tit > 0 && cont > 0) {
    return 'MIXTO';
  }
  if (tit > 0) {
    return 'SOLO_TITULAR';
  }
  return 'SOLO_CONTRATA';
}

export function cumpleFiltroCalidadContractual(
  params: {
    horasTitulares: number;
    horasContrata: number;
    calidadJuridica?: string;
  },
  filtro: FiltroCalidadContractual
): boolean {
  if (filtro === 'TODAS') return true;
  const cat = clasificarCalidadContractual(params);
  if (filtro === 'TITULAR_O_MIXTO') {
    return cat === 'SOLO_TITULAR' || cat === 'MIXTO';
  }
  return cat === filtro;
}

export function esTitularOIndefinidoPrioritario(params: {
  horasTitulares: number;
  horasContrata: number;
  calidadJuridica?: string;
}): number {
  const cat = clasificarCalidadContractual(params);
  if (cat === 'SOLO_TITULAR') return 0;
  if (cat === 'MIXTO') return 1;
  if (cat === 'SOLO_CONTRATA') return 2;
  return 3;
}

export interface ContradiccionIntraEscuelaItem {
  id: string;
  rbd: string;
  establecimientoNombre: string;
  comuna: string;
  tipoPersonal: 'DOCENTE' | 'ASISTENTE';
  vacanteId: string;
  vacanteTitulo: string;
  vacanteHoras: number;
  funcionarioId: string;
  funcionarioNombre: string;
  funcionarioRun: string;
  funcionarioCalidad: string;
  funcionarioHoras: number;
  funcionarioEstadoOrigen: string;
  motivoCoincidencia: string;
}

function normalizarTextoSimple(texto?: string | null): string {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const REGEX_ASIGNATURA_GENERICA_EXCLUIDA =
  /\b(orientacion|consejo de curso|jefatura|taller|libre disposicion|apoyo|acompanamiento|reforzamiento|co docencia|codocencia|recreo|planificacion|colaborativo|reunion)\b/;

interface ReglaCanonica {
  id: string;
  label: string;
  test: (norm: string) => boolean;
}

const REGLAS_CANON_DOCENTE: ReglaCanonica[] = [
  { id: 'ED_FISICA', label: 'Educación Física', test: s => /\b(ed fisica|educacion fisica|deporte|deportes)\b/.test(s) },
  { id: 'MATEMATICA', label: 'Matemática', test: s => /\b(matematica|matematicas|calculo|algebra|geometria)\b/.test(s) },
  { id: 'LENGUAJE', label: 'Lenguaje y Comunicación', test: s => /\b(lenguaje|lengua y literatura|castellano|comunicacion)\b/.test(s) },
  { id: 'INGLES', label: 'Inglés', test: s => /\b(ingles|english)\b/.test(s) },
  { id: 'HISTORIA', label: 'Historia y Ciencias Sociales', test: s => /\b(historia|geografia|ciencias sociales|formacion ciudadana|educacion civica)\b/.test(s) },
  { id: 'BIOLOGIA', label: 'Biología', test: s => /\b(biologia|anatomia)\b/.test(s) },
  {
    id: 'FISICA',
    label: 'Física',
    test: s => {
      const sinEdFisica = s.replace(/\b(ed fisica|educacion fisica)\b/g, ' ');
      return /\bfisica\b/.test(sinEdFisica);
    }
  },
  { id: 'QUIMICA', label: 'Química', test: s => /\bquimica\b/.test(s) },
  { id: 'CIENCIAS_NATURALES', label: 'Ciencias Naturales', test: s => /\b(ciencias naturales|cs naturales|ciencias para la ciudadania)\b/.test(s) },
  { id: 'ARTES', label: 'Artes Visuales', test: s => /\b(artes visuales|artes plasticas|educacion artistica)\b/.test(s) },
  { id: 'MUSICA', label: 'Música', test: s => /\b(musica|educacion musical)\b/.test(s) },
  { id: 'TECNOLOGIA', label: 'Tecnología', test: s => /\b(tecnologia|educacion tecnologica)\b/.test(s) },
  { id: 'RELIGION', label: 'Religión', test: s => /\breligion\b/.test(s) },
  { id: 'FILOSOFIA', label: 'Filosofía', test: s => /\b(filosofia|psicologia educacional)\b/.test(s) },
  { id: 'DIFERENCIAL_PIE', label: 'Educación Diferencial / PIE', test: s => /\b(diferencial|educacion especial|decreto 170|aula de recursos|nee|nea|tel)\b/.test(s) },
  { id: 'PARVULOS', label: 'Educación Parvularia', test: s => /\b(parvulo|parvulos|parvularia|prebasica|kinder|prekinder|nt1|nt2|sala cuna)\b/.test(s) },
  { id: 'UTP', label: 'Jefe/a UTP', test: s => /\b(utp|jefe tecnico|jefa tecnica|unidad tecnico pedagogica|curriculista|evaluador)\b/.test(s) },
  { id: 'INSPECTOR_GENERAL', label: 'Inspector/a General', test: s => /\binspector general\b|\binspectora general\b/.test(s) },
  { id: 'CONVIVENCIA', label: 'Encargado/a de Convivencia', test: s => /\bconvivencia escolar\b|\bencargado de convivencia\b|\bencargada de convivencia\b/.test(s) },
  { id: 'DIRECTOR', label: 'Director/a', test: s => /\b(director|directora|subdirector|subdirectora)\b/.test(s) },
  { id: 'GENERALISTA_BASICA', label: 'Docente Generalista Básica', test: s => /\b(generalista|profesor basico|profesora basica|educacion general basica|egb|unidocente)\b/.test(s) }
];

const REGLA_ORIENTADOR_CARGO: ReglaCanonica = {
  id: 'ORIENTADOR',
  label: 'Orientador/a',
  test: s => /\b(orientador|orientadora)\b/.test(s)
};

const REGLAS_CANON_ASISTENTE: ReglaCanonica[] = [
  { id: 'PSICOLOGO', label: 'Psicólogo/a', test: s => /\b(psicologo|psicologa|psicologia)\b/.test(s) },
  { id: 'FONOAUDIOLOGO', label: 'Fonoaudiólogo/a', test: s => /\b(fonoaudiologo|fonoaudiologa|fonoaudiologia)\b/.test(s) },
  { id: 'TRABAJADOR_SOCIAL', label: 'Trabajador/a Social', test: s => /\b(trabajador social|trabajadora social|asistente social|trabajo social)\b/.test(s) },
  { id: 'TERAPEUTA_OCUPACIONAL', label: 'Terapeuta Ocupacional', test: s => /\bterapeuta ocupacional\b/.test(s) },
  { id: 'KINESIOLOGO', label: 'Kinesiólogo/a', test: s => /\b(kinesiologo|kinesiologa|kinesiologia)\b/.test(s) },
  { id: 'PSICOPEDAGOGO', label: 'Psicopedagogo/a', test: s => /\b(psicopedagogo|psicopedagoga|psicopedagogia)\b/.test(s) },
  { id: 'TECNICO_PARVULOS', label: 'Técnico en Párvulos', test: s => /\b(tecnico en parvulo|tecnico en parvulos|tecnico parvulo|tecnico parvulos|tecnico parvularia|asistente de parvulo|asistente de parvulos)\b/.test(s) },
  { id: 'TECNICO_AULA_PIE', label: 'Técnico de Aula / PIE', test: s => /\b(tecnico en educacion especial|tecnico diferencial|asistente de aula|asistente pie|tecnico de aula)\b/.test(s) },
  { id: 'INSPECTOR_PATIO', label: 'Inspector/a de Patio / Paradocente', test: s => /\b(inspector de patio|inspectora de patio|paradocente|inspector educacional|inspectoria)\b/.test(s) },
  { id: 'AUXILIAR_ASEO', label: 'Auxiliar de Aseo / Servicios', test: s => /\b(auxiliar de aseo|auxiliar de servicio|auxiliar de servicios|auxiliar servicios|personal de aseo|manipuladora)\b/.test(s) },
  { id: 'ADMINISTRATIVO_SECRETARIA', label: 'Administrativo / Secretaria', test: s => /\b(secretaria|secretario|administrativo|administrativa|asistente administrativo|asistente administrativa)\b/.test(s) },
  { id: 'BIBLIOTECA_CRA', label: 'Encargado/a CRA / Biblioteca', test: s => /\b(biblioteca|bibliotecario|bibliotecaria|cra)\b/.test(s) },
  { id: 'INFORMATICA', label: 'Informática / Enlaces / Soporte TI', test: s => /\b(informatico|informatica|soporte|enlaces|computacion|tecnico ti)\b/.test(s) },
  { id: 'PORTERO_NOCHERO', label: 'Portero / Nochero / Guardia', test: s => /\b(portero|portera|nochero|guardia|rondin|cuidador)\b/.test(s) },
  { id: 'ENFERMERA_TENS', label: 'Enfermería / TENS', test: s => /\b(enfermera|enfermero|tens|paramedico|tecnico en enfermeria)\b/.test(s) },
  { id: 'MONITOR_TALLER', label: 'Monitor/a de Taller', test: s => /\b(monitor|monitora)\b/.test(s) }
];

function extraerCategoriasCanonicas(
  textos: Array<string | undefined | null>,
  reglas: ReglaCanonica[]
): Map<string, string> {
  const found = new Map<string, string>();
  for (const raw of textos) {
    const norm = normalizarTextoSimple(raw);
    if (!norm) continue;
    for (const r of reglas) {
      if (!found.has(r.id) && r.test(norm)) {
        found.set(r.id, r.label);
      }
    }
  }
  return found;
}

export function detectarContradiccionesIntraEscuela(params: {
  vacantesBolsaUnificada: Docente[];
  docentesNoVacantes: Docente[];
  asistentesTerritorio: AsistenteEducacion[];
  solicitudes: SolicitudMovilidad[];
  remanentes: RemanenteItem[];
  asignacionesTerritorio: AsignacionHoraria[];
  colegiosByRbd: Map<string, Establecimiento>;
  asignaturasPorCubrirPorVacante: Map<string, ResumenAsignaturasVacante>;
  periodoActivo: number;
}): {
  lista: ContradiccionIntraEscuelaItem[];
  porVacanteId: Map<string, ContradiccionIntraEscuelaItem[]>;
  porFuncionarioId: Map<string, ContradiccionIntraEscuelaItem[]>;
} {
  const {
    vacantesBolsaUnificada,
    docentesNoVacantes,
    asistentesTerritorio,
    solicitudes,
    asignacionesTerritorio,
    colegiosByRbd,
    asignaturasPorCubrirPorVacante,
    periodoActivo
  } = params;

  const solicitudesActivasPorDocId = new Map<string, SolicitudMovilidad[]>();
  for (const s of solicitudes) {
    if (
      s.estadoFlujo === 'CONSOLIDADO' ||
      s.estadoFlujo === 'RESOLUCION_EMITIDA' ||
      s.estadoFlujo === 'RECHAZADO'
    ) {
      continue;
    }
    const prev = solicitudesActivasPorDocId.get(s.docenteId) || [];
    prev.push(s);
    solicitudesActivasPorDocId.set(s.docenteId, prev);
  }

  // Sumar horas pedagógicas por (rbd, docenteId, asignatura normalizada) y exigir >= 6 HA
  const horasAsigDocRbd = new Map<string, Map<string, number>>();
  for (const a of asignacionesTerritorio) {
    if (a.periodo !== undefined && a.periodo !== periodoActivo) continue;
    if (!a.docenteId || !a.asignatura) continue;
    const norm = normalizarTextoSimple(a.asignatura);
    if (!norm || REGEX_ASIGNATURA_GENERICA_EXCLUIDA.test(norm)) continue;
    const docKey = `${a.rbd}__${a.docenteId}`;
    let mapaAsig = horasAsigDocRbd.get(docKey);
    if (!mapaAsig) {
      mapaAsig = new Map<string, number>();
      horasAsigDocRbd.set(docKey, mapaAsig);
    }
    mapaAsig.set(norm, (mapaAsig.get(norm) || 0) + Number(a.horasPedagogicasAula || 0));
  }

  interface CandidatoPool {
    id: string;
    rbd: string;
    tipoPersonal: 'DOCENTE' | 'ASISTENTE';
    nombre: string;
    run: string;
    calidadLabel: string;
    horas: number;
    estadoOrigen: string;
    categorias: Map<string, string>;
  }

  const poolPorRbd = new Map<string, CandidatoPool[]>();
  const addToPool = (item: CandidatoPool) => {
    if (item.categorias.size === 0) return;
    const arr = poolPorRbd.get(item.rbd) || [];
    arr.push(item);
    poolPorRbd.set(item.rbd, arr);
  };

  // Solo funcionarios REALMENTE declarados Sin Continuidad (NO remanentes activos)
  for (const d of docentesNoVacantes) {
    const sols = (solicitudesActivasPorDocId.get(d.id) || []).filter(
      s => s.carril === 'NO_CONTINUIDAD_TITULAR'
    );
    const tieneMarcaGdp =
      esPropuestaNoContinuidad(d.propuestaGdp) ||
      esPropuestaNoContinuidad(d.situacionFinalGdp);

    if (!tieneMarcaGdp && sols.length === 0) continue;

    const estadoOrigen =
      sols.length > 0 ? 'Cola No Continuidad' : 'Propuesta GDP No Continuidad';

    const desg = calcularDesgloseTitularContrata(d);
    const cat = clasificarCalidadContractual({
      horasTitulares: desg.horasTitulares,
      horasContrata: desg.horasContrata,
      calidadJuridica: d.calidadJuridica
    });
    const calidadLabel =
      cat === 'SOLO_TITULAR'
        ? 'Titular'
        : cat === 'MIXTO'
        ? `Mixto (${desg.horasTitulares}h Tit. / ${desg.horasContrata}h Cont.)`
        : cat === 'REEMPLAZANTE'
        ? 'Reemplazante'
        : 'Contrata';

    // Asignaturas reales con >= 6 HA
    const asigsFuertes: string[] = [];
    const mapaAsig = horasAsigDocRbd.get(`${d.rbd}__${d.id}`);
    if (mapaAsig) {
      for (const [normAsig, totalHa] of mapaAsig.entries()) {
        if (totalHa >= 6) {
          asigsFuertes.push(normAsig);
        }
      }
    }

    const textosCargo = [d.asignaturaPrincipal, d.cargoInstitucional, d.funcionPrincipal];
    const categorias = extraerCategoriasCanonicas(
      [...textosCargo, ...asigsFuertes],
      REGLAS_CANON_DOCENTE
    );
    // Orientador solo desde cargo/función declarada (nunca desde 1-2h de aula)
    const orientadorCargo = extraerCategoriasCanonicas(textosCargo, [REGLA_ORIENTADOR_CARGO]);
    for (const [k, v] of orientadorCargo.entries()) categorias.set(k, v);

    addToPool({
      id: d.id,
      rbd: d.rbd,
      tipoPersonal: 'DOCENTE',
      nombre: `${d.nombres} ${d.apellidos}`.trim(),
      run: d.run,
      calidadLabel,
      horas: Number(d.horasContrato || 0),
      estadoOrigen,
      categorias
    });
  }

  for (const a of asistentesTerritorio) {
    if (a.esVacanteNn) continue;
    const solsAst = (solicitudesActivasPorDocId.get(a.id) || []).filter(
      s => s.carril === 'NO_CONTINUIDAD_ASISTENTE_INDEFINIDO'
    );
    const tieneMarcaGdp =
      esPropuestaNoContinuidad(a.propuestaGdp) ||
      esPropuestaNoContinuidad(a.situacionFinalGdp);

    if (!tieneMarcaGdp && solsAst.length === 0) continue;

    const desg = calcularDesgloseAsistente(a);
    const cat = clasificarCalidadContractual({
      horasTitulares: desg.horasIndefinidas,
      horasContrata: desg.horasPlazoFijo,
      calidadJuridica: a.esReemplazo ? 'REEMPLAZANTE' : undefined
    });
    const calidadLabel =
      cat === 'SOLO_TITULAR'
        ? 'Indefinido'
        : cat === 'MIXTO'
        ? `Mixto (${desg.horasIndefinidas}h Ind. / ${desg.horasPlazoFijo}h PF)`
        : cat === 'REEMPLAZANTE'
        ? 'Reemplazo'
        : 'Plazo Fijo';

    // Asistentes: estrictamente por cargo específico (NUNCA por estamento amplio)
    const categorias = extraerCategoriasCanonicas(
      [a.cargoFuncion, a.descripcionFuncionGdp],
      REGLAS_CANON_ASISTENTE
    );

    addToPool({
      id: a.id,
      rbd: a.rbd,
      tipoPersonal: 'ASISTENTE',
      nombre: `${a.nombres} ${a.apellidos}`.trim(),
      run: a.run,
      calidadLabel,
      horas: Number(a.horasContrato || 0),
      estadoOrigen:
        solsAst.length > 0 ? 'Cola AA.EE. Ley 21.109' : 'Propuesta GDP AA.EE.',
      categorias
    });
  }

  const lista: ContradiccionIntraEscuelaItem[] = [];
  const porVacanteId = new Map<string, ContradiccionIntraEscuelaItem[]>();
  const porFuncionarioId = new Map<string, ContradiccionIntraEscuelaItem[]>();
  const vistos = new Set<string>();

  for (const v of vacantesBolsaUnificada) {
    const candidatos = poolPorRbd.get(v.rbd);
    if (!candidatos || candidatos.length === 0) continue;

    const esVacanteAsistente = v.id.startsWith('vac_ast_');
    const tipoVac: 'DOCENTE' | 'ASISTENTE' = esVacanteAsistente
      ? 'ASISTENTE'
      : 'DOCENTE';
    const est = colegiosByRbd.get(v.rbd);

    let catsVacante: Map<string, string>;
    if (esVacanteAsistente) {
      catsVacante = extraerCategoriasCanonicas(
        [v.asignaturaPrincipal, v.cargoInstitucional],
        REGLAS_CANON_ASISTENTE
      );
    } else {
      const resumenAsig = asignaturasPorCubrirPorVacante.get(v.id);
      const directasFuertes = (resumenAsig?.directas || [])
        .filter(d => d.horasPedagogicas >= 6 && !REGEX_ASIGNATURA_GENERICA_EXCLUIDA.test(normalizarTextoSimple(d.asignatura)))
        .map(d => d.asignatura);
      const textosCargoVac = [v.asignaturaPrincipal, v.cargoInstitucional, v.funcionPrincipal];
      catsVacante = extraerCategoriasCanonicas(
        [...textosCargoVac, ...directasFuertes],
        REGLAS_CANON_DOCENTE
      );
      const orientVac = extraerCategoriasCanonicas(textosCargoVac, [REGLA_ORIENTADOR_CARGO]);
      for (const [k, val] of orientVac.entries()) catsVacante.set(k, val);
    }

    if (catsVacante.size === 0) continue;

    const vacanteTitulo =
      (v.asignaturaPrincipal || v.cargoInstitucional || `${v.nombres} ${v.apellidos}`)
        .trim() || 'Vacante sin título';

    for (const c of candidatos) {
      if (c.tipoPersonal !== tipoVac) continue;
      if (c.id === v.id) continue;

      let etiquetaCoincidente: string | null = null;
      for (const [catId, catLabel] of c.categorias.entries()) {
        if (catsVacante.has(catId)) {
          etiquetaCoincidente = catLabel;
          break;
        }
      }
      if (!etiquetaCoincidente) continue;

      const key = `${v.id}__${c.id}`;
      if (vistos.has(key)) continue;
      vistos.add(key);

      const item: ContradiccionIntraEscuelaItem = {
        id: key,
        rbd: v.rbd,
        establecimientoNombre: est?.nombre || `RBD ${v.rbd}`,
        comuna: est?.comuna || '',
        tipoPersonal: tipoVac,
        vacanteId: v.id,
        vacanteTitulo,
        vacanteHoras: Number(v.horasContrato || 0),
        funcionarioId: c.id,
        funcionarioNombre: c.nombre,
        funcionarioRun: c.run,
        funcionarioCalidad: c.calidadLabel,
        funcionarioHoras: c.horas,
        funcionarioEstadoOrigen: c.estadoOrigen,
        motivoCoincidencia: `Misma especialidad/cargo exacto: ${etiquetaCoincidente}`
      };

      lista.push(item);

      const arrV = porVacanteId.get(v.id) || [];
      arrV.push(item);
      porVacanteId.set(v.id, arrV);

      const arrF = porFuncionarioId.get(c.id) || [];
      arrF.push(item);
      porFuncionarioId.set(c.id, arrF);
    }
  }

  lista.sort((a, b) =>
    a.establecimientoNombre.localeCompare(b.establecimientoNombre, 'es')
  );

  return { lista, porVacanteId, porFuncionarioId };
}

export interface PreEvaluacionCalceUI {
  semaforo: 'VERDE' | 'AMARILLO' | 'ROJO';
  indiceCompatibilidad: number;
  bloqueaConsolidacion: boolean;
  motivoBloqueo?: string;
  alertas: string[];
  resumenCorto: string;
  horasResultantes: number;
  minutosTotales: number;
  generaRebote: boolean;
  yaExisteDuplicadoEnEscenario: boolean;
}

export function preEvaluarCalceRapido(params: {
  origen: OrigenSeleccionado;
  vacante: Docente;
  docenteOrigen?: Docente | null;
  colegiosByRbd: Map<string, Establecimiento>;
  esTrasladoCompleto?: boolean;
  tipoCobertura?: 'DEFINITIVA' | 'TRANSITORIA_CONDICIONAL';
  propuestasEscenario?: PropuestaCalce[];
}): PreEvaluacionCalceUI {
  const {
    origen,
    vacante,
    docenteOrigen,
    colegiosByRbd,
    esTrasladoCompleto = !origen.carrilLabel.toLowerCase().includes('remanente'),
    tipoCobertura = vacante.vacanteCondicional ? 'TRANSITORIA_CONDICIONAL' : 'DEFINITIVA',
    propuestasEscenario = []
  } = params;

  const horasOrigen = Number(docenteOrigen?.horasContrato ?? origen.horas ?? 0);
  const horasVacante = Number(vacante.horasContrato || 0);
  const generaRebote = Boolean(
    esTrasladoCompleto &&
      origen.rbdOrigen &&
      origen.rbdOrigen !== vacante.rbd &&
      !origen.carrilLabel.toLowerCase().includes('remanente')
  );

  // a) Detección de duplicado exacto en el escenario activo
  const yaExiste = propuestasEscenario.some(
    p => p.docenteOrigenId === origen.docenteId && p.vacanteDestinoId === vacante.id
  );
  if (yaExiste) {
    return {
      semaforo: 'ROJO',
      indiceCompatibilidad: 0,
      bloqueaConsolidacion: true,
      motivoBloqueo: 'Este calce ya existe en el escenario activo.',
      alertas: [],
      resumenCorto: `Ya asignado · ${horasOrigen}h → ${horasVacante}h`,
      horasResultantes: horasVacante,
      minutosTotales: Math.round(horasVacante * 60),
      generaRebote,
      yaExisteDuplicadoEnEscenario: true
    };
  }

  // b) Detección de cruce incompatible de estamento (Docente ↔ Asistente Ley 21.109)
  const esOrigenAsistente = origen.estamentoPersonal === 'ASISTENTE';
  const esVacanteAsistente = vacante.id.startsWith('vac_ast_');
  if (esOrigenAsistente !== esVacanteAsistente) {
    return {
      semaforo: 'ROJO',
      indiceCompatibilidad: 0,
      bloqueaConsolidacion: true,
      motivoBloqueo:
        'Incompatibilidad de estamento: Docente no puede calzar en vacante de Asistente Ley 21.109 ni viceversa.',
      alertas: [],
      resumenCorto: esOrigenAsistente
        ? 'Requiere vacante AA.EE.'
        : 'Requiere vacante Docente',
      horasResultantes: horasVacante,
      minutosTotales: Math.round(horasVacante * 60),
      generaRebote: false,
      yaExisteDuplicadoEnEscenario: false
    };
  }

  // c) Minutos adicionales ya comprometidos para el mismo funcionario en el escenario (si no es traslado completo)
  const minutosAdicionalesEscenario = esTrasladoCompleto
    ? 0
    : propuestasEscenario
        .filter(p => p.docenteOrigenId === origen.docenteId && p.vacanteDestinoId !== vacante.id)
        .reduce((acc, p) => acc + Math.max(0, Number(p.minutosAsignados || 0)), 0);

  const estOrig = colegiosByRbd.get(origen.rbdOrigen);
  const estDest = colegiosByRbd.get(vacante.rbd);

  // d) Evaluación Asistente Ley 21.109
  if (esOrigenAsistente && esVacanteAsistente) {
    const estamentoOrigen = (origen.categoriaAsistente || 'ADMINISTRATIVO') as EstamentoAsistenteMotor;
    const estamentoVacante = (vacante.funcionPrincipal || 'ADMINISTRATIVO') as EstamentoAsistenteMotor;
    const resAst = evaluarCalceAsistenteLey21109({
      asistenteId: origen.docenteId,
      calidadJuridica: origen.calidadJuridica || 'INDEFINIDO',
      estamentoOrigen,
      cargoFuncionOrigen: origen.asignatura,
      horasContratoActual: origen.horas,
      horasIndefinidasActuales: origen.horasTitulares,
      minutosAdicionalesEscenario,
      horasConservadasEnOrigen: esTrasladoCompleto ? 0 : origen.horas,
      rbdOrigen: origen.rbdOrigen,
      comunaOrigen: estOrig?.comuna,
      esTrasladoCompleto,
      carril: 'NO_CONTINUIDAD_ASISTENTE_INDEFINIDO',
      vacanteId: vacante.id,
      rbdDestino: vacante.rbd,
      estamentoVacante,
      cargoFuncionVacante: vacante.asignaturaPrincipal || vacante.cargoInstitucional,
      horasVacante,
      fuenteDestino: inferirFuenteVacante(vacante),
      comunaDestino: estDest?.comuna,
      esVacanteCondicional: Boolean(vacante.vacanteCondicional),
      tipoCobertura
    });

    const partes: string[] = [];
    if (resAst.degradacionEstamento) {
      partes.push('Degradación de estamento');
    } else if (resAst.estamentoCompatible) {
      partes.push('Estamento compatible');
    }
    if (resAst.distanciaKm === 0) {
      partes.push('Misma comuna');
    } else if (resAst.distanciaKm > 0) {
      partes.push(`${resAst.distanciaKm} km`);
    }
    partes.push(`${origen.horas}h → ${horasVacante}h`);

    const semaforo: 'VERDE' | 'AMARILLO' | 'ROJO' = resAst.bloqueaConsolidacion
      ? 'ROJO'
      : resAst.alertasNormativas.length > 0 || resAst.indiceCompatibilidad < 75
      ? 'AMARILLO'
      : 'VERDE';

    return {
      semaforo,
      indiceCompatibilidad: resAst.indiceCompatibilidad,
      bloqueaConsolidacion: resAst.bloqueaConsolidacion,
      motivoBloqueo: resAst.motivoBloqueo,
      alertas: resAst.alertasNormativas,
      resumenCorto: partes.join(' · '),
      horasResultantes: Number((resAst.minutosTotalesMultiEscuela / 60).toFixed(1)),
      minutosTotales: resAst.minutosTotalesMultiEscuela,
      generaRebote,
      yaExisteDuplicadoEnEscenario: false
    };
  }

  // e) Evaluación Docente ↔ Vacante Docente
  const resDoc = evaluarCalceDocenteVacante({
    docenteId: origen.docenteId,
    calidadJuridica: docenteOrigen?.calidadJuridica || origen.calidadJuridica,
    asignaturaDocente: origen.asignatura || docenteOrigen?.asignaturaPrincipal,
    tituloMencion: docenteOrigen?.titulo,
    aplicaArticulo69: origen.aplicaArticulo69 ?? Boolean(docenteOrigen?.aplicaArticulo69),
    horasContratoActual: horasOrigen,
    horasTitularesActuales: origen.horasTitulares,
    minutosAdicionalesEscenario,
    horasConservadasEnOrigen: esTrasladoCompleto ? 0 : horasOrigen,
    fuenteOrigen: docenteOrigen ? inferirFuenteDocente(docenteOrigen) : undefined,
    rbdOrigen: origen.rbdOrigen,
    porcentajePrioritariosOrigen: estOrig?.porcentajePrioritarios,
    comunaOrigen: estOrig?.comuna,
    esTrasladoCompleto,
    vacanteId: vacante.id,
    rbdDestino: vacante.rbd,
    horasVacante,
    horasPedagogicasVacante: Number(vacante.horasAula || 0),
    asignaturaVacante: vacante.asignaturaPrincipal || vacante.apellidos,
    fuenteDestino: inferirFuenteVacante(vacante),
    porcentajePrioritariosDestino: estDest?.porcentajePrioritarios ?? 75,
    comunaDestino: estDest?.comuna,
    esVacanteCondicional: Boolean(vacante.vacanteCondicional),
    tipoCobertura
  });

  const partes: string[] = [];
  if (resDoc.puntajeIdoneidad >= 100) {
    partes.push('Especialidad exacta');
  } else if (resDoc.puntajeIdoneidad >= 75) {
    partes.push('Especialidad afín');
  } else if (resDoc.puntajeIdoneidad >= 55) {
    partes.push('Habilitación generalista');
  } else {
    partes.push('Especialidad distinta');
  }
  if (resDoc.distanciaKm === 0) {
    partes.push('Misma comuna');
  } else if (resDoc.distanciaKm > 0) {
    partes.push(`${resDoc.distanciaKm} km`);
  }
  partes.push(`${origen.horas}h → ${horasVacante}h`);

  const semaforo: 'VERDE' | 'AMARILLO' | 'ROJO' = resDoc.bloqueaConsolidacion
    ? 'ROJO'
    : resDoc.alertasNormativas.length > 0 || resDoc.indiceCompatibilidad < 75
    ? 'AMARILLO'
    : 'VERDE';

  return {
    semaforo,
    indiceCompatibilidad: resDoc.indiceCompatibilidad,
    bloqueaConsolidacion: resDoc.bloqueaConsolidacion,
    motivoBloqueo: resDoc.motivoBloqueo,
    alertas: resDoc.alertasNormativas,
    resumenCorto: partes.join(' · '),
    horasResultantes: Number((resDoc.minutosTotalesMultiEscuela / 60).toFixed(1)),
    minutosTotales: resDoc.minutosTotalesMultiEscuela,
    generaRebote,
    yaExisteDuplicadoEnEscenario: false
  };
}
