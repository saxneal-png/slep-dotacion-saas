import { describe, it, expect } from 'vitest';
import fs from 'fs';
import {
  calcularDvModulo11,
  clasificarRegistroSaas,
  clasificarRun,
  detectarGlosaVacante
} from '../src/services/auditorConciliacion/runClassifier';
import {
  construirIndiceEstablecimientos,
  resolverNombreColegio
} from '../src/services/auditorConciliacion/schoolResolver';
import { parseExcelContratosBuffer } from '../src/services/auditorConciliacion/excelContratosParser';
import { ejecutarConciliacionDotacion } from '../src/services/auditorConciliacion/conciliacionEngine';
import {
  generarNominaCsvLatam,
  generarWorkbookAuditoria
} from '../src/services/auditorConciliacion/auditorExcelExporter';
import { SLEP_VALLE_DIGUILLIN_SCHOOLS } from '../src/data/slepSchoolsCatalog';
import type { AsistenteEducacion, Docente, Establecimiento } from '../src/types';

const EXCEL_REAL_PATH =
  'C:/Users/DionicioFelipeFlores/Downloads/11. DetalleGeneralContratosFuncionario.xlsx';

const ESTABLECIMIENTOS_BASE: Establecimiento[] = SLEP_VALLE_DIGUILLIN_SCHOOLS.map(s => ({
  id: `est-${s.rbd}`,
  rbd: s.rbd,
  nombre: s.nombre,
  comuna: s.comuna,
  tipo: s.tipo,
  tipoPerfil: s.tipoPerfil,
  regimen: 'JEC',
  porcentajePrioritarios: 75
}));

function makeDocente(overrides: Partial<Docente> & { id: string; rbd: string; run: string; horasContrato: number }): Docente {
  return {
    periodo: 2027,
    nombres: 'DOCENTE',
    apellidos: 'PRUEBA',
    calidadJuridica: 'TITULAR',
    estamento: 'DOCENTE_AULA',
    horasSubvencionGeneralTitular: overrides.horasContrato,
    horasSubvencionGeneralContrata: 0,
    horasSepTitular: 0,
    horasSepContrata: 0,
    horasPieTitular: 0,
    horasPieContrata: 0,
    ...overrides
  };
}

function makeAsistente(
  overrides: Partial<AsistenteEducacion> & { id: string; rbd: string; run: string; horasContrato: number }
): AsistenteEducacion {
  return {
    periodo: 2027,
    nombres: 'ASISTENTE',
    apellidos: 'PRUEBA',
    cargoFuncion: 'Inspector',
    estamento: 'ADMINISTRATIVO',
    horasSubvencionGeneralIndefinido: overrides.horasContrato,
    horasSubvencionGeneralPlazoFijo: 0,
    horasSepIndefinido: 0,
    horasSepPlazoFijo: 0,
    horasPieIndefinido: 0,
    horasPiePlazoFijo: 0,
    activo: true,
    ...overrides
  };
}

