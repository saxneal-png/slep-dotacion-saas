import type { EstamentoAsistente } from './asistentesTypes';

export type ComunaValleDiguillin = 
  | 'Bulnes'
  | 'Chillán'
  | 'Chillán Viejo'
  | 'El Carmen'
  | 'Pemuco'
  | 'San Ignacio'
  | 'Yungay';

export type RegimenJornada = 'JEC' | 'No JEC' | 'Mixto';

export type TipoEstablecimientoBase = 'LICEO' | 'ESCUELA' | 'COLEGIO' | 'JARDIN' | 'SALA_CUNA';

export type TipoPerfilEstablecimiento =
  | 'ESCUELA_BASICA'
  | 'LICEO_HC'
  | 'LICEO_TP'
  | 'LICEO_POLIVALENTE'
  | 'ESCUELA_ESPECIAL'
  | 'EPJA'
  | 'JARDIN_SALA_CUNA';

export type AccesibilidadEstablecimiento = 'urbano' | 'rural_conectado' | 'rural_aislado';

export interface Establecimiento {
  id: string;
  rbd: string;
  nombre: string;
  comuna: ComunaValleDiguillin;
  tipo?: TipoEstablecimientoBase;
  tipoPerfil?: TipoPerfilEstablecimiento;
  modalidadesAutorizadas?: string[];
  codigoJunji?: string;
  nombreFantasia?: string;
  localidad?: string;
  direccion?: string;
  horarioApertura?: string; // ej: "08:30"
  horarioCierre?: string; // ej: "16:30"
  horarioExtensionInicio?: string; // ej: "16:30"
  horarioExtensionCierre?: string; // ej: "19:30"
  regimen: RegimenJornada;
  porcentajePrioritarios: number; // >= 80% aplica 60/40
  regimenProporcion?: '65_35' | '60_40';
  accesibilidad?: AccesibilidadEstablecimiento;
  condicionesDificilesPct?: number;
  director?: string;
  asesorUatp?: string;
  telefono?: string;
  email?: string;
  // Metadatos Financieros Oficiales DEP / GDP
  subvencionSepMensual?: number;
  subvencionProRetencion?: number;
  cupoHorasPieDiferencial?: number;
  cupoHorasPieAsistentes?: number;
}

export interface SalaInfraestructura {
  id: string;
  rbd: string;
  pabellon?: string;
  nombreSala: string;
  superficieM2: number;
  tipo: 'REGULAR' | 'PARVULARIA' | 'SALA_CUNA' | 'PARVULARIA_MEDIO' | 'TALLER';
  aforoMaximo: number;
}

export interface TallerJec {
  id: string;
  nombre: string;
  horas: number;
}

export interface CursoSae {
  id: string;
  rbd: string;
  periodo?: number; // 2026 | 2027
  nivel: string; // ej: "1° Básico", "4° Medio HC", "Multigrado 1°-2° Básico", "EPJA - 1° Nivel Básico"
  letra: string; // "A", "B", "U"
  regimen: 'JEC' | 'No JEC';
  regimenProporcion?: '65_35' | '60_40';
  salaId?: string;
  cupoSae: number;
  matriculaProyectada: number;
  alumnosNeet: number; // Necesidades Educativas Transitorias
  alumnosNeep: number; // Necesidades Educativas Permanentes
  talleresJec?: TallerJec[];
  esMultigrado?: boolean;
  esCombinado?: boolean;
  tipoModalidad?:
    | 'REGULAR'
    | 'MULTIGRADO'
    | 'COMBINADO'
    | 'MEDIA_TP'
    | 'EPJA_BASICA'
    | 'EPJA_MEDIA_HC'
    | 'EPJA_MEDIA_TP'
    | 'ESPECIAL'
    | 'LABORAL'
    | 'PARVULARIA_VTF'
    | 'SALA_CUNA';
  gradosCombinados?: string[]; // ej: ["1° Básico", "2° Básico"] o ["1° Nivel", "2° Nivel"]
  especialidadTp?: string; // ej: "Electricidad", "Gastronomía", "Programación"
  planEstudioId?: string; // ID del plan de estudio curricular adjunto
  edadMesesMinima?: number;
  edadMesesMaxima?: number;
  codigoGrupoJisc?: string;
  horarioJornada?: string;
  tieneExtensionHoraria?: boolean;
  matriculaExtension?: number;
  jornadaNivel?: 'COMPLETA' | 'MANANA' | 'TARDE' | 'EXTENSION';
}

export interface AsignaturaPlanEstudio {
  id?: string;
  nombre: string;
  horasSemanales: number;
  horasAnuales?: number;
  caracter?: 'Obligatoria' | 'Opcional' | 'Electiva' | 'Instrumental';
  ambito?: string;
}

export interface AmbitoFormativoPlan {
  ambito: string;
  caracter: string;
  horasSemanalesSubtotal: number;
  horasAnualesSubtotal?: number;
  asignaturas?: AsignaturaPlanEstudio[];
  catalogoAsignaturasElegibles?: string[];
  descripcion?: string;
}

