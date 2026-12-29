import type { ComunaValleDiguillin, Docente, AsistenteEducacion } from './index';

export type EstadoRunClasificacion = 'VALIDO' | 'SIN_DV' | 'PLACEHOLDER' | 'DV_INVALIDO';

export type FinanciamientoCanonico = 'SUBVENCION_GENERAL' | 'PIE' | 'SEP' | 'SIN_MAPEAR';

export type EstamentoOrigen = 'DOCENTE' | 'ASISTENTE';

export type DependenciaExcel = 'EDUCACION' | 'JUNJI' | 'SLEP_ADMIN_CENTRAL' | 'SIN_ASIGNAR';

export type CategoriaRegistroSaas =
  | 'REAL'
  | 'HIBRIDO_RUN_VALIDO'
  | 'VACANTE_CON_FLAG'
  | 'GLOSA_VACANTE_SIN_FLAG'
  | 'SIN_DV_REAL'
  | 'DV_INVALIDO_REAL'
  | 'PLACEHOLDER_SIN_FLAG'
  | 'INACTIVO';

export type CausaRaizBrecha =
  | 'CUADRADO'
  | 'TRASPASO_FINANCIAMIENTO'
  | 'SOLO_EXCEL_VENCE_2026'
  | 'SOLO_EXCEL_VIGENTE_2027'
  | 'SOLO_SAAS_REAL'
  | 'DIF_HORAS_MENOS_SAAS'
  | 'DIF_HORAS_MAS_SAAS'
  | 'TRASPASO_ESTABLECIMIENTO'
  | 'CRUCE_ENTRE_TABLAS'
  | 'ANOMALIA_FUENTE_EXCEL'
  | 'HIBRIDO_POR_PROVEER_RUN_VALIDO'
  | 'RUN_SIN_DV_O_FORMATO';

export type EstadoRevisionBrecha =
  | 'PENDIENTE'
  | 'EXPLICADA_VALIDA'
  | 'AJUSTAR_EXCEL_RRHH'
  | 'AJUSTAR_SAAS'
  | 'REVISAR_DIRECTOR_GDP';

export interface NotaRevisionBrecha {
  clave: string; // run|rbd|financiamiento o run
  estado: EstadoRevisionBrecha;
  nota: string;
  actualizadoEn: string;
  actualizadoPor?: string;
}

export interface ResultadoClasificacionRun {
  runRaw: string;
  runNormalizado: string; // ej: "12345678-9" o cuerpo sin DV
  cuerpo: string;
  dv: string;
  dvEsperado: string;
  estado: EstadoRunClasificacion;
  motivo: string;
}

export interface ClasificacionRegistroSaas {
  id: string;
  rbd: string;
  tabla: 'DOCENTE' | 'ASISTENTE';
  runRaw: string;
  runNormalizado: string;
  nombreCompleto: string;
  horasContrato: number;
  estadoRun: EstadoRunClasificacion;
  esVacanteNn: boolean;
  tieneGlosaVacante: boolean;
  glosaDetectada: string | null;
  activo: boolean;
  categoria: CategoriaRegistroSaas;
  esHibridoCritico: boolean;
  esReal: boolean;
  motivo: string;
  financiamientoDesglose: Record<FinanciamientoCanonico, number>;
  fechaTerminoContrato?: string;
  calidadJuridica?: string;
  propuestaGdp?: string;
  registroOriginal: Docente | AsistenteEducacion;
}

export interface FilaContratoExcel {
  filaExcel: number; // Número de fila 1-indexado en el archivo Excel
  runRaw: string;
  dvRaw: string;
  runNormalizado: string;
  estadoRun: EstadoRunClasificacion;
  nombre: string;
  tipoRegistro: string; // "Contrato principal" | "Distribución horaria" | ""
  tipoContrato: string; // "Titular" | "A contrata" | "Indefinido" | "Plazo fijo" | "Sin Asignar"
  centroCosto: string;
  unidad: string;
  departamento: string;
  dependencia: DependenciaExcel;
  rbdResuelto: string | null;
  confianzaMapeoColegio: number; // 0 a 1
  metodoMapeoColegio: 'EXACTO' | 'ALIAS' | 'DIFUSO' | 'MANUAL' | 'PENDIENTE';
  horas: number;
  tipoHoras: string;
  legislacionLaboral: string;
  estamento: EstamentoOrigen;
  cargo: string;
  fechaInicio: string | null; // YYYY-MM-DD
  fechaTermino: string | null; // YYYY-MM-DD
  venceEn2026: boolean;
  estado: string;
  programaEducacion: string;
  otrosProgramas: string;
  programaSalud: string;
  catNiv: string;
  financiamiento: FinanciamientoCanonico;
  totalHorasFuncionarioDeclarado: number | null;
  hashExacto: string;
  hashSinTipoRegistro: string;
}