describe('Auditor Conciliador — runClassifier', () => {
  it('normaliza y valida RUN Módulo 11 (incluyendo K minúscula)', () => {
    const r1 = clasificarRun('13.860.526-4');
    expect(r1.estado).toBe('VALIDO');
    expect(r1.runNormalizado).toBe('13860526-4');

    const r2 = clasificarRun('18.708.928-k');
    expect(r2.estado).toBe('VALIDO');
    expect(r2.runNormalizado).toBe('18708928-K');
  });

  it('clasifica placeholders y vacíos sin confundirlos con reales', () => {
    expect(clasificarRun('00000000-0').estado).toBe('PLACEHOLDER');
    expect(clasificarRun('11111111111').estado).toBe('PLACEHOLDER');
    expect(clasificarRun('xxxxxx').estado).toBe('PLACEHOLDER');
    expect(clasificarRun('').estado).toBe('PLACEHOLDER');
    expect(clasificarRun('POR PROVEER').estado).toBe('PLACEHOLDER');
  });

  it('detecta RUN SIN_DV (cuerpo válido sin dígito verificador) sin marcarlo vacante', () => {
    // Cuerpo de 8 dígitos sin DV (ej. 16543210 donde DV esperado != 0)
    const dvEsp = calcularDvModulo11('1654321');
    // Forzamos un número de 8 dígitos cuyo último dígito NO sea dvEsp
    const badLast = dvEsp === '5' ? '6' : '5';
    const r = clasificarRun(`1654321${badLast}`);
    expect(r.estado).toBe('SIN_DV');

    const asis = makeAsistente({
      id: 'a-3941-1',
      rbd: '3941',
      run: `1654321${badLast}`,
      horasContrato: 44
    });
    const clasif = clasificarRegistroSaas(asis, 'ASISTENTE');
    expect(clasif.categoria).toBe('SIN_DV_REAL');
    expect(clasif.esReal).toBe(true);
    expect(clasif.esVacanteNn).toBe(false);
  });

  it('detecta glosas vacantes y segrega híbridos críticos (RUN válido + flag/glosa)', () => {
    expect(detectarGlosaVacante('POR PROVEER', 'DOCENTE', '00000000-0').tieneGlosa).toBe(true);
    expect(detectarGlosaVacante('N.1, N.', '', '').tieneGlosa).toBe(true);
    expect(detectarGlosaVacante('JUAN', 'PEREZ', '13860526-4').tieneGlosa).toBe(false);

    // Híbrido con RUN válido + esVacanteNn = true
    const hib1 = clasificarRegistroSaas(
      makeDocente({
        id: 'h1',
        rbd: '3638',
        run: '8845043-4',
        nombres: 'MARIA',
        apellidos: 'SOTO',
        horasContrato: 44,
        esVacanteNn: true
      }),
      'DOCENTE'
    );
    expect(hib1.esHibridoCritico).toBe(true);
    expect(hib1.categoria).toBe('HIBRIDO_RUN_VALIDO');
    expect(hib1.esReal).toBe(false);

    // Glosa Por Proveer sin flag ni RUN válido
    const g1 = clasificarRegistroSaas(
      makeDocente({
        id: 'g1',
        rbd: '3638',
        run: '00000000-0',
        nombres: 'Por Proveer',
        apellidos: 'Inglés',
        horasContrato: 30,
        esVacanteNn: false
      }),
      'DOCENTE'
    );
    expect(g1.categoria).toBe('GLOSA_VACANTE_SIN_FLAG');
    expect(g1.esReal).toBe(false);
  });
});

describe('Auditor Conciliador — schoolResolver', () => {
  it('resuelve exacto, alias, manual y envía Sin Asignar a cola manual', () => {
    const idx = construirIndiceEstablecimientos(ESTABLECIMIENTOS_BASE);

    const exact = resolverNombreColegio('LICEO NARCISO TONDREAU', idx);
    expect(exact.rbdResuelto).toBe('3639');
    expect(exact.metodo).toBe('EXACTO');

    const pend = resolverNombreColegio('Sin Asignar', idx);
    expect(pend.rbdResuelto).toBeNull();
    expect(pend.metodo).toBe('PENDIENTE');

    const man = resolverNombreColegio('ESCUELA FANTASIA NUEVA', idx, {
      'ESCUELA FANTASIA NUEVA': '3660'
    });
    expect(man.rbdResuelto).toBe('3660');
    expect(man.metodo).toBe('MANUAL');
  });
});