export interface PlanEstudioCurricular {
  id: string;
  nivel: string;
  equivalenciaRegular?: string;
  regimen: 'JEC' | 'No JEC';
  categoria: 'PARVULARIA' | 'BASICA' | 'MEDIA_HC' | 'MEDIA_TP' | 'EPJA' | 'ESPECIAL' | 'LABORAL' | 'MULTIGRADO' | 'OTRO';
  documento?: string;
  decretoSupremo?: string;
  ministerio?: string;
  duracionAnoLectivoSemanas?: number;
  totalHorasSemanalesObligatorias: number;
  totalHorasAnualesObligatorias?: number;
  totalHorasSemanalesConOpcionales?: number;
  totalHorasAnualesConOpcionales?: number;
  horasLibreDisposicion?: number;
  totalHorasPlan?: number;
  ambitosFormativos?: AmbitoFormativoPlan[];
  asignaturas: AsignaturaPlanEstudio[];
  organizacionModular?: {
    modulosObligatorios: number;
    modulosElectivos: number;
    duracionModuloSemanas: number;
  };
  esPersonalizado?: boolean;
  /** RBD del establecimiento cuando el plan es una personalización exclusiva de esa escuela. */
  rbd?: string;
}

export type CalidadJuridicaDocente = 'TITULAR' | 'CONTRATA' | 'REEMPLAZANTE' | 'POSTULANDO_A_TITULARIDAD';

export type EstamentoDocente = 
  | 'DOCENTE_AULA'
  | 'EDUCADORA_PARVULO'
  | 'DOCENTE_DIFERENCIAL'
  | 'PROFESIONAL_PAE'
  | 'TECNICO_ESPECIAL'
  | 'ASISTENTE_AULA'
  | 'DIRECTIVO'
  | 'TECNICO_PEDAGOGICO'
  | 'COORDINADOR_CRA'
  | 'OTRA_ESTABLECIMIENTO';

export type TipoFuncionNoAula =
  | 'DIRECTIVA'
  | 'INSPECTORIA'
  | 'UTP'
  | 'COORDINACION'
  | 'CONVIVENCIA'
  | 'CRA'
  | 'ENLACES'
  | 'EXTRAESCOLAR'
  | 'EVALUACION'
  | 'ORIENTACION'
  | 'GREMIAL'
  | 'ADMINISTRATIVA'
  | 'OTRA';

export type FuenteFinanciamientoFuncion = 'SUBVENCION_GENERAL' | 'SEP' | 'PIE';

export interface FuncionNoAulaDocente {
  id: string;
  tipo: TipoFuncionNoAula;
  nombre: string;
  horas: number;
  financiamiento?: FuenteFinanciamientoFuncion;
}

export interface FeatureFlagsMovilidad {
  modulo_movilidad_activo: boolean;
  flag_saneamiento_nn_escuelas: boolean;
  flag_egresos_contingencia: boolean;
  flag_traslados_voluntarios: boolean;
  flag_no_continuidad_titulares: boolean;
  flag_simulador_calce_automatico: boolean;
  /** Lista opcional de IDs de usuarios de nivel central autorizados por el Super Usuario para ver Mesa de Movilidad. */
  usuarios_autorizados_movilidad?: string[];
}

export type TramoCarreraDocente = 'INICIAL' | 'TEMPRANO' | 'AVANZADO' | 'EXPERTO_I' | 'EXPERTO_II' | 'ACCESO' | 'SIN_TRAMO';

export type TipoVacanteDocente =
  | 'NN_DETECTADO'
  | 'NECESIDAD_ESCUELA'
  | 'CONDICIONAL_EGRESO'
  | 'REBOTE_MOVILIDAD';

export type EstadoNecesidadVacante = 'BORRADOR' | 'ENVIADA' | 'CANCELADA';

export type TipoRequerimientoVacante = 'HORAS_AULA' | 'CARGO_DOCENTE' | 'CARGO_ASISTENTE';

