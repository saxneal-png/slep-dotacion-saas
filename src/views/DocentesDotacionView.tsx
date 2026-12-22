import React, { useState, useMemo, useDeferredValue, useEffect } from 'react';
import { 
  Users, 
  Plus, 
  AlertTriangle, 
  CheckCircle2, 
  Trash2, 
  Edit, 
  Eye, 
  Building2, 
  Coins, 
  Scale, 
  ShieldAlert,
  GraduationCap,
  Layers,
  ChevronDown,
  ChevronUp,
  Save,
  X,
  Clock,
  Search,
  Filter,
  BookOpen,
  ClipboardPaste,
  Download,
  FileSpreadsheet,
  PanelRight,
  Columns2,
  Table2,
  Wand2
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { ModalPegarDesdeExcel } from '../components/ModalPegarDesdeExcel';
import { ModalImportarSige } from '../components/ModalImportarSige';
import { 
  Establecimiento, 
  Docente, 
  AsignacionHoraria, 
  CursoSae,
  CalidadJuridicaDocente, 
  EstamentoDocente,
  DocenteConsolidadoTerritorial,
  FuncionNoAulaDocente,
  TipoFuncionNoAula,
  FuenteFinanciamientoFuncion
} from '../types';
import {
  calcularJornadaMinutos,
  validarSobreasignacionDocente,
  calcularAuditoriaDocenteMultitramo,
  buscarContratoMinimoPorTabla,
  esNivelParvulario,
  determinarRegimenNormativo,
  buscarContratoMinimoParvulariaPorMinutos
} from '@slep/mineduc-engine';
import { obtenerDocentesConsolidadosTerritorio } from '../services/dotacionCalculationService';
import {
  esDocenteEducadoraParvulos,
  esAsignacionTrabajoColaborativo,
  obtenerHorasCronologicasTrabajoColab,
  esExentoImprocedenciaPieEspecial,
  getHorasAulaLectivaAsig,
  esTrabajoNoAulaPie,
  calcularMinutosLectivosEducadoraAsig
} from '../services/auditoriaDocenteService';
import { DocenteFichaDetalleModal } from '../components/DocenteFichaDetalleModal';
import { DocenteFormModal, ESTAMENTOS, TIPOS_FUNCIONES_LABELS } from '../components/DocenteFormModal';
import { DocenteAsignacionPanel } from '../components/DocenteAsignacionPanel';
import { DocenteAsignacionDrawer } from '../components/asignacion/DocenteAsignacionDrawer';
import { SplitViewCuadraturaDocente } from '../components/asignacion/SplitViewCuadraturaDocente';
import { SabanaCurricularView } from '../components/asignacion/SabanaCurricularView';
import { OptimizadorHorasPanel } from '../components/asignacion/OptimizadorHorasPanel';
import {
  obtenerPreferenciaModoAsignacion,
  guardarPreferenciaModoAsignacion,
  obtenerFeatureFlagsMovilidad
} from '../services/configuracionGeneralService';
import { usePermisos } from '../security/PermisosContext';
import { ModoAsignacionDocente } from '../types';
import {
  FILTRO_ESTAMENTO_FUERA_AULA,
  tieneFuncionesFueraDeAulaSinColaborativo
} from '../utils/docenteFiltrosUtils';
import { normalizarRut } from '../utils/rutUtils';

interface DocentesDotacionViewProps {
  colegio: Establecimiento | null;
  docentes: Docente[];
  asignaciones: AsignacionHoraria[];
  onGuardarDocente: (docente: Docente) => void;
  onEliminarDocente: (id: string) => void;
  todosLosColegios?: Establecimiento[];
  todosLosDocentes?: Docente[];
  todasLasAsignaciones?: AsignacionHoraria[];
  todosLosCursos?: CursoSae[];
  cursos?: CursoSae[];
  onGuardarAsignacion?: (asig: AsignacionHoraria) => Promise<void> | void;
  onGuardarAsignacionesBatch?: (asigs: AsignacionHoraria[]) => Promise<void> | void;
  onEliminarAsignacion?: (id: string) => Promise<void> | void;
  onNavegarAPestana?: (pestana: any) => void;
  periodoActivo?: number;
  usuarioActualId?: string;
  initialModoAsignacion?: ModoAsignacionDocente | null;
}

export const DocentesDotacionView: React.FC<DocentesDotacionViewProps> = ({
  colegio,
  docentes,
  asignaciones,
  onGuardarDocente,
  onEliminarDocente,
  todosLosColegios = [],
  todosLosDocentes = [],
  todasLasAsignaciones = [],
  todosLosCursos = [],
  cursos = [],
  onGuardarAsignacion,
  onGuardarAsignacionesBatch,
  onEliminarAsignacion,
  onNavegarAPestana,
  periodoActivo = 2027,
  usuarioActualId,
  initialModoAsignacion = null
}) => {
  const { can } = usePermisos();
  const puedeEditarDocentes = can('docentes.editar');
  const puedeEliminarDocentes = can('docentes.eliminar');
  const puedeEditarNecesidades = can('necesidades_docentes.editar');
  const onGuardarAsignacionEfectiva = puedeEditarDocentes ? onGuardarAsignacion : undefined;
  const onGuardarAsignacionesBatchEfectiva = puedeEditarDocentes ? onGuardarAsignacionesBatch : undefined;
  const onEliminarAsignacionEfectiva = puedeEditarDocentes ? onEliminarAsignacion : undefined;
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<Docente | null>(null);
  const [docenteFicha, setDocenteFicha] = useState<DocenteConsolidadoTerritorial | null>(null);
  const [expandedDocenteId, setExpandedDocenteId] = useState<string | null>(null);
  const [drawerDocenteId, setDrawerDocenteId] = useState<string | null>(null);
  const [modoAsignacion, setModoAsignacion] = useState<ModoAsignacionDocente>(() =>
    initialModoAsignacion || obtenerPreferenciaModoAsignacion(usuarioActualId, colegio?.rbd)
  );
  const [modalPegarAbierto, setModalPegarAbierto] = useState(false);
  const [modalSigeAbierto, setModalSigeAbierto] = useState(false);

  const [flagSaneamientoNnEscuelas, setFlagSaneamientoNnEscuelas] = useState<boolean>(
    () => obtenerFeatureFlagsMovilidad().flag_saneamiento_nn_escuelas
  );

  useEffect(() => {
    const syncFlags = () => {
      setFlagSaneamientoNnEscuelas(obtenerFeatureFlagsMovilidad().flag_saneamiento_nn_escuelas);
    };
    window.addEventListener('slep:config_updated', syncFlags);
    return () => window.removeEventListener('slep:config_updated', syncFlags);
  }, []);

  useEffect(() => {
    if (initialModoAsignacion) {
      setModoAsignacion(initialModoAsignacion);
    } else {
      setModoAsignacion(obtenerPreferenciaModoAsignacion(usuarioActualId, colegio?.rbd));
    }
  }, [usuarioActualId, colegio?.rbd, initialModoAsignacion]);

  const handleCambiarModoAsignacion = (nuevoModo: ModoAsignacionDocente) => {
    setModoAsignacion(nuevoModo);
    if (nuevoModo !== 'optimizador') {
      guardarPreferenciaModoAsignacion(nuevoModo, usuarioActualId, colegio?.rbd);
    }
  };

  const drawerDocente = useMemo(
    () => (drawerDocenteId ? docentes.find(d => d.id === drawerDocenteId) || null : null),
    [drawerDocenteId, docentes]
  );

  // Filtros de búsqueda de docentes
  const [busquedaDocente, setBusquedaDocente] = useState('');
  const deferredBusqueda = useDeferredValue(busquedaDocente);
  const [filtroEstamento, setFiltroEstamento] = useState<string>('TODOS');
  const [filtroEstadoCarga, setFiltroEstadoCarga] = useState<'TODOS' | 'SOBREASIGNADOS' | 'HOLGURA' | 'EXACTO'>('TODOS');
  const [filtroCalidad, setFiltroCalidad] = useState<'TODOS' | CalidadJuridicaDocente>('TODOS');
  const [filtroFinanciamiento, setFiltroFinanciamiento] = useState<'TODOS' | 'SUBV_GRAL' | 'SEP' | 'PIE'>('TODOS');
  const [filtroMultiEscuela, setFiltroMultiEscuela] = useState<boolean>(false);
  const [ordenDocentes, setOrdenDocentes] = useState<'APELLIDOS_ASC' | 'HORAS_DESC' | 'HORAS_ASC' | 'VACANTES_DESC'>('APELLIDOS_ASC');
  const [mostrarDesgloseFinanciero, setMostrarDesgloseFinanciero] = useState<boolean>(false);
  const [mostrarFiltrosAvanzados, setMostrarFiltrosAvanzados] = useState<boolean>(() => {
    if (typeof window !== 'undefined' && window.innerHeight <= 864) return false;
    return true;
  });

  if (!colegio) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-slate-200 text-slate-500">
        Selecciona un establecimiento en la barra superior.
      </div>
    );
  }

  const regimenTabla = colegio.porcentajePrioritarios >= 80 ? '60_40' : '65_35';
  const regimenProporcion = colegio.porcentajePrioritarios >= 80 ? '60/40' : '65/35';

  // Consolidado territorial para detectar multi-escuelas
  const consolidadosTerritoriales = useMemo(() => {
    const cols = todosLosColegios.length ? todosLosColegios : [colegio];
    const docs = todosLosDocentes.length ? todosLosDocentes : docentes;
    const asigs = todasLasAsignaciones.length ? todasLasAsignaciones : asignaciones;
    const curs = todosLosCursos.length ? todosLosCursos : cursos;
    return obtenerDocentesConsolidadosTerritorio(cols, docs, asigs, curs);
  }, [todosLosColegios, todosLosDocentes, todasLasAsignaciones, todosLosCursos, colegio, docentes, asignaciones, cursos]);

  const abrirModalNuevo = () => {
    setEditingDoc(null);
    setModalOpen(true);
  };

  const abrirModalEditar = (d: Docente) => {
    setEditingDoc(d);
    setModalOpen(true);
  };

  const verFichaDocente = (d: Docente) => {
    const runNorm = normalizarRut(d.run);
    const consolidado = consolidadosTerritoriales.find(c => normalizarRut(c.run) === runNorm);
    if (consolidado) {
      setDocenteFicha(consolidado);
    }
  };

  // Resúmenes de sobreasignación considerando horas directivas, inspectoría, UTP, coordinaciones, taller SEP y trabajo colaborativo (Memorizado)
  const docentesAuditados = useMemo(() => {
    // Pre-indexación O(N) para evitar loops anidados O(N²)
    const asigsPorDocente = new Map<string, AsignacionHoraria[]>();
    for (const a of asignaciones) {
      let lista = asigsPorDocente.get(a.docenteId);
      if (!lista) {
        lista = [];
        asigsPorDocente.set(a.docenteId, lista);
      }
      lista.push(a);

      if (a.tieneCoDocente && a.coDocenteId && a.coDocenteId !== a.docenteId) {
        let listaCo = asigsPorDocente.get(a.coDocenteId);
        if (!listaCo) {
          listaCo = [];
          asigsPorDocente.set(a.coDocenteId, listaCo);
        }
        listaCo.push(a);
      }
    }

    const cursosById = new Map<string, CursoSae>();
    for (const c of cursos) {
      cursosById.set(c.id, c);
    }

    const consolidadosByRun = new Map<string, DocenteConsolidadoTerritorial>();
    for (const c of consolidadosTerritoriales) {
      const runNorm = normalizarRut(c.run);
      if (runNorm && !consolidadosByRun.has(runNorm)) {
        consolidadosByRun.set(runNorm, c);
      }
    }

    const cursosParvulariosColegio = cursos.filter(x => esNivelParvulario(x.nivel));
    const regimenParvularioPredominante: '65_35' | '60_40' =
      cursosParvulariosColegio.find(x => x.regimenProporcion)?.regimenProporcion ||
      colegio.regimenProporcion ||
      '65_35';

    return docentes.map(d => {
      const asigs = asigsPorDocente.get(d.id) || [];
      const asigsTrabajoColab = asigs.filter(a => a.docenteId === d.id && esAsignacionTrabajoColaborativo(a));
      const trabajoColabIds = new Set(asigsTrabajoColab.map(a => a.id));

      const asigsCoDocencia = asigs.filter(
        a =>
          !trabajoColabIds.has(a.id) &&
          ((a.coDocenteId === d.id && a.tieneCoDocente) ||
            a.esCoDocencia ||
            a.esAgrupacionFlexible ||
            a.tipoApoyo === 'CO_DOCENCIA' ||
            a.tipoApoyo === 'AGRUPACION_FLEXIBLE' ||
            a.tipoApoyo === 'REFUERZO_AULA' ||
            a.tipoApoyo === 'APOYO_DOCENTE')
      );
      const coDocenciaIds = new Set(asigsCoDocencia.map(a => a.id));

      const asigsTallerSep = asigs.filter(
        a => a.docenteId === d.id && (a.esTallerSep || a.tipoApoyo === 'TALLER_SEP') && !coDocenciaIds.has(a.id)
      );
      const tallerSepIds = new Set(asigsTallerSep.map(a => a.id));

      const subTotalDoc = Number(d.horasSubvencionGeneralTitular || 0) + Number(d.horasSubvencionGeneralContrata || 0);
      const contratoSepDoc = Number(d.horasSepTitular || 0) + Number(d.horasSepContrata || 0);
      const contratoPieDoc = Number(d.horasPieTitular || 0) + Number(d.horasPieContrata || 0);

      const isPieDoc = d.estamento === 'DOCENTE_DIFERENCIAL' || (contratoPieDoc > 0 && subTotalDoc === 0 && contratoSepDoc === 0);
      const isSepDoc = contratoSepDoc > 0 && contratoPieDoc === 0 && subTotalDoc === 0;

      const isSepFin = (f: any) => {
        if (f.financiamiento && /sep/i.test(f.financiamiento)) return true;
        if (f.tipo === 'COORDINACION_SEP') return true;
        return false;
      };

      const isPieFin = (f: any) => {
        if (f.financiamiento && /pie/i.test(f.financiamiento)) return true;
        if (f.tipo === 'COORDINACION_PIE') return true;
        if (f.nombre && /\bpie\b/i.test(f.nombre)) return true;
        if (isPieDoc && (!f.financiamiento || f.financiamiento === 'PIE')) return true;
        return false;
      };

      // Clasificación rigurosa de financiamiento de asignaciones:
      // Si la asignación está explícitamente marcada como SEP o el docente es 100% SEP, se clasifica como SEP (nunca como PIE)
      const esSepAsig = (a: any) => Boolean(
        a.esTallerSep || 
        a.tipoApoyo === 'TALLER_SEP' || 
        (a.tipoApoyo && /sep/i.test(a.tipoApoyo)) || 
        (a.asignatura && /sep/i.test(a.asignatura)) ||
        (isSepDoc && !/pie|decreto 170|recurso|cl[ií]nico/i.test(a.asignatura || '') && !/pie|decreto 170|recurso|cl[ií]nico/i.test(a.tipoApoyo || ''))
      );

      const esPieAsig = (a: any) => !esSepAsig(a) && Boolean(
        (a.tipoApoyo && /pie|decreto 170|aula de recurso|apoyo especializado|cl[ií]nico/i.test(a.tipoApoyo)) || 
        (a.asignatura && /pie|decreto 170|aula de recurso/i.test(a.asignatura)) ||
        d.estamento === 'DOCENTE_DIFERENCIAL' || 
        (contratoPieDoc > 0 && subTotalDoc === 0 && contratoSepDoc === 0)
      );

      const asigsCoDocenciaPie = asigsCoDocencia.filter(a => esPieAsig(a));
      const coDocenciaPieIds = new Set(asigsCoDocenciaPie.map(a => a.id));
      const asigsCoDocenciaSep = asigsCoDocencia.filter(a => !coDocenciaPieIds.has(a.id) && (esSepAsig(a) || isSepDoc));
      const coDocenciaSepIds = new Set(asigsCoDocenciaSep.map(a => a.id));
      const asigsCoDocenciaSubvGen = asigsCoDocencia.filter(a => 
        !coDocenciaPieIds.has(a.id) && 
        !coDocenciaSepIds.has(a.id)
      );

      const asigsAulaRegular = [
        ...asigs.filter(a => a.docenteId === d.id && !coDocenciaIds.has(a.id) && !tallerSepIds.has(a.id) && !trabajoColabIds.has(a.id)),
        ...asigsCoDocenciaSubvGen
      ];

      const pedAulaRegular = asigsAulaRegular.reduce((s, a) => s + a.horasPedagogicasAula, 0);
      const pedCoDocencia = asigsCoDocencia.reduce((s, a) => s + a.horasPedagogicasAula, 0);
      const pedTallerSep = asigsTallerSep.reduce((s, a) => s + a.horasPedagogicasAula, 0);
      const pedTrabajoColab = asigsTrabajoColab.reduce((s, a) => s + a.horasPedagogicasAula, 0);
      const pedTotalAsignadas = asigs.reduce((s, a) => s + a.horasPedagogicasAula, 0);

      const hDir = d.horasDirectivas || 0;
      const hInsp = d.horasInspectorGeneral || 0;
      const hTec = d.horasTecnicoPedagogicas || 0;
      const hCoord = d.horasCoordinacion || 0;
      const hCoordPie = d.horasCoordinacionPie || 0;
      const hConv = d.horasConvivenciaEscolar || 0;
      const hExtra = d.horasExtraescolar || 0;
      const hTallerSepDoc = d.horasTallerSep || 0;
      const hColabDoc = d.horasTrabajoColaborativo || 0;

      const sumFuncionesNoAula = (d.funcionesNoAula && d.funcionesNoAula.length > 0)
        ? d.funcionesNoAula.reduce((s, f) => s + (Number(f.horas) || 0), 0)
        : 0;
      const sumFuncionesNoAulaSep = (d.funcionesNoAula && d.funcionesNoAula.length > 0)
        ? d.funcionesNoAula.filter(f => isSepFin(f)).reduce((s, f) => s + (Number(f.horas) || 0), 0)
        : 0;
      const sumFuncionesNoAulaPie = (d.funcionesNoAula && d.funcionesNoAula.length > 0)
        ? d.funcionesNoAula.filter(f => isPieFin(f)).reduce((s, f) => s + (Number(f.horas) || 0), 0)
        : 0;
      const sumFuncionesNoAulaSubvGen = (d.funcionesNoAula && d.funcionesNoAula.length > 0)
        ? d.funcionesNoAula.filter(f => !isSepFin(f) && !isPieFin(f)).reduce((s, f) => s + (Number(f.horas) || 0), 0)
        : (hDir + hInsp + hTec + hCoord + hConv + hExtra);

      // Asignaciones de co-docencia PIE / Aula de Recursos: se calculan como horas de aula lectiva (45 minutos) con proporción Ley 20.903
      const asigsCoDocenciaPieProporcional = asigsCoDocenciaPie.filter(a => {
        if (esTrabajoNoAulaPie(a) || getHorasAulaLectivaAsig(a) <= 0) return false;
        // Para docente diferencial frente a estudiantes (curso o Aula de Recursos), es SIEMPRE aula lectiva proporcional Ley 20.903
        if (isPieDoc) return true;
        const tieneCurso = Boolean(a.cursoId && a.cursoId !== 'TRANSVERSAL' && a.cursoId !== 'SIN_CURSO');
        return tieneCurso && a.esProporcionDocente === true;
      });
      const coDocenciaPieProporcionalIds = new Set(asigsCoDocenciaPieProporcional.map(a => a.id));
      const asigsCoDocenciaPieCronologicas = asigsCoDocenciaPie.filter(a => 
        !coDocenciaPieProporcionalIds.has(a.id)
      );

      // Conversión rigurosa de horas cronológicas: para Docente de Aula (!isPieDoc), Trabajo Colaborativo Art. 86 es 1:1 cronológico
      const cronTrabajoColab = asigsTrabajoColab.reduce((s, a) => s + obtenerHorasCronologicasTrabajoColab(a, isPieDoc), 0);
      const cronCoDocenciaPie = asigsCoDocenciaPieCronologicas.reduce((s, a) => s + (a.horasCronologicasPie ?? Math.round(a.horasPedagogicasAula * 0.75 * 10) / 10), 0);
      const cronCoDocenciaSep = asigsCoDocenciaSep.reduce((s, a) => s + (a.horasCronologicasPie ?? Math.round(a.horasPedagogicasAula * 0.75 * 10) / 10), 0);
      const cronTallerSep = asigsTallerSep.reduce((s, a) => s + (a.horasCronologicasPie ?? Math.round(a.horasPedagogicasAula * 0.75 * 10) / 10), 0);
      const cronApoyoPie = Math.round((cronTrabajoColab + cronCoDocenciaPie) * 10) / 10;
      const cronSepTotal = Math.round((cronCoDocenciaSep + cronTallerSep) * 10) / 10;

      // Docencia efectiva de aula lectiva que requiere proporción Ley 20.903 (HNL + recreos):
      // Para docentes con contrato SEP estándar de aula (como Laura de la Hoz y Valentina Alarcón), las horas de aula (co-docencia y talleres) forman parte de su carga lectiva regulada
      const asigsTallerSepLectivos = (hTallerSepDoc > 0) ? [] : asigsTallerSep;
      const asigsCandidatasAula = [...asigsAulaRegular, ...asigsCoDocenciaSep, ...asigsTallerSepLectivos, ...asigsCoDocenciaPieProporcional];
      const pedCandidatas = asigsCandidatasAula.reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);
      const esSepProporcional = isSepDoc && (d.horasContrato > 0 && buscarContratoMinimoPorTabla(pedCandidatas, regimenTabla) <= d.horasContrato);

      const asigsDocenciaAulaEfectiva = isPieDoc
        ? [...asigsAulaRegular, ...asigsCoDocenciaPieProporcional]
        : ((isSepDoc && !esSepProporcional) ? asigsAulaRegular : asigsCandidatasAula);

      const sepExentas = (isPieDoc || (isSepDoc && !esSepProporcional))
        ? (cronSepTotal > 0 || hTallerSepDoc > 0 || sumFuncionesNoAulaSep > 0
            ? Math.max(contratoSepDoc, hTallerSepDoc, cronSepTotal + sumFuncionesNoAulaSep)
            : 0)
        : (hTallerSepDoc + sumFuncionesNoAulaSep);

      const colabPieEfectivo = Math.max(cronTrabajoColab, hColabDoc);
      const hNoAulaPieEfectivas = Math.max(colabPieEfectivo + hCoordPie, sumFuncionesNoAulaPie);
      const pieCronologicas = isPieDoc
        ? (asigsCoDocenciaPieProporcional.length > 0
            ? (cronCoDocenciaPie + hNoAulaPieEfectivas)
            : (cronApoyoPie > 0
                ? Math.max(cronCoDocenciaPie + hNoAulaPieEfectivas, Math.min(contratoPieDoc, buscarContratoMinimoPorTabla(pedCoDocencia + pedTrabajoColab, regimenTabla) + hNoAulaPieEfectivas))
                : hNoAulaPieEfectivas))
        : Math.max(cronCoDocenciaPie + colabPieEfectivo + sumFuncionesNoAulaPie, colabPieEfectivo + hCoordPie);

      const hInstNoAula = sumFuncionesNoAulaSubvGen;
      const hExentas = hInstNoAula + sepExentas + pieCronologicas;
      const horasParaDocencia = Math.max(0, d.horasContrato - hExentas);
      const esExento = horasParaDocencia === 0;

      // La proporción Ley 20.903 solo aplica sobre horas de aula regular
      const calculo = !esExento
        ? calcularJornadaMinutos(horasParaDocencia, pedAulaRegular, regimenTabla, Boolean(d.aplicaArticulo69))
        : {
            horasContrato: 0,
            minutosContratoTotales: 0,
            horasPedagogicasDisponiblesMax: 0,
            minutosLectivosDisponiblesMax: 0,
            horasPedagogicasAsignadas: pedAulaRegular,
            minutosLectivosAsignados: pedAulaRegular * 45,
            horasPedagogicasVacantes: 0,
            minutosLectivosVacantes: 0,
            minutosRecreoAsignados: 0,
            minutosNoLectivosCalculados: 0,
            minutosUsadosTotales: 0,
            esSobreasignado: pedAulaRegular > 0,
            minutosSobreasignados: pedAulaRegular * 45,
            cumple65_35: pedAulaRegular === 0,
            aplicaArticulo69: Boolean(d.aplicaArticulo69),
            minutosReduccionArticulo69: 0,
            horasReduccionArticulo69: 0
          };

      const isEducadoraParvuloDoc = esDocenteEducadoraParvulos(d);

      const esCurso60ParvORegular = (c: CursoSae | undefined): boolean => {
        const esParv = Boolean(c && esNivelParvulario(c.nivel));
        if (c?.regimenProporcion) return c.regimenProporcion === '60_40';
        if (isEducadoraParvuloDoc && (esParv || !c)) {
          return regimenParvularioPredominante === '60_40';
        }
        if (colegio.regimenProporcion) return colegio.regimenProporcion === '60_40';
        if (c) {
          if (esParv && !isEducadoraParvuloDoc) {
            return colegio.porcentajePrioritarios >= 80;
          }
          return determinarRegimenNormativo(colegio.porcentajePrioritarios, c.nivel) === '60_40';
        }
        return colegio.porcentajePrioritarios >= 80;
      };

      const ped65 = asigsDocenciaAulaEfectiva
        .filter(a => {
          const c = a.cursoId ? cursosById.get(a.cursoId) : undefined;
          return !esCurso60ParvORegular(c);
        })
        .reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);

      const ped60 = asigsDocenciaAulaEfectiva
        .filter(a => {
          const c = a.cursoId ? cursosById.get(a.cursoId) : undefined;
          return esCurso60ParvORegular(c);
        })
        .reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);

      // Si es Educadora de Párvulos: cursos parvularios en 60 min (DTO 306) y otros cursos en 45 min (HA)
      let auditMulti = calcularAuditoriaDocenteMultitramo({
        horasAula65_35: ped65,
        horasAula60_40: ped60,
        horasPieCronologicas: pieCronologicas,
        horasTallerSepExento: sepExentas,
        horasPieSepCronologicas: pieCronologicas,
        horasNoAulaInstitucionales: hInstNoAula,
        horasContratoReal: d.horasContrato,
        aplicaArticulo69: Boolean(d.aplicaArticulo69)
      });

      if (isEducadoraParvuloDoc && (ped65 > 0 || ped60 > 0)) {
        const minsEduc65 = asigsDocenciaAulaEfectiva
          .filter(a => !esCurso60ParvORegular(a.cursoId ? cursosById.get(a.cursoId) : undefined))
          .reduce((s, a) => s + calcularMinutosLectivosEducadoraAsig(a, a.cursoId ? cursosById.get(a.cursoId) : undefined, getHorasAulaLectivaAsig(a)), 0);
        const minsEduc60 = asigsDocenciaAulaEfectiva
          .filter(a => esCurso60ParvORegular(a.cursoId ? cursosById.get(a.cursoId) : undefined))
          .reduce((s, a) => s + calcularMinutosLectivosEducadoraAsig(a, a.cursoId ? cursosById.get(a.cursoId) : undefined, getHorasAulaLectivaAsig(a)), 0);

        const match65 = buscarContratoMinimoParvulariaPorMinutos(minsEduc65, '65_35');
        const match60 = buscarContratoMinimoParvulariaPorMinutos(minsEduc60, '60_40');
        const reqAulaParv = match65.horasContrato + match60.horasContrato;
        const contratoCalcParv = reqAulaParv + pieCronologicas + sepExentas + hInstNoAula;
        const saldoParv = Math.round((d.horasContrato - contratoCalcParv) * 10) / 10;
        const minHnlParv = match65.minutosHnl + match60.minutosHnl;
        const minRecParv = match65.minutosRecreo + match60.minutosRecreo;
        const minAulaTablaParv = match65.minutosAula + match60.minutosAula;
        const totalMinsAulaParv = minsEduc65 + minsEduc60;
        const pctRealParv = horasParaDocencia > 0
          ? Math.round((totalMinsAulaParv / (horasParaDocencia * 60)) * 1000) / 10
          : 0;
        const pctLimiteParv = minsEduc60 > minsEduc65 ? 60 : 65;

        auditMulti = {
          ...auditMulti,
          req65_35: match65.horasContrato,
          req60_40: match60.horasContrato,
          contratoPonderado65_35: match65.horasContrato,
          contratoPonderado60_40: match60.horasContrato,
          contratoCalculadoTotal: contratoCalcParv,
          saldoHoras: saldoParv,
          esInfractorExcesoLectivo: saldoParv < 0 || Boolean(d.aplicaArticulo69 && totalMinsAulaParv > 24 * 60 + 3),
          porcentajeLectivoReal: pctRealParv,
          porcentajeLimitePonderado: pctLimiteParv,
          minutosLectivosTablaTotal: minAulaTablaParv,
          minutosLimitePermitido: minAulaTablaParv,
          minutosHnlTotal: minHnlParv,
          minutosRecreoTotal: minRecParv,
          minutosHnlPlanificacion40: Math.round(minHnlParv * 0.40)
        };
      }

      const valSobre = isEducadoraParvuloDoc
        ? {
            estaSobreasignado: auditMulti.esInfractorExcesoLectivo,
            horasAsignadas: Math.round((asigsDocenciaAulaEfectiva.reduce((s, a) => s + calcularMinutosLectivosEducadoraAsig(a, a.cursoId ? cursosById.get(a.cursoId) : undefined, getHorasAulaLectivaAsig(a)), 0) / 60) * 100) / 100,
            horasMaxLectivasPermitidas: Math.round(horasParaDocencia * (auditMulti.porcentajeLimitePonderado / 100) * 100) / 100,
            excesoHoras: Math.max(0, -auditMulti.saldoHoras),
            mensaje: auditMulti.esInfractorExcesoLectivo
              ? `Sobreasignada en ${Math.abs(auditMulti.saldoHoras)} hrs de contrato.`
              : 'Dentro del límite normativo DTO 306.'
          }
        : (!esExento
          ? validarSobreasignacionDocente(horasParaDocencia, pedAulaRegular, regimenProporcion)
          : {
              estaSobreasignado: pedAulaRegular > 0,
              horasAsignadas: pedAulaRegular,
              horasMaxLectivasPermitidas: 0,
              excesoHoras: pedAulaRegular,
              mensaje: pedAulaRegular > 0 ? `Funcionario No Aula con ${pedAulaRegular} HA asignadas.` : 'Exento (Gestión Institucional / No Aula).'
            });

      const runNorm = normalizarRut(d.run);
      const docTerritorial = runNorm ? consolidadosByRun.get(runNorm) : undefined;

      const sepPieTotalDoc = contratoSepDoc + contratoPieDoc;
      // Las horas de co-docencia de docentes de aula regular pueden ser financiadas con cualquier subvención (Subv. General, SEP o PIE).
      const asigsCurricularesTitulares = asigs.filter(
        a =>
          a.docenteId === d.id &&
          !coDocenciaIds.has(a.id) &&
          !tallerSepIds.has(a.id) &&
          !trabajoColabIds.has(a.id) &&
          !esExentoImprocedenciaPieEspecial(d, a.cursoId ? cursosById.get(a.cursoId) : undefined)
      );
      const pedCurricular65 = asigsCurricularesTitulares
        .filter(a => {
          const c = a.cursoId ? cursosById.get(a.cursoId) : undefined;
          return !esCurso60ParvORegular(c);
        })
        .reduce((s, a) => s + a.horasPedagogicasAula, 0);

      const pedCurricular60 = asigsCurricularesTitulares
        .filter(a => {
          const c = a.cursoId ? cursosById.get(a.cursoId) : undefined;
          return esCurso60ParvORegular(c);
        })
        .reduce((s, a) => s + a.horasPedagogicasAula, 0);

      const pedTitularTotal = pedCurricular65 + pedCurricular60;
      const minsCurricularEduc65 = isEducadoraParvuloDoc
        ? asigsCurricularesTitulares
            .filter(a => !esCurso60ParvORegular(a.cursoId ? cursosById.get(a.cursoId) : undefined))
            .reduce((s, a) => s + calcularMinutosLectivosEducadoraAsig(a, a.cursoId ? cursosById.get(a.cursoId) : undefined, a.horasPedagogicasAula), 0)
        : 0;
      const minsCurricularEduc60 = isEducadoraParvuloDoc
        ? asigsCurricularesTitulares
            .filter(a => esCurso60ParvORegular(a.cursoId ? cursosById.get(a.cursoId) : undefined))
            .reduce((s, a) => s + calcularMinutosLectivosEducadoraAsig(a, a.cursoId ? cursosById.get(a.cursoId) : undefined, a.horasPedagogicasAula), 0)
        : 0;
      const reqSubvDoc = (pedTitularTotal > 0 ? (isEducadoraParvuloDoc ? (buscarContratoMinimoParvulariaPorMinutos(minsCurricularEduc65, '65_35').horasContrato + buscarContratoMinimoParvulariaPorMinutos(minsCurricularEduc60, '60_40').horasContrato) : (buscarContratoMinimoPorTabla(pedCurricular65, '65_35') + buscarContratoMinimoPorTabla(pedCurricular60, '60_40'))) : 0) + sumFuncionesNoAulaSubvGen;
      const esImprocedenteFinanciamiento = reqSubvDoc > subTotalDoc && sepPieTotalDoc > 0 && pedTitularTotal > 0;
      const deficitFinanciamiento = esImprocedenteFinanciamiento ? (reqSubvDoc - subTotalDoc) : 0;

      return {
        docente: d,
        pedAsignadas: pedTotalAsignadas,
        pedAulaRegular,
        pedCoDocencia,
        pedTallerSep,
        pedTrabajoColab,
        ped65,
        ped60,
        pieCronologicas,
        sepExentas,
        hInstNoAula,
        horasParaDocencia,
        calculo,
        valSobre,
        auditMulti,
        esExento,
        hDir,
        hInsp,
        hTec,
        hCoord,
        hTallerSepDoc,
        hColabDoc,
        docTerritorial,
        esImprocedenteFinanciamiento,
        deficitFinanciamiento,
        reqSubvDoc,
        subTotalDoc,
        isEducadoraParvuloDoc,
        contratoSepDoc,
        contratoPieDoc
      };
    });
  }, [docentes, asignaciones, colegio, cursos, consolidadosTerritoriales, regimenTabla, regimenProporcion]);

  const excesoTerritorialCount = docentesAuditados.filter(
    item => Boolean(item.docTerritorial?.excedeLimiteSlep)
  ).length;

  const sobreasignadosCount = docentesAuditados.filter(
    item =>
      item.auditMulti.esInfractorExcesoLectivo ||
      item.valSobre.estaSobreasignado ||
      item.auditMulti.estadoSaldo === 'DEFICIT' ||
      item.esImprocedenteFinanciamiento ||
      Boolean(item.docTerritorial?.excedeLimiteSlep)
  ).length;

  const cantidadFuncionesFueraAula = useMemo(() => {
    return docentes.filter(tieneFuncionesFueraDeAulaSinColaborativo).length;
  }, [docentes]);

  const hayFiltrosDocenteActivos = busquedaDocente !== '' || filtroEstamento !== 'TODOS' || filtroEstadoCarga !== 'TODOS' || filtroCalidad !== 'TODOS' || filtroFinanciamiento !== 'TODOS' || filtroMultiEscuela;

  const limpiarFiltrosDocentes = () => {
    setBusquedaDocente('');
    setFiltroEstamento('TODOS');
    setFiltroEstadoCarga('TODOS');
    setFiltroCalidad('TODOS');
    setFiltroFinanciamiento('TODOS');
    setFiltroMultiEscuela(false);
    setOrdenDocentes('APELLIDOS_ASC');
  };

  // Filtrado de docentes para búsqueda rápida
  const docentesFiltrados = useMemo(() => {
    return docentesAuditados.filter(({ docente: d, auditMulti, valSobre, esImprocedenteFinanciamiento, docTerritorial }) => {
      const q = deferredBusqueda.toLowerCase().trim();
      const matchTexto = q === '' ||
        `${d.nombres} ${d.apellidos}`.toLowerCase().includes(q) ||
        d.run.toLowerCase().includes(q) ||
        (d.asignaturaPrincipal || '').toLowerCase().includes(q) ||
        (d.titulo || '').toLowerCase().includes(q);

      const matchEstamento =
        filtroEstamento === 'TODOS' ||
        (filtroEstamento === FILTRO_ESTAMENTO_FUERA_AULA
          ? tieneFuncionesFueraDeAulaSinColaborativo(d)
          : d.estamento === filtroEstamento);
      const matchCalidad = filtroCalidad === 'TODOS' || d.calidadJuridica === filtroCalidad;

      let matchFinanciamiento = true;
      if (filtroFinanciamiento === 'SUBV_GRAL') {
        matchFinanciamiento = (d.horasSubvencionGeneralTitular || 0) + (d.horasSubvencionGeneralContrata || 0) > 0;
      } else if (filtroFinanciamiento === 'SEP') {
        matchFinanciamiento = (d.horasSepTitular || 0) + (d.horasSepContrata || 0) + (d.horasTallerSep || 0) > 0;
      } else if (filtroFinanciamiento === 'PIE') {
        matchFinanciamiento = (d.horasPieTitular || 0) + (d.horasPieContrata || 0) + (d.horasCoordinacionPie || 0) > 0;
      }

      const matchMulti = !filtroMultiEscuela || (docTerritorial && docTerritorial.contratos.length > 1);

      let matchEstado = true;
      if (filtroEstadoCarga === 'SOBREASIGNADOS') {
        matchEstado =
          auditMulti.esInfractorExcesoLectivo ||
          valSobre.estaSobreasignado ||
          auditMulti.estadoSaldo === 'DEFICIT' ||
          esImprocedenteFinanciamiento ||
          Boolean(docTerritorial?.excedeLimiteSlep);
      } else if (filtroEstadoCarga === 'HOLGURA') {
        matchEstado = auditMulti.estadoSaldo === 'HOLGURA' && !docTerritorial?.excedeLimiteSlep;
      } else if (filtroEstadoCarga === 'EXACTO') {
        matchEstado = auditMulti.estadoSaldo === 'EXACTO';
      }

      return matchTexto && matchEstamento && matchCalidad && matchFinanciamiento && matchMulti && matchEstado;
    }).sort((a, b) => {
      if (ordenDocentes === 'APELLIDOS_ASC') {
        const apeA = `${a.docente.apellidos} ${a.docente.nombres}`.toLowerCase();
        const apeB = `${b.docente.apellidos} ${b.docente.nombres}`.toLowerCase();
        return apeA.localeCompare(apeB);
      }
      if (ordenDocentes === 'HORAS_DESC') return b.docente.horasContrato - a.docente.horasContrato;
      if (ordenDocentes === 'HORAS_ASC') return a.docente.horasContrato - b.docente.horasContrato;
      if (ordenDocentes === 'VACANTES_DESC') return (b.calculo?.horasPedagogicasVacantes || 0) - (a.calculo?.horasPedagogicasVacantes || 0);
      return 0;
    });
  }, [docentesAuditados, deferredBusqueda, filtroEstamento, filtroEstadoCarga, filtroCalidad, filtroFinanciamiento, filtroMultiEscuela, ordenDocentes]);

  const totalContratoReal = docentes.reduce((s, d) => s + d.horasContrato, 0);
  const totalContratoRequerido = docentesAuditados.reduce((s, item) => s + item.auditMulti.contratoCalculadoTotal, 0);
  const totalSubvGral = docentes.reduce((s, d) => s + (d.horasSubvencionGeneralTitular || 0) + (d.horasSubvencionGeneralContrata || 0), 0);
  const totalSep = docentes.reduce((s, d) => s + (d.horasSepTitular || 0) + (d.horasSepContrata || 0), 0);
  const totalPie = docentes.reduce((s, d) => s + (d.horasPieTitular || 0) + (d.horasPieContrata || 0), 0);
  const totalHolgura = docentesAuditados.reduce((s, item) => s + (item.auditMulti.saldoHoras > 0 ? item.auditMulti.saldoHoras : 0), 0);
  const totalDeficit = docentesAuditados.reduce((s, item) => s + (item.auditMulti.saldoHoras < 0 ? Math.abs(item.auditMulti.saldoHoras) : 0), 0);

  return (
    <div className="space-y-3.5">
      {/* Cabecera Ejecutiva Compacta + Resumen Financiero Colapsable */}
      <div className="card-elevated p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h2 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
              <Users className="w-4 h-4 text-orange-600" />
              <span>Nómina Docente ({docentes.length})</span>
            </h2>
            <span className={`px-2 py-0.5 rounded-lg text-[11px] font-bold ${
              colegio.porcentajePrioritarios >= 80 ? 'bg-purple-100 text-purple-800' : 'bg-blue-100 text-blue-800'
            }`}>
              Ley 20.903 ({regimenProporcion})
            </span>

            {/* Píldoras de Resumen Ejecutivo en 1 sola línea */}
            <div className="hidden xl:flex items-center gap-1.5 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white font-bold">
                Planta: {totalContratoReal}h
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 font-bold">
                Requerido: {totalContratoRequerido}h
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold">
                Subv.Gral: {totalSubvGral}h
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-purple-50 text-purple-800 border border-purple-200 font-bold">
                SEP: {totalSep}h
              </span>
              <span className="px-2 py-0.5 rounded-lg bg-blue-50 text-blue-800 border border-blue-200 font-bold">
                PIE: {totalPie}h
              </span>
              {totalHolgura > 0 && (
                <span className="px-2 py-0.5 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                  Holgura: +{totalHolgura}h
                </span>
              )}
              {totalDeficit > 0 && (
                <span className="px-2 py-0.5 rounded-lg bg-rose-100 text-rose-900 font-bold">
                  Déficit: -{totalDeficit}h
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap shrink-0">
            <button
              type="button"
              onClick={() => setMostrarDesgloseFinanciero(!mostrarDesgloseFinanciero)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                mostrarDesgloseFinanciero
                  ? 'bg-amber-50 border-amber-300 text-amber-800'
                  : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
              }`}
              title="Mostrar u ocultar las 12 tarjetas de desglose financiero y multitramo"
            >
              <Coins className="w-3.5 h-3.5 text-orange-600" />
              <span>{mostrarDesgloseFinanciero ? 'Ocultar Finanzas' : 'Finanzas'}</span>
              {mostrarDesgloseFinanciero ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>

            {onNavegarAPestana && (
              <button
                type="button"
                onClick={() => onNavegarAPestana('planes_estudio')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors border border-slate-300"
                title="Ver, editar, duplicar o crear planes de estudio curriculares"
              >
                <BookOpen className="w-3.5 h-3.5 text-orange-600" />
                <span className="hidden sm:inline">Planes</span>
              </button>
            )}

            {puedeEditarDocentes && (
              <>
                <button
                  type="button"
                  onClick={() => setModalSigeAbierto(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all"
                  title="Importar nómina docente oficial descargada desde SIGE (.csv o .xlsx)"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-200" />
                  <span>Importar SIGE</span>
                </button>

                <button
                  type="button"
                  onClick={() => setModalPegarAbierto(true)}
                  className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-lg text-xs font-bold transition-colors"
                  title="Copiar y pegar múltiples docentes desde una planilla Excel"
                >
                  <ClipboardPaste className="w-3.5 h-3.5 text-indigo-600" />
                  <span className="hidden md:inline">Pegar Excel</span>
                </button>
              </>
            )}

            {flagSaneamientoNnEscuelas && puedeEditarNecesidades && can('necesidades_docentes.ver') && (
              <button
                type="button"
                onClick={() => onNavegarAPestana?.('necesidades')}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-300 rounded-lg text-xs font-bold shadow-xs transition-colors"
                title="Ir a Necesidades Docentes para declarar y revisar vacantes (Horas Aula, Cargos o Asistentes)"
              >
                <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                <span>Declarar Necesidad de Vacante</span>
              </button>
            )}

            {puedeEditarDocentes && (
              <button
                onClick={abrirModalNuevo}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nuevo Docente</span>
              </button>
            )}
          </div>
        </div>

        {/* Panel Desplegable: 7 Métricas de Financiamiento + 5 Indicadores Multitramo */}
        {mostrarDesgloseFinanciero && (
          <div className="pt-3 border-t border-slate-100 space-y-3 animate-fade-in">
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              <div className="card-elevated p-2.5 rounded-xl border-slate-300 dark:border-slate-700">
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold block uppercase">1. Total Contrato</span>
                <span className="text-lg font-black font-mono">{totalContratoReal} <span className="text-xs font-normal text-slate-400">hrs</span></span>
              </div>
              <div className="bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl">
                <span className="text-[10px] text-emerald-800 font-semibold block uppercase">2. Subv. Gen. Titular</span>
                <span className="text-lg font-black text-emerald-900 font-mono">{docentes.reduce((s, d) => s + (d.horasSubvencionGeneralTitular || 0), 0)} <span className="text-xs font-normal text-emerald-700">hrs</span></span>
              </div>
              <div className="bg-emerald-50/50 border border-emerald-200 p-2.5 rounded-xl">
                <span className="text-[10px] text-emerald-800 font-semibold block uppercase">3. Subv. Gen. Contrata</span>
                <span className="text-lg font-black text-emerald-800 font-mono">{docentes.reduce((s, d) => s + (d.horasSubvencionGeneralContrata || 0), 0)} <span className="text-xs font-normal text-emerald-600">hrs</span></span>
              </div>
              <div className="bg-purple-50 border border-purple-200 p-2.5 rounded-xl">
                <span className="text-[10px] text-purple-800 font-semibold block uppercase">4. SEP Titular</span>
                <span className="text-lg font-black text-purple-900 font-mono">{docentes.reduce((s, d) => s + (d.horasSepTitular || 0), 0)} <span className="text-xs font-normal text-purple-700">hrs</span></span>
              </div>
              <div className="bg-purple-50/50 border border-purple-200 p-2.5 rounded-xl">
                <span className="text-[10px] text-purple-800 font-semibold block uppercase">5. SEP Contrata</span>
                <span className="text-lg font-black text-purple-800 font-mono">{docentes.reduce((s, d) => s + (d.horasSepContrata || 0), 0)} <span className="text-xs font-normal text-purple-600">hrs</span></span>
              </div>
              <div className="bg-blue-50 border border-blue-200 p-2.5 rounded-xl">
                <span className="text-[10px] text-blue-800 font-semibold block uppercase">6. PIE Titular</span>
                <span className="text-lg font-black text-blue-900 font-mono">{docentes.reduce((s, d) => s + (d.horasPieTitular || 0), 0)} <span className="text-xs font-normal text-blue-700">hrs</span></span>
              </div>
              <div className="bg-blue-50/50 border border-blue-200 p-2.5 rounded-xl">
                <span className="text-[10px] text-blue-800 font-semibold block uppercase">7. PIE Contrata</span>
                <span className="text-lg font-black text-blue-800 font-mono">{docentes.reduce((s, d) => s + (d.horasPieContrata || 0), 0)} <span className="text-xs font-normal text-blue-600">hrs</span></span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Contratos Requeridos (Lookup)</span>
                <span className="text-lg font-extrabold text-indigo-600 font-mono">{totalContratoRequerido} hrs</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Contratos Reales (Planta)</span>
                <span className="text-lg font-extrabold text-slate-800 font-mono">{totalContratoReal} hrs</span>
              </div>
              <div className="bg-blue-50/60 p-2.5 rounded-xl border border-blue-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-800 block">Total Horas PIE</span>
                <span className="text-lg font-extrabold text-blue-700 font-mono">{docentesAuditados.reduce((s, item) => s + item.pieCronologicas, 0)} hrs</span>
              </div>
              <div className="bg-purple-50/60 p-2.5 rounded-xl border border-purple-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-800 block">Total Horas SEP</span>
                <span className="text-lg font-extrabold text-purple-700 font-mono">{docentesAuditados.reduce((s, item) => s + item.sepExentas, 0)} hrs</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Sobrante Total (Holgura)</span>
                <span className="text-lg font-extrabold text-emerald-600 font-mono">+{totalHolgura} hrs</span>
              </div>
              <div className="bg-slate-50 p-2.5 rounded-xl border border-slate-200 col-span-2 sm:col-span-1">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">Déficit (Faltan Contratar)</span>
                <span className="text-lg font-extrabold text-rose-600 font-mono">-{totalDeficit} hrs</span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Alerta de Sobreasignación Local */}
      {sobreasignadosCount > 0 && (
        <div className="bg-red-50 border border-red-200 text-red-800 px-3.5 py-2.5 rounded-xl text-xs flex items-center justify-between">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              <strong>Alerta Normativa Ley 20.903 / Estatuto Docente:</strong> <strong>{sobreasignadosCount} docente(s)</strong> con sobreasignación horaria
              {excesoTerritorialCount > 0 && (
                <> (incluye <strong>{excesoTerritorialCount}</strong> que superan el tope legal de 44 hrs entre colegios del SLEP)</>
              )}.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setFiltroEstadoCarga(filtroEstadoCarga === 'SOBREASIGNADOS' ? 'TODOS' : 'SOBREASIGNADOS')}
            className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold text-[11px] hover:bg-red-700 shrink-0"
          >
            {filtroEstadoCarga === 'SOBREASIGNADOS' ? 'Ver Todos' : 'Filtrar Alertas'}
          </button>
        </div>
      )}

      {/* Barra de Búsqueda y Filtros de Docentes Compacta */}
      <div className="card-elevated p-3.5 space-y-2.5">
        {/* Fila Principal: Buscador + Estado Rápido + Toggle Filtros + Exportar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-2.5">
          <div className="flex-1 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2 pointer-events-none" />
            <input
              type="text"
              value={busquedaDocente}
              onChange={(e) => setBusquedaDocente(e.target.value)}
              placeholder="Buscar docente por nombre, RUN, título o asignatura..."
              className="w-full pl-9 pr-8 py-1.5 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:outline-none placeholder-slate-400 font-medium bg-slate-50 focus:bg-white"
            />
            {busquedaDocente && (
              <button
                onClick={() => setBusquedaDocente('')}
                className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 p-0.5"
                title="Limpiar búsqueda"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
              <button
                type="button"
                onClick={() => setFiltroEstadoCarga('TODOS')}
                className={`px-2 py-1 rounded-md font-bold transition-all ${
                  filtroEstadoCarga === 'TODOS'
                    ? 'bg-slate-800 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Todos ({docentes.length})
              </button>
              <button
                type="button"
                onClick={() => setFiltroEstadoCarga('SOBREASIGNADOS')}
                className={`px-2 py-1 rounded-md font-bold transition-all ${
                  filtroEstadoCarga === 'SOBREASIGNADOS'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'text-rose-700 hover:bg-rose-50'
                }`}
              >
                Alertas ({sobreasignadosCount})
              </button>
              <button
                type="button"
                onClick={() => setFiltroEstadoCarga('HOLGURA')}
                className={`px-2 py-1 rounded-md font-bold transition-all ${
                  filtroEstadoCarga === 'HOLGURA'
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'text-emerald-700 hover:bg-emerald-50'
                }`}
              >
                Holgura
              </button>
              <button
                type="button"
                onClick={() => setFiltroEstadoCarga('EXACTO')}
                className={`px-2 py-1 rounded-md font-bold transition-all ${
                  filtroEstadoCarga === 'EXACTO'
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'text-blue-700 hover:bg-blue-50'
                }`}
              >
                Exacto
              </button>
            </div>

            <button
              type="button"
              onClick={() => setMostrarFiltrosAvanzados(!mostrarFiltrosAvanzados)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all ${
                mostrarFiltrosAvanzados || hayFiltrosDocenteActivos
                  ? 'bg-orange-50 border-orange-200 text-orange-800'
                  : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
              title="Mostrar u ocultar filtros por estamento, calidad jurídica y financiamiento"
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filtros</span>
              {mostrarFiltrosAvanzados ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>

            {hayFiltrosDocenteActivos && (
              <button
                onClick={limpiarFiltrosDocentes}
                className="px-2 py-1 text-[11px] font-bold text-orange-700 bg-orange-50 hover:bg-orange-100 border border-orange-200 rounded-lg transition-colors"
                title="Restablecer todos los filtros"
              >
                Limpiar
              </button>
            )}

            {/* Botón Exportación Rápida WYSIWYG */}
            <button
              type="button"
              onClick={() => {
                const data = docentesFiltrados.map(({ docente: d, auditMulti, calculo, pedAsignadas }) => ({
                  RUN: d.run,
                  Nombres: d.nombres,
                  Apellidos: d.apellidos,
                  Estamento: d.estamento,
                  'Calidad Jurídica': d.calidadJuridica,
                  'Horas Contrato': d.horasContrato,
                  'Subv. Gral Titular': d.horasSubvencionGeneralTitular || 0,
                  'Subv. Gral Contrata': d.horasSubvencionGeneralContrata || 0,
                  'SEP Titular': d.horasSepTitular || 0,
                  'SEP Contrata': d.horasSepContrata || 0,
                  'PIE Titular': d.horasPieTitular || 0,
                  'PIE Contrata': d.horasPieContrata || 0,
                  'Horas Aula Asignadas': pedAsignadas || 0,
                  'Tope Máximo Aula (HA)': calculo?.horasPedagogicasDisponiblesMax || 0,
                  'Saldo Horas': auditMulti.saldoHoras,
                  'Estado Carga': auditMulti.saldoHoras < 0 ? 'SOBREASIGNADO' : auditMulti.saldoHoras > 0 ? 'HOLGURA' : 'EXACTO'
                }));
                const ws = XLSX.utils.json_to_sheet(data);
                const wb = XLSX.utils.book_new();
                XLSX.utils.book_append_sheet(wb, ws, 'Docentes');
                const nombreLimpio = colegio.nombre.replace(/[/\\?%*:|"<>]/g, '').replace(/\s+/g, '_');
                XLSX.writeFile(wb, `Nomina_Docente_${nombreLimpio}_RBD_${colegio.rbd}.xlsx`);
              }}
              className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 rounded-lg transition-colors"
              title="Descargar exactamente esta lista filtrada a un archivo Excel"
            >
              <Download className="w-3.5 h-3.5 text-emerald-600" />
              <span className="hidden sm:inline">Excel ({docentesFiltrados.length})</span>
            </button>
          </div>
        </div>

        {/* Fila Secundaria Desplegable: Estamento, Calidad, Financiamiento, Orden, Multi-Escuela */}
        {mostrarFiltrosAvanzados && (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-2 pt-2 border-t border-slate-100 animate-fade-in">
            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Estamento</label>
              <select
                value={filtroEstamento}
                onChange={(e) => setFiltroEstamento(e.target.value)}
                className="w-full px-2 py-1 text-xs font-semibold border border-slate-200 rounded-lg bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="TODOS">Todos los Estamentos ({docentes.length})</option>
                <option value={FILTRO_ESTAMENTO_FUERA_AULA}>
                  Funciones Fuera del Aula (sin Trab. Colab.) ({cantidadFuncionesFueraAula})
                </option>
                {ESTAMENTOS.map(est => (
                  <option key={est.id} value={est.id}>{est.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Calidad Jurídica</label>
              <select
                value={filtroCalidad}
                onChange={(e) => setFiltroCalidad(e.target.value as any)}
                className="w-full px-2 py-1 text-xs font-semibold border border-slate-200 rounded-lg bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="TODOS">Todas las Calidades</option>
                <option value="TITULAR">Solo Titulares</option>
                <option value="CONTRATA">Solo Contratas</option>
                <option value="REEMPLAZANTE">Reemplazo</option>
                <option value="POSTULANDO_A_TITULARIDAD">Postulando a Titularidad</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Financiamiento</label>
              <select
                value={filtroFinanciamiento}
                onChange={(e) => setFiltroFinanciamiento(e.target.value as any)}
                className="w-full px-2 py-1 text-xs font-semibold border border-slate-200 rounded-lg bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="TODOS">Cualquier Fuente</option>
                <option value="SUBV_GRAL">Con Subv. General</option>
                <option value="SEP">Con Horas SEP</option>
                <option value="PIE">Con Horas PIE</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-bold text-slate-500 uppercase mb-0.5">Ordenar por</label>
              <select
                value={ordenDocentes}
                onChange={(e) => setOrdenDocentes(e.target.value as any)}
                className="w-full px-2 py-1 text-xs font-semibold border border-slate-200 rounded-lg bg-slate-50 text-slate-700 focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="APELLIDOS_ASC">Apellidos (A → Z)</option>
                <option value="HORAS_DESC">Horas Contrato (Mayor → Menor)</option>
                <option value="HORAS_ASC">Horas Contrato (Menor → Mayor)</option>
                <option value="VACANTES_DESC">Horas Vacantes Disponibles</option>
              </select>
            </div>

            <div className="flex flex-col justify-end">
              <button
                type="button"
                onClick={() => setFiltroMultiEscuela(!filtroMultiEscuela)}
                className={`w-full py-1 px-2.5 text-xs font-bold rounded-lg border transition-all flex items-center justify-center gap-1.5 ${
                  filtroMultiEscuela
                    ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Multi-Escuela</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Selector Personalizable de Modo Visual de Asignación (Persistido por Usuario + RBD) */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white border border-slate-200 rounded-xl px-3.5 py-2 shadow-2xs">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <span className="font-bold text-slate-800">Vista de Asignación Curricular</span>
          <span className="hidden md:inline text-slate-400">•</span>
          <span className="hidden md:inline text-[11px] text-slate-500">
            Tu preferencia se guarda automáticamente para este establecimiento.
          </span>
        </div>
        <div
          role="tablist"
          aria-label="Modo de visualización para asignar asignaturas"
          className="inline-flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 gap-1 self-start sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={modoAsignacion === 'drawer'}
            onClick={() => handleCambiarModoAsignacion('drawer')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-all ${
              modoAsignacion === 'drawer'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
            }`}
            title="Modo A: Tabla ejecutiva con panel lateral deslizable por docente"
          >
            <PanelRight className="w-3.5 h-3.5" />
            <span>Ficha Drawer</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modoAsignacion === 'split'}
            onClick={() => handleCambiarModoAsignacion('split')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-all ${
              modoAsignacion === 'split'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
            }`}
            title="Modo B: Vista dividida Docentes vs Vacantes del Plan con asignación rápida y arrastre"
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span>Split Cuadratura</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modoAsignacion === 'sabana'}
            onClick={() => handleCambiarModoAsignacion('sabana')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-all ${
              modoAsignacion === 'sabana'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-white/70'
            }`}
            title="Modo C: Sábana curricular densa Asignaturas × Cursos"
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Sábana Grilla</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={modoAsignacion === 'optimizador'}
            onClick={() => handleCambiarModoAsignacion('optimizador')}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold transition-all ${
              modoAsignacion === 'optimizador'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-amber-700 hover:text-amber-900 hover:bg-amber-50'
            }`}
            title="Modo D: Optimizador de horas Contrata hacia Titulares / Postulantes"
          >
            <Wand2 className="w-3.5 h-3.5" />
            <span>Optimizador de Horas</span>
          </button>
        </div>
      </div>

      {modoAsignacion === 'optimizador' && colegio && (
        <OptimizadorHorasPanel
          colegio={colegio}
          cursos={cursos}
          docentes={docentes}
          asignaciones={asignaciones}
          todosLosDocentes={todosLosDocentes}
          todosLosColegios={todosLosColegios}
          todasLasAsignaciones={todasLasAsignaciones}
          todosLosCursos={todosLosCursos}
          puedeEditar={puedeEditarDocentes}
          onGuardarAsignacion={onGuardarAsignacionEfectiva}
          onGuardarAsignacionesBatch={onGuardarAsignacionesBatchEfectiva}
          onGuardarDocente={puedeEditarDocentes ? onGuardarDocente : undefined}
        />
      )}

      {modoAsignacion === 'split' && colegio && (
        <SplitViewCuadraturaDocente
          colegio={colegio}
          docentes={docentesFiltrados.map(item => item.docente)}
          cursos={cursos}
          asignaciones={asignaciones}
          periodoActivo={periodoActivo}
          onGuardarAsignacion={onGuardarAsignacionEfectiva}
          onEliminarAsignacion={onEliminarAsignacionEfectiva}
          onAbrirDrawerDocente={(doc) => setDrawerDocenteId(doc.id)}
        />
      )}

      {modoAsignacion === 'sabana' && colegio && (
        <SabanaCurricularView
          colegio={colegio}
          cursos={cursos}
          docentes={docentes}
          asignaciones={asignaciones}
          periodoActivo={periodoActivo}
          onGuardarAsignacion={onGuardarAsignacionEfectiva}
          onEliminarAsignacion={onEliminarAsignacionEfectiva}
        />
      )}

      {modoAsignacion === 'drawer' && (
      <>
      {/* Tabla de Docentes con Cabecera Sticky */}
      <div className="card-elevated overflow-hidden">
        <div className="overflow-x-auto max-h-[72vh]">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="sticky top-0 z-10 bg-slate-50/95 backdrop-blur-xs text-slate-700 uppercase font-semibold text-[11px] border-b shadow-2xs">
              <tr>
                <th className="px-4 py-3">Docente</th>
                <th className="px-3 py-3 text-center">Calidad</th>
                <th className="px-3 py-3 text-center bg-indigo-50/40">Aula 65/35<br /><span className="text-[9px] font-normal text-slate-400 font-mono">(HA)</span></th>
                <th className="px-3 py-3 text-center bg-purple-50/40">Aula 60/40<br /><span className="text-[9px] font-normal text-slate-400 font-mono">(HA)</span></th>
                <th className="px-3 py-3 text-center bg-blue-50/40 text-blue-900 border-x border-blue-100">PIE<br /><span className="text-[9px] font-normal text-blue-500 font-mono">(cron)</span></th>
                <th className="px-3 py-3 text-center bg-purple-50/40 text-purple-900 border-r border-purple-100">SEP<br /><span className="text-[9px] font-normal text-purple-500 font-mono">(cron/ex)</span></th>
                <th className="px-3 py-3 text-center bg-slate-100/60">Contrato Calculado<br /><span className="text-[9px] font-normal text-slate-400 font-mono">(Lookup)</span></th>
                <th className="px-3 py-3 text-center">Contrato Real<br /><span className="text-[9px] font-normal text-slate-400 font-mono">(Pagado)</span></th>
                <th className="px-4 py-3 text-center">Saldos / Alertas</th>
                <th className="px-3 py-3 text-center">HNL Base<br /><span className="text-[9px] font-normal text-slate-400 font-mono">(Recreo)</span></th>
                <th className="px-3 py-3 text-center">40% Planif.<br /><span className="text-[9px] font-normal text-slate-400 font-mono">(Prep. Docente)</span></th>
                <th className="px-4 py-3 text-center">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {docentesFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={12} className="p-8 text-center text-slate-400">
                    <p className="text-sm font-semibold">No se encontraron docentes con los filtros aplicados.</p>
                    <p className="text-xs text-slate-400 mt-1">Prueba cambiando el término de búsqueda o seleccionando otro estamento/estado.</p>
                  </td>
                </tr>
              ) : (
                docentesFiltrados.map(({ docente: d, pedAsignadas, pedAulaRegular, pedCoDocencia, pedTallerSep, pedTrabajoColab, ped65, ped60, pieCronologicas, sepExentas, hInstNoAula, calculo, valSobre, auditMulti, esExento, hDir, hInsp, hTec, hCoord, hTallerSepDoc, hColabDoc, docTerritorial, esImprocedenteFinanciamiento, deficitFinanciamiento, isEducadoraParvuloDoc, contratoSepDoc, contratoPieDoc }) => {
                const esMultiEscuela = docTerritorial && docTerritorial.contratos.length > 1;

                // Para Educadoras Diferenciales (cuyo contrato PIE está exento en la homologación DEP de la proporción 65/35 regular):
                // Calculamos su desglose de derechos Ley 20.903 y Decreto 170 sobre su carga neta de aula para visibilizar
                // sus Horas No Lectivas reales (destinadas a trabajo colaborativo, FUDEI, PACI) y su tope máximo lectivo.
                const esDiferencialPie = d.estamento === 'DOCENTE_DIFERENCIAL' || ((d.horasPieTitular || 0) + (d.horasPieContrata || 0) > 0 && (d.horasSubvencionGeneralTitular || 0) + (d.horasSubvencionGeneralContrata || 0) === 0);
                const hNoAulaDiff = (d.funcionesNoAula && d.funcionesNoAula.length > 0)
                  ? d.funcionesNoAula.reduce((s, f) => s + (Number(f.horas) || 0), 0)
                  : ((d.horasCoordinacionPie || 0) + (d.horasDirectivas || 0) + (d.horasTecnicoPedagogicas || 0) + (d.horasInspectorGeneral || 0) + (d.horasCoordinacion || 0));
                const jornadaAulaDiff = Math.max(0, d.horasContrato - hNoAulaDiff);
                const calculoRefDiferencial = (esDiferencialPie && auditMulti.minutosHnlTotal === 0 && jornadaAulaDiff > 0)
                  ? calcularJornadaMinutos(
                      jornadaAulaDiff,
                      pedAsignadas,
                      regimenTabla,
                      Boolean(d.aplicaArticulo69)
                    )
                  : null;

                const minutosHnlEfectivos = calculoRefDiferencial ? calculoRefDiferencial.minutosNoLectivosCalculados : auditMulti.minutosHnlTotal;
                const minutosRecreoEfectivos = calculoRefDiferencial
                  ? Math.max(0, calculoRefDiferencial.minutosContratoTotales - calculoRefDiferencial.minutosLectivosDisponiblesMax - calculoRefDiferencial.minutosNoLectivosCalculados)
                  : auditMulti.minutosRecreoTotal;
                const minutosPlanEfectivos = calculoRefDiferencial ? Math.round(calculoRefDiferencial.minutosNoLectivosCalculados * 0.40) : auditMulti.minutosHnlPlanificacion40;

                const hnlHoras = Math.floor(minutosHnlEfectivos / 60);
                const hnlMins = minutosHnlEfectivos % 60;
                const recHoras = Math.floor(minutosRecreoEfectivos / 60);
                const recMins = minutosRecreoEfectivos % 60;
                const planHoras = Math.floor(minutosPlanEfectivos / 60);
                const planMins = minutosPlanEfectivos % 60;

                return (
                  <React.Fragment key={d.id}>
                    <tr className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div className="font-bold text-slate-800">
                        {d.nombres} {d.apellidos}
                      </div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {d.run} {d.asignaturaPrincipal ? `• ${d.asignaturaPrincipal}` : ''}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {d.esVacanteNn && (
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black border ${
                              d.vacanteCondicional
                                ? 'bg-rose-100 text-rose-900 border-rose-300'
                                : 'bg-amber-100 text-amber-900 border-amber-300'
                            }`}
                            title={d.justificacionVacante || 'Vacante pendiente de provisión territorial'}
                          >
                            <span>VACANTE / NN</span>
                            {d.vacanteCondicional && (
                              <span className="font-bold opacity-90">· Condicional (Solo Transitoria)</span>
                            )}
                          </span>
                        )}
                        {esMultiEscuela && docTerritorial.excedeLimiteSlep ? (
                          <button
                            type="button"
                            onClick={() => verFichaDocente(d)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-black bg-rose-100 text-rose-900 border border-rose-300 hover:bg-rose-200 transition-colors cursor-pointer"
                            title={`Infracción Territorial DFL 1: suma ${docTerritorial.horasTotalesSlep}h entre ${docTerritorial.contratos.length} colegios del SLEP (tope legal: 44h). Click para ver desglose.`}
                          >
                            <AlertTriangle className="w-3 h-3 text-rose-700 shrink-0" />
                            Excede 44h SLEP ({docTerritorial.horasTotalesSlep}h / +{docTerritorial.excesoHorasSlep}h)
                          </button>
                        ) : esMultiEscuela ? (
                          <button
                            type="button"
                            onClick={() => verFichaDocente(d)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100 transition-colors cursor-pointer"
                            title={`Docente compartido en ${docTerritorial.contratos.length} escuelas del SLEP (${docTerritorial.horasTotalesSlep}h de 44h). Click para ver ficha 360°.`}
                          >
                            <Building2 className="w-3 h-3" />
                            Multi-Escuela ({docTerritorial.horasTotalesSlep}h / 44h)
                          </button>
                        ) : null}
                        {esMultiEscuela && docTerritorial.contratos.some(c => c.colegio.rbd !== colegio.rbd && (c.saldoHoras ?? 0) < 0) && (
                          <span
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300"
                            title="Este docente presenta déficit o sobreasignación en otro establecimiento del territorio."
                          >
                            <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                            Sobreasignado en otro colegio
                          </span>
                        )}
                        {d.aplicaArticulo69 && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300" title="Artículo 69: reducción de aula a máx. 24h cronológicas (32 HA) por 30+ años de docencia">
                            ⚖️ Art. 69 (Máx 24h)
                          </span>
                        )}
                        {d.estadoSancionGdp && (
                          <span
                            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border ${
                              d.estadoSancionGdp === 'Aprobado'
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : d.estadoSancionGdp === 'Rechazado'
                                ? 'bg-rose-50 text-rose-800 border-rose-200'
                                : d.estadoSancionGdp === 'Aprobado parcial.'
                                ? 'bg-sky-50 text-sky-800 border-sky-200'
                                : 'bg-amber-50 text-amber-800 border-amber-300'
                            }`}
                            title={
                              d.observacionesSlep
                                ? `Sanción GDP: ${d.estadoSancionGdp} — ${d.observacionesSlep}`
                                : `Estado solicitud GDP: ${d.estadoSancionGdp}`
                            }
                          >
                            {d.estadoSancionGdp === 'Pendiente'
                              ? '⏳ Pendiente Aprobación SLEP'
                              : d.estadoSancionGdp === 'Aprobado parcial.'
                              ? `✓ Aprob. Parcial (${d.horasAprobadasGdp ?? d.horasContrato}h)`
                              : `GDP: ${d.estadoSancionGdp}`}
                          </span>
                        )}
                        {d.requiereAutorizacionDocente && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200" title="Requiere Solicitud de Autorización Docente ante la SEREMI (Decreto N° 352)">
                            📜 Aut. Docente
                          </span>
                        )}
                        {isEducadoraParvuloDoc && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-teal-100 text-teal-900 border border-teal-200" title="Régimen Educación Parvularia DTO 306/2007 en horas cronológicas (60m)">
                            DTO 306 · 60m
                          </span>
                        )}
                        {Boolean(d.funcionesNoAula && d.funcionesNoAula.length > 0) && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-50 text-purple-800 border border-purple-200" title={d.funcionesNoAula?.map(f => `${f.nombre}: ${f.horas}h (${f.financiamiento || 'Subv. Gen'})`).join(', ')}>
                            🏢 {d.funcionesNoAula?.length} func. no aula ({d.funcionesNoAula?.reduce((s, f) => s + (Number(f.horas) || 0), 0)}h)
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-3 py-3 text-center">
                      <div className="font-medium text-slate-700 text-[11px]">
                        {d.estamento.replace('_', ' ')}
                      </div>
                      <div className="flex flex-col items-center justify-center gap-0.5 mt-0.5 text-[10px] text-slate-500">
                        <span className={`px-1.5 py-0.5 rounded font-semibold ${
                          d.calidadJuridica === 'TITULAR' 
                            ? 'bg-emerald-100 text-emerald-800' 
                            : d.calidadJuridica === 'CONTRATA'
                            ? 'bg-amber-100 text-amber-800'
                            : d.calidadJuridica === 'REEMPLAZANTE'
                            ? 'bg-amber-100 text-amber-900 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700'
                            : 'bg-purple-100 text-purple-800'
                        }`}>
                          {d.calidadJuridica === 'POSTULANDO_A_TITULARIDAD' ? 'Post. Titularidad' : d.calidadJuridica === 'REEMPLAZANTE' ? 'Reemplazo' : d.calidadJuridica}
                        </span>
                        {d.calidadJuridica === 'REEMPLAZANTE' && d.reemplazoDeRun && (() => {
                          const runTarget = normalizarRut(d.reemplazoDeRun);
                          const titular = docentes.find(x => normalizarRut(x.run) === runTarget);
                          const etiqueta = titular ? `${titular.nombres} ${titular.apellidos}`.trim() : d.reemplazoDeRun;
                          return (
                            <span
                              className="text-[9px] text-amber-700 dark:text-amber-400 font-medium max-w-[140px] truncate"
                              title={`Reemplaza a: ${etiqueta} (${d.reemplazoDeRun})`}
                            >
                              Reemplaza a: {etiqueta}
                            </span>
                          );
                        })()}
                      </div>
                    </td>

                    {/* Aula 65/35 */}
                    <td className="px-3 py-3 text-center bg-indigo-50/15">
                      <span className={`font-bold text-xs ${isEducadoraParvuloDoc ? 'text-teal-800' : 'text-slate-800'}`}>
                        {ped65} {isEducadoraParvuloDoc ? 'h cron.' : 'HA'}
                      </span>
                      {isEducadoraParvuloDoc && ped60 === 0 && auditMulti.minutosLimitePermitido > 0 && (() => {
                        const tope = Math.round((auditMulti.minutosLimitePermitido / 60) * 100) / 100;
                        const libres = Math.max(0, Math.round((tope - (ped65 + ped60)) * 100) / 100);
                        return (
                          <span className={`block text-[10px] font-mono font-bold mt-0.5 ${libres <= 0.05 ? 'text-emerald-700' : 'text-teal-700'}`}>
                            / {tope}h ({libres <= 0.05 ? '✓ Tope' : `+${libres}h`})
                          </span>
                        );
                      })()}
                    </td>

                    {/* Aula 60/40 */}
                    <td className="px-3 py-3 text-center bg-purple-50/15">
                      <span className={`font-bold text-xs ${isEducadoraParvuloDoc ? 'text-teal-800' : 'text-slate-800'}`}>
                        {ped60} {isEducadoraParvuloDoc ? 'h cron.' : 'HA'}
                      </span>
                      {isEducadoraParvuloDoc && ped60 > 0 && auditMulti.minutosLimitePermitido > 0 && (() => {
                        const tope = Math.round((auditMulti.minutosLimitePermitido / 60) * 100) / 100;
                        const libres = Math.max(0, Math.round((tope - (ped65 + ped60)) * 100) / 100);
                        return (
                          <span className={`block text-[10px] font-mono font-bold mt-0.5 ${libres <= 0.05 ? 'text-emerald-700' : 'text-teal-700'}`}>
                            / {tope}h ({libres <= 0.05 ? '✓ Tope' : `+${libres}h`})
                          </span>
                        );
                      })()}
                    </td>

                    {/* PIE */}
                    <td className="px-3 py-3 text-center bg-blue-50/15 border-x border-blue-50">
                      {pieCronologicas > 0 || contratoPieDoc > 0 ? (
                        <div className="flex flex-col items-center">
                          <span className="font-bold text-blue-700 text-xs">{pieCronologicas} hrs</span>
                          {contratoPieDoc > 0 && (
                            <span className="text-[9px] text-blue-500 font-medium font-mono">
                              de {contratoPieDoc}h{esDiferencialPie ? ' · D.170' : ''}
                            </span>
                          )}
                          {!contratoPieDoc && esDiferencialPie && (
                            <span className="text-[9px] text-blue-500 font-medium font-mono">D.170</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>

                    {/* SEP */}
                    <td className="px-3 py-3 text-center bg-purple-50/15 border-r border-purple-50">
                      {sepExentas > 0 || contratoSepDoc > 0 ? (
                        <div className="flex flex-col items-center">
                          <span className="font-bold text-purple-700 text-xs">{sepExentas} hrs</span>
                          {contratoSepDoc > 0 ? (
                            <span className="text-[9px] text-purple-500 font-medium font-mono">de {contratoSepDoc}h · PME</span>
                          ) : (
                            <span className="text-[9px] text-purple-500 font-medium font-mono">PME</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-300">-</span>
                      )}
                    </td>

                    {/* Contrato Calculado (Lookup) */}
                    <td className="px-3 py-3 text-center bg-slate-50/70">
                      <div className="flex flex-col items-center">
                        <span className="px-2 py-0.5 rounded text-xs font-bold bg-blue-50 text-indigo-700 border border-blue-200">
                          {auditMulti.contratoCalculadoTotal} hrs
                        </span>
                        <span className="text-[9px] text-slate-400 mt-0.5 font-mono">
                          (Aula: {auditMulti.req65_35 + auditMulti.req60_40}h + PIE: {pieCronologicas}h + SEP: {sepExentas}h{hInstNoAula > 0 ? ` + No Aula: ${hInstNoAula}h` : ''})
                        </span>
                      </div>
                    </td>

                    {/* Contrato Real */}
                    <td className="px-3 py-3 text-center font-bold text-slate-900 text-sm">
                      {d.horasContrato} hrs
                    </td>

                    {/* Saldos / Alertas */}
                    <td className="px-4 py-3 text-center">
                      {d.horasContrato === 0 ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-600">Por Auditar</span>
                      ) : auditMulti.esInfractorExcesoLectivo ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                            Exceso Lectivo
                          </span>
                          <span className="text-[9px] text-rose-600 font-semibold">
                            {auditMulti.porcentajeLectivoReal}% (&gt; {auditMulti.porcentajeLimitePonderado}%)
                          </span>
                        </div>
                      ) : calculoRefDiferencial?.esSobreasignado ? (
                        <div className="flex flex-col items-center gap-0.5">
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200" title={`Supera el tope de aula de la Ley 20.903 (${calculoRefDiferencial.horasPedagogicasDisponiblesMax} HA) para su jornada contratada.`}>
                            Exceso Aula PIE
                          </span>
                          <span className="text-[9px] text-rose-600 font-semibold">
                            {pedAsignadas} / {calculoRefDiferencial.horasPedagogicasDisponiblesMax} HA
                          </span>
                        </div>
                      ) : auditMulti.saldoHoras > 0 ? (
                        docTerritorial?.excedeLimiteSlep ? (
                          <div className="flex flex-col items-center gap-0.5">
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300"
                              title={`Aunque aquí quedan ${auditMulti.saldoHoras}h locales sin asignar, el docente suma ${docTerritorial.horasTotalesSlep}h en el SLEP (> 44h). No asignar más horas.`}
                            >
                              ⚠ Excede 44h SLEP ({docTerritorial.horasTotalesSlep}h)
                            </span>
                            <span className="text-[9px] text-rose-700 font-semibold">
                              +{auditMulti.saldoHoras}h locales bloqueadas
                            </span>
                          </div>
                        ) : docTerritorial?.contratos.some(c => c.colegio.rbd !== colegio.rbd && (c.saldoHoras ?? 0) < 0) ? (
                          <div className="flex flex-col items-center gap-0.5">
                            <span
                              className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300"
                              title="Presenta holgura local aquí, pero tiene déficit/sobreasignación en otro colegio del SLEP."
                            >
                              +{auditMulti.saldoHoras} hrs (⚠ Otra esc.)
                            </span>
                          </div>
                        ) : (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            +{auditMulti.saldoHoras} hrs (Libres)
                          </span>
                        )
                      ) : auditMulti.saldoHoras < 0 ? (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                          {auditMulti.saldoHoras} hrs (Déficit)
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                          Exacto (0)
                        </span>
                      )}

                      {esImprocedenteFinanciamiento && (
                        <div className="mt-1">
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300" title={`Déficit de ${deficitFinanciamiento}h de Subvención General cubiertas improcedentemente con fondos SEP o PIE`}>
                            <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                            Improcedencia SEP/PIE (-{deficitFinanciamiento}h)
                          </span>
                        </div>
                      )}
                    </td>

                    {/* HNL Base */}
                    <td className="px-3 py-3 text-center">
                      <div className="text-slate-800 font-bold text-xs">
                        {hnlHoras}h {hnlMins}m
                      </div>
                      <div className="text-[9px] text-slate-400">
                        Recreo: <strong>{recHoras}h {recMins}m</strong>
                        {calculoRefDiferencial && (
                          <span className="block text-[8px] text-orange-600 font-semibold">Norma PIE</span>
                        )}
                      </div>
                    </td>

                    {/* 40% Planificación Docente */}
                    <td className="px-3 py-3 text-center">
                      <span className="text-xs font-bold text-emerald-600">
                        {planHoras}h {planMins}m
                      </span>
                      {calculoRefDiferencial && (
                        <div className="text-[8px] text-emerald-700 font-medium">Prep./Colab.</div>
                      )}
                    </td>

                    <td className="px-4 py-3 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDrawerDocenteId(d.id)}
                          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold border transition-colors ${
                            drawerDocenteId === d.id
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100'
                          }`}
                          title="Abrir panel deslizable para asignar asignaturas y cursos"
                        >
                          <PanelRight className="w-3.5 h-3.5" />
                          <span>Asignar</span>
                        </button>
                        <button
                          onClick={() => setExpandedDocenteId(expandedDocenteId === d.id ? null : d.id)}
                          className={`p-1 rounded transition-colors ${
                            expandedDocenteId === d.id
                              ? 'text-orange-600 bg-orange-100'
                              : 'text-slate-400 hover:text-orange-600 hover:bg-orange-50'
                          }`}
                          title="Expandir ficha rápida en fila"
                        >
                          {expandedDocenteId === d.id ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                        <button
                          onClick={() => verFichaDocente(d)}
                          className="text-blue-600 hover:text-blue-800 p-1 rounded hover:bg-blue-50 transition-colors"
                          title="Ver Ficha 360° con desglose oficial"
                        >
                          <Eye className="w-4 h-4" />
                        </button>
                        {puedeEditarDocentes && (
                          <button
                            onClick={() => abrirModalEditar(d)}
                            className="text-slate-400 hover:text-slate-700 p-1 rounded hover:bg-slate-100 transition-colors"
                            title="Editar docente"
                          >
                            <Edit className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {puedeEliminarDocentes && (
                          <button
                            onClick={() => {
                              if (confirm(`¿Eliminar al docente ${d.nombres} ${d.apellidos}?`)) {
                                onEliminarDocente(d.id);
                              }
                            }}
                            className="text-slate-400 hover:text-red-600 p-1 rounded hover:bg-red-50 transition-colors"
                            title="Eliminar docente"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                  {expandedDocenteId === d.id && (
                    <tr key={`exp-${d.id}`} className="bg-slate-50/95 border-b border-slate-200">
                      <td colSpan={11} className="p-4">
                        <DocenteAsignacionPanel
                          docente={d}
                          colegio={colegio}
                          cursos={cursos}
                          asignaciones={asignaciones}
                          docentes={docentes}
                          todosLosDocentes={todosLosDocentes}
                          todosLosColegios={todosLosColegios}
                          todasLasAsignaciones={todasLasAsignaciones}
                          todosLosCursos={todosLosCursos}
                          periodoActivo={periodoActivo}
                          onGuardarAsignacion={onGuardarAsignacionEfectiva}
                          onEliminarAsignacion={onEliminarAsignacionEfectiva}
                        />
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            }))}
            </tbody>
          </table>
        </div>
      </div>
      </>
      )}

      {/* Drawer Lateral Deslizable de Asignación Curricular (Disponible desde Modo A y Modo B) */}
      {colegio && (
        <DocenteAsignacionDrawer
          isOpen={Boolean(drawerDocente)}
          docente={drawerDocente}
          docentesLista={docentesFiltrados.map(item => item.docente)}
          onSelectDocente={(doc) => setDrawerDocenteId(doc.id)}
          onClose={() => setDrawerDocenteId(null)}
          colegio={colegio}
          cursos={cursos}
          asignaciones={asignaciones}
          todosLosDocentes={todosLosDocentes}
          todosLosColegios={todosLosColegios}
          todasLasAsignaciones={todasLasAsignaciones}
          todosLosCursos={todosLosCursos}
          periodoActivo={periodoActivo}
          onGuardarAsignacion={onGuardarAsignacionEfectiva}
          onEliminarAsignacion={onEliminarAsignacionEfectiva}
        />
      )}

      {/* Modal Nuevo / Editar Docente con Desglose de Financiamiento (Aislado y Optimizado) */}
      <DocenteFormModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onGuardarDocente={onGuardarDocente}
        editingDoc={editingDoc}
        rbd={colegio.rbd}
        periodoActivo={periodoActivo}
        docentesEstablecimiento={docentes}
        todosLosDocentes={todosLosDocentes}
        todosLosColegios={todosLosColegios}
        todasLasAsignaciones={todasLasAsignaciones}
      />

      {/* Modal Ficha 360° del Docente */}
      <DocenteFichaDetalleModal
        isOpen={Boolean(docenteFicha)}
        onClose={() => setDocenteFicha(null)}
        docenteConsolidado={docenteFicha}
        cursos={cursos}
      />

      {/* Modal Pegar Docentes desde Excel */}
      <ModalPegarDesdeExcel
        isOpen={modalPegarAbierto}
        onClose={() => setModalPegarAbierto(false)}
        tipo="DOCENTES"
        rbd={colegio.rbd}
        periodoActivo={periodoActivo}
        onGuardarBatch={async (items) => {
          for (const d of items) {
            await onGuardarDocente(d);
          }
        }}
      />

      {/* Modal Importar Nómina SIGE */}
      <ModalImportarSige
        isOpen={modalSigeAbierto}
        onClose={() => setModalSigeAbierto(false)}
        colegio={colegio}
        docentesActuales={docentes}
        periodoActivo={periodoActivo}
        onGuardarBatch={async (nuevosDocentes) => {
          for (const d of nuevosDocentes) {
            await onGuardarDocente(d);
          }
        }}
      />
    </div>
  );
};