describe('Auditor Conciliador — Motor de cruce determinístico + Exportador', () => {
  it('garantiza residuo === 0 global y por RBD, detecta traspasos, cruces de tabla, híbridos y >44 h', async () => {
    const excelParsed = {
      cabecera: {
        nombreHoja: 'General Contratos',
        filaCabecera: 12,
        empleador: 'SLEP',
        rutEmpleador: '61.981.330-8',
        periodoDeclarado: 'Noviembre 2026',
        filtroAplicado: 'General',
        estadoDeclarado: 'Activos',
        fechaEmision: '2026-12-01',
        funcionariosDeclarados: 10,
        registrosDeclarados: 12,
        filasReales: 5,
        filasTotalesIgnoradas: 1,
        runsUnicosReales: 5,
        diferenciaRegistrosDeclaradosVsReales: 7,
        diferenciaFuncionariosDeclaradosVsReales: 5,
        alertaDiferenciaCabecera: true,
        conteoPorDependencia: {
          EDUCACION: { filas: 5, horas: 170, runsUnicos: 5 },
          JUNJI: { filas: 0, horas: 0, runsUnicos: 0 },
          SLEP_ADMIN_CENTRAL: { filas: 0, horas: 0, runsUnicos: 0 },
          SIN_ASIGNAR: { filas: 0, horas: 0, runsUnicos: 0 }
        },
        conteoPorTipoRegistro: { 'Contrato principal': 5 },
        conteoPorTipoContrato: { Titular: 5 },
        conteoPorLegislacion: { 'Estatuto docente': 4, 'Asistentes de la educación': 1 },
        conteoPorFinanciamiento: {
          SUBVENCION_GENERAL: { filas: 3, horas: 106 },
          PIE: { filas: 1, horas: 34 },
          SEP: { filas: 1, horas: 30 },
          SIN_MAPEAR: { filas: 0, horas: 0 }
        },
        sumaCrudaHorasTotal: 170,
        sumaDeduplicadaExactaHoras: 170,
        diferenciaDuplicadosExactosHoras: 0,
        columnasDetectadas: []
      },
      filas: [
        // 1. Traspaso financiamiento: 30h SEP en Excel vs 30h General en SaaS (RBD 3638)
        {
          filaExcel: 13, runRaw: '13860526', dvRaw: '4', runNormalizado: '13860526-4', estadoRun: 'VALIDO' as const,
          nombre: 'DOC TRASPASO FIN', tipoRegistro: 'Contrato principal', tipoContrato: 'Titular',
          centroCosto: 'LICEO BICENTENARIO MARTA BRUNET CÁRAVES', unidad: 'Slep', departamento: 'Educación',
          dependencia: 'EDUCACION' as const, rbdResuelto: '3638', confianzaMapeoColegio: 1, metodoMapeoColegio: 'EXACTO' as const,
          horas: 30, tipoHoras: 'Básica', legislacionLaboral: 'Estatuto docente', estamento: 'DOCENTE' as const,
          cargo: 'DOCENTE', fechaInicio: '2020-03-01', fechaTermino: null, venceEn2026: false, estado: 'Activo',
          programaEducacion: 'SEP', otrosProgramas: '--', programaSalud: '', catNiv: '', financiamiento: 'SEP' as const,
          totalHorasFuncionarioDeclarado: 30, hashExacto: 'h1', hashSinTipoRegistro: 'h1'
        },
        // 2. Solo Excel vence 2026 (34h PIE en RBD 3638)
        {
          filaExcel: 14, runRaw: '18241458', dvRaw: '1', runNormalizado: '18241458-1', estadoRun: 'VALIDO' as const,
          nombre: 'DOC VENCE 2026', tipoRegistro: 'Contrato principal', tipoContrato: 'A contrata',
          centroCosto: 'LICEO BICENTENARIO MARTA BRUNET CÁRAVES', unidad: 'Slep', departamento: 'Educación',
          dependencia: 'EDUCACION' as const, rbdResuelto: '3638', confianzaMapeoColegio: 1, metodoMapeoColegio: 'EXACTO' as const,
          horas: 34, tipoHoras: 'Media', legislacionLaboral: 'Estatuto docente', estamento: 'DOCENTE' as const,
          cargo: 'DOCENTE', fechaInicio: '2026-03-01', fechaTermino: '2026-12-31', venceEn2026: true, estado: 'Activo',
          programaEducacion: 'PIE', otrosProgramas: '--', programaSalud: '', catNiv: '', financiamiento: 'PIE' as const,
          totalHorasFuncionarioDeclarado: 34, hashExacto: 'h2', hashSinTipoRegistro: 'h2'
        },
        // 3. Cruce entre tablas: Docente en Excel (44h) -> Asistente en SaaS (44h)
        {
          filaExcel: 15, runRaw: '10082487', dvRaw: '6', runNormalizado: '10082487-6', estadoRun: 'VALIDO' as const,
          nombre: 'DOC EN ASISTENTES', tipoRegistro: 'Contrato principal', tipoContrato: 'Titular',
          centroCosto: 'LICEO NARCISO TONDREAU', unidad: 'Slep', departamento: 'Educación',
          dependencia: 'EDUCACION' as const, rbdResuelto: '3639', confianzaMapeoColegio: 1, metodoMapeoColegio: 'EXACTO' as const,
          horas: 44, tipoHoras: 'Media', legislacionLaboral: 'Estatuto docente', estamento: 'DOCENTE' as const,
          cargo: 'DOCENTE', fechaInicio: '2020-03-01', fechaTermino: null, venceEn2026: false, estado: 'Activo',
          programaEducacion: 'General', otrosProgramas: '--', programaSalud: '', catNiv: '', financiamiento: 'SUBVENCION_GENERAL' as const,
          totalHorasFuncionarioDeclarado: 44, hashExacto: 'h3', hashSinTipoRegistro: 'h3'
        },
        // 4. Híbrido con RUN válido: Excel 44h vs SaaS 44h con es_vacante_nn=true
        {
          filaExcel: 16, runRaw: '8845043', dvRaw: '4', runNormalizado: '8845043-4', estadoRun: 'VALIDO' as const,
          nombre: 'HIBRIDO CRITICO', tipoRegistro: 'Contrato principal', tipoContrato: 'Titular',
          centroCosto: 'LICEO NARCISO TONDREAU', unidad: 'Slep', departamento: 'Educación',
          dependencia: 'EDUCACION' as const, rbdResuelto: '3639', confianzaMapeoColegio: 1, metodoMapeoColegio: 'EXACTO' as const,
          horas: 44, tipoHoras: 'Media', legislacionLaboral: 'Estatuto docente', estamento: 'DOCENTE' as const,
          cargo: 'DOCENTE', fechaInicio: '2020-03-01', fechaTermino: null, venceEn2026: false, estado: 'Activo',
          programaEducacion: 'General', otrosProgramas: '--', programaSalud: '', catNiv: '', financiamiento: 'SUBVENCION_GENERAL' as const,
          totalHorasFuncionarioDeclarado: 44, hashExacto: 'h4', hashSinTipoRegistro: 'h4'
        },
        // 5. Asistente normal
        {
          filaExcel: 17, runRaw: '15165986', dvRaw: '1', runNormalizado: '15165986-1', estadoRun: 'VALIDO' as const,
          nombre: 'ASIS NORMAL', tipoRegistro: 'Contrato principal', tipoContrato: 'Indefinido',
          centroCosto: 'LICEO NARCISO TONDREAU', unidad: 'Slep', departamento: 'Educación',
          dependencia: 'EDUCACION' as const, rbdResuelto: '3639', confianzaMapeoColegio: 1, metodoMapeoColegio: 'EXACTO' as const,
          horas: 44, tipoHoras: '', legislacionLaboral: 'Asistentes de la educación', estamento: 'ASISTENTE' as const,
          cargo: 'INSPECTOR', fechaInicio: '2020-03-01', fechaTermino: null, venceEn2026: false, estado: 'Activo',
          programaEducacion: 'General', otrosProgramas: '--', programaSalud: '', catNiv: '', financiamiento: 'SUBVENCION_GENERAL' as const,
          totalHorasFuncionarioDeclarado: 44, hashExacto: 'h5', hashSinTipoRegistro: 'h5'
        }
      ],
      resolucionColegios: [],
      pendientesMapeoManual: [],
      autoAuditoria: {
        duplicadosExactos: [],
        duplicadosSalvoTipoRegistro: [],
        runsSinContratoPrincipal: [],
        sobreasignaciones44h: [],
        inconsistenciasTotalHoras: [],
        contratosVencen2026: [],
        horasContratosVencen2026: 34,
        runsUnicosVencen2026: 1
      }
    };

    const docentes: Docente[] = [
      // Traspaso financiamiento
      makeDocente({ id: 'd1', rbd: '3638', run: '13860526-4', nombres: 'DOC', apellidos: 'TRASPASO FIN', horasContrato: 30 }),
      // Híbrido con RUN válido + es_vacante_nn = true
      makeDocente({ id: 'd2', rbd: '3639', run: '8845043-4', nombres: 'HIBRIDO', apellidos: 'CRITICO', horasContrato: 44, esVacanteNn: true }),
      // Glosa Por Proveer sin flag
      makeDocente({ id: 'd3', rbd: '3639', run: '00000000-0', nombres: 'Por Proveer', apellidos: 'Matemática', horasContrato: 33, esVacanteNn: false }),
      // Vacante NN pura con flag
      makeDocente({ id: 'd4', rbd: '3639', run: '00000000-0', nombres: 'N/N', apellidos: 'Vacante', horasContrato: 22, esVacanteNn: true }),
      // Sobreasignación >44h multi-colegio (24 + 24 = 48h)
      makeDocente({ id: 'd5a', rbd: '3638', run: '17988408-9', nombres: 'DOC', apellidos: 'SOBRE44', horasContrato: 24 }),
      makeDocente({ id: 'd5b', rbd: '3639', run: '17988408-9', nombres: 'DOC', apellidos: 'SOBRE44', horasContrato: 24 })
    ];

    const asistentes: AsistenteEducacion[] = [
      // Cruce entre tablas: docente del Excel cargado como asistente
      makeAsistente({ id: 'a1', rbd: '3639', run: '10082487-6', nombres: 'DOC', apellidos: 'EN ASISTENTES', horasContrato: 44 }),
      // 33 asistentes sin DV en RBD 3941 (Liceo Campanario)
      ...Array.from({ length: 33 }, (_, i) => {
        const body = String(1600000 + i);
        const dvEsp = calcularDvModulo11(body);
        const wrong = dvEsp === '1' ? '2' : '1';
        return makeAsistente({
          id: `a-3941-${i}`,
          rbd: '3941',
          run: `${body}${wrong}`,
          nombres: `ASISTENTE_${i}`,
          apellidos: 'CAMPANARIO',
          horasContrato: 44
        });
      })
    ];

    const res = ejecutarConciliacionDotacion({
      excelParsed,
      establecimientos: ESTABLECIMIENTOS_BASE,
      docentes,
      asistentes
    });

    // Invariante crítica: residuo 0 h global y en cada colegio
    expect(res.residuoNoExplicadoGlobal).toBe(0);
    for (const c of res.porColegio) {
      expect(c.residuoNoExplicado).toBe(0);
    }

    // Verifica puente Estadísticas actual
    expect(res.puenteEstadisticas.saasRealesActivosHoras).toBe(78); // 30 + 24 + 24
    expect(res.puenteEstadisticas.vacantesConFlagHoras).toBe(66); // 44 + 22
    expect(res.puenteEstadisticas.glosasPorProveerSinFlagHoras).toBe(33);
    expect(res.puenteEstadisticas.totalEstadisticasActualHoras).toBe(177);
    expect(res.puenteEstadisticas.hibridosRunValidoRegistros).toBe(1);
    expect(res.puenteEstadisticas.hibridosRunValidoHoras).toBe(44);
    expect(res.puenteEstadisticas.vacantesSinRunValidoRegistros).toBe(2);

    // Verifica cruce entre tablas, SIN_DV y >44h
    expect(res.crucesEntreTablas.some(c => c.runNormalizado === '10082487-6')).toBe(true);
    expect(res.runsSinDvODvInvalido.filter(r => r.rbd === '3941').length).toBe(33);
    expect(res.sobreasignaciones44hSaasDocentes.some(s => s.runNormalizado === '17988408-9')).toBe(true);

    // Verifica que el exportador genera exactamente las 8 hojas requeridas
    const wb = await generarWorkbookAuditoria(res);
    expect(wb.worksheets.map(w => w.name)).toEqual([
      'Resumen_Puente',
      'Brechas_89_Colegios',
      'Nomina_Brechas_Docentes',
      'Solo_Excel_y_Venc_2026',
      'Cruces_Tablas_e_Hibridos',
      'Anomalias_Excel',
      'Vacantes_NN_Por_Proveer',
      'Asistentes_Resumen_y_44h'
    ]);

    // Verifica CSV UTF-8 con BOM y separador ';'
    const csv = generarNominaCsvLatam(res);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv.split('\r\n')[0]).toContain('RUN;Nombre;RBD;Establecimiento');
  });
});