export interface Docente {
  id: string;
  rbd: string;
  periodo?: number; // 2026 | 2027
  run: string;
  nombres: string;
  apellidos: string;
  titulo?: string;
  calidadJuridica: CalidadJuridicaDocente;
  estamento: EstamentoDocente;
  horasContrato: number; // 1 a 44 hrs
  tramoCarreraDocente?: TramoCarreraDocente;
  habilitacionSeremiRbd?: string;
  habilitacionSeremiAsignatura?: string;
  // Desglose por fuente de financiamiento y calidad jurídica
  horasSubvencionGeneralTitular?: number;
  horasSubvencionGeneralContrata?: number;
  horasSepTitular?: number;
  horasSepContrata?: number;
  horasPieTitular?: number;
  horasPieContrata?: number;
  horasDirectivas?: number; // Director, Subdirector
  horasInspectorGeneral?: number; // Inspectoría General
  horasTecnicoPedagogicas?: number; // Jefatura UTP, Evaluador, Orientador
  horasCoordinacion?: number; // Coordinaciones UTP (CRA, Enlaces/TIC, Convivencia Escolar, etc.)
  horasTallerSep?: number; // Horas fijas de taller SEP contratadas (exentas de proporción)
  horasTrabajoColaborativo?: number; // Horas fijas de trabajo colaborativo Art. 86 (exentas de proporción)
  horasCoordinacionPie?: number;
  horasConvivenciaEscolar?: number;
  horasExtraescolar?: number;
  cargoInstitucional?: string;
  tipoCoordinacion?: string;
  funcionesNoAula?: FuncionNoAulaDocente[]; // Múltiples funciones no aula / administrativas
  horasAula?: number;
  horasIngles?: number;
  funcionPrincipal?: string;
  funcionSecundaria?: string;
  asignaturaPrincipal?: string;
  aplicaArticulo69?: boolean; // Reducción a máx 24 hrs por >= 30 años servicio
  esEducadoraParvulo?: boolean; // Rol docente especializado en NT1/NT2 (Ley 20.903 y DTO 306)
  requiereAutorizacionDocente?: boolean; // Requiere autorización docente anual SEREMI (Dto. 352 / Estatuto Docente)
  // Metadatos Oficiales DEP y Planilla GDP
  horasVigentesAnterior?: number;
  propuestaGdp?: string;
  remuneracionMensualApp?: number;
  remuneracionMensual?: number;
  fechaInicioContrato?: string;
  fechaTerminoContrato?: string;
  accionPmeSep?: string;
  accionPme?: string;
  horasProRetencion?: number;
  descripcionFuncionGdp?: string;
  estadoSancionGdp?: 'Pendiente' | 'Aprobado' | 'Aprobado parcial.' | 'Rechazado';
  horasAprobadasGdp?: number;
  situacionFinalGdp?: string;
  observacionesDirector?: string;
  observacionesSlep?: string;
  observacionesPal?: string;
  // Campos específicos VTF / JISC
  esVtf?: boolean;
  funcionVtf?: 'Función Directiva' | 'Educadora de Párvulos' | 'Técnico de Educación Parvularia' | 'Otros asistentes de la educación';
  grupoJiscId?: string;
  horaIngresoTurno?: string;
  horaSalidaTurno?: string;
  reemplazoDeRun?: string;
  // Vacantes NN, necesidades y contingencia de egresos
  esVacanteNn?: boolean;
  tipoVacante?: TipoVacanteDocente;
  justificacionVacante?: string;
  origenEgresoId?: string;
  vacanteCondicional?: boolean;
  estadoNecesidad?: EstadoNecesidadVacante;
  motivoEstadoNecesidad?: string;
}

export interface AsignacionHoraria {
  id: string;
  rbd: string;
  periodo?: number; // 2026 | 2027
  cursoId: string;
  docenteId: string;
  coDocenteId?: string;
  tieneCoDocente?: boolean;
  esTallerJec?: boolean;
  esTallerSep?: boolean;
  esTrabajoColaborativo?: boolean; // Trabajo Colaborativo / Co-Planificación Art. 86 (Exento de proporción)
  esProporcionDocente?: boolean;
  esAgrupacionFlexible?: boolean;
  esCoDocencia?: boolean; // Co-docencia en aula regular Decreto 170 (Categoría de apoyo independiente)
  esCoDocenciaParvularia?: boolean; // Co-docencia / Segunda Educadora para cobertura permanencia JECD (Decreto 306/2007)
  asignatura: string;
  horasPedagogicasAula: number;
  horasCronologicasPie?: number;
  horasColaborativas?: number;
  tipoApoyo?: string;
  cursosCompartidosIds?: string[]; // IDs de cursos con los que se imparte en paralelo la asignatura electiva/diferenciada (ej: 3° Medio HC A y 3° Medio HC B)
  esDiferenciadoCompartido?: boolean; // Marca si la asignatura corresponde a Formación Diferenciada compartida en paralelo
  codigoAsignatura?: string; // Código Canónico de Asignatura (CCA) ej: DIF-HC-A-LENG-1, PC-MED34-CIUD
  ambitoCurricular?: 'PLAN_COMUN' | 'PLAN_COMUN_ELECTIVO' | 'DIFERENCIADA_HC' | 'DIFERENCIADA_TP' | 'DIFERENCIADA_ART' | 'LIBRE_DISPOSICION_JEC' | 'ADICIONAL_EXTRA' | 'PERSONALIZADA';
}

export interface BalanzaHorariaColegio {
  rbd: string;
  nombre: string;
  comuna: string;
  totalCursos: number;
  totalMatriculaProyectada: number;
  totalCuposSae: number;
  horasAulaDemandadasCurriculo: number;
  horasPieDemandadas: number;
  horasColaborativasDemandadas: number;
  horasContratadasTotales: number;
  horasDirectivasTotales: number; // Dirección y Subdirección
  horasInspectorGeneralTotales?: number; // Inspectoría General
  horasTecnicoPedagogicasTotales: number; // Jefatura UTP
  horasCoordinacionTotales?: number; // Coordinaciones UTP
  horasLectivasDisponibles: number;
  horasLectivasAsignadas: number;
  superavitDeficitLectivo: number;
  sobreasignacionesAlertas: string[];
  alertasInfraestructura: string[];
  alertasAforoPie: string[];
  diagnosticoParvulariaAlertas?: string[];
  totalSegundaEducadoraParvulariaSugeridaHoras?: number;
}

