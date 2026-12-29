import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import {
  ETIQUETAS_CAUSA_RAIZ,
  ETIQUETAS_ESTADO_REVISION,
  ETIQUETAS_FINANCIAMIENTO,
  type NotaRevisionBrecha,
  type ResultadoConciliacionCompleto
} from '../../types/auditorConciliacionTypes';

const HEADER_FILL: ExcelJS.Fill = {
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb: 'FF0F172A' }
};
const HEADER_FONT: Partial<ExcelJS.Font> = {
  bold: true,
  color: { argb: 'FFFFFFFF' },
  size: 10
};

function styleHeaderRow(sheet: ExcelJS.Worksheet, rowNumber = 1) {
  const row = sheet.getRow(rowNumber);
  row.eachCell(cell => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF334155' } },
      bottom: { style: 'thin', color: { argb: 'FF334155' } },
      left: { style: 'thin', color: { argb: 'FF334155' } },
      right: { style: 'thin', color: { argb: 'FF334155' } }
    };
  });
  row.height = 24;
  sheet.views = [{ state: 'frozen', ySplit: rowNumber }];
}

function autoFitColumns(sheet: ExcelJS.Worksheet, minW = 10, maxW = 48) {
  sheet.columns.forEach(column => {
    let maxLength = minW;
    if (column.eachCell) {
      column.eachCell({ includeEmpty: false }, cell => {
        const len = cell.value ? String(cell.value).length : 0;
        if (len + 2 > maxLength) maxLength = Math.min(len + 2, maxW);
      });
    }
    column.width = maxLength;
  });
}

/**
 * Construye el libro ExcelJS multi-hoja (8 hojas oficiales de auditoría y conciliación).
 * Función pura reutilizable en pruebas unitarias y descarga en navegador.
 */