export interface AuditoriaCabeceraExcel {
  nombreHoja: string;
  filaCabecera: number; // 1-indexada
  empleador: string;
  rutEmpleador: string;
  periodoDeclarado: string;
  filtroAplicado: string;
  estadoDeclarado: string;
  fechaEmision: string | null;
  funcionariosDeclarados: number | null;
  registrosDeclarados: number | null;
  filasReales: number;
  filasTotalesIgnoradas: number;
  runsUnicosReales: number;
  diferenciaRegistrosDeclaradosVsReales: number | null;
  diferenciaFuncionariosDeclaradosVsReales: number | null;
  alertaDiferenciaCabecera: boolean;
  conteoPorDependencia: Record<DependenciaExcel, { filas: number; horas: number; runsUnicos: number }>;
  conteoPorTipoRegistro: Record<string, number>;
  conteoPorTipoContrato: Record<string, number>;
  conteoPorLegislacion: Record<string, number>;
  conteoPorFinanciamiento: Record<FinanciamientoCanonico, { filas: number; horas: number }>;
  sumaCrudaHorasTotal: number;
  sumaDeduplicadaExactaHoras: number;
  diferenciaDuplicadosExactosHoras: number;
  columnasDetectadas: string[];
}

export interface GrupoDuplicadoExcel {
  clave: string;
  tipo: 'EXACTO' | 'SALVO_TIPO_REGISTRO';
  runNormalizado: string;
  nombre: string;
  centroCosto: string;
  horasPorFila: number;
  cantidadFilas: number;
  horasExcedentes: number;
  filasExcel: number[];
  tiposRegistro: string[];
  financiamiento: FinanciamientoCanonico;
}

export interface SobreasignacionExcel {
  runNormalizado: string;
  nombre: string;
  estamento: EstamentoOrigen;
  dependencia: DependenciaExcel;
  ambito: 'ESTABLECIMIENTO' | 'CONSOLIDADO_MULTI_COLEGIO';
  colegios: string[];
  rbds: string[];
  horasTotales: number;
  excesoSobre44: number;
  totalHorasDeclarado: number | null;
  cantidadFilas: number;
  filasExcel: number[];
}

export interface InconsistenciaTotalHorasExcel {
  runNormalizado: string;
  nombre: string;
  estamento: EstamentoOrigen;
  dependencia: DependenciaExcel;
  colegios: string[];
  sumaFilasExcel: number;
  totalHorasDeclarado: number;
  diferencia: number; // sumaFilas - declarado
  cantidadFilas: number;
  filasExcel: number[];
}

export interface RunSinContratoPrincipalExcel {
  runNormalizado: string;
  nombre: string;
  estamento: EstamentoOrigen;
  dependencia: DependenciaExcel;
  colegios: string[];
  horasTotales: number;
  cantidadFilas: number;
  tiposRegistro: string[];
}

export interface AutoAuditoriaExcel {
  duplicadosExactos: GrupoDuplicadoExcel[];
  duplicadosSalvoTipoRegistro: GrupoDuplicadoExcel[];
  runsSinContratoPrincipal: RunSinContratoPrincipalExcel[];
  sobreasignaciones44h: SobreasignacionExcel[];
  inconsistenciasTotalHoras: InconsistenciaTotalHorasExcel[];
  contratosVencen2026: FilaContratoExcel[];
  horasContratosVencen2026: number;
  runsUnicosVencen2026: number;
}

export interface ResolucionColegioItem {
  centroCostoExcel: string;
  dependencia: DependenciaExcel;
  rbdResuelto: string | null;
  nombreCatalogo: string | null;
  comuna: ComunaValleDiguillin | string | null;
  confianza: number;
  metodo: 'EXACTO' | 'ALIAS' | 'DIFUSO' | 'MANUAL' | 'PENDIENTE';
  candidatosSugeridos: { rbd: string; nombre: string; similitud: number }[];
  filasCount: number;
  horasDocentes: number;
  horasAsistentes: number;
}

export interface ExcelContratosParseResult {
  cabecera: AuditoriaCabeceraExcel;
  filas: FilaContratoExcel[];
  resolucionColegios: ResolucionColegioItem[];
  pendientesMapeoManual: ResolucionColegioItem[];
  autoAuditoria: AutoAuditoriaExcel;
}