describe('Auditor Conciliador — Golden Checks Excel Real Noviembre 2026', () => {
  const hasRealExcel = fs.existsSync(EXCEL_REAL_PATH);

  it.skipIf(!hasRealExcel)(
    'reproduce los conteos base, 89/89 colegios y anomalías del archivo real',
    () => {
      const buf = fs.readFileSync(EXCEL_REAL_PATH);
      const parsed = parseExcelContratosBuffer(
        new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength),
        ESTABLECIMIENTOS_BASE
      );

      // Cabecera vs realidad
      expect(parsed.cabecera.filasReales).toBe(5852);
      expect(parsed.cabecera.registrosDeclarados).toBe(6455);
      expect(parsed.cabecera.alertaDiferenciaCabecera).toBe(true);
      expect(parsed.cabecera.runsUnicosReales).toBe(3784);

      // Dependencias
      expect(parsed.cabecera.conteoPorDependencia.EDUCACION.filas).toBe(5376);
      expect(parsed.cabecera.conteoPorDependencia.JUNJI.filas).toBe(458);
      expect(parsed.cabecera.conteoPorDependencia.SLEP_ADMIN_CENTRAL.filas).toBe(18);

      // Tipos de registro
      expect(parsed.cabecera.conteoPorTipoRegistro['Contrato principal']).toBe(3772);
      expect(parsed.cabecera.conteoPorTipoRegistro['Distribución horaria']).toBe(2080);

      // Recorte 89 colegios Docentes
      const eduDoc = parsed.filas.filter(
        f => f.dependencia === 'EDUCACION' && f.estamento === 'DOCENTE'
      );
      expect(eduDoc.length).toBe(3598);
      expect(eduDoc.reduce((s, f) => s + f.horas, 0)).toBe(73865);
      expect(new Set(eduDoc.map(f => f.runNormalizado)).size).toBe(1901);

      // 89/89 colegios escolares mapeados
      const eduCentros = parsed.resolucionColegios.filter(c => c.dependencia === 'EDUCACION');
      expect(eduCentros.length).toBe(89);
      expect(eduCentros.filter(c => !c.rbdResuelto).length).toBe(0);

      // Detección de anomalías clave del Excel
      const runsDupExactos = new Set(parsed.autoAuditoria.duplicadosExactos.map(d => d.runNormalizado));
      const runsDupTipoReg = new Set(
        parsed.autoAuditoria.duplicadosSalvoTipoRegistro.map(d => d.runNormalizado)
      );
      const runsSobre44 = new Set(parsed.autoAuditoria.sobreasignaciones44h.map(s => s.runNormalizado));
      const runsInconsistTot = new Set(
        parsed.autoAuditoria.inconsistenciasTotalHoras.map(i => i.runNormalizado)
      );

      // 18708928-K, 11535137-0: duplicados exactos
      expect(runsDupExactos.has('18708928-K')).toBe(true);
      expect(runsDupExactos.has('11535137-0')).toBe(true);
      // 15165986-1, 18241458-1, 17088934-7: idénticas salvo Tipo de registro
      expect(runsDupTipoReg.has('15165986-1')).toBe(true);
      expect(runsDupTipoReg.has('18241458-1')).toBe(true);
      expect(runsDupTipoReg.has('17088934-7')).toBe(true);
      // 18214689-7: > 44 h (88 h)
      expect(runsSobre44.has('18214689-7')).toBe(true);
      // 14027499-2, 9682060-7, 20499699-7: inconsistencia suma filas vs Total horas funcionario
      expect(runsInconsistTot.has('14027499-2')).toBe(true);
      expect(runsInconsistTot.has('9682060-7')).toBe(true);
      expect(runsInconsistTot.has('20499699-7')).toBe(true);

      // Caso 10082487-6 en RBD 3979
      const c1008 = parsed.filas.find(f => f.runNormalizado === '10082487-6');
      expect(c1008?.rbdResuelto).toBe('3979');
      expect(c1008?.horas).toBe(44);

      // Cruce vacío solo para confirmar invariante residuo === 0 con Excel real completo
      const res = ejecutarConciliacionDotacion({
        excelParsed: parsed,
        establecimientos: ESTABLECIMIENTOS_BASE,
        docentes: [],
        asistentes: []
      });
      expect(res.residuoNoExplicadoGlobal).toBe(0);
      expect(res.totalColegiosEvaluados).toBe(89);
      expect(res.docentesExcelHoras).toBe(73865);
      for (const c of res.porColegio) {
        expect(c.residuoNoExplicado).toBe(0);
      }

      // Incluyendo docentes de Administración Central SLEP (T39): +18 reg / +792 h = 74.657 h
      const resConT39 = ejecutarConciliacionDotacion({
        excelParsed: parsed,
        establecimientos: ESTABLECIMIENTOS_BASE,
        docentes: [],
        asistentes: [],
        opciones: { incluirSlepAdminCentral: true }
      });
      expect(resConT39.residuoNoExplicadoGlobal).toBe(0);
      expect(resConT39.docentesExcelFilas).toBe(3598 + 18);
      expect(resConT39.docentesExcelRuns).toBe(1901 + 18);
      expect(resConT39.docentesExcelHoras).toBe(73865 + 792);
      expect(
        resConT39.porColegio.some(c => c.rbd === 'SIN_RBD:SLEP 39T' && c.horasExcelDocentes === 792)
      ).toBe(true);
      for (const c of resConT39.porColegio) {
        expect(c.residuoNoExplicado).toBe(0);
      }
    }
  );
});
