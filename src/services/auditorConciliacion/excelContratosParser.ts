import * as XLSX from 'xlsx';
import type { Establecimiento } from '../../types';
import type {
  AuditoriaCabeceraExcel,
  AutoAuditoriaExcel,
  DependenciaExcel,
  EstamentoOrigen,
  ExcelContratosParseResult,
  FilaContratoExcel,
  FinanciamientoCanonico,
  GrupoDuplicadoExcel,
  InconsistenciaTotalHorasExcel,
  ResolucionColegioItem,
  RunSinContratoPrincipalExcel,
  SobreasignacionExcel
} from '../../types/auditorConciliacionTypes';
import { clasificarRun } from './runClassifier';
import { construirIndiceEstablecimientos, resolverNombreColegio } from './schoolResolver';

const FECHA_CORTE_2026_DEFAULT = '2026-12-31';

/**
 * Convierte un valor de celda fecha de Excel (número serial, Date o string DD-MM-YYYY / YYYY-MM-DD)
 * a formato ISO YYYY-MM-DD o null.
 */
export function parseExcelFechaIso(val: unknown): string | null {
  if (val === null || val === undefined || val === '') return null;

  if (val instanceof Date && !isNaN(val.getTime())) {
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  if (typeof val === 'number' && Number.isFinite(val) && val > 20000 && val < 90000) {
    // Epoch Excel (sistema 1900 con bug de 1900 bisiesto): 25569 días entre 1899-12-30 y 1970-01-01
    const utcMs = Math.round((val - 25569) * 86400 * 1000);
    const dt = new Date(utcMs);
    if (!isNaN(dt.getTime())) {
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }

  const str = String(val).trim();
  if (!str || str === '--' || str.toLowerCase() === 'indefinido') return null;

  const ddmmyyyy = str.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (ddmmyyyy) {
    return `${ddmmyyyy[3]}-${ddmmyyyy[2].padStart(2, '0')}-${ddmmyyyy[1].padStart(2, '0')}`;
  }

  const yyyymmdd = str.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (yyyymmdd) {
    return `${yyyymmdd[1]}-${yyyymmdd[2].padStart(2, '0')}-${yyyymmdd[3].padStart(2, '0')}`;
  }

  return null;
}

function parseNumero(val: unknown): number {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  const s = String(val ?? '').trim();
  if (!s) return 0;
  // Soporta coma decimal chilena o punto decimal
  const normalized = s.includes(',') && s.includes('.')
    ? s.replace(/\./g, '').replace(',', '.')
    : s.replace(',', '.');
  const n = parseFloat(normalized);
  return Number.isFinite(n) ? n : 0;
}

function parseEnteroOpcional(val: unknown): number | null {
  if (val === null || val === undefined || String(val).trim() === '') return null;
  const n = parseNumero(val);
  return Number.isFinite(n) ? Math.round(n) : null;
}

function normalizarHeaderKey(val: unknown): string {
  return String(val ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function clasificarDependenciaExcel(departamento: string, centroCosto: string): DependenciaExcel {
  const depNorm = normalizarHeaderKey(departamento);
  const ccNorm = normalizarHeaderKey(centroCosto);

  if (depNorm.includes('educacion')) return 'EDUCACION';
  if (depNorm.includes('junji') || depNorm.includes('vtf')) return 'JUNJI';
  if (depNorm.includes('administracion central') || depNorm.includes('slep') || ccNorm.includes('slep 39t')) {
    return 'SLEP_ADMIN_CENTRAL';
  }
  if (!depNorm || depNorm === 'sin asignar') return 'SIN_ASIGNAR';
  return 'SIN_ASIGNAR';
}

export function clasificarFinanciamientoExcel(programaEducacion: string): FinanciamientoCanonico {
  const norm = normalizarHeaderKey(programaEducacion);
  if (norm === 'general' || norm.includes('subvencion general') || norm === 'regular') {
    return 'SUBVENCION_GENERAL';
  }
  if (norm === 'pie' || norm.includes('integracion')) return 'PIE';
  if (norm === 'sep' || norm.includes('preferencial')) return 'SEP';
  return 'SIN_MAPEAR';
}

export function clasificarEstamentoExcel(legislacion: string): EstamentoOrigen {
  const norm = normalizarHeaderKey(legislacion);
  if (norm.includes('docente')) return 'DOCENTE';
  return 'ASISTENTE';
}

function buscarColumna(headersNorm: string[], candidatos: string[]): number {
  for (const cand of candidatos) {
    const idx = headersNorm.findIndex(h => h === cand);
    if (idx !== -1) return idx;
  }
  for (const cand of candidatos) {
    const idx = headersNorm.findIndex(h => h.includes(cand));
    if (idx !== -1) return idx;
  }
  return -1;
}

/**
 * Parsea un archivo Excel de contratos de RR. HH. (`.xlsx`) en memoria,
 * ejecuta auditoría de cabecera, normalización RUN/colegio/financiamiento y auto-auditoría de anomalías.
 */
export function parseExcelContratosBuffer(
  buffer: ArrayBuffer | Uint8Array,
  establecimientos: Establecimiento[],
  manualOverrides?: Record<string, string>,
  fechaCorteVencimiento: string = FECHA_CORTE_2026_DEFAULT
): ExcelContratosParseResult {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheetName =
    wb.SheetNames.find(n => /contrato|general/i.test(n)) || wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) {
    throw new Error('El archivo Excel no contiene hojas legibles.');
  }

  const rawRows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, defval: '' });

  // Detectar dinámicamente fila de cabecera (buscar RUN + Nombre)
  let headerRowIdx = -1;
  for (let i = 0; i < Math.min(30, rawRows.length); i++) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;
    const norm = row.map(normalizarHeaderKey);
    const hasRun = norm.some(c => c === 'run' || c === 'rut');
    const hasNombre = norm.some(c => c.includes('nombre'));
    if (hasRun && hasNombre) {
      headerRowIdx = i;
      break;
    }
  }
  if (headerRowIdx === -1) {
    throw new Error(
      'No se encontró la fila de cabeceras (columnas RUN y Nombre) en las primeras 30 filas del Excel.'
    );
  }

  // Extraer metadatos previos a la fila de cabeceras
  let empleador = '';
  let rutEmpleador = '';
  let periodoDeclarado = '';
  let filtroAplicado = '';
  let estadoDeclarado = '';
  let fechaEmision: string | null = null;
  let funcionariosDeclarados: number | null = null;
  let registrosDeclarados: number | null = null;

  for (let i = 0; i < headerRowIdx; i++) {
    const row = rawRows[i] || [];
    const label = normalizarHeaderKey(row[0]);
    const valCell = row.slice(1).find(c => String(c ?? '').trim() !== '');
    if (label.includes('empleador')) empleador = String(valCell ?? '').trim();
    else if (label === 'rut') rutEmpleador = String(valCell ?? '').trim();
    else if (label.includes('periodo')) periodoDeclarado = String(valCell ?? '').trim();
    else if (label.includes('filtro')) filtroAplicado = String(valCell ?? '').trim();
    else if (label === 'estado') estadoDeclarado = String(valCell ?? '').trim();
    else if (label.includes('total funcionarios')) funcionariosDeclarados = parseEnteroOpcional(valCell);
    else if (label.includes('total registros')) registrosDeclarados = parseEnteroOpcional(valCell);
    else if (label.includes('fecha de emision')) fechaEmision = parseExcelFechaIso(valCell);
  }

  const headersRaw = rawRows[headerRowIdx].map(c => String(c ?? '').trim());
  const headersNorm = headersRaw.map(normalizarHeaderKey);

  const col = {
    run: buscarColumna(headersNorm, ['run', 'rut']),
    dv: buscarColumna(headersNorm, ['dv', 'digito verificador']),
    nombre: buscarColumna(headersNorm, ['nombre', 'funcionario']),
    tipoRegistro: buscarColumna(headersNorm, ['tipo de registro', 'tipo registro']),
    tipoContrato: buscarColumna(headersNorm, ['tipo de contrato contrato convenio', 'tipo de contrato', 'tipo contrato']),
    centroCosto: buscarColumna(headersNorm, ['centro de costo', 'establecimiento', 'colegio']),
    unidad: buscarColumna(headersNorm, ['unidad']),
    departamento: buscarColumna(headersNorm, ['departamento', 'dependencia']),
    horas: buscarColumna(headersNorm, ['numero de horas', 'horas']),
    tipoHoras: buscarColumna(headersNorm, ['tipo de horas']),
    legislacion: buscarColumna(headersNorm, ['legislacion laboral', 'legislacion']),
    cargo: buscarColumna(headersNorm, ['cargo', 'funcion']),
    fechaInicio: buscarColumna(headersNorm, ['fecha inicio']),
    fechaTermino: buscarColumna(headersNorm, ['fecha termino', 'fecha fin']),
    estado: buscarColumna(headersNorm, ['estado']),
    programaEducacion: buscarColumna(headersNorm, ['programa de educacion', 'programa educacion', 'financiamiento']),
    otrosProgramas: buscarColumna(headersNorm, ['otros programas']),
    programaSalud: buscarColumna(headersNorm, ['programa de salud']),
    catNiv: buscarColumna(headersNorm, ['cat niv', 'categoria']),
    totalHorasFuncionario: buscarColumna(headersNorm, ['total horas funcionario', 'total horas'])
  };

  const indiceColegios = construirIndiceEstablecimientos(establecimientos);
  const schoolCache = new Map<string, ReturnType<typeof resolverNombreColegio>>();

  const getCell = (row: unknown[], idx: number): unknown => (idx >= 0 ? row[idx] : '');

  const filas: FilaContratoExcel[] = [];
  let filasTotalesIgnoradas = 0;

  const conteoPorDependencia: Record<DependenciaExcel, { filas: number; horas: number; runs: Set<string> }> = {
    EDUCACION: { filas: 0, horas: 0, runs: new Set() },
    JUNJI: { filas: 0, horas: 0, runs: new Set() },
    SLEP_ADMIN_CENTRAL: { filas: 0, horas: 0, runs: new Set() },
    SIN_ASIGNAR: { filas: 0, horas: 0, runs: new Set() }
  };
  const conteoPorTipoRegistro: Record<string, number> = {};
  const conteoPorTipoContrato: Record<string, number> = {};
  const conteoPorLegislacion: Record<string, number> = {};
  const conteoPorFinanciamiento: Record<FinanciamientoCanonico, { filas: number; horas: number }> = {
    SUBVENCION_GENERAL: { filas: 0, horas: 0 },
    PIE: { filas: 0, horas: 0 },
    SEP: { filas: 0, horas: 0 },
    SIN_MAPEAR: { filas: 0, horas: 0 }
  };

  const resolucionColegiosMap = new Map<string, ResolucionColegioItem>();
  const allRunsUnicos = new Set<string>();

  for (let i = headerRowIdx + 1; i < rawRows.length; i++) {
    const row = rawRows[i];
    if (!Array.isArray(row)) continue;
    const hasAny = row.some(c => String(c ?? '').trim() !== '');
    if (!hasAny) continue;

    const runVal = String(getCell(row, col.run) ?? '').trim();
    const nombreVal = String(getCell(row, col.nombre) ?? '').trim();

    // Ignorar fila resumen/totales del final (sin RUN y sin Nombre)
    if (!runVal && !nombreVal) {
      filasTotalesIgnoradas++;
      continue;
    }

    const dvVal = col.dv >= 0 ? String(getCell(row, col.dv) ?? '').trim().toUpperCase() : undefined;
    const runInfo = clasificarRun(runVal, dvVal);
    const tipoRegistro = String(getCell(row, col.tipoRegistro) ?? '').trim();
    const tipoContrato = String(getCell(row, col.tipoContrato) ?? '').trim();
    const centroCosto = String(getCell(row, col.centroCosto) ?? '').trim();
    const unidad = String(getCell(row, col.unidad) ?? '').trim();
    const departamento = String(getCell(row, col.departamento) ?? '').trim();
    const dependencia = clasificarDependenciaExcel(departamento, centroCosto);
    const horas = Math.round(parseNumero(getCell(row, col.horas)) * 100) / 100;
    const tipoHoras = String(getCell(row, col.tipoHoras) ?? '').trim();
    const legislacionLaboral = String(getCell(row, col.legislacion) ?? '').trim();
    const estamento = clasificarEstamentoExcel(legislacionLaboral);
    const cargo = String(getCell(row, col.cargo) ?? '').trim();
    const fechaInicio = parseExcelFechaIso(getCell(row, col.fechaInicio));
    const fechaTermino = parseExcelFechaIso(getCell(row, col.fechaTermino));
    const venceEn2026 = Boolean(fechaTermino && fechaTermino <= fechaCorteVencimiento);
    const estado = String(getCell(row, col.estado) ?? '').trim();
    const programaEducacion = String(getCell(row, col.programaEducacion) ?? '').trim();
    const otrosProgramas = String(getCell(row, col.otrosProgramas) ?? '').trim();
    const programaSalud = String(getCell(row, col.programaSalud) ?? '').trim();
    const catNiv = String(getCell(row, col.catNiv) ?? '').trim();
    const financiamiento = clasificarFinanciamientoExcel(programaEducacion);
    const totalRaw = getCell(row, col.totalHorasFuncionario);
    const totalHorasFuncionarioDeclarado =
      col.totalHorasFuncionario >= 0 && String(totalRaw ?? '').trim() !== ''
        ? Math.round(parseNumero(totalRaw) * 100) / 100
        : null;

    // Resolver escuela con cache
    let match = schoolCache.get(centroCosto);
    if (!match) {
      match = resolverNombreColegio(centroCosto, indiceColegios, manualOverrides);
      schoolCache.set(centroCosto, match);
    }

    const hashBase = [
      runInfo.runNormalizado,
      tipoContrato.toUpperCase(),
      centroCosto.toUpperCase(),
      String(horas),
      tipoHoras.toUpperCase(),
      legislacionLaboral.toUpperCase(),
      cargo.toUpperCase(),
      fechaInicio || '',
      fechaTermino || '',
      estado.toUpperCase(),
      programaEducacion.toUpperCase(),
      otrosProgramas.toUpperCase()
    ].join('|');
    const hashExacto = `${tipoRegistro.toUpperCase()}|${hashBase}`;
    const hashSinTipoRegistro = hashBase;

    const fila: FilaContratoExcel = {
      filaExcel: i + 1,
      runRaw: runVal,
      dvRaw: dvVal || runInfo.dv,
      runNormalizado: runInfo.runNormalizado,
      estadoRun: runInfo.estado,
      nombre: nombreVal,
      tipoRegistro,
      tipoContrato,
      centroCosto,
      unidad,
      departamento,
      dependencia,
      rbdResuelto: match.rbdResuelto,
      confianzaMapeoColegio: match.confianza,
      metodoMapeoColegio: match.metodo,
      horas,
      tipoHoras,
      legislacionLaboral,
      estamento,
      cargo,
      fechaInicio,
      fechaTermino,
      venceEn2026,
      estado,
      programaEducacion,
      otrosProgramas,
      programaSalud,
      catNiv,
      financiamiento,
      totalHorasFuncionarioDeclarado,
      hashExacto,
      hashSinTipoRegistro
    };

    filas.push(fila);
    allRunsUnicos.add(runInfo.runNormalizado);

    conteoPorDependencia[dependencia].filas++;
    conteoPorDependencia[dependencia].horas += horas;
    conteoPorDependencia[dependencia].runs.add(runInfo.runNormalizado);

    const kTr = tipoRegistro || '(vacío)';
    conteoPorTipoRegistro[kTr] = (conteoPorTipoRegistro[kTr] || 0) + 1;
    const kTc = tipoContrato || '(vacío)';
    conteoPorTipoContrato[kTc] = (conteoPorTipoContrato[kTc] || 0) + 1;
    const kLeg = legislacionLaboral || '(vacío)';
    conteoPorLegislacion[kLeg] = (conteoPorLegislacion[kLeg] || 0) + 1;

    conteoPorFinanciamiento[financiamiento].filas++;
    conteoPorFinanciamiento[financiamiento].horas += horas;

    const existingRes = resolucionColegiosMap.get(centroCosto);
    if (!existingRes) {
      resolucionColegiosMap.set(centroCosto, {
        centroCostoExcel: centroCosto || '(vacío)',
        dependencia,
        rbdResuelto: match.rbdResuelto,
        nombreCatalogo: match.nombreCatalogo,
        comuna: match.comuna,
        confianza: match.confianza,
        metodo: match.metodo,
        candidatosSugeridos: match.candidatosSugeridos,
        filasCount: 1,
        horasDocentes: estamento === 'DOCENTE' ? horas : 0,
        horasAsistentes: estamento === 'ASISTENTE' ? horas : 0
      });
    } else {
      existingRes.filasCount++;
      if (estamento === 'DOCENTE') existingRes.horasDocentes += horas;
      else existingRes.horasAsistentes += horas;
    }
  }

  // Sumas paralelas (cruda vs deduplicada exacta)
  const sumaCrudaHorasTotal = Math.round(filas.reduce((s, f) => s + f.horas, 0) * 100) / 100;
  const seenExact = new Set<string>();
  let sumaDeduplicadaExactaHoras = 0;
  for (const f of filas) {
    if (seenExact.has(f.hashExacto)) continue;
    seenExact.add(f.hashExacto);
    sumaDeduplicadaExactaHoras += f.horas;
  }
  sumaDeduplicadaExactaHoras = Math.round(sumaDeduplicadaExactaHoras * 100) / 100;

  // Auto-auditoría de anomalías propias del Excel
  const autoAuditoria = ejecutarAutoAuditoriaExcel(filas);

  const resolucionColegios = Array.from(resolucionColegiosMap.values()).sort((a, b) =>
    a.centroCostoExcel.localeCompare(b.centroCostoExcel)
  );
  const pendientesMapeoManual = resolucionColegios.filter(
    r => r.dependencia !== 'SLEP_ADMIN_CENTRAL' && r.metodo === 'PENDIENTE'
  );

  const difReg = registrosDeclarados !== null ? registrosDeclarados - filas.length : null;
  const difFunc = funcionariosDeclarados !== null ? funcionariosDeclarados - allRunsUnicos.size : null;

  const cabecera: AuditoriaCabeceraExcel = {
    nombreHoja: sheetName,
    filaCabecera: headerRowIdx + 1,
    empleador,
    rutEmpleador,
    periodoDeclarado,
    filtroAplicado,
    estadoDeclarado,
    fechaEmision,
    funcionariosDeclarados,
    registrosDeclarados,
    filasReales: filas.length,
    filasTotalesIgnoradas,
    runsUnicosReales: allRunsUnicos.size,
    diferenciaRegistrosDeclaradosVsReales: difReg,
    diferenciaFuncionariosDeclaradosVsReales: difFunc,
    alertaDiferenciaCabecera: Boolean((difReg !== null && difReg !== 0) || (difFunc !== null && difFunc !== 0)),
    conteoPorDependencia: {
      EDUCACION: {
        filas: conteoPorDependencia.EDUCACION.filas,
        horas: Math.round(conteoPorDependencia.EDUCACION.horas * 100) / 100,
        runsUnicos: conteoPorDependencia.EDUCACION.runs.size
      },
      JUNJI: {
        filas: conteoPorDependencia.JUNJI.filas,
        horas: Math.round(conteoPorDependencia.JUNJI.horas * 100) / 100,
        runsUnicos: conteoPorDependencia.JUNJI.runs.size
      },
      SLEP_ADMIN_CENTRAL: {
        filas: conteoPorDependencia.SLEP_ADMIN_CENTRAL.filas,
        horas: Math.round(conteoPorDependencia.SLEP_ADMIN_CENTRAL.horas * 100) / 100,
        runsUnicos: conteoPorDependencia.SLEP_ADMIN_CENTRAL.runs.size
      },
      SIN_ASIGNAR: {
        filas: conteoPorDependencia.SIN_ASIGNAR.filas,
        horas: Math.round(conteoPorDependencia.SIN_ASIGNAR.horas * 100) / 100,
        runsUnicos: conteoPorDependencia.SIN_ASIGNAR.runs.size
      }
    },
    conteoPorTipoRegistro,
    conteoPorTipoContrato,
    conteoPorLegislacion,
    conteoPorFinanciamiento,
    sumaCrudaHorasTotal,
    sumaDeduplicadaExactaHoras,
    diferenciaDuplicadosExactosHoras: Math.round((sumaCrudaHorasTotal - sumaDeduplicadaExactaHoras) * 100) / 100,
    columnasDetectadas: headersRaw
  };

  return {
    cabecera,
    filas,
    resolucionColegios,
    pendientesMapeoManual,
    autoAuditoria
  };
}