export interface BrechaNominaItem {
  id: string; // run|rbd|financiamiento
  runNormalizado: string;
  nombre: string;
  rbd: string;
  colegioNombre: string;
  comuna: string;
  tipoEstablecimiento: string;
  estamento: EstamentoOrigen;
  financiamiento: FinanciamientoCanonico;
  horasExcel: number;
  horasSaasReal: number;
  delta: number; // horasSaasReal - horasExcel
  deltaAbsoluto: number;
  causaRaiz: CausaRaizBrecha;
  detalleCausa: string;
  venceEn2026: boolean;
  fechaTerminoMinExcel: string | null;
  supera44hExcel: boolean;
  supera44hSaas: boolean;
  esMultiColegio: boolean;
  tieneCruceTabla: boolean;
  esHibrido: boolean;
  estadoRun: EstadoRunClasificacion;
  horasExcelTotalRbd: number;
  horasSaasRealTotalRbd: number;
  calidadContractualExcel: string | null;
  calidadContractualSaas: string | null;
  filasExcel: FilaContratoExcel[];
  registrosSaasDocentes: ClasificacionRegistroSaas[];
  registrosSaasAsistentes: ClasificacionRegistroSaas[];
  prioridad: 'ALTA' | 'MEDIA' | 'BAJA';
}

export type EstadoSemaforoColegio = 'CUADRADO' | 'DIFERENCIA_MENOR' | 'BRECHA_CRITICA';

export interface ResumenColegioConciliacion {
  rbd: string;
  nombre: string;
  comuna: string;
  tipo: string; // ESCUELA | LICEO | COLEGIO | JARDIN | SALA_CUNA
  horasExcelDocentes: number;
  runsExcelDocentes: number;
  filasExcelDocentes: number;
  horasSaasRealDocentes: number;
  runsSaasRealDocentes: number;
  filasSaasRealDocentes: number;
  difNetaDocentes: number; // saasReal - excel
  variacionBrutaDocentes: number; // Σ|dif| por RUN x Financiamiento
  variacionBrutaPorRun: number; // Σ|dif| por RUN total en el RBD
  deltaGeneral: number;
  deltaPie: number;
  deltaSep: number;
  deltaSinMapear: number;
  horasNeutrasTraspasoFinanciamiento: number;
  crucesTablaCount: number;
  alertas44hExcel: number;
  alertas44hSaas: number;
  alertasSinDv: number;
  alertasHibridos: number;
  vacantesNnHoras: number;
  porProveerSinFlagHoras: number;
  estadoSemaforo: EstadoSemaforoColegio;
  residuoNoExplicado: number;
  desglosePorCausa: Record<CausaRaizBrecha, { items: number; horasNetas: number; horasBrutas: number }>;
  // Referencia de asistentes
  horasExcelAsistentes: number;
  horasSaasRealAsistentes: number;
  difNetaAsistentes: number;
}

export interface ResumenCausaRaiz {
  causa: CausaRaizBrecha;
  etiqueta: string;
  descripcion: string;
  items: number;
  runsUnicos: number;
  horasNetas: number; // suma de (saasReal - excel)
  horasBrutas: number; // suma de |saasReal - excel|
}

export interface PuenteEstadisticasActual {
  saasRealesActivosHoras: number;
  saasRealesActivosRegistros: number;
  saasRealesActivosRuns: number;
  vacantesConFlagHoras: number;
  vacantesConFlagRegistros: number;
  glosasPorProveerSinFlagHoras: number;
  glosasPorProveerSinFlagRegistros: number;
  totalEstadisticasActualHoras: number;
  totalEstadisticasActualRegistros: number;
  // Desglose ortogonal (híbridos vs sin RUN válido)
  hibridosRunValidoHoras: number;
  hibridosRunValidoRegistros: number;
  vacantesSinRunValidoHoras: number;
  vacantesSinRunValidoRegistros: number;
  detalleHibridos: ClasificacionRegistroSaas[];
  detalleVacantesConFlag: ClasificacionRegistroSaas[];
  detalleGlosasSinFlag: ClasificacionRegistroSaas[];
  // Consistencia
  diferenciaPuenteVsTablero: number;
}

