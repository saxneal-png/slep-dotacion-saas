import type { AsistenteEducacion, Docente, Establecimiento } from '../../types';
import {
  ETIQUETAS_CAUSA_RAIZ,
  type BrechaNominaItem,
  type CausaRaizBrecha,
  type ClasificacionRegistroSaas,
  type CruceEntreTablasItem,
  type DependenciaExcel,
  type EstadoSemaforoColegio,
  type ExcelContratosParseResult,
  type FilaContratoExcel,
  type FinanciamientoCanonico,
  type MovimientoPersonaDocente,
  type OpcionesConciliacion,
  type PuenteEstadisticasActual,
  type ResultadoConciliacionCompleto,
  type ResumenCausaRaiz,
  type ResumenColegioConciliacion,
  type RunSinDvItem,
  type SobreasignacionSaasItem
} from '../../types/auditorConciliacionTypes';
import { resolveCanonicalRbd } from '../../data/slepSchoolsCatalog';
import { clasificarRegistroSaas } from './runClassifier';

const FINANCIAMIENTOS: FinanciamientoCanonico[] = [
  'SUBVENCION_GENERAL',
  'PIE',
  'SEP',
  'SIN_MAPEAR'
];

const CAUSAS_ORDEN: CausaRaizBrecha[] = [
  'CUADRADO',
  'TRASPASO_FINANCIAMIENTO',
  'SOLO_EXCEL_VENCE_2026',
  'SOLO_EXCEL_VIGENTE_2027',
  'SOLO_SAAS_REAL',
  'DIF_HORAS_MENOS_SAAS',
  'DIF_HORAS_MAS_SAAS',
  'TRASPASO_ESTABLECIMIENTO',
  'CRUCE_ENTRE_TABLAS',
  'ANOMALIA_FUENTE_EXCEL',
  'HIBRIDO_POR_PROVEER_RUN_VALIDO',
  'RUN_SIN_DV_O_FORMATO'
];

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function obtenerCalidadPredominante(entries: { label: string; horas: number }[]): string | null {
  const byLabel = new Map<string, number>();
  for (const e of entries) {
    const label = (e.label || '').trim();
    if (!label) continue;
    byLabel.set(label, (byLabel.get(label) || 0) + (e.horas > 0 ? e.horas : 1));
  }
  let bestLabel: string | null = null;
  let bestHrs = -1;
  for (const [label, hrs] of byLabel) {
    if (hrs > bestHrs) {
      bestHrs = hrs;
      bestLabel = label;
    }
  }
  return bestLabel;
}

function esColegioEscolar(est: Establecimiento): boolean {
  const tipo = String(est.tipo || '').toUpperCase();
  const perfil = String(est.tipoPerfil || '').toUpperCase();
  if (tipo === 'JARDIN' || tipo === 'SALA_CUNA' || perfil === 'JARDIN_SALA_CUNA') {
    return false;
  }
  return true;
}

function crearMapaCausasVacio(): Record<CausaRaizBrecha, { items: number; horasNetas: number; horasBrutas: number }> {
  const obj = {} as Record<CausaRaizBrecha, { items: number; horasNetas: number; horasBrutas: number }>;
  for (const c of CAUSAS_ORDEN) {
    obj[c] = { items: 0, horasNetas: 0, horasBrutas: 0 };
  }
  return obj;
}

function calcularSobreasignacionesSaas(
  registrosReales: ClasificacionRegistroSaas[],
  tabla: 'DOCENTE' | 'ASISTENTE',
  rbdInfoMap: Map<string, Establecimiento>
): SobreasignacionSaasItem[] {
  const byRun = new Map<string, ClasificacionRegistroSaas[]>();
  const byRunRbd = new Map<string, ClasificacionRegistroSaas[]>();

  for (const r of registrosReales) {
    if (!r.runNormalizado || r.estadoRun === 'PLACEHOLDER') continue;
    const arr = byRun.get(r.runNormalizado) || [];
    arr.push(r);
    byRun.set(r.runNormalizado, arr);

    const kRR = `${r.runNormalizado}||${r.rbd}`;
    const arrRR = byRunRbd.get(kRR) || [];
    arrRR.push(r);
    byRunRbd.set(kRR, arrRR);
  }

  const out: SobreasignacionSaasItem[] = [];

  for (const [run, grp] of byRun) {
    const total = round2(grp.reduce((s, r) => s + r.horasContrato, 0));
    if (total > 44.01) {
      const rbds = [...new Set(grp.map(r => r.rbd))];
      const porRbdMap = new Map<string, number>();
      for (const r of grp) {
        porRbdMap.set(r.rbd, round2((porRbdMap.get(r.rbd) || 0) + r.horasContrato));
      }
      out.push({
        runNormalizado: run,
        nombre: grp[0].nombreCompleto,
        tabla,
        ambito: rbds.length > 1 ? 'CONSOLIDADO_MULTI_COLEGIO' : 'ESTABLECIMIENTO',
        rbds,
        colegios: rbds.map(rbd => rbdInfoMap.get(rbd)?.nombre || rbd),
        horasTotales: total,
        excesoSobre44: round2(total - 44),
        registrosCount: grp.length,
        detallePorRbd: Array.from(porRbdMap.entries()).map(([rbd, horas]) => ({
          rbd,
          colegio: rbdInfoMap.get(rbd)?.nombre || rbd,
          horas
        }))
      });
    }
  }

  return out.sort((a, b) => b.horasTotales - a.horasTotales);
}

export interface EjecutarConciliacionParams {
  excelParsed: ExcelContratosParseResult;
  establecimientos: Establecimiento[];
  docentes: Docente[];
  asistentes: AsistenteEducacion[];
  opciones?: Partial<OpcionesConciliacion>;
}

/**
 * Motor determinístico y de solo lectura que cruza Excel RR. HH. vs. SaaS 2027 en 3 niveles:
 * Global/Estamento, Establecimiento (RBD) × Financiamiento, y Persona (RUN) × RBD × Financiamiento.
 * Garantiza matemáticamente residuoNoExplicado === 0 global y por cada RBD.
 */