export interface CarteraExportData {
  version: string;
  fechaExportacion: string;
  asesor: {
    nombre: string;
    email: string;
  };
  establecimientos: Establecimiento[];
  salas: SalaInfraestructura[];
  cursos: CursoSae[];
  docentes: Docente[];
  asignaciones: AsignacionHoraria[];
}

export interface InconsistenciaTerritorial {
  tipo: 'RUT_DUPLICADO' | 'EXCESO_JORNADA_GLOBAL' | 'DEFICIT_ESPECIALIDAD' | 'SOBREASIGNACION_AULA';
  severidad?: 'CRITICA' | 'ADVERTENCIA' | 'INFO';
  run?: string;
  docenteNombre?: string;
  colegiosInvolucrados: string[];
  horasTotalesSumadas?: number;
  descripcion: string;
}

export interface DocenteCompartidoTerritorial {
  run: string;
  docenteNombre: string;
  colegiosInvolucrados: {
    colegio: string;
    rbd: string;
    comuna?: string;
    horas: number;
    regimen?: string;
  }[];
  horasTotalesSumadas: number;
  horasDisponiblesHastaTope: number;
  descripcion: string;
}

export interface SigeDocenteRow {
  runCompleto: string;
  run: string;
  dv: string;
  nombres: string;
  apellidos: string;
  rbd: string;
  nombreEstablecimiento: string;
  funcionPrincipal: string;
  funcionSecundaria: string;
  horasContrato: number;
  horasIngles: number;
  horasDirectivas: number;
  horasTecnicoPedagogica: number;
  horasAula: number;
  horasPedagogicasFuncion1: number;
  horasPedagogicasFuncion2: number;
  sectorFuncion1: string;
  subSectorFuncion1: string;
  sectorFuncion2: string;
  subSectorFuncion2: string;
  estadoIdoneidad: string;
}

export interface ContratoDocenteColegio {
  colegio: Establecimiento;
  docente: Docente;
  asignaciones: AsignacionHoraria[];
  horasDocenciaNeta: number;
  horasDirectivas?: number;
  horasInspectorGeneral?: number;
  horasTecnicoPedagogicas?: number;
  horasCoordinacion?: number;
  horasTallerSep?: number;
  horasTrabajoColaborativo?: number;
  horasCoDocencia?: number;
  horasAulaRegular?: number;
  esExentoProporcion?: boolean;
  horasPedagogicasAsignadas: number;
  regimen: '65/35' | '60/40';
  maxHorasPedagogicasMineduc: number;
  minutosLectivosMineduc: number;
  minutosRecreoMineduc: number;
  minutosNoLectivosMineduc: number;
  minutosTotalesContrato: number;
  estaSobreasignado: boolean;
  excesoHorasAula: number;
  fuentesFinanciamiento: {
    subvencionGeneralTitular: number;
    subvencionGeneralContrata: number;
    sepTitular: number;
    sepContrata: number;
    pieTitular: number;
    pieContrata: number;
    total: number;
  };
  // Campos de Auditoría Multitramo y Proporción Estricta MINEDUC
  horasAula65_35?: number;
  horasAula60_40?: number;
  horasPieCronologicas?: number;
  horasTallerSepExento?: number;
  horasPieSepCronologicas?: number;
  contratoCalculadoTotal?: number;
  contratoReq65_35?: number;
  contratoReq60_40?: number;
  contratoPonderado65_35?: number;
  contratoPonderado60_40?: number;
  minutosHnlPlanificacion40?: number;
  porcentajeLectivoReal?: number;
  porcentajeLimitePonderado?: number;
  esInfractorExcesoLectivo?: boolean;
  saldoHoras?: number;
  estadoSaldo?: 'EXACTO' | 'HOLGURA' | 'DEFICIT' | 'POR_AUDITAR';
  // Auditoría Financiera: Restricción de financiamiento de Plan de Estudio y JEC con SEP/PIE
  horasAulaPlanEstudioYJec?: number;
  contratoReqSubvencionGeneral?: number;
  subvencionGeneralContratoTotal?: number;
  deficitSubvencionGeneral?: number;
  esImprocedenteFinanciamientoSepPie?: boolean;
  alertaFinanciamientoSepPie?: string;
  // Funciones fuera de aula y Artículo 69
  funcionesNoAula?: FuncionNoAulaDocente[];
  aplicaArticulo69?: boolean;
  horasReduccionArticulo69?: number;
  minutosReduccionArticulo69?: number;
  // Horas sin función asignada por fuente de financiamiento
  horasSepSinAsignar?: number;
  horasPieSinAsignar?: number;
  horasSubvGeneralSinAsignar?: number;
}