export interface MovimientoPersonaDocente {
  runNormalizado: string;
  nombre: string;
  horasExcelTotal: number;
  horasSaasRealTotal: number;
  delta: number; // saasReal - excel
  tipo: 'CUADRADO' | 'MENOS_HORAS_SAAS' | 'MAS_HORAS_SAAS' | 'SOLO_EXCEL_VENCE_2026' | 'SOLO_EXCEL_VIGENTE_2027' | 'SOLO_SAAS_REAL';
  rbdsExcel: string[];
  rbdsSaas: string[];
  venceEn2026: boolean;
  esHibrido: boolean;
  tieneCruceTabla: boolean;
}

export interface CruceEntreTablasItem {
  runNormalizado: string;
  nombre: string;
  rbdsExcel: string[];
  rbdsSaas: string[];
  direccion: 'EXCEL_DOCENTE_A_SAAS_ASISTENTE' | 'EXCEL_ASISTENTE_A_SAAS_DOCENTE' | 'DOBLE_TABLA_SAAS';
  horasExcelDocente: number;
  horasExcelAsistente: number;
  horasSaasDocente: number;
  horasSaasAsistente: number;
  detalle: string;
}

export interface SobreasignacionSaasItem {
  runNormalizado: string;
  nombre: string;
  tabla: 'DOCENTE' | 'ASISTENTE';
  ambito: 'ESTABLECIMIENTO' | 'CONSOLIDADO_MULTI_COLEGIO';
  rbds: string[];
  colegios: string[];
  horasTotales: number;
  excesoSobre44: number;
  registrosCount: number;
  detallePorRbd: { rbd: string; colegio: string; horas: number }[];
}

export interface RunSinDvItem {
  id: string;
  tabla: 'DOCENTE' | 'ASISTENTE';
  rbd: string;
  colegioNombre: string;
  runRaw: string;
  runNormalizado: string;
  nombreCompleto: string;
  horasContrato: number;
  estadoRun: EstadoRunClasificacion;
  motivo: string;
}

export interface ResumenAsistentesConciliacion {
  horasExcel: number;
  runsExcel: number;
  filasExcel: number;
  horasSaasReal: number;
  runsSaasReal: number;
  filasSaasReal: number;
  difNeta: number;
  horasVacantesNn: number;
  runsSinDvCount: number;
  sobreasignaciones44hSaas: SobreasignacionSaasItem[];
  sobreasignaciones44hExcel: SobreasignacionExcel[];
}

export interface OpcionesConciliacion {
  dependenciasIncluidas: DependenciaExcel[];
  soloColegiosEscolares89: boolean;
  incluirSlepAdminCentral: boolean;
  fechaCorteVencimiento: string; // por defecto '2026-12-31'
}

export interface ResultadoConciliacionCompleto {
  generadoEn: string;
  opciones: OpcionesConciliacion;
  cabeceraExcel: AuditoriaCabeceraExcel;
  autoAuditoriaExcel: AutoAuditoriaExcel;
  resolucionColegios: ResolucionColegioItem[];
  pendientesMapeoManual: ResolucionColegioItem[];

  // Nivel 1: Global Docentes
  totalColegiosEvaluados: number;
  colegiosCuadradosExactos: number;
  docentesExcelHoras: number;
  docentesExcelRuns: number;
  docentesExcelFilas: number;
  docentesSaasRealHoras: number;
  docentesSaasRealRuns: number;
  docentesSaasRealFilas: number;
  difNetaDocentes: number; // saasReal - excel
  difPorcentajeDocentes: number;
  variacionBrutaDocentes: number; // Σ|dif| por RUN x RBD x Financiamiento
  variacionBrutaPorColegio: number; // Σ|difNetaColegio|
  residuoNoExplicadoGlobal: number; // DEBE SER 0

  // Financiamiento Docentes
  financiamientoDocentes: Record<
    FinanciamientoCanonico,
    { excel: number; saasReal: number; delta: number }
  >;

  // Movimientos por Persona (RUN) Docentes
  movimientosPersonasDocentes: {
    cuadrados: number;
    menosHorasCount: number;
    menosHorasDelta: number;
    masHorasCount: number;
    masHorasDelta: number;
    soloExcelCount: number;
    soloExcelDelta: number;
    soloExcelVence2026Count: number;
    soloExcelVence2026Horas: number;
    soloSaasCount: number;
    soloSaasDelta: number;
    detalle: MovimientoPersonaDocente[];
  };

  // Taxonomía de brechas (suma de horasNetas === difNetaDocentes, residuo === 0)
  resumenCausas: ResumenCausaRaiz[];

  // Puente hacia Estadísticas actual
  puenteEstadisticas: PuenteEstadisticasActual;

  // Nivel 2: Colegios (89 RBD)
  porColegio: ResumenColegioConciliacion[];