export function ejecutarConciliacionDotacion(
  params: EjecutarConciliacionParams
): ResultadoConciliacionCompleto {
  const incluirSlepAdminCentral =
    params.opciones?.incluirSlepAdminCentral ??
    (params.opciones?.dependenciasIncluidas?.includes('SLEP_ADMIN_CENTRAL') ?? false);

  const depsBase: DependenciaExcel[] = params.opciones?.dependenciasIncluidas
    ? [...params.opciones.dependenciasIncluidas]
    : ['EDUCACION'];
  const depsSet = new Set<DependenciaExcel>(depsBase);
  if (incluirSlepAdminCentral) {
    depsSet.add('SLEP_ADMIN_CENTRAL');
  } else {
    depsSet.delete('SLEP_ADMIN_CENTRAL');
  }

  const opciones: OpcionesConciliacion = {
    dependenciasIncluidas: Array.from(depsSet),
    soloColegiosEscolares89: params.opciones?.soloColegiosEscolares89 ?? true,
    incluirSlepAdminCentral,
    fechaCorteVencimiento: params.opciones?.fechaCorteVencimiento || '2026-12-31'
  };

  // Mapa de establecimientos (con RBD canónico)
  const estMap = new Map<string, Establecimiento>();
  for (const e of params.establecimientos) {
    const rbd = resolveCanonicalRbd(e.rbd);
    if (rbd) estMap.set(rbd, { ...e, rbd });
  }

  // RBDs permitidos para el recorte principal
  const rbdsPermitidos = new Set<string>();
  for (const [rbd, est] of estMap) {
    if (opciones.soloColegiosEscolares89) {
      if (esColegioEscolar(est)) rbdsPermitidos.add(rbd);
    } else {
      rbdsPermitidos.add(rbd);
    }
  }

  // Filtrar filas Excel según dependencias incluidas
  const filasExcelEnAlcance = params.excelParsed.filas.filter(f => {
    if (!depsSet.has(f.dependencia)) return false;
    if (opciones.soloColegiosEscolares89 && f.rbdResuelto && rbdsPermitidos.size > 0) {
      const rbdCan = resolveCanonicalRbd(f.rbdResuelto);
      return rbdsPermitidos.has(rbdCan);
    }
    return true;
  });

  const filasExcelDoc = filasExcelEnAlcance.filter(f => f.estamento === 'DOCENTE');
  const filasExcelAsis = filasExcelEnAlcance.filter(f => f.estamento === 'ASISTENTE');

  // Clasificar registros SaaS (3 ejes ortogonales) dentro del alcance
  const saasDocClasifAll = params.docentes
    .filter(d => rbdsPermitidos.size === 0 || rbdsPermitidos.has(resolveCanonicalRbd(d.rbd)))
    .map(d => clasificarRegistroSaas({ ...d, rbd: resolveCanonicalRbd(d.rbd) }, 'DOCENTE'));

  const saasAsisClasifAll = params.asistentes
    .filter(a => rbdsPermitidos.size === 0 || rbdsPermitidos.has(resolveCanonicalRbd(a.rbd)))
    .map(a => clasificarRegistroSaas({ ...a, rbd: resolveCanonicalRbd(a.rbd) }, 'ASISTENTE'));

  const saasDocActivos = saasDocClasifAll.filter(r => r.activo);
  const saasAsisActivos = saasAsisClasifAll.filter(r => r.activo);

  const saasDocReales = saasDocActivos.filter(r => r.esReal);
  const saasAsisReales = saasAsisActivos.filter(r => r.esReal);

  // Construir puente hacia Estadísticas actual (Docentes)
  const vacantesConFlag = saasDocActivos.filter(r => r.esVacanteNn);
  const glosasPorProveerSinFlag = saasDocActivos.filter(
    r => !r.esVacanteNn && r.tieneGlosaVacante
  );
  const hibridosDoc = saasDocActivos.filter(r => r.esHibridoCritico);
  const vacantesSinRunValidoDoc = saasDocActivos.filter(
    r => (r.esVacanteNn || r.tieneGlosaVacante) && r.estadoRun !== 'VALIDO'
  );
  const otrosPlaceholderSinFlagDoc = saasDocActivos.filter(
    r => !r.esReal && !r.esVacanteNn && !r.tieneGlosaVacante
  );

  const saasRealesActivosHoras = round2(saasDocReales.reduce((s, r) => s + r.horasContrato, 0));
  const vacantesConFlagHoras = round2(vacantesConFlag.reduce((s, r) => s + r.horasContrato, 0));
  const glosasPorProveerSinFlagHoras = round2(
    glosasPorProveerSinFlag.reduce((s, r) => s + r.horasContrato, 0)
  );
  const otrosPlaceholderHoras = round2(
    otrosPlaceholderSinFlagDoc.reduce((s, r) => s + r.horasContrato, 0)
  );

  const totalEstadisticasActualHoras = round2(
    saasDocActivos.reduce((s, r) => s + r.horasContrato, 0)
  );

  const puenteEstadisticas: PuenteEstadisticasActual = {
    saasRealesActivosHoras,
    saasRealesActivosRegistros: saasDocReales.length,
    saasRealesActivosRuns: new Set(saasDocReales.map(r => r.runNormalizado)).size,
    vacantesConFlagHoras,
    vacantesConFlagRegistros: vacantesConFlag.length,
    glosasPorProveerSinFlagHoras,
    glosasPorProveerSinFlagRegistros: glosasPorProveerSinFlag.length,
    totalEstadisticasActualHoras,
    totalEstadisticasActualRegistros: saasDocActivos.length,
    hibridosRunValidoHoras: round2(hibridosDoc.reduce((s, r) => s + r.horasContrato, 0)),
    hibridosRunValidoRegistros: hibridosDoc.length,
    vacantesSinRunValidoHoras: round2(
      vacantesSinRunValidoDoc.reduce((s, r) => s + r.horasContrato, 0)
    ),
    vacantesSinRunValidoRegistros: vacantesSinRunValidoDoc.length,
    detalleHibridos: hibridosDoc,
    detalleVacantesConFlag: vacantesConFlag,
    detalleGlosasSinFlag: glosasPorProveerSinFlag,
    diferenciaPuenteVsTablero: round2(
      totalEstadisticasActualHoras -
        (saasRealesActivosHoras +
          vacantesConFlagHoras +
          glosasPorProveerSinFlagHoras +
          otrosPlaceholderHoras)
    )
  };

  // RUN SIN_DV o DV_INVALIDO (en ambas tablas)
  const runsSinDvODvInvalido: RunSinDvItem[] = [];
  for (const r of [...saasDocActivos, ...saasAsisActivos]) {
    if (r.estadoRun === 'SIN_DV' || r.estadoRun === 'DV_INVALIDO') {
      runsSinDvODvInvalido.push({
        id: r.id,
        tabla: r.tabla,
        rbd: r.rbd,
        colegioNombre: estMap.get(r.rbd)?.nombre || r.rbd,
        runRaw: r.runRaw,
        runNormalizado: r.runNormalizado,
        nombreCompleto: r.nombreCompleto,
        horasContrato: r.horasContrato,
        estadoRun: r.estadoRun,
        motivo: r.motivo
      });
    }
  }

  // Sobreasignaciones > 44 h en SaaS
  const sobreasignaciones44hSaasDocentes = calcularSobreasignacionesSaas(
    saasDocReales,
    'DOCENTE',
    estMap
  );
  const sobreasignaciones44hSaasAsistentes = calcularSobreasignacionesSaas(
    saasAsisReales,
    'ASISTENTE',
    estMap
  );

  // Detectar cruces entre tablas (Docentes <-> Asistentes)
  const excelDocByRun = new Map<string, FilaContratoExcel[]>();
  const excelAsisByRun = new Map<string, FilaContratoExcel[]>();
  const saasDocRealByRun = new Map<string, ClasificacionRegistroSaas[]>();
  const saasAsisRealByRun = new Map<string, ClasificacionRegistroSaas[]>();
  const saasDocHibridoByRun = new Map<string, ClasificacionRegistroSaas[]>();

  for (const f of filasExcelDoc) {
    const arr = excelDocByRun.get(f.runNormalizado) || [];
    arr.push(f);
    excelDocByRun.set(f.runNormalizado, arr);
  }
  for (const f of filasExcelAsis) {
    const arr = excelAsisByRun.get(f.runNormalizado) || [];
    arr.push(f);
    excelAsisByRun.set(f.runNormalizado, arr);
  }
  for (const r of saasDocReales) {
    const arr = saasDocRealByRun.get(r.runNormalizado) || [];
    arr.push(r);
    saasDocRealByRun.set(r.runNormalizado, arr);
  }
  for (const r of saasAsisReales) {
    const arr = saasAsisRealByRun.get(r.runNormalizado) || [];
    arr.push(r);
    saasAsisRealByRun.set(r.runNormalizado, arr);
  }
  for (const r of hibridosDoc) {
    const arr = saasDocHibridoByRun.get(r.runNormalizado) || [];
    arr.push(r);
    saasDocHibridoByRun.set(r.runNormalizado, arr);
  }

  const allRunsForCross = new Set<string>([
    ...excelDocByRun.keys(),
    ...excelAsisByRun.keys(),
    ...saasDocRealByRun.keys(),
    ...saasAsisRealByRun.keys()
  ]);

  const crucesEntreTablas: CruceEntreTablasItem[] = [];
  const runsConCruceTabla = new Set<string>();

  for (const run of allRunsForCross) {
    if (!run) continue;
    const eDoc = excelDocByRun.get(run) || [];
    const eAsis = excelAsisByRun.get(run) || [];
    const sDoc = saasDocRealByRun.get(run) || [];
    const sAsis = saasAsisRealByRun.get(run) || [];

    const hrsED = round2(eDoc.reduce((s, x) => s + x.horas, 0));
    const hrsEA = round2(eAsis.reduce((s, x) => s + x.horas, 0));
    const hrsSD = round2(sDoc.reduce((s, x) => s + x.horasContrato, 0));
    const hrsSA = round2(sAsis.reduce((s, x) => s + x.horasContrato, 0));

    let direccion: CruceEntreTablasItem['direccion'] | null = null;
    let detalle = '';

    if (hrsSD > 0 && hrsSA > 0) {
      direccion = 'DOBLE_TABLA_SAAS';
      detalle = `Presente simultáneamente en tablas docentes (${hrsSD} h) y asistentes_educacion (${hrsSA} h) en SaaS.`;
    } else if (hrsED > 0 && hrsSD === 0 && hrsSA > 0) {
      direccion = 'EXCEL_DOCENTE_A_SAAS_ASISTENTE';
      detalle = `Docente en Excel (${hrsED} h) cargado en asistentes_educacion (${hrsSA} h) en SaaS.`;
    } else if (hrsEA > 0 && hrsSA === 0 && hrsSD > 0) {
      direccion = 'EXCEL_ASISTENTE_A_SAAS_DOCENTE';
      detalle = `Asistente en Excel (${hrsEA} h) cargado en docentes (${hrsSD} h) en SaaS.`;
    }

    if (direccion) {
      runsConCruceTabla.add(run);
      const nombre =
        eDoc[0]?.nombre ||
        eAsis[0]?.nombre ||
        sDoc[0]?.nombreCompleto ||
        sAsis[0]?.nombreCompleto ||
        run;
      const rbdsExcel = [
        ...new Set([...eDoc, ...eAsis].map(x => resolveCanonicalRbd(x.rbdResuelto || '') || x.centroCosto))
      ];
      const rbdsSaas = [...new Set([...sDoc, ...sAsis].map(x => x.rbd))];
      crucesEntreTablas.push({
        runNormalizado: run,
        nombre,
        rbdsExcel,
        rbdsSaas,
        direccion,
        horasExcelDocente: hrsED,
        horasExcelAsistente: hrsEA,
        horasSaasDocente: hrsSD,
        horasSaasAsistente: hrsSA,
        detalle
      });
    }
  }

  // Sobreasignaciones Excel lookup
  const runsSobre44Excel = new Set<string>(
    params.excelParsed.autoAuditoria.sobreasignaciones44h.map(s => s.runNormalizado)
  );
  const runsSobre44Saas = new Set<string>([
    ...sobreasignaciones44hSaasDocentes.map(s => s.runNormalizado),
    ...sobreasignaciones44hSaasAsistentes.map(s => s.runNormalizado)
  ]);

  // Índice rápido de totales Excel/SaaS por RUN y por (RUN, RBD)
  const excelDocTotalByRun = new Map<string, number>();
  const saasDocTotalByRun = new Map<string, number>();
  const excelDocTotalByRunRbd = new Map<string, number>();
  const saasDocTotalByRunRbd = new Map<string, number>();
  const excelDocRbdsByRun = new Map<string, Set<string>>();
  const saasDocRbdsByRun = new Map<string, Set<string>>();

  // Construir tuplas (RUN, RBD, Financiamiento) para Docentes
  type TupleAccum = {
    runNormalizado: string;
    rbd: string;
    financiamiento: FinanciamientoCanonico;
    horasExcel: number;
    horasSaasReal: number;
    filasExcel: FilaContratoExcel[];
    registrosSaasDocentes: ClasificacionRegistroSaas[];
  };
  const tupleMap = new Map<string, TupleAccum>();

  const getOrCreateTuple = (run: string, rbd: string, fin: FinanciamientoCanonico): TupleAccum => {
    const key = `${run}||${rbd}||${fin}`;
    let t = tupleMap.get(key);
    if (!t) {
      t = {
        runNormalizado: run,
        rbd,
        financiamiento: fin,
        horasExcel: 0,
        horasSaasReal: 0,
        filasExcel: [],
        registrosSaasDocentes: []
      };
      tupleMap.set(key, t);
    }
    return t;
  };

  for (const f of filasExcelDoc) {
    const rbd = f.rbdResuelto ? resolveCanonicalRbd(f.rbdResuelto) : `SIN_RBD:${f.centroCosto || 'SIN_ASIGNAR'}`;
    const t = getOrCreateTuple(f.runNormalizado, rbd, f.financiamiento);
    t.horasExcel = round2(t.horasExcel + f.horas);
    t.filasExcel.push(f);

    excelDocTotalByRun.set(f.runNormalizado, round2((excelDocTotalByRun.get(f.runNormalizado) || 0) + f.horas));
    const rr = `${f.runNormalizado}||${rbd}`;
    excelDocTotalByRunRbd.set(rr, round2((excelDocTotalByRunRbd.get(rr) || 0) + f.horas));

    const rbdSet = excelDocRbdsByRun.get(f.runNormalizado) || new Set<string>();
    rbdSet.add(rbd);
    excelDocRbdsByRun.set(f.runNormalizado, rbdSet);
  }

  for (const r of saasDocReales) {
    const rbd = r.rbd;
    let added = false;
    for (const fin of FINANCIAMIENTOS) {
      const hrs = round2(r.financiamientoDesglose[fin] || 0);
      if (hrs !== 0) {
        const t = getOrCreateTuple(r.runNormalizado, rbd, fin);
        t.horasSaasReal = round2(t.horasSaasReal + hrs);
        if (!t.registrosSaasDocentes.includes(r)) t.registrosSaasDocentes.push(r);
        added = true;
      }
    }
    if (!added) {
      const t = getOrCreateTuple(r.runNormalizado, rbd, 'SUBVENCION_GENERAL');
      t.registrosSaasDocentes.push(r);
    }

    saasDocTotalByRun.set(r.runNormalizado, round2((saasDocTotalByRun.get(r.runNormalizado) || 0) + r.horasContrato));
    const rr = `${r.runNormalizado}||${rbd}`;
    saasDocTotalByRunRbd.set(rr, round2((saasDocTotalByRunRbd.get(rr) || 0) + r.horasContrato));

    const rbdSet = saasDocRbdsByRun.get(r.runNormalizado) || new Set<string>();
    rbdSet.add(rbd);
    saasDocRbdsByRun.set(r.runNormalizado, rbdSet);
  }

  // Asignar causa raíz primaria mutuamente excluyente a cada tupla
  const nominaBrechasDocentes: BrechaNominaItem[] = [];
  const porCausaAccum: Record<
    CausaRaizBrecha,
    { items: number; runs: Set<string>; horasNetas: number; horasBrutas: number }
  > = {} as any;
  for (const c of CAUSAS_ORDEN) {
    porCausaAccum[c] = { items: 0, runs: new Set(), horasNetas: 0, horasBrutas: 0 };
  }

  // Acumuladores por RBD
  const rbdsEnResultado = new Set<string>([...rbdsPermitidos]);
  for (const t of tupleMap.values()) {
    rbdsEnResultado.add(t.rbd);
  }

  for (const t of tupleMap.values()) {
    const delta = round2(t.horasSaasReal - t.horasExcel);
    const deltaAbs = round2(Math.abs(delta));
    const rrKey = `${t.runNormalizado}||${t.rbd}`;
    const hrsExcelRbd = excelDocTotalByRunRbd.get(rrKey) || 0;
    const hrsSaasRbd = saasDocTotalByRunRbd.get(rrKey) || 0;
    const hrsExcelGlobal = excelDocTotalByRun.get(t.runNormalizado) || 0;
    const hrsSaasGlobal = saasDocTotalByRun.get(t.runNormalizado) || 0;
    const rbdsE = excelDocRbdsByRun.get(t.runNormalizado) || new Set<string>();
    const rbdsS = saasDocRbdsByRun.get(t.runNormalizado) || new Set<string>();
    const est = estMap.get(t.rbd);
    const sDocReg = t.registrosSaasDocentes[0];
    const sAsisRegs = saasAsisRealByRun.get(t.runNormalizado) || [];
    const esHibrido = saasDocHibridoByRun.has(t.runNormalizado);
    const tieneCruce = runsConCruceTabla.has(t.runNormalizado);
    const estadoRun =
      sDocReg?.estadoRun ||
      t.filasExcel[0]?.estadoRun ||
      'VALIDO';

    const fechasTerm = t.filasExcel
      .map(f => f.fechaTermino)
      .filter((x): x is string => Boolean(x))
      .sort();
    const fechaTerminoMinExcel = fechasTerm[0] || null;
    const todasVencen2026 =
      t.filasExcel.length > 0 &&
      t.filasExcel.every(f => Boolean(f.fechaTermino && f.fechaTermino <= opciones.fechaCorteVencimiento));
    const algunaVence2026 = t.filasExcel.some(
      f => Boolean(f.fechaTermino && f.fechaTermino <= opciones.fechaCorteVencimiento)
    );

    const esSinRbd = t.rbd.startsWith('SIN_RBD:');
    const tieneAnonExcel = esSinRbd || t.financiamiento === 'SIN_MAPEAR';

    // Orden estricto de precedencia mutuamente excluyente
    let causaRaiz: CausaRaizBrecha;
    let detalleCausa = '';

    if (Math.abs(delta) < 0.005) {
      causaRaiz = 'CUADRADO';
      detalleCausa = 'Sin diferencia horaria en RUN + RBD + Financiamiento.';
    } else if (esHibrido) {
      causaRaiz = 'HIBRIDO_POR_PROVEER_RUN_VALIDO';
      detalleCausa = `RUN válido con registro híbrido (es_vacante_nn o glosa Por Proveer) en SaaS.`;
    } else if (estadoRun === 'SIN_DV' || estadoRun === 'DV_INVALIDO') {
      causaRaiz = 'RUN_SIN_DV_O_FORMATO';
      detalleCausa = `RUN clasificado como ${estadoRun}; requiere corrección de formato para cruzar correctamente.`;
    } else if (tieneCruce) {
      causaRaiz = 'CRUCE_ENTRE_TABLAS';
      detalleCausa = 'Funcionario con cruce entre docentes y asistentes_educacion.';
    } else if (hrsExcelRbd > 0 && hrsSaasRbd > 0 && Math.abs(hrsExcelRbd - hrsSaasRbd) < 0.01) {
      causaRaiz = 'TRASPASO_FINANCIAMIENTO';
      detalleCausa = `Mismas ${hrsExcelRbd} h en RBD ${t.rbd}, desplazadas entre líneas de financiamiento.`;
    } else if (hrsExcelGlobal > 0 && hrsSaasGlobal > 0 && (rbdsE.size !== rbdsS.size || [...rbdsE].some(r => !rbdsS.has(r))) && (t.horasExcel === 0 || t.horasSaasReal === 0)) {
      causaRaiz = 'TRASPASO_ESTABLECIMIENTO';
      detalleCausa = `RUN presente en ambos sistemas pero en distinto RBD (Excel: ${[...rbdsE].join(', ')} / SaaS: ${[...rbdsS].join(', ')}).`;
    } else if (tieneAnonExcel) {
      causaRaiz = 'ANOMALIA_FUENTE_EXCEL';
      detalleCausa = t.rbd.startsWith('SIN_RBD:SLEP')
        ? 'Docente técnico de Administración Central SLEP (T39), sin RBD escolar.'
        : esSinRbd
        ? 'Centro de costo en Excel pendiente de mapeo a RBD o Sin Asignar.'
        : 'Financiamiento en Excel sin mapeo canónico.';
    } else if (t.horasSaasReal === 0 && t.horasExcel > 0) {
      if (todasVencen2026) {
        causaRaiz = 'SOLO_EXCEL_VENCE_2026';
        detalleCausa = `Solo en Excel RR. HH. con término <= ${opciones.fechaCorteVencimiento} (${fechaTerminoMinExcel}).`;
      } else {
        causaRaiz = 'SOLO_EXCEL_VIGENTE_2027';
        detalleCausa = 'Contrato vigente en Excel RR. HH. ausente en SaaS 2027.';
      }
    } else if (t.horasExcel === 0 && t.horasSaasReal > 0) {
      causaRaiz = 'SOLO_SAAS_REAL';
      detalleCausa = 'Docente real en SaaS 2027 ausente en este financiamiento/colegio del Excel.';
    } else if (delta < 0) {
      causaRaiz = 'DIF_HORAS_MENOS_SAAS';
      detalleCausa = `Presente en ambos: SaaS tiene ${Math.abs(delta)} h menos que Excel.`;
    } else {
      causaRaiz = 'DIF_HORAS_MAS_SAAS';
      detalleCausa = `Presente en ambos: SaaS tiene ${delta} h más que Excel.`;
    }

    const prioridad: BrechaNominaItem['prioridad'] =
      causaRaiz === 'CUADRADO'
        ? 'BAJA'
        : causaRaiz === 'HIBRIDO_POR_PROVEER_RUN_VALIDO' ||
          causaRaiz === 'CRUCE_ENTRE_TABLAS' ||
          causaRaiz === 'RUN_SIN_DV_O_FORMATO' ||
          deltaAbs >= 20
        ? 'ALTA'
        : 'MEDIA';

    const nombre =
      t.filasExcel[0]?.nombre ||
      sDocReg?.nombreCompleto ||
      sAsisRegs[0]?.nombreCompleto ||
      t.runNormalizado;

    const esSlepT39 = t.rbd.startsWith('SIN_RBD:SLEP');
    const nombreColegio = est?.nombre || (esSlepT39 ? 'SLEP Administración Central (T39)' : t.filasExcel[0]?.centroCosto || t.rbd);
    const comunaColegio = est?.comuna || (esSlepT39 ? 'Nivel Central' : '');

    const item: BrechaNominaItem = {
      id: `${t.runNormalizado}|${t.rbd}|${t.financiamiento}`,
      runNormalizado: t.runNormalizado,
      nombre,
      rbd: t.rbd,
      colegioNombre: nombreColegio,
      comuna: comunaColegio,
      tipoEstablecimiento: est?.tipo || (esSlepT39 ? 'ADMIN_CENTRAL' : 'ESCUELA'),
      estamento: 'DOCENTE',
      financiamiento: t.financiamiento,
      horasExcel: t.horasExcel,
      horasSaasReal: t.horasSaasReal,
      delta,
      deltaAbsoluto: deltaAbs,
      causaRaiz,
      detalleCausa,
      venceEn2026: algunaVence2026,
      fechaTerminoMinExcel,
      supera44hExcel: runsSobre44Excel.has(t.runNormalizado),
      supera44hSaas: runsSobre44Saas.has(t.runNormalizado),
      esMultiColegio: new Set([...rbdsE, ...rbdsS]).size > 1,
      tieneCruceTabla: tieneCruce,
      esHibrido,
      estadoRun,
      horasExcelTotalRbd: hrsExcelRbd,
      horasSaasRealTotalRbd: hrsSaasRbd,
      calidadContractualExcel: obtenerCalidadPredominante(
        t.filasExcel.map(f => ({ label: f.tipoContrato, horas: f.horas }))
      ),
      calidadContractualSaas: obtenerCalidadPredominante(
        t.registrosSaasDocentes.map(r => ({ label: r.calidadJuridica || '', horas: r.horasContrato }))
      ),
      filasExcel: t.filasExcel,
      registrosSaasDocentes: t.registrosSaasDocentes,
      registrosSaasAsistentes: sAsisRegs,
      prioridad
    };

    nominaBrechasDocentes.push(item);

    porCausaAccum[causaRaiz].items++;
    porCausaAccum[causaRaiz].runs.add(t.runNormalizado);
    porCausaAccum[causaRaiz].horasNetas = round2(porCausaAccum[causaRaiz].horasNetas + delta);
    porCausaAccum[causaRaiz].horasBrutas = round2(porCausaAccum[causaRaiz].horasBrutas + deltaAbs);
  }

  // Resumen por colegio (Nivel 2)
  const porColegio: ResumenColegioConciliacion[] = [];
  for (const rbd of Array.from(rbdsEnResultado).sort()) {
    const est = estMap.get(rbd);
    const itemsRbd = nominaBrechasDocentes.filter(it => it.rbd === rbd);
    const eDocRbd = filasExcelDoc.filter(
      f => (f.rbdResuelto ? resolveCanonicalRbd(f.rbdResuelto) : `SIN_RBD:${f.centroCosto || 'SIN_ASIGNAR'}`) === rbd
    );
    const sDocRbd = saasDocReales.filter(r => r.rbd === rbd);
    const eAsisRbd = filasExcelAsis.filter(
      f => (f.rbdResuelto ? resolveCanonicalRbd(f.rbdResuelto) : `SIN_RBD:${f.centroCosto || 'SIN_ASIGNAR'}`) === rbd
    );
    const sAsisRbd = saasAsisReales.filter(r => r.rbd === rbd);

    const hrsExDoc = round2(eDocRbd.reduce((s, x) => s + x.horas, 0));
    const hrsSaDoc = round2(sDocRbd.reduce((s, x) => s + x.horasContrato, 0));
    const difNeta = round2(hrsSaDoc - hrsExDoc);
    const variacionBruta = round2(itemsRbd.reduce((s, it) => s + it.deltaAbsoluto, 0));

    // Variación bruta por RUN total dentro del RBD
    const runDeltaRbdMap = new Map<string, number>();
    for (const it of itemsRbd) {
      runDeltaRbdMap.set(it.runNormalizado, round2((runDeltaRbdMap.get(it.runNormalizado) || 0) + it.delta));
    }
    const variacionBrutaPorRun = round2(
      Array.from(runDeltaRbdMap.values()).reduce((s, d) => s + Math.abs(d), 0)
    );

    const deltaGeneral = round2(
      itemsRbd.filter(i => i.financiamiento === 'SUBVENCION_GENERAL').reduce((s, i) => s + i.delta, 0)
    );
    const deltaPie = round2(
      itemsRbd.filter(i => i.financiamiento === 'PIE').reduce((s, i) => s + i.delta, 0)
    );
    const deltaSep = round2(
      itemsRbd.filter(i => i.financiamiento === 'SEP').reduce((s, i) => s + i.delta, 0)
    );
    const deltaSinMapear = round2(
      itemsRbd.filter(i => i.financiamiento === 'SIN_MAPEAR').reduce((s, i) => s + i.delta, 0)
    );

    const desglosePorCausa = crearMapaCausasVacio();
    for (const it of itemsRbd) {
      desglosePorCausa[it.causaRaiz].items++;
      desglosePorCausa[it.causaRaiz].horasNetas = round2(desglosePorCausa[it.causaRaiz].horasNetas + it.delta);
      desglosePorCausa[it.causaRaiz].horasBrutas = round2(desglosePorCausa[it.causaRaiz].horasBrutas + it.deltaAbsoluto);
    }

    const sumaCausasRbd = round2(
      CAUSAS_ORDEN.reduce((s, c) => s + desglosePorCausa[c].horasNetas, 0)
    );
    const residuoNoExplicado = round2(difNeta - sumaCausasRbd);

    // Horas neutras por traspaso de financiamiento (solo lado positivo para no duplicar)
    const traspasoPos = itemsRbd
      .filter(i => i.causaRaiz === 'TRASPASO_FINANCIAMIENTO' && i.delta > 0)
      .reduce((s, i) => s + i.delta, 0);

    const crucesTablaCount = new Set(itemsRbd.filter(i => i.tieneCruceTabla).map(i => i.runNormalizado)).size;
    const alertas44hExcel = new Set(
      itemsRbd.filter(i => i.supera44hExcel).map(i => i.runNormalizado)
    ).size;
    const alertas44hSaas = new Set(
      itemsRbd.filter(i => i.supera44hSaas).map(i => i.runNormalizado)
    ).size;
    const alertasSinDv = runsSinDvODvInvalido.filter(r => r.rbd === rbd).length;
    const alertasHibridos = hibridosDoc.filter(r => r.rbd === rbd).length;
    const vacantesNnHoras = round2(
      vacantesConFlag.filter(r => r.rbd === rbd).reduce((s, r) => s + r.horasContrato, 0)
    );
    const porProveerSinFlagHoras = round2(
      glosasPorProveerSinFlag.filter(r => r.rbd === rbd).reduce((s, r) => s + r.horasContrato, 0)
    );

    const estadoSemaforo: EstadoSemaforoColegio =
      Math.abs(difNeta) < 0.01 && variacionBruta < 0.01
        ? 'CUADRADO'
        : Math.abs(difNeta) <= 22 && variacionBruta <= 44
        ? 'DIFERENCIA_MENOR'
        : 'BRECHA_CRITICA';

    const hrsExAsis = round2(eAsisRbd.reduce((s, x) => s + x.horas, 0));
    const hrsSaAsis = round2(sAsisRbd.reduce((s, x) => s + x.horasContrato, 0));

    const esSlepT39Rbd = rbd.startsWith('SIN_RBD:SLEP');
    porColegio.push({
      rbd,
      nombre: est?.nombre || (esSlepT39Rbd ? 'SLEP Administración Central (T39)' : eDocRbd[0]?.centroCosto || rbd),
      comuna: est?.comuna || (esSlepT39Rbd ? 'Nivel Central' : ''),
      tipo: est?.tipo || (esSlepT39Rbd ? 'ADMIN_CENTRAL' : 'ESCUELA'),
      horasExcelDocentes: hrsExDoc,
      runsExcelDocentes: new Set(eDocRbd.map(x => x.runNormalizado)).size,
      filasExcelDocentes: eDocRbd.length,
      horasSaasRealDocentes: hrsSaDoc,
      runsSaasRealDocentes: new Set(sDocRbd.map(x => x.runNormalizado)).size,
      filasSaasRealDocentes: sDocRbd.length,
      difNetaDocentes: difNeta,
      variacionBrutaDocentes: variacionBruta,
      variacionBrutaPorRun,
      deltaGeneral,
      deltaPie,
      deltaSep,
      deltaSinMapear,
      horasNeutrasTraspasoFinanciamiento: round2(traspasoPos),
      crucesTablaCount,
      alertas44hExcel,
      alertas44hSaas,
      alertasSinDv,
      alertasHibridos,
      vacantesNnHoras,
      porProveerSinFlagHoras,
      estadoSemaforo,
      residuoNoExplicado,
      desglosePorCausa,
      horasExcelAsistentes: hrsExAsis,
      horasSaasRealAsistentes: hrsSaAsis,
      difNetaAsistentes: round2(hrsSaAsis - hrsExAsis)
    });
  }

  porColegio.sort((a, b) => b.variacionBrutaDocentes - a.variacionBrutaDocentes);

  // Nivel 1: Global Docentes
  const docentesExcelHoras = round2(filasExcelDoc.reduce((s, f) => s + f.horas, 0));
  const docentesSaasRealHoras = round2(saasDocReales.reduce((s, r) => s + r.horasContrato, 0));
  const difNetaDocentes = round2(docentesSaasRealHoras - docentesExcelHoras);
  const difPorcentajeDocentes =
    docentesExcelHoras > 0 ? round2((difNetaDocentes / docentesExcelHoras) * 100) : 0;

  const resumenCausas: ResumenCausaRaiz[] = CAUSAS_ORDEN.map(causa => ({
    causa,
    etiqueta: ETIQUETAS_CAUSA_RAIZ[causa].etiqueta,
    descripcion: ETIQUETAS_CAUSA_RAIZ[causa].descripcion,
    items: porCausaAccum[causa].items,
    runsUnicos: porCausaAccum[causa].runs.size,
    horasNetas: porCausaAccum[causa].horasNetas,
    horasBrutas: porCausaAccum[causa].horasBrutas
  }));

  const sumaNetasCausasGlobal = round2(resumenCausas.reduce((s, c) => s + c.horasNetas, 0));
  const residuoNoExplicadoGlobal = round2(difNetaDocentes - sumaNetasCausasGlobal);

  // Financiamiento Docentes global
  const financiamientoDocentes = {} as ResultadoConciliacionCompleto['financiamientoDocentes'];
  for (const fin of FINANCIAMIENTOS) {
    const excel = round2(
      filasExcelDoc.filter(f => f.financiamiento === fin).reduce((s, f) => s + f.horas, 0)
    );
    const saasReal = round2(
      saasDocReales.reduce((s, r) => s + (r.financiamientoDesglose[fin] || 0), 0)
    );
    financiamientoDocentes[fin] = {
      excel,
      saasReal,
      delta: round2(saasReal - excel)
    };
  }

  // Movimientos a nivel Persona (RUN) para Docentes
  const allDocRuns = new Set<string>([
    ...excelDocByRun.keys(),
    ...saasDocRealByRun.keys()
  ]);
  const movDetalle: MovimientoPersonaDocente[] = [];
  let cuadrados = 0;
  let menosHorasCount = 0;
  let menosHorasDelta = 0;
  let masHorasCount = 0;
  let masHorasDelta = 0;
  let soloExcelCount = 0;
  let soloExcelDelta = 0;
  let soloExcelVence2026Count = 0;
  let soloExcelVence2026Horas = 0;
  let soloSaasCount = 0;
  let soloSaasDelta = 0;

  for (const run of allDocRuns) {
    const eRows = excelDocByRun.get(run) || [];
    const sRows = saasDocRealByRun.get(run) || [];
    const hrsE = round2(eRows.reduce((s, x) => s + x.horas, 0));
    const hrsS = round2(sRows.reduce((s, x) => s + x.horasContrato, 0));
    const delta = round2(hrsS - hrsE);
    const vence2026 =
      eRows.length > 0 &&
      eRows.every(f => Boolean(f.fechaTermino && f.fechaTermino <= opciones.fechaCorteVencimiento));

    let tipo: MovimientoPersonaDocente['tipo'];
    if (Math.abs(delta) < 0.005) {
      tipo = 'CUADRADO';
      cuadrados++;
    } else if (hrsS === 0 && hrsE > 0) {
      soloExcelCount++;
      soloExcelDelta = round2(soloExcelDelta + delta);
      if (vence2026) {
        tipo = 'SOLO_EXCEL_VENCE_2026';
        soloExcelVence2026Count++;
        soloExcelVence2026Horas = round2(soloExcelVence2026Horas + hrsE);
      } else {
        tipo = 'SOLO_EXCEL_VIGENTE_2027';
      }
    } else if (hrsE === 0 && hrsS > 0) {
      tipo = 'SOLO_SAAS_REAL';
      soloSaasCount++;
      soloSaasDelta = round2(soloSaasDelta + delta);
    } else if (delta < 0) {
      tipo = 'MENOS_HORAS_SAAS';
      menosHorasCount++;
      menosHorasDelta = round2(menosHorasDelta + delta);
    } else {
      tipo = 'MAS_HORAS_SAAS';
      masHorasCount++;
      masHorasDelta = round2(masHorasDelta + delta);
    }

    movDetalle.push({
      runNormalizado: run,
      nombre: eRows[0]?.nombre || sRows[0]?.nombreCompleto || run,
      horasExcelTotal: hrsE,
      horasSaasRealTotal: hrsS,
      delta,
      tipo,
      rbdsExcel: [...new Set(eRows.map(x => resolveCanonicalRbd(x.rbdResuelto || '') || x.centroCosto))],
      rbdsSaas: [...new Set(sRows.map(x => x.rbd))],
      venceEn2026: vence2026,
      esHibrido: saasDocHibridoByRun.has(run),
      tieneCruceTabla: runsConCruceTabla.has(run)
    });
  }

  // Índice rápido para modal lado a lado
  const detallePorRun: ResultadoConciliacionCompleto['detallePorRun'] = {};
  const allRunsAll = new Set<string>([
    ...params.excelParsed.filas.map(f => f.runNormalizado),
    ...saasDocClasifAll.map(r => r.runNormalizado),
    ...saasAsisClasifAll.map(r => r.runNormalizado)
  ]);

  for (const run of allRunsAll) {
    if (!run) continue;
    const fEx = params.excelParsed.filas.filter(f => f.runNormalizado === run);
    const sDoc = saasDocClasifAll.filter(r => r.runNormalizado === run);
    const sAsis = saasAsisClasifAll.filter(r => r.runNormalizado === run);
    const nombre =
      fEx[0]?.nombre || sDoc[0]?.nombreCompleto || sAsis[0]?.nombreCompleto || run;
    detallePorRun[run] = {
      runNormalizado: run,
      nombre,
      filasExcel: fEx,
      registrosSaasDocentes: sDoc,
      registrosSaasAsistentes: sAsis
    };
  }

  // Resumen de Asistentes
  const hrsExAsis = round2(filasExcelAsis.reduce((s, f) => s + f.horas, 0));
  const hrsSaAsis = round2(saasAsisReales.reduce((s, r) => s + r.horasContrato, 0));
  const hrsVacAsis = round2(
    saasAsisActivos
      .filter(r => r.esVacanteNn || r.tieneGlosaVacante)
      .reduce((s, r) => s + r.horasContrato, 0)
  );

  const variacionBrutaDocentes = round2(
    nominaBrechasDocentes.reduce((s, it) => s + it.deltaAbsoluto, 0)
  );
  const variacionBrutaPorColegio = round2(
    porColegio.reduce((s, c) => s + Math.abs(c.difNetaDocentes), 0)
  );
  const colegiosCuadradosExactos = porColegio.filter(
    c => Math.abs(c.difNetaDocentes) < 0.01
  ).length;

  return {
    generadoEn: new Date().toISOString(),
    opciones,
    cabeceraExcel: params.excelParsed.cabecera,
    autoAuditoriaExcel: params.excelParsed.autoAuditoria,
    resolucionColegios: params.excelParsed.resolucionColegios,
    pendientesMapeoManual: params.excelParsed.pendientesMapeoManual,
    totalColegiosEvaluados: porColegio.length,
    colegiosCuadradosExactos,
    docentesExcelHoras,
    docentesExcelRuns: excelDocByRun.size,
    docentesExcelFilas: filasExcelDoc.length,
    docentesSaasRealHoras,
    docentesSaasRealRuns: saasDocRealByRun.size,
    docentesSaasRealFilas: saasDocReales.length,
    difNetaDocentes,
    difPorcentajeDocentes,
    variacionBrutaDocentes,
    variacionBrutaPorColegio,
    residuoNoExplicadoGlobal,
    financiamientoDocentes,
    movimientosPersonasDocentes: {
      cuadrados,
      menosHorasCount,
      menosHorasDelta,
      masHorasCount,
      masHorasDelta,
      soloExcelCount,
      soloExcelDelta,
      soloExcelVence2026Count,
      soloExcelVence2026Horas,
      soloSaasCount,
      soloSaasDelta,
      detalle: movDetalle
    },
    resumenCausas,
    puenteEstadisticas,
    porColegio,
    nominaBrechasDocentes: nominaBrechasDocentes.sort(
      (a, b) => b.deltaAbsoluto - a.deltaAbsoluto
    ),
    crucesEntreTablas,
    sobreasignaciones44hSaasDocentes,
    sobreasignaciones44hSaasAsistentes,
    runsSinDvODvInvalido,
    asistentesResumen: {
      horasExcel: hrsExAsis,
      runsExcel: excelAsisByRun.size,
      filasExcel: filasExcelAsis.length,
      horasSaasReal: hrsSaAsis,
      runsSaasReal: saasAsisRealByRun.size,
      filasSaasReal: saasAsisReales.length,
      difNeta: round2(hrsSaAsis - hrsExAsis),
      horasVacantesNn: hrsVacAsis,
      runsSinDvCount: runsSinDvODvInvalido.filter(r => r.tabla === 'ASISTENTE').length,
      sobreasignaciones44hSaas: sobreasignaciones44hSaasAsistentes,
      sobreasignaciones44hExcel: params.excelParsed.autoAuditoria.sobreasignaciones44h.filter(
        s => s.estamento === 'ASISTENTE'
      )
    },
    detallePorRun
  };
}