export interface DocenteConsolidadoTerritorial {
  run: string;
  nombres: string;
  apellidos: string;
  titulo?: string;
  estamentoPrincipal: string;
  contratos: ContratoDocenteColegio[];
  horasTotalesSlep: number;
  excedeLimiteSlep: boolean; // > 44 hrs en el SLEP
  excesoHorasSlep: number;
  colegiosNombres: string[];
  totalHorasPedagogicasAula: number;
  totalHorasAulaRegular?: number;
  totalHorasCoDocencia?: number;
  totalHorasTallerSep?: number;
  totalHorasTrabajoColaborativo?: number;
  totalHorasInstitucionalesNoAula?: number;
  funcionesNoAula?: FuncionNoAulaDocente[];
  aplicaArticulo69?: boolean;
  resumenFinanciamiento: {
    subvencionGeneralTitular: number;
    subvencionGeneralContrata: number;
    sepTitular: number;
    sepContrata: number;
    pieTitular: number;
    pieContrata: number;
    subvencionGeneral: number;
    sep: number;
    pie: number;
    titular: number;
    contrata: number;
    total: number;
  };
}

export type PeriodoGestion = 2026 | 2027;

export interface CursoDetectadoExcel {
  colIndex: number;
  headerRaw: string;
  nivel: string;
  letra: string;
  regimen: 'JEC' | 'No JEC';
  esMultigrado: boolean;
  horasTotalesColumna?: number;
}

export interface AsignacionMatrizExcel {
  docenteRun: string;
  docenteNombre: string;
  asignatura: string;
  nivelCurso: string;
  letraCurso: string;
  horasPedagogicasAula: number;
  esTallerJec?: boolean;
}

export interface DocenteMatrizExcel {
  nombres: string;
  apellidos: string;
  run: string;
  horasContrato: number;
  titularSubGral: number;
  contrataSubGral: number;
  titularSep: number;
  contrataSep: number;
  titularPie: number;
  contrataPie: number;
  totalHa?: number;
  totalHcSubGral?: number;
  totalHcSubSep?: number;
  totalHcSubPie?: number;
  totalHc?: number;
  recreos6040?: number;
  recreos6535?: number;
  horasNoLectivas6040?: number;
  horasNoLectivas6535?: number;
  asignaciones: AsignacionMatrizExcel[];
  observaciones?: string;
}

export interface MatrizExcelParseResult {
  archivoNombre: string;
  hojaSeleccionada: string;
  rbdDetectado?: string;
  nombreEstablecimientoDetectado?: string;
  comunaDetectada?: string;
  periodoDetectado: number;
  cursos: CursoDetectadoExcel[];
  docentes: DocenteMatrizExcel[];
  totalAsignaciones: number;
  totalHorasContrato: number;
  totalHorasAulaAsignadas: number;
  alertas: string[];
}

export interface ResumenPeriodo {
  periodo: number;
  totalCursos: number;
  matriculaTotal: number;
  docentesTotal: number;
  horasContratoTotal: number;
  horasAulaDemandadas: number;
  horasLectivasDisponibles: number;
  horasAsignadas: number;
  balanceLectivo: number;
  subvencionGeneralTotal: number;
  sepTotal: number;
  pieTotal: number;
  alumnosNeetTotal?: number;
  alumnosNeepTotal?: number;
  horasPieDemandadas?: number;
}

export interface ComparativaPeriodosResult {
  rbd: string;
  establecimientoNombre: string;
  periodoA: ResumenPeriodo; // e.g. 2026
  periodoB: ResumenPeriodo; // e.g. 2027
  deltaMatricula: number;
  deltaCursos: number;
  deltaHorasContrato: number;
  deltaHorasAulaDemandadas: number;
  deltaBalanceLectivo: number;
  deltaAlumnosNeet?: number;
  deltaAlumnosNeep?: number;
  deltaHorasPieDemandadas?: number;
  variacionesDocentes: {
    run: string;
    nombre: string;
    horasA: number;
    horasB: number;
    deltaHoras: number;
    cambioCalidad?: string;
    tipoVariacion: 'NUEVO_CONTRATO' | 'REDUCCION_HORAS' | 'AUMENTO_HORAS' | 'SIN_CAMBIO' | 'EGRESO';
  }[];
}

export interface PerfilAsesor {
  id: string;
  nombre: string;
  email: string;
  telefono?: string;
  cargo?: string;
  comunasPreferentes?: ComunaValleDiguillin[];
  colorBadge?: string;
}

export interface ParametrosMineducConfig {
  umbralPrioritarios60_40: number; // Por defecto: 80%
  duracionHoraPedagogicaMin: number; // Por defecto: 45 min
  minutosRecreoPorHora: number; // Por defecto: 10 min
  topeHorasDocenteSlep: number; // Por defecto: 44 hrs
  horasPieDocenteBasePorCurso: number; // Por defecto: 3 hrs
  horasPaeBasePorCurso: number; // Por defecto: 7 hrs
  validacionesEstrictas: boolean; // Advertencias de sobreasignación y restricciones
  restringirFinanciamientoSepPieEnPlanComun: boolean;
}

export interface GeminiConfig {
  apiKey: string;
  model: string; // 'gemini-2.5-flash', 'gemini-1.5-pro', 'gemini-1.5-flash'
  analizarTodosAlExportar: boolean;
  modoEstrictoCopilot: boolean;
  temperatura: number;
}