export async function generarWorkbookAuditoria(
  resultado: ResultadoConciliacionCompleto,
  revisiones: Record<string, NotaRevisionBrecha> = {}
): Promise<ExcelJS.Workbook> {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'Auditor y Conciliador de Dotación SLEP Valle Diguillín';
  wb.created = new Date();

  // 1. Resumen_Puente
  const ws1 = wb.addWorksheet('Resumen_Puente');
  ws1.addRow(['Concepto / Indicador', 'Valor', 'Detalle / Observación']);
  styleHeaderRow(ws1);

  const cab = resultado.cabeceraExcel;
  const p = resultado.puenteEstadisticas;
  const mov = resultado.movimientosPersonasDocentes;
  const rows1: (string | number)[][] = [
    ['Período Excel RR. HH.', cab.periodoDeclarado || 'Sin dato', `Hoja: ${cab.nombreHoja}`],
    ['Registros declarados en cabecera Excel', cab.registrosDeclarados ?? 'N/D', `Filas reales procesadas: ${cab.filasReales}`],
    ['Funcionarios declarados en cabecera Excel', cab.funcionariosDeclarados ?? 'N/D', `RUN únicos reales: ${cab.runsUnicosReales}`],
    ['Suma cruda horas Excel (total archivo)', cab.sumaCrudaHorasTotal, `Deduplicada exacta: ${cab.sumaDeduplicadaExactaHoras} h`],
    ['Dependencia Educación (filas / h)', cab.conteoPorDependencia.EDUCACION.horas, `${cab.conteoPorDependencia.EDUCACION.filas} filas / ${cab.conteoPorDependencia.EDUCACION.runsUnicos} RUN`],
    ['Dependencia Junji/VTF (filas / h)', cab.conteoPorDependencia.JUNJI.horas, `${cab.conteoPorDependencia.JUNJI.filas} filas / ${cab.conteoPorDependencia.JUNJI.runsUnicos} RUN`],
    ['SLEP Admin Central (filas / h)', cab.conteoPorDependencia.SLEP_ADMIN_CENTRAL.horas, `${cab.conteoPorDependencia.SLEP_ADMIN_CENTRAL.filas} filas / ${cab.conteoPorDependencia.SLEP_ADMIN_CENTRAL.runsUnicos} RUN`],
    ['---', '---', '---'],
    ['Establecimientos evaluados', resultado.totalColegiosEvaluados, `Cuadrados a 0 h: ${resultado.colegiosCuadradosExactos}`],
    ['Docentes Excel Real (h)', resultado.docentesExcelHoras, `${resultado.docentesExcelRuns} RUN / ${resultado.docentesExcelFilas} filas`],
    ['Docentes SaaS Real (h)', resultado.docentesSaasRealHoras, `${resultado.docentesSaasRealRuns} RUN / ${resultado.docentesSaasRealFilas} registros`],
    ['Diferencia Neta Docentes (SaaS - Excel)', resultado.difNetaDocentes, `${resultado.difPorcentajeDocentes} %`],
    ['Variación Bruta Σ|dif| (RUN × RBD × Fin.)', resultado.variacionBrutaDocentes, `Por colegio Σ|dif|: ${resultado.variacionBrutaPorColegio} h`],
    ['Residuo no explicado global (debe ser 0)', resultado.residuoNoExplicadoGlobal, resultado.residuoNoExplicadoGlobal === 0 ? 'OK — INVARIANTE VERIFICADA' : 'ALERTA — REVISAR'],
    ['--- FINANCIAMIENTO DOCENTES ---', '', ''],
    ['Subvención General (Delta SaaS - Excel)', resultado.financiamientoDocentes.SUBVENCION_GENERAL.delta, `Excel ${resultado.financiamientoDocentes.SUBVENCION_GENERAL.excel} vs SaaS ${resultado.financiamientoDocentes.SUBVENCION_GENERAL.saasReal}`],
    ['PIE (Delta SaaS - Excel)', resultado.financiamientoDocentes.PIE.delta, `Excel ${resultado.financiamientoDocentes.PIE.excel} vs SaaS ${resultado.financiamientoDocentes.PIE.saasReal}`],
    ['SEP (Delta SaaS - Excel)', resultado.financiamientoDocentes.SEP.delta, `Excel ${resultado.financiamientoDocentes.SEP.excel} vs SaaS ${resultado.financiamientoDocentes.SEP.saasReal}`],
    ['Sin Mapear (Delta SaaS - Excel)', resultado.financiamientoDocentes.SIN_MAPEAR.delta, `Excel ${resultado.financiamientoDocentes.SIN_MAPEAR.excel} vs SaaS ${resultado.financiamientoDocentes.SIN_MAPEAR.saasReal}`],
    ['--- CAUSAS RAÍZ MUTUAMENTE EXCLUYENTES ---', 'Horas Netas', 'Items / RUN únicos / Horas Brutas'],
    ...resultado.resumenCausas.map(c => [
      c.etiqueta,
      c.horasNetas,
      `${c.items} ítems | ${c.runsUnicos} RUN | ${c.horasBrutas} h brutas`
    ]),
    ['--- MOVIMIENTOS POR PERSONA (RUN) ---', 'Delta h', 'Cantidad RUN'],
    ['Menos horas en SaaS', mov.menosHorasDelta, mov.menosHorasCount],
    ['Más horas en SaaS', mov.masHorasDelta, mov.masHorasCount],
    ['Solo Excel (incl. vencen 2026)', mov.soloExcelDelta, `${mov.soloExcelCount} RUN (${mov.soloExcelVence2026Count} vencen 2026 = ${mov.soloExcelVence2026Horas} h)`],
    ['Solo SaaS real', mov.soloSaasDelta, mov.soloSaasCount],
    ['Cuadrados exactos', 0, mov.cuadrados],
    ['--- PUENTE HACIA ESTADÍSTICAS ACTUAL ---', 'Horas', 'Registros'],
    ['SaaS Reales (activos)', p.saasRealesActivosHoras, p.saasRealesActivosRegistros],
    ['+ Vacantes NN (es_vacante_nn = true)', p.vacantesConFlagHoras, p.vacantesConFlagRegistros],
    ['+ Glosas Por Proveer sin flag', p.glosasPorProveerSinFlagHoras, p.glosasPorProveerSinFlagRegistros],
    ['= Total Tablero Estadísticas actual', p.totalEstadisticasActualHoras, p.totalEstadisticasActualRegistros],
    ['  └ Híbridos (RUN válido + vacante/glosa)', p.hibridosRunValidoHoras, p.hibridosRunValidoRegistros],
    ['  └ Vacantes sin RUN válido', p.vacantesSinRunValidoHoras, p.vacantesSinRunValidoRegistros]
  ];
  rows1.forEach(r => ws1.addRow(r));
  autoFitColumns(ws1);

  // 2. Brechas_89_Colegios
  const ws2 = wb.addWorksheet('Brechas_89_Colegios');
  ws2.addRow([
    'RBD', 'Establecimiento', 'Comuna', 'Tipo', 'Estado Semáforo',
    'Excel Docentes (h)', 'SaaS Real Docentes (h)', 'Dif. Neta (h)', 'Variación Bruta (h)',
    'Δ General', 'Δ PIE', 'Δ SEP', 'Δ Sin Mapear', 'Neutras Traspaso Fin.',
    'Cruces Tabla', 'Alertas >44h Excel', 'Alertas >44h SaaS', 'Alertas Sin DV',
    'Alertas Híbridos', 'Vacantes NN (h)', 'Por Proveer sin Flag (h)', 'Residuo (0 h)',
    'Excel Asistentes (h)', 'SaaS Asistentes (h)', 'Dif. Asistentes (h)'
  ]);
  styleHeaderRow(ws2);
  for (const c of resultado.porColegio) {
    ws2.addRow([
      c.rbd, c.nombre, c.comuna, c.tipo, c.estadoSemaforo,
      c.horasExcelDocentes, c.horasSaasRealDocentes, c.difNetaDocentes, c.variacionBrutaDocentes,
      c.deltaGeneral, c.deltaPie, c.deltaSep, c.deltaSinMapear, c.horasNeutrasTraspasoFinanciamiento,
      c.crucesTablaCount, c.alertas44hExcel, c.alertas44hSaas, c.alertasSinDv,
      c.alertasHibridos, c.vacantesNnHoras, c.porProveerSinFlagHoras, c.residuoNoExplicado,
      c.horasExcelAsistentes, c.horasSaasRealAsistentes, c.difNetaAsistentes
    ]);
  }
  autoFitColumns(ws2);

  // 3. Nomina_Brechas_Docentes
  const ws3 = wb.addWorksheet('Nomina_Brechas_Docentes');
  ws3.addRow([
    'RUN', 'Nombre', 'RBD', 'Establecimiento', 'Comuna', 'Financiamiento',
    'Calidad Excel (Pred.)', 'Calidad SaaS (Pred.)',
    'Horas Excel', 'Horas SaaS Real', 'Delta (SaaS - Excel)', '|Delta|',
    'Causa Raíz', 'Prioridad', 'Detalle Causa', 'Vence <= 2026-12-31', 'Fecha Término Excel',
    '>44h Excel', '>44h SaaS', 'Multi-Colegio', 'Cruce Tabla', 'Híbrido',
    'Estado RUN', 'Estado Revisión', 'Nota de Revisión'
  ]);
  styleHeaderRow(ws3);
  for (const it of resultado.nominaBrechasDocentes) {
    const rev = revisiones[it.id] || revisiones[it.runNormalizado];
    ws3.addRow([
      it.runNormalizado,
      it.nombre,
      it.rbd,
      it.colegioNombre,
      it.comuna,
      ETIQUETAS_FINANCIAMIENTO[it.financiamiento],
      it.calidadContractualExcel || '',
      it.calidadContractualSaas || '',
      it.horasExcel,
      it.horasSaasReal,
      it.delta,
      it.deltaAbsoluto,
      ETIQUETAS_CAUSA_RAIZ[it.causaRaiz].etiqueta,
      it.prioridad,
      it.detalleCausa,
      it.venceEn2026 ? 'SI' : 'NO',
      it.fechaTerminoMinExcel || '',
      it.supera44hExcel ? 'SI' : 'NO',
      it.supera44hSaas ? 'SI' : 'NO',
      it.esMultiColegio ? 'SI' : 'NO',
      it.tieneCruceTabla ? 'SI' : 'NO',
      it.esHibrido ? 'SI' : 'NO',
      it.estadoRun,
      rev ? ETIQUETAS_ESTADO_REVISION[rev.estado] : 'Pendiente',
      rev?.nota || ''
    ]);
  }
  autoFitColumns(ws3);

  // 4. Solo_Excel_y_Venc_2026
  const ws4 = wb.addWorksheet('Solo_Excel_y_Venc_2026');
  ws4.addRow([
    'RUN', 'Nombre', 'RBD', 'Establecimiento', 'Comuna', 'Financiamiento',
    'Horas Excel', 'Causa Raíz', 'Vence <= 2026-12-31', 'Fecha Término', 'Detalle'
  ]);
  styleHeaderRow(ws4);
  for (const it of resultado.nominaBrechasDocentes.filter(
    i => i.causaRaiz === 'SOLO_EXCEL_VENCE_2026' || i.causaRaiz === 'SOLO_EXCEL_VIGENTE_2027' || i.venceEn2026
  )) {
    ws4.addRow([
      it.runNormalizado,
      it.nombre,
      it.rbd,
      it.colegioNombre,
      it.comuna,
      ETIQUETAS_FINANCIAMIENTO[it.financiamiento],
      it.calidadContractualExcel || '',
      it.calidadContractualSaas || '',
      it.horasExcel,
      ETIQUETAS_CAUSA_RAIZ[it.causaRaiz].etiqueta,
      it.venceEn2026 ? 'SI' : 'NO',
      it.fechaTerminoMinExcel || '',
      it.detalleCausa
    ]);
  }
  autoFitColumns(ws4);

  // 5. Cruces_Tablas_e_Hibridos
  const ws5 = wb.addWorksheet('Cruces_Tablas_e_Hibridos');
  ws5.addRow([
    'Tipo Hallazgo', 'RUN', 'Nombre', 'RBD(s) Excel', 'RBD(s) SaaS',
    'Horas Excel Doc.', 'Horas Excel Asis.', 'Horas SaaS Doc.', 'Horas SaaS Asis.', 'Detalle'
  ]);
  styleHeaderRow(ws5);
  for (const c of resultado.crucesEntreTablas) {
    ws5.addRow([
      `CRUCE: ${c.direccion}`, c.runNormalizado, c.nombre, c.rbdsExcel.join(', '), c.rbdsSaas.join(', '),
      c.horasExcelDocente, c.horasExcelAsistente, c.horasSaasDocente, c.horasSaasAsistente, c.detalle
    ]);
  }
  for (const h of resultado.puenteEstadisticas.detalleHibridos) {
    ws5.addRow([
      'HIBRIDO_RUN_VALIDO', h.runNormalizado, h.nombreCompleto, '', h.rbd,
      '', '', h.horasContrato, '', h.motivo
    ]);
  }
  for (const s of resultado.runsSinDvODvInvalido) {
    ws5.addRow([
      `RUN_${s.estadoRun}`, s.runRaw, s.nombreCompleto, '', s.rbd,
      '', '', s.tabla === 'DOCENTE' ? s.horasContrato : '', s.tabla === 'ASISTENTE' ? s.horasContrato : '', s.motivo
    ]);
  }
  autoFitColumns(ws5);

  // 6. Anomalias_Excel
  const ws6 = wb.addWorksheet('Anomalias_Excel');
  ws6.addRow([
    'Tipo Anomalía', 'RUN', 'Nombre', 'Colegio(s)', 'Horas / Diferencia',
    'Detalle', 'Filas Excel'
  ]);
  styleHeaderRow(ws6);
  const au = resultado.autoAuditoriaExcel;
  for (const d of au.duplicadosExactos) {
    ws6.addRow([
      'DUPLICADO_EXACTO', d.runNormalizado, d.nombre, d.centroCosto, d.horasExcedentes,
      `${d.cantidadFilas} filas × ${d.horasPorFila} h (${d.financiamiento})`, d.filasExcel.join(', ')
    ]);
  }
  for (const d of au.duplicadosSalvoTipoRegistro) {
    ws6.addRow([
      'DUP_SALVO_TIPO_REGISTRO', d.runNormalizado, d.nombre, d.centroCosto, d.horasExcedentes,
      `${d.tiposRegistro.join(' vs ')} × ${d.horasPorFila} h`, d.filasExcel.join(', ')
    ]);
  }
  for (const i of au.inconsistenciasTotalHoras) {
    ws6.addRow([
      'INCONSISTENCIA_TOTAL_HORAS', i.runNormalizado, i.nombre, i.colegios.join(', '), i.diferencia,
      `Suma filas ${i.sumaFilasExcel} h vs Total declarado ${i.totalHorasDeclarado} h`, i.filasExcel.join(', ')
    ]);
  }
  for (const s of au.sobreasignaciones44h) {
    ws6.addRow([
      `SOBREASIGNACION_44H_${s.ambito}`, s.runNormalizado, s.nombre, s.colegios.join(', '), s.horasTotales,
      `Exceso +${s.excesoSobre44} h (${s.estamento})`, s.filasExcel.join(', ')
    ]);
  }
  for (const sc of au.runsSinContratoPrincipal) {
    ws6.addRow([
      'SIN_CONTRATO_PRINCIPAL', sc.runNormalizado, sc.nombre, sc.colegios.join(', '), sc.horasTotales,
      `Tipos registro: ${sc.tiposRegistro.join(', ')}`, ''
    ]);
  }
  autoFitColumns(ws6);

  // 7. Vacantes_NN_Por_Proveer
  const ws7 = wb.addWorksheet('Vacantes_NN_Por_Proveer');
  ws7.addRow([
    'Categoría', 'Tabla', 'ID SaaS', 'RBD', 'RUN Raw', 'RUN Norm.',
    'Nombre', 'Horas', 'es_vacante_nn', 'Glosa Detectada', 'Estado RUN', 'Motivo'
  ]);
  styleHeaderRow(ws7);
  const seenVacIds = new Set<string>();
  for (const v of [
    ...p.detalleVacantesConFlag,
    ...p.detalleGlosasSinFlag,
    ...p.detalleHibridos
  ]) {
    if (seenVacIds.has(v.id)) continue;
    seenVacIds.add(v.id);
    ws7.addRow([
      v.categoria, v.tabla, v.id, v.rbd, v.runRaw, v.runNormalizado,
      v.nombreCompleto, v.horasContrato, v.esVacanteNn ? 'TRUE' : 'FALSE',
      v.glosaDetectada || '', v.estadoRun, v.motivo
    ]);
  }
  autoFitColumns(ws7);

  // 8. Asistentes_Resumen_y_44h
  const ws8 = wb.addWorksheet('Asistentes_Resumen_y_44h');
  ws8.addRow(['Indicador / Caso', 'RUN', 'Nombre', 'Colegio(s) / Ámbito', 'Horas Excel', 'Horas SaaS / Total', 'Exceso / Dif.']);
  styleHeaderRow(ws8);
  const ar = resultado.asistentesResumen;
  ws8.addRow(['RESUMEN ASISTENTES (89 COLEGIOS)', '', '', `${ar.runsExcel} RUN Excel / ${ar.runsSaasReal} RUN SaaS Real`, ar.horasExcel, ar.horasSaasReal, ar.difNeta]);
  ws8.addRow(['Vacantes NN Asistentes', '', '', 'Registros excluidos de reales', '', ar.horasVacantesNn, '']);
  ws8.addRow(['Asistentes con RUN sin DV / inválido', '', '', 'No clasificados como vacantes', '', ar.runsSinDvCount, '']);
  for (const s of ar.sobreasignaciones44hSaas) {
    ws8.addRow([`SAAS >44h (${s.ambito})`, s.runNormalizado, s.nombre, s.colegios.join(', '), '', s.horasTotales, s.excesoSobre44]);
  }
  for (const s of ar.sobreasignaciones44hExcel) {
    ws8.addRow([`EXCEL >44h (${s.ambito})`, s.runNormalizado, s.nombre, s.colegios.join(', '), s.horasTotales, '', s.excesoSobre44]);
  }
  autoFitColumns(ws8);

  return wb;
}