function ejecutarAutoAuditoriaExcel(filas: FilaContratoExcel[]): AutoAuditoriaExcel {
  const byExact = new Map<string, FilaContratoExcel[]>();
  const bySinTipo = new Map<string, FilaContratoExcel[]>();
  const byRun = new Map<string, FilaContratoExcel[]>();
  const byRunRbd = new Map<string, FilaContratoExcel[]>();

  for (const f of filas) {
    const arrEx = byExact.get(f.hashExacto) || [];
    arrEx.push(f);
    byExact.set(f.hashExacto, arrEx);

    const arrSt = bySinTipo.get(f.hashSinTipoRegistro) || [];
    arrSt.push(f);
    bySinTipo.set(f.hashSinTipoRegistro, arrSt);

    const arrRun = byRun.get(f.runNormalizado) || [];
    arrRun.push(f);
    byRun.set(f.runNormalizado, arrRun);

    const keyRunRbd = `${f.runNormalizado}||${f.rbdResuelto || f.centroCosto}`;
    const arrRR = byRunRbd.get(keyRunRbd) || [];
    arrRR.push(f);
    byRunRbd.set(keyRunRbd, arrRR);
  }

  // 1. Duplicados 100% idénticos
  const duplicadosExactos: GrupoDuplicadoExcel[] = [];
  for (const [clave, grp] of byExact) {
    if (grp.length < 2) continue;
    const f0 = grp[0];
    duplicadosExactos.push({
      clave,
      tipo: 'EXACTO',
      runNormalizado: f0.runNormalizado,
      nombre: f0.nombre,
      centroCosto: f0.centroCosto,
      horasPorFila: f0.horas,
      cantidadFilas: grp.length,
      horasExcedentes: Math.round(f0.horas * (grp.length - 1) * 100) / 100,
      filasExcel: grp.map(g => g.filaExcel),
      tiposRegistro: [...new Set(grp.map(g => g.tipoRegistro))],
      financiamiento: f0.financiamiento
    });
  }

  // 2. Duplicados idénticos salvo Tipo de registro
  const duplicadosSalvoTipoRegistro: GrupoDuplicadoExcel[] = [];
  for (const [clave, grp] of bySinTipo) {
    if (grp.length < 2) continue;
    const tipos = new Set(grp.map(g => g.tipoRegistro));
    if (tipos.size < 2) continue; // ya capturado como exacto
    const f0 = grp[0];
    duplicadosSalvoTipoRegistro.push({
      clave,
      tipo: 'SALVO_TIPO_REGISTRO',
      runNormalizado: f0.runNormalizado,
      nombre: f0.nombre,
      centroCosto: f0.centroCosto,
      horasPorFila: f0.horas,
      cantidadFilas: grp.length,
      horasExcedentes: Math.round(f0.horas * (grp.length - 1) * 100) / 100,
      filasExcel: grp.map(g => g.filaExcel),
      tiposRegistro: [...tipos],
      financiamiento: f0.financiamiento
    });
  }

  // 3. RUN sin fila de Contrato principal & 4. Inconsistencias vs Total horas funcionario & 5. Sobreasignaciones > 44h consolidado
  const runsSinContratoPrincipal: RunSinContratoPrincipalExcel[] = [];
  const inconsistenciasTotalHoras: InconsistenciaTotalHorasExcel[] = [];
  const sobreasignaciones44h: SobreasignacionExcel[] = [];

  for (const [run, grp] of byRun) {
    const f0 = grp[0];
    const tienePrincipal = grp.some(g => /contrato principal/i.test(g.tipoRegistro));
    if (!tienePrincipal) {
      runsSinContratoPrincipal.push({
        runNormalizado: run,
        nombre: f0.nombre,
        estamento: f0.estamento,
        dependencia: f0.dependencia,
        colegios: [...new Set(grp.map(g => g.centroCosto))],
        horasTotales: Math.round(grp.reduce((s, g) => s + g.horas, 0) * 100) / 100,
        cantidadFilas: grp.length,
        tiposRegistro: [...new Set(grp.map(g => g.tipoRegistro))]
      });
    }

    const sumaFilas = Math.round(grp.reduce((s, g) => s + g.horas, 0) * 100) / 100;
    const declaradoVal = grp.find(g => g.totalHorasFuncionarioDeclarado !== null)?.totalHorasFuncionarioDeclarado ?? null;
    if (declaradoVal !== null && Math.abs(sumaFilas - declaradoVal) > 0.01) {
      inconsistenciasTotalHoras.push({
        runNormalizado: run,
        nombre: f0.nombre,
        estamento: f0.estamento,
        dependencia: f0.dependencia,
        colegios: [...new Set(grp.map(g => g.centroCosto))],
        sumaFilasExcel: sumaFilas,
        totalHorasDeclarado: declaradoVal,
        diferencia: Math.round((sumaFilas - declaradoVal) * 100) / 100,
        cantidadFilas: grp.length,
        filasExcel: grp.map(g => g.filaExcel)
      });
    }

    if (sumaFilas > 44.01) {
      sobreasignaciones44h.push({
        runNormalizado: run,
        nombre: f0.nombre,
        estamento: f0.estamento,
        dependencia: f0.dependencia,
        ambito: 'CONSOLIDADO_MULTI_COLEGIO',
        colegios: [...new Set(grp.map(g => g.centroCosto))],
        rbds: [...new Set(grp.map(g => g.rbdResuelto || 'SIN_RBD'))],
        horasTotales: sumaFilas,
        excesoSobre44: Math.round((sumaFilas - 44) * 100) / 100,
        totalHorasDeclarado: declaradoVal,
        cantidadFilas: grp.length,
        filasExcel: grp.map(g => g.filaExcel)
      });
    }
  }

  // Sobreasignaciones > 44h por establecimiento individual
  for (const grp of byRunRbd.values()) {
    const f0 = grp[0];
    const suma = Math.round(grp.reduce((s, g) => s + g.horas, 0) * 100) / 100;
    if (suma > 44.01) {
      sobreasignaciones44h.push({
        runNormalizado: f0.runNormalizado,
        nombre: f0.nombre,
        estamento: f0.estamento,
        dependencia: f0.dependencia,
        ambito: 'ESTABLECIMIENTO',
        colegios: [f0.centroCosto],
        rbds: [f0.rbdResuelto || 'SIN_RBD'],
        horasTotales: suma,
        excesoSobre44: Math.round((suma - 44) * 100) / 100,
        totalHorasDeclarado: f0.totalHorasFuncionarioDeclarado,
        cantidadFilas: grp.length,
        filasExcel: grp.map(g => g.filaExcel)
      });
    }
  }

  const contratosVencen2026 = filas.filter(f => f.venceEn2026);
  const horasContratosVencen2026 =
    Math.round(contratosVencen2026.reduce((s, f) => s + f.horas, 0) * 100) / 100;
  const runsUnicosVencen2026 = new Set(contratosVencen2026.map(f => f.runNormalizado)).size;

  return {
    duplicadosExactos: duplicadosExactos.sort((a, b) => b.horasExcedentes - a.horasExcedentes),
    duplicadosSalvoTipoRegistro: duplicadosSalvoTipoRegistro.sort((a, b) => b.horasExcedentes - a.horasExcedentes),
    runsSinContratoPrincipal,
    sobreasignaciones44h: sobreasignaciones44h.sort((a, b) => b.horasTotales - a.horasTotales),
    inconsistenciasTotalHoras: inconsistenciasTotalHoras.sort(
      (a, b) => Math.abs(b.diferencia) - Math.abs(a.diferencia)
    ),
    contratosVencen2026,
    horasContratosVencen2026,
    runsUnicosVencen2026
  };
}