export type ModoAsignacionDocente = 'drawer' | 'split' | 'sabana' | 'optimizador';

export interface PreferenciasUiConfig {
  periodoPredeterminado: PeriodoGestion;
  vistaInicial: string; // 'cartera' | 'colegios_asesorados' | 'workflow' | 'consolidador' | 'estadisticas' | 'analizador'
  densidadTablas: 'compacta' | 'comoda';
  mostrarAlertasFlotantes: boolean;
  animacionesHabilitadas: boolean;
  modoAsignacionDocente?: ModoAsignacionDocente;
}

export interface ConfiguracionGeneral {
  asesorActivoId: string;
  asesorActivoNombre: string;
  asesorActivoEmail: string;
  asesorActivoTelefono?: string;
  asesorActivoCargo?: string;
  asesoresRegistrados: PerfilAsesor[];
  parametrosMineduc: ParametrosMineducConfig;
  gemini: GeminiConfig;
  ui: PreferenciasUiConfig;
  featureFlags?: FeatureFlagsMovilidad;
  ultimaModificacion?: string;
}

export type SubtipoNivelJisc =
  | 'SALA_CUNA_MENOR'
  | 'SALA_CUNA_MAYOR'
  | 'SALA_CUNA_HETEROGENEA'
  | 'MEDIO_MENOR'
  | 'MEDIO_MAYOR'
  | 'MEDIO_HETEROGENEO'
  | 'HETEROGENEO'
  | 'TRANSICION';

export interface JiscNivelParvularia {
  id: string;
  rbd: string;
  periodo: number;
  codigoUeJunji?: string;
  correlGrupo: number;
  codPrograma?: string;
  nivelNombre: string;
  subtipoNivel: SubtipoNivelJisc;
  esHeterogeneo: boolean;
  capacidadAutorizada: number;
  matriculaActiva: number;
  retiros: number;
  asistenciaPromedio?: number;
  edadMesesMin?: number;
  edadMesesMax?: number;
  edadMinimaCriterio?: number;
  jornada: 'COMPLETA' | 'MANANA' | 'TARDE' | 'EXTENSION';
  horarioInicio: string;
  horarioFin: string;
  tieneExtensionHoraria: boolean;
  matriculaExtension: number;
  educadorasAsignadasJisc: number;
  tecnicosAsignadosJisc: number;
  directorasAsignadasJisc: number;
  fuenteDato?: string;
  updatedAt?: string;
}

export type FranjaTurnoVtf = 'REGULAR' | 'EXTENSION' | 'MIXTO';

export interface TurnoParvulariaVtf {
  id: string;
  rbd: string;
  periodo: number;
  nivelJiscId?: string;
  runFuncionario: string;
  nombreFuncionario?: string;
  estamentoVtf: 'DIRECTIVA' | 'EDUCADORA' | 'TECNICO' | 'OTRO_ASISTENTE';
  diasSemana: string; // ej: "L-V"
  horaEntrada: string; // ej: "08:30"
  horaSalida: string; // ej: "17:30"
  minutosColacion: number;
  franja: FranjaTurnoVtf;
  horasSemanalesCronologicas: number;
  observaciones?: string;
  updatedAt?: string;
}

export interface JiscParvuloB3 {
  id: string;
  rbd: string;
  periodo: number;
  codigoUeJunji?: string;
  correlGrupo: number;
  descNivel: string;
  rutParvulo?: string;
  edadMeses: number;
  fechaNacimiento?: string;
  fechaIngreso?: string;
  fechaRetiro?: string;
  activo: boolean;
  presentesMes?: number;
  diasTrabajadosMes?: number;
  porcentajeAsistencia?: number;
  requiereNee?: boolean;
  updatedAt?: string;
}

export * from './asistentesTypes';

export type CausalEgresoDocente =
  | 'renuncia_voluntaria'
  | 'art_19s_no_avance'
  | 'incentivo_retiro'
  | 'salud_incompatible_180d'
  | 'art_72_otro';

export type CertezaJuridicaEgreso = 'confirmado' | 'en_tramite';
export type ImpactoPresupuestarioEgreso = 'con_recuperacion_sil' | 'costo_doble_pendiente' | 'sin_impacto_doble';