/**
 * Descarga el libro Excel de conciliación (8 hojas).
 */
export async function exportarAuditoriaXlsx(
  resultado: ResultadoConciliacionCompleto,
  revisiones: Record<string, NotaRevisionBrecha> = {},
  nombreArchivo?: string
): Promise<void> {
  const wb = await generarWorkbookAuditoria(resultado, revisiones);
  const buf = await wb.xlsx.writeBuffer();
  const blob = new Blob([buf], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  });
  const fecha = new Date().toISOString().slice(0, 10);
  saveAs(blob, nombreArchivo || `Auditoria_Conciliacion_Dotacion_${fecha}.xlsx`);
}

function csvEscape(val: unknown): string {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[;"\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Genera el contenido CSV UTF-8 con BOM y separador `;` compatible con Excel en español latinoamericano.
 */
export function generarNominaCsvLatam(
  resultado: ResultadoConciliacionCompleto,
  revisiones: Record<string, NotaRevisionBrecha> = {}
): string {
  const header = [
    'RUN', 'Nombre', 'RBD', 'Establecimiento', 'Comuna', 'Financiamiento',
    'Calidad_Excel', 'Calidad_SaaS',
    'Horas_Excel', 'Horas_SaaS_Real', 'Delta', 'Delta_Abs',
    'Causa_Raiz', 'Prioridad', 'Vence_2026', 'Fecha_Termino',
    'Supera_44h_Excel', 'Supera_44h_SaaS', 'Cruce_Tabla', 'Hibrido',
    'Estado_RUN', 'Estado_Revision', 'Nota_Revision'
  ];
  const lines = [header.map(csvEscape).join(';')];
  for (const it of resultado.nominaBrechasDocentes) {
    const rev = revisiones[it.id] || revisiones[it.runNormalizado];
    lines.push(
      [
        it.runNormalizado,
        it.nombre,
        it.rbd,
        it.colegioNombre,
        it.comuna,
        ETIQUETAS_FINANCIAMIENTO[it.financiamiento],
        it.calidadContractualExcel || '',
        it.calidadContractualSaas || '',
        String(it.horasExcel).replace('.', ','),
        String(it.horasSaasReal).replace('.', ','),
        String(it.delta).replace('.', ','),
        String(it.deltaAbsoluto).replace('.', ','),
        ETIQUETAS_CAUSA_RAIZ[it.causaRaiz].etiqueta,
        it.prioridad,
        it.venceEn2026 ? 'SI' : 'NO',
        it.fechaTerminoMinExcel || '',
        it.supera44hExcel ? 'SI' : 'NO',
        it.supera44hSaas ? 'SI' : 'NO',
        it.tieneCruceTabla ? 'SI' : 'NO',
        it.esHibrido ? 'SI' : 'NO',
        it.estadoRun,
        rev ? ETIQUETAS_ESTADO_REVISION[rev.estado] : 'Pendiente',
        rev?.nota || ''
      ]
        .map(csvEscape)
        .join(';')
    );
  }
  return '\uFEFF' + lines.join('\r\n');
}

export function exportarNominaCsvLatam(
  resultado: ResultadoConciliacionCompleto,
  revisiones: Record<string, NotaRevisionBrecha> = {},
  nombreArchivo?: string
): void {
  const csv = generarNominaCsvLatam(resultado, revisiones);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const fecha = new Date().toISOString().slice(0, 10);
  saveAs(blob, nombreArchivo || `Nomina_Brechas_Docentes_${fecha}.csv`);
}

export function exportarRevisionesJson(
  revisiones: Record<string, NotaRevisionBrecha>,
  periodoExcel: string
): void {
  const payload = {
    version: 1,
    periodoExcel,
    exportadoEn: new Date().toISOString(),
    revisiones
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const fecha = new Date().toISOString().slice(0, 10);
  saveAs(blob, `Notas_Auditoria_Conciliacion_${fecha}.json`);
}

export function parsearRevisionesJson(raw: string): Record<string, NotaRevisionBrecha> {
  const parsed = JSON.parse(raw);
  if (parsed && typeof parsed === 'object' && parsed.revisiones && typeof parsed.revisiones === 'object') {
    return parsed.revisiones as Record<string, NotaRevisionBrecha>;
  }
  throw new Error('Formato JSON de notas de auditoría inválido.');
}