  // Nivel 3: Nómina de brechas (RUN x RBD x Financiamiento)
  nominaBrechasDocentes: BrechaNominaItem[];

  // Hallazgos transversales
  crucesEntreTablas: CruceEntreTablasItem[];
  sobreasignaciones44hSaasDocentes: SobreasignacionSaasItem[];
  sobreasignaciones44hSaasAsistentes: SobreasignacionSaasItem[];
  runsSinDvODvInvalido: RunSinDvItem[];
  asistentesResumen: ResumenAsistentesConciliacion;

  // Índice rápido para modal lado a lado por RUN
  detallePorRun: Record<
    string,
    {
      runNormalizado: string;
      nombre: string;
      filasExcel: FilaContratoExcel[];
      registrosSaasDocentes: ClasificacionRegistroSaas[];
      registrosSaasAsistentes: ClasificacionRegistroSaas[];
    }
  >;
}

export const ETIQUETAS_CAUSA_RAIZ: Record<CausaRaizBrecha, { etiqueta: string; descripcion: string }> = {
  CUADRADO: {
    etiqueta: 'Cuadrado',
    descripcion: 'Sin diferencia horaria en RUN + RBD + Financiamiento.'
  },
  TRASPASO_FINANCIAMIENTO: {
    etiqueta: 'Traspaso de financiamiento',
    descripcion: 'Mismas horas totales para el RUN en el mismo RBD, pero desplazadas entre General / PIE / SEP.'
  },
  SOLO_EXCEL_VENCE_2026: {
    etiqueta: 'Solo Excel (vence 2026)',
    descripcion: 'Presente en Excel con fecha de término <= 2026-12-31, ausente en SaaS 2027.'
  },
  SOLO_EXCEL_VIGENTE_2027: {
    etiqueta: 'Solo Excel (vigente 2027)',
    descripcion: 'Contrato vigente en Excel RR. HH. que no figura en SaaS 2027.'
  },
  SOLO_SAAS_REAL: {
    etiqueta: 'Solo SaaS real',
    descripcion: 'Docente real con RUN válido en SaaS ausente en el corte Excel RR. HH.'
  },
  DIF_HORAS_MENOS_SAAS: {
    etiqueta: 'Menos horas en SaaS',
    descripcion: 'Presente en ambos sistemas con menor carga horaria registrada en SaaS.'
  },
  DIF_HORAS_MAS_SAAS: {
    etiqueta: 'Más horas en SaaS',
    descripcion: 'Presente en ambos sistemas con mayor carga horaria registrada en SaaS.'
  },
  TRASPASO_ESTABLECIMIENTO: {
    etiqueta: 'Traspaso de establecimiento',
    descripcion: 'Mismo RUN registrado en ambos sistemas pero en distintos RBD.'
  },
  CRUCE_ENTRE_TABLAS: {
    etiqueta: 'Cruce entre tablas',
    descripcion: 'Docente en Excel cargado en asistentes_educacion (o viceversa).'
  },
  ANOMALIA_FUENTE_EXCEL: {
    etiqueta: 'Anomalía fuente Excel',
    descripcion: 'Duplicado, >44 h, Sin Asignar o centro de costo sin mapeo.'
  },
  HIBRIDO_POR_PROVEER_RUN_VALIDO: {
    etiqueta: 'Híbrido Por Proveer (RUN válido)',
    descripcion: 'Registro SaaS con RUN válido pero marcado con es_vacante_nn o glosa Por Proveer.'
  },
  RUN_SIN_DV_O_FORMATO: {
    etiqueta: 'RUN sin DV / formato',
    descripcion: 'Registro con cuerpo de RUN sin dígito verificador o DV inválido (no es vacante).'
  }
};

export const ETIQUETAS_FINANCIAMIENTO: Record<FinanciamientoCanonico, string> = {
  SUBVENCION_GENERAL: 'Subvención General',
  PIE: 'PIE',
  SEP: 'SEP',
  SIN_MAPEAR: 'Sin Mapear'
};

export const ETIQUETAS_ESTADO_REVISION: Record<EstadoRevisionBrecha, string> = {
  PENDIENTE: 'Pendiente',
  EXPLICADA_VALIDA: 'Explicada / Válida',
  AJUSTAR_EXCEL_RRHH: 'Ajustar en Excel RR. HH.',
  AJUSTAR_SAAS: 'Ajustar en SaaS',
  REVISAR_DIRECTOR_GDP: 'Revisar con Director/GDP'
};