export interface EgresoProyectado {
  id: string;
  rbd: string;
  periodo: number;
  docenteId: string;
  runDocente: string;
  nombreDocente: string;
  asignaturaPrincipal?: string;
  horasLiberadas: number;
  horasAulaLiberadas: number;
  fuenteFinanciamiento: 'SUBVENCION_GENERAL' | 'SEP' | 'PIE' | 'MIXTO';
  calidadJuridica: CalidadJuridicaDocente;
  causal: CausalEgresoDocente;
  certeza: CertezaJuridicaEgreso;
  excepcionJubilacion3Anios: boolean;
  fechaCese?: string;
  numeroDecreto?: string;
  impactoPresupuestario: ImpactoPresupuestarioEgreso;
  vacanteDocenteId?: string;
  validadoPor?: string;
  observaciones?: string;
  cpeipNotificacionFirme?: boolean;
  estadoReversion?: 'ACTIVO' | 'REVERTIDO_REINCORPORADO';
  motivoReversion?: string;
  fechaReversion?: string;
  revertidoPor?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type CarrilMovilidad =
  | 'NO_CONTINUIDAD_TITULAR'
  | 'NO_CONTINUIDAD_ASISTENTE_INDEFINIDO'
  | 'TRASLADO_VOLUNTARIO'
  | 'HORAS_REMANENTES';
export type EstadoFlujoMovilidad =
  | 'POSTULADO'
  | 'PRE_ASIGNADO'
  | 'NOTIFICADO_DIRECCION_ORIGEN'
  | 'ACEPTADO_CON_FIRMA'
  | 'CONSOLIDADO'
  | 'RESOLUCION_EMITIDA'
  | 'RECHAZADO';

export interface SolicitudMovilidad {
  id: string;
  periodo: number;
  carril: CarrilMovilidad;
  docenteId: string;
  runDocente: string;
  nombreDocente: string;
  rbdOrigen: string;
  comunaOrigen?: string;
  rbdDestinoPreferente?: string;
  comunaDestinoPreferente?: string;
  calidadJuridica: CalidadJuridicaDocente;
  horasContratoActual: number;
  horasTitularesActuales: number;
  horasDisponiblesMover: number;
  horasRemanentes: number;
  asignaturaPrincipal?: string;
  tituloMencion?: string;
  aplicaArticulo69?: boolean;
  fuenteActual: 'SUBVENCION_GENERAL' | 'SEP' | 'PIE' | 'MIXTO';
  estadoFlujo: EstadoFlujoMovilidad;
  puntajeSalud: number;
  puntajeLeyKarin: number;
  puntajeCuidadoDependientes: number;
  puntajeDistanciaRural: number;
  puntajeAntiguedad: number;
  puntajePrioridadTotal: number;
  fundamento?: string;
  creadoPor?: string;
  estamentoPersonal?: 'DOCENTE' | 'ASISTENTE';
  categoriaAsistente?: EstamentoAsistente;
  horasContrataActuales?: number;
  numeroResolucion?: string;
  fechaResolucion?: string;
  fechaVigencia?: string;
  createdAt?: string;
  updatedAt?: string;
}

export type TipoMovimientoMovilidad =
  | 'CREACION_NECESIDAD'
  | 'EDICION_NECESIDAD'
  | 'ENVIO_MOVILIDAD'
  | 'RETROCESO_NECESIDAD'
  | 'CANCELACION_NECESIDAD'
  | 'SOLICITUD_MOVILIDAD'
  | 'CAMBIO_ESTADO_SOLICITUD'
  | 'PROPUESTA_CALCE'
  | 'ELIMINACION_CALCE'
  | 'CONSOLIDACION_ESCENARIO'
  | 'REVERSION_ESCENARIO'
  | 'SOLICITUD_AJUSTE_GDP'
  | 'VISACION_UATP_SOLICITUD'
  | 'SANCION_GDP_SOLICITUD'
  | 'APLICACION_AJUSTE_NOMINA';

export type TipoMovimientoDotacion =
  | 'AUMENTO_HORAS'
  | 'DISMINUCION_HORAS'
  | 'NO_CONTINUIDAD'
  | 'CONTRATO_NUEVO'
  | 'CAMBIO_FUENTE'
  | 'ACOGIMIENTO_ART_69'
  | 'AUTORIZACION_DOCENTE_DTO_352';

export type EstadoRevisionSolicitudDotacion =
  | 'PENDIENTE'
  | 'EN_REVISION_UATP'
  | 'VISADO_UATP'
  | 'APROBADO'
  | 'APROBADO_PARCIAL'
  | 'RECHAZADO'
  | 'DERIVADO_MOVILIDAD';

export interface DesgloseFuentesSolicitud {
  subvGeneralTitular?: number;
  subvGeneralContrata?: number;
  sepTitular?: number;
  sepContrata?: number;
  pieTitular?: number;
  pieContrata?: number;
  subvGeneralIndefinido?: number;
  subvGeneralPlazoFijo?: number;
  sepIndefinido?: number;
  sepPlazoFijo?: number;
  pieIndefinido?: number;
  piePlazoFijo?: number;
  honorarios?: number;
  proRetencion?: number;
}

export interface SolicitudMovimientoDotacion {
  id: string;
  periodo: number;
  rbd: string;
  nombreEstablecimiento?: string;
  comuna?: string;
  entidadTipo: 'DOCENTE' | 'ASISTENTE';
  funcionarioId: string;
  runFuncionario: string;
  nombreFuncionario: string;
  calidadJuridica?: string;
  cargoOAsignatura?: string;
  tipoMovimiento: TipoMovimientoDotacion;
  propuestaGdpOrigen?: string;
  horasVigentes: number;
  horasSolicitadas: number;
  deltaHoras: number;
  aplicaArticulo69Previo?: boolean;
  aplicaArticulo69Solicitado?: boolean;
  fuentesActuales?: DesgloseFuentesSolicitud;
  fuentesSolicitadas?: DesgloseFuentesSolicitud;
  remuneracionMensualEstimada?: number;
  accionPme?: string;
  justificacionEscuela: string;
  estadoRevision: EstadoRevisionSolicitudDotacion;
  horasAprobadas?: number;
  visadoUatpPor?: string;
  fechaVisacionUatp?: string;
  observacionUatp?: string;
  sancionadoGdpPor?: string;
  rolSancionador?: string;
  fechaSancionGdp?: string;
  observacionSancion?: string;
  aplicadoANomina?: boolean;
  solicitudMovilidadId?: string;
  creadoPor?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface RegistroMovimientoMovilidad {
  id: string;
  periodo: number;
  tipoMovimiento: TipoMovimientoMovilidad;
  entidad: 'NECESIDAD_VACANTE' | 'SOLICITUD_MOVILIDAD' | 'PROPUESTA_CALCE' | 'ESCENARIO' | 'SOLICITUD_DOTACION';
  entidadId: string;
  codigoReferencia?: string;
  rbdOrigen: string;
  nombreEstablecimiento?: string;
  comuna?: string;
  rbdDestino?: string;
  usuarioActor: string;
  rolActor?: string;
  estadoAnterior?: string;
  estadoNuevo?: string;
  descripcion: string;
  motivo?: string;
  detalles?: Record<string, any>;
  fechaHora: string;
}

export interface VacanteRebotePlan {
  rbdOrigen: string;
  nombreEstablecimientoOrigen?: string;
  horasContratoRebote: number;
  minutosContratoRebote: number;
  horasPedagogicasAula: number;
  asignaturaPrincipal: string;
  fuenteFinanciamiento: 'SUBVENCION_GENERAL' | 'SEP' | 'PIE';
  asignacionesHeredadas: Array<{
    asignacionId: string;
    cursoId: string;
    asignatura: string;
    horasPedagogicasAula: number;
  }>;
  funcionesNoLectivasHeredadas: FuncionNoAulaDocente[];
  funcionesIntransferiblesDetectadas?: string[];
  deltaMinutosCadena: number;
}

export type EstadoEscenarioCalce =
  | 'BORRADOR'
  | 'EN_REVISION'
  | 'APROBADO'
  | 'CONSOLIDADO'
  | 'RESOLUCION_EMITIDA'
  | 'DESCARTADO';

export type EstadoResolucionRebote =
  | 'NO_APLICA'
  | 'PENDIENTE'
  | 'CUBIERTA_EN_CADENA'
  | 'DERIVADA_A_CONCURSO_GDP';

export interface EscenarioCalce {
  id: string;
  periodo: number;
  nombre: string;
  descripcion?: string;
  estado: EstadoEscenarioCalce;
  version?: number;
  creadoPor?: string;
  aprobadoPor?: string;
  consolidadoPor?: string;
  fechaConsolidacion?: string;
  numeroResolucion?: string;
  fechaResolucion?: string;
  fechaVigencia?: string;
  resumenMetricas?: {
    totalPropuestas: number;
    propuestasValidas: number;
    propuestasBloqueadas: number;
    vacantesNnCubiertas: number;
    rebotesGenerados: number;
    deltaMinutosTerritorial: number;
    rebotesPendientes?: number;
    rebotesCubiertosCadena?: number;
    rebotesDerivadosConcurso?: number;
  };
  createdAt?: string;
  updatedAt?: string;
}

export interface PropuestaCalce {
  id: string;
  escenarioId: string;
  periodo: number;
  solicitudMovilidadId?: string;
  docenteOrigenId: string;
  runDocente: string;
  nombreDocente: string;
  rbdOrigen: string;
  rbdDestino: string;
  vacanteDestinoId?: string;
  egresoOrigenId?: string;
  tipoCobertura: 'DEFINITIVA' | 'TRANSITORIA_CONDICIONAL';
  horasAsignadas: number;
  minutosAsignados: number;
  horasPedagogicasAula: number;
  fuenteDestino: 'SUBVENCION_GENERAL' | 'SEP' | 'PIE';
  indiceCompatibilidad: number;
  generaRebote: boolean;
  vacanteRebote?: VacanteRebotePlan;
  alertasNormativas: string[];
  bloqueaConsolidacion: boolean;
  motivoBloqueo?: string;
  estado: 'PROPUESTA' | 'VALIDADA' | 'BLOQUEADA' | 'CONSOLIDADA';
  estamentoPersonal?: 'DOCENTE' | 'ASISTENTE';
  estadoResolucionRebote?: EstadoResolucionRebote;
  reboteCubiertoPorPropuestaId?: string;
  minutosTitularesOrigen?: number;
  minutosContrataOrigen?: number;
  alertaMenoscaboEconomicoArt50?: boolean;
  alertaCondicionesDificiles?: boolean;
  alertaHabilitacionSeremiDto352?: boolean;
  alertaItineranciaRural?: boolean;
  numeroResolucion?: string;
  fechaResolucion?: string;
  fechaVigencia?: string;
  createdAt?: string;
  updatedAt?: string;
}


