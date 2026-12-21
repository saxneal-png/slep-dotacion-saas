import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpen, Plus, Clock, Trash2, Layers, ShieldCheck, Users,
  Edit2, AlertCircle, CheckCircle2, UserCheck, Sparkles,
  BookCheck, AlertTriangle, ChevronRight, X, HeartHandshake,
  Stethoscope, GraduationCap, School, Wrench, Check
} from 'lucide-react';
import {
  Establecimiento,
  CursoSae,
  Docente,
  AsignacionHoraria,
  EstamentoDocente,
  PlanEstudioCurricular,
  AsignaturaPlanEstudio
} from '../types';
import {
  PLANES_MINEDUC,
  AmbitoCurricular,
  obtenerPlanPorCurso,
  calcularHorasPlanCurso,
  calcularDemandaNormativaPieCurso,
  autoAsignarHorasPieCursos,
  esModalidadAdultos,
  esModalidadMultigradoOCombinado,
  esModalidadEspecial,
  esModalidadLaboral,
  esModalidadTp,
  esNivelParvulario,
  CATALOGO_BCEP_PARVULARIA,
  resolverCodigoYAmbitoAsignatura,
  coincideAsignacionConNucleoBcep,
  cronologicasAPedagogicasPie
} from '@slep/mineduc-engine';
import {
  obtenerHorasCronologicasExactasAsig,
  getHorasAulaLectivaAsig,
  esDocenteEducacionEspecialPie
} from '../services/auditoriaDocenteService';
import {
  listarPlanesEstudio,
  guardarPlanEstudioColegio,
  eliminarPlanEstudioColegio
} from '../database/db';
import {
  resolverPlanCurso,
  convertirInfoPlanANivelMineduc,
  calcularDisponibilidadCurso,
  calcularEstadoCursosParvularios,
  esAsignacionLibreDisposicionJec,
  AMBITOS_CURRICULARES_META,
  resolverAmbitoAsignacionCurso,
  esCursoModalidadEpja,
  esCursoNivelMedio34
} from '../services/curricularPlanService';
import {
  auditarCargaDocenteIntegral,
  esDocenteEducadoraParvulos,
  evaluarTopeTerritorialDocente
} from '../services/auditoriaDocenteService';
import { ModalCombinarCursos } from '../components/ModalCombinarCursos';
import { ModalDescombinarCurso } from '../components/ModalDescombinarCurso';
import { ModalReconciliarMalla } from '../components/ModalReconciliarMalla';
import { analizarSincronizacionDotacion } from '../services/reconciliacionDotacionService';
import { CursoModalForm } from './curriculum/components/CursoModalForm';
import { CursoNeeModal } from './curriculum/components/CursoNeeModal';
import { MallaPlanPanel, AsignaturaInputPlan } from './curriculum/components/MallaPlanPanel';
import { PersonalizarPlanColegioModal } from './curriculum/components/PersonalizarPlanColegioModal';
import { CurriculumStatsHeader } from './curriculum/components/CurriculumStatsHeader';
import { CurriculumFilterBar } from './curriculum/components/CurriculumFilterBar';
import { usePermisos } from '../security/PermisosContext';
import { puedeEditarAsignaturasPlanCurso } from '../security/permissionCatalog';
import { NIVELES_TP_ESPECIALIDADES } from './curriculum/types';

export interface CurriculumDemandaViewProps {
  colegio: Establecimiento | null;
  cursos: CursoSae[];
  docentes?: Docente[];
  asignaciones?: AsignacionHoraria[];
  todosLosColegios?: Establecimiento[];
  todosLosDocentes?: Docente[];
  todasLasAsignaciones?: AsignacionHoraria[];
  onGuardarCurso: (curso: CursoSae) => void;
  onEliminarCurso: (id: string) => void;
  onGuardarAsignacion?: (a: AsignacionHoraria) => Promise<void> | void;
  onEliminarAsignacion?: (id: string) => Promise<void> | void;
  periodoActivo?: number;
  onSincronizarMalla?: () => Promise<void> | void;
  onGestionarPlanes?: () => void;
}

const NIVELES_REGULARES = [
  'Pre-Kínder', 'Kínder',
  '1° Básico', '2° Básico', '3° Básico', '4° Básico',
  '5° Básico', '6° Básico', '7° Básico', '8° Básico',
  '1° Medio', '2° Medio',
  '3° Medio (Humanístico-Científico)', '4° Medio (Humanístico-Científico)',
  '3° Medio (Técnico-Profesional)', '4° Medio (Técnico-Profesional)'
];

const NIVELES_MULTIGRADO_PRESETS = [
  'Multigrado NT1-NT2',
  'Multigrado 1°-2° Básico',
  'Multigrado 3°-4° Básico',
  'Multigrado 5°-6° Básico',
  'Multigrado 7°-8° Básico',
  'Multigrado 1° a 6° Básico',
  'Multigrado 1° a 8° Básico'
];

const NIVELES_EPJA_OFICIALES = [
  { id: 'EPJA Básica - 1° Nivel Básico (1° a 4° Básico)', label: 'EPJA Básica - 1° Nivel (1° a 4° Básico - 20 HA)', horasDefecto: 20, ciclo: 'Básica Adultos' },
  { id: 'EPJA Básica - 2° Nivel Básico (5° a 6° Básico)', label: 'EPJA Básica - 2° Nivel (5° a 6° Básico - 22 HA)', horasDefecto: 22, ciclo: 'Básica Adultos' },
  { id: 'EPJA Básica - 3° Nivel Básico (7° a 8° Básico)', label: 'EPJA Básica - 3° Nivel (7° a 8° Básico - 22 HA)', horasDefecto: 22, ciclo: 'Básica Adultos' },
  { id: 'EPJA Media HC - 1° Nivel Medio (1° y 2° Medio)', label: 'EPJA Media HC - 1° Nivel (1° y 2° Medio - 26 HA)', horasDefecto: 26, ciclo: 'Media HC Adultos' },
  { id: 'EPJA Media HC - 2° Nivel Medio (3° y 4° Medio)', label: 'EPJA Media HC - 2° Nivel (3° y 4° Medio - 26 HA)', horasDefecto: 26, ciclo: 'Media HC Adultos' },
  { id: 'EPJA Media TP - 1° Nivel Medio (1° y 2° Medio TP)', label: 'EPJA Media TP - 1° Nivel (1° y 2° Medio TP - 32 HA)', horasDefecto: 32, ciclo: 'Media TP Adultos' },
  { id: 'EPJA Media TP - 2° Nivel Medio (3° y 4° Medio TP)', label: 'EPJA Media TP - 2° Nivel (3° y 4° Medio TP - 34 HA)', horasDefecto: 34, ciclo: 'Media TP Adultos' }
];

const GRADOS_COMBINABLES = [
  'Pre-Kínder', 'Kínder',
  '1° Básico', '2° Básico', '3° Básico', '4° Básico',
  '5° Básico', '6° Básico', '7° Básico', '8° Básico',
  '1° Medio', '2° Medio', '3° Medio', '4° Medio',
  '1° Nivel Básico Adultos', '2° Nivel Básico Adultos', '3° Nivel Básico Adultos',
  '1° Nivel Medio Adultos', '2° Nivel Medio Adultos'
];

const TIPOS_APOYO_PIE = [
  { id: 'Co-Docencia en Aula Regular', label: 'Co-Docencia en Aula Regular (Docente Diferencial)', estamentoSugerido: 'DOCENTE_DIFERENCIAL' },
  { id: 'Aula de Recursos / Apoyo Especializado', label: 'Aula de Recursos / Apoyo Especializado', estamentoSugerido: 'DOCENTE_DIFERENCIAL' },
  { id: 'Apoyo Multidisciplinario / Clínico PAE', label: 'Apoyo Profesional PAE (Fonoaudiólogo / Psicólogo / TO)', estamentoSugerido: 'PROFESIONAL_PAE' },
  { id: 'Trabajo Colaborativo / Co-Planificación', label: 'Trabajo Colaborativo Art. 86 (Docente de Aula)', estamentoSugerido: 'DOCENTE_AULA' }
];

export const CurriculumDemandaView: React.FC<CurriculumDemandaViewProps> = ({
  colegio,
  cursos,
  docentes = [],
  asignaciones = [],
  todosLosColegios: propsTodosLosColegios,
  todosLosDocentes: propsTodosLosDocentes,
  todasLasAsignaciones: propsTodasLasAsignaciones,
  onGuardarCurso,
  onEliminarCurso,
  onGuardarAsignacion,
  onEliminarAsignacion,
  periodoActivo = 2027,
  onSincronizarMalla,
  onGestionarPlanes
}) => {
  const { can, rol, todosLosRoles, esSuperUsuario } = usePermisos();
  const puedeCrearCursos = can('curriculum.crear');
  const puedeEliminarCursos = can('curriculum.eliminar');
  const puedePersonalizarPlan = puedeEditarAsignaturasPlanCurso(rol, todosLosRoles);
  const puedeEditarProporcion = esSuperUsuario || rol === 'asesor_uatp';

  // Modal de Curso Avanzado
  const [modalCursoOpen, setModalCursoOpen] = useState(false);
  // Modal de Personalización del Plan del Establecimiento
  const [modalPersonalizarPlanOpen, setModalPersonalizarPlanOpen] = useState(false);
  // Modal de Reconciliación Nómina-Malla
  const [modalReconciliarOpen, setModalReconciliarOpen] = useState(false);
  // Planes personalizados desde SQLite para mantener Single Source of Truth con Nómina Docente
  const [planesDb, setPlanesDb] = useState<PlanEstudioCurricular[]>([]);

  // Edición / creación / eliminación inline de asignaciones en Docencia de Aula
  const [agregandoAsig, setAgregandoAsig] = useState(false);
  const [nuevaAsigNombre, setNuevaAsigNombre] = useState('');
  const [nuevaAsigDocenteId, setNuevaAsigDocenteId] = useState('');
  const [nuevaAsigHoras, setNuevaAsigHoras] = useState<number>(2);
  const [nuevaAsigAmbito, setNuevaAsigAmbito] = useState<AmbitoCurricular>('PLAN_COMUN');

  const [editandoAsigId, setEditandoAsigId] = useState<string | null>(null);
  const [editAsigNombre, setEditAsigNombre] = useState('');
  const [editAsigDocenteId, setEditAsigDocenteId] = useState('');
  const [editAsigHoras, setEditAsigHoras] = useState<number>(2);
  const [editAsigAmbito, setEditAsigAmbito] = useState<AmbitoCurricular>('PLAN_COMUN');

  const [guardandoAsig, setGuardandoAsig] = useState(false);
  const [errorAsig, setErrorAsig] = useState<string | null>(null);

  const docentesOrdenados = useMemo(() => {
    return [...docentes].sort((a, b) =>
      `${a.apellidos || ''} ${a.nombres || ''}`.localeCompare(
        `${b.apellidos || ''} ${b.nombres || ''}`,
        'es'
      )
    );
  }, [docentes]);

  const recargarPlanesColegio = async () => {
    try {
      const res = await listarPlanesEstudio(undefined, colegio?.rbd);
      if (res) setPlanesDb(res);
    } catch (err) {
      console.warn('[CurriculumDemandaView] Error al cargar planes:', err);
    }
  };

  useEffect(() => {
    let cancel = false;
    listarPlanesEstudio(undefined, colegio?.rbd)
      .then(res => {
        if (!cancel && res) setPlanesDb(res);
      })
      .catch(err => console.warn('[CurriculumDemandaView] Error al cargar planes:', err));
    return () => { cancel = true; };
  }, [colegio?.rbd]);

  // Diagnóstico en tiempo real de coherencia Nómina vs Malla
  const diagSincronizacion = useMemo(() => {
    if (!colegio) return null;
    return analizarSincronizacionDotacion(colegio, docentes, cursos, asignaciones);
  }, [colegio, docentes, cursos, asignaciones]);

  // Curso seleccionado y subpestaña activa
  const [cursoSeleccionadoPlan, setCursoSeleccionadoPlan] = useState<string>(cursos[0]?.id || '');
  const [tabCurso, setTabCurso] = useState<'docencia' | 'codocencia' | 'pie' | 'malla'>('docencia');
  const [busquedaCurso, setBusquedaCurso] = useState('');
  const [filtroCicloCurso, setFiltroCicloCurso] = useState<'TODOS' | 'PARVULARIA' | 'BASICA' | 'MEDIA_HC' | 'MEDIA_TP' | 'MULTIGRADO_COMBINADO' | 'EPJA' | 'ESPECIAL'>('TODOS');
  const [filtroRegimenCurso, setFiltroRegimenCurso] = useState<'TODOS' | 'JEC' | 'No JEC'>('TODOS');
  const [filtroCoberturaCurso, setFiltroCoberturaCurso] = useState<'TODOS' | 'COMPLETO' | 'DEFICIT' | 'SOBRE'>('TODOS');

  // Modal Ajuste NEET/NEEP del Curso
  const [modalNeeOpen, setModalNeeOpen] = useState(false);
  const [editNeet, setEditNeet] = useState(5);
  const [editNeep, setEditNeep] = useState(2);

  // Modales Combinar / Descombinar Cursos
  const [modalCombinarOpen, setModalCombinarOpen] = useState(false);
  const [cursoInicialCombinar, setCursoInicialCombinar] = useState<string | undefined>(undefined);
  const [modalDescombinarState, setModalDescombinarState] = useState<{
    isOpen: boolean;
    curso: CursoSae | null;
  }>({ isOpen: false, curso: null });

  const handleConfirmarCombinarCursos = async (cursosIdsSeleccionados: string[], nuevoCurso: CursoSae) => {
    await onGuardarCurso(nuevoCurso);

    if (onGuardarAsignacion) {
      const asigsATraspasar = asignaciones.filter(a => a.cursoId && cursosIdsSeleccionados.includes(a.cursoId));
      for (const a of asigsATraspasar) {
        await onGuardarAsignacion({
          ...a,
          cursoId: nuevoCurso.id
        });
      }
    }

    for (const cid of cursosIdsSeleccionados) {
      await onEliminarCurso(cid);
    }

    setCursoSeleccionadoPlan(nuevoCurso.id);
  };

  const handleConfirmarDescombinarCurso = async (cursoCombinadoId: string, cursosSeparados: CursoSae[]) => {
    for (const cs of cursosSeparados) {
      await onGuardarCurso(cs);
    }

    await onEliminarCurso(cursoCombinadoId);

    if (cursosSeparados.length > 0) {
      setCursoSeleccionadoPlan(cursosSeparados[0].id);
    }
  };

  if (!colegio) {
    return (
      <div className="p-8 text-center bg-white rounded-xl border border-slate-200 text-slate-500">
        Selecciona un establecimiento en la barra superior.
      </div>
    );
  }

  // Helper para discriminar si una asignación es de Apoyo PIE (Decreto 170)
  const esApoyoPie = (a: AsignacionHoraria) => {
    const d = docentes.find(doc => doc.id === a.docenteId);
    const esDocDiff = Boolean(d && (
      d.estamento === 'DOCENTE_DIFERENCIAL' ||
      ((d.horasPieTitular || 0) + (d.horasPieContrata || 0) > 0 &&
       (d.horasSubvencionGeneralTitular || 0) + (d.horasSubvencionGeneralContrata || 0) === 0)
    ));
    return (
      esDocDiff ||
      a.tipoApoyo === 'PIE' ||
      Boolean(a.tipoApoyo && a.tipoApoyo.toLowerCase().includes('pie')) ||
      Boolean(a.tipoApoyo && a.tipoApoyo.toLowerCase().includes('recurso')) ||
      Boolean(a.tipoApoyo && a.tipoApoyo.toLowerCase().includes('co-docencia en aula regular')) ||
      Boolean(a.asignatura && a.asignatura.toLowerCase().includes('pie'))
    );
  };

  // Helper para discriminar Co-Docencia no PIE / Agrupaciones Flexibles (independiente de su fuente de financiamiento)
  // En Educación Parvularia (DTO 306), la 2da Educadora complementaria es parte integral de la cobertura curricular
  // y NO debe ser tratada como apoyo prescindible fuera del plan.
  const esCoDocenciaNoPie = (a: AsignacionHoraria) => {
    if (esApoyoPie(a)) return false;
    if (a.esCoDocenciaParvularia) return false;
    return (
      a.esCoDocencia === true ||
      a.esAgrupacionFlexible === true ||
      a.tipoApoyo === 'CO_DOCENCIA' ||
      a.tipoApoyo === 'AGRUPACION_FLEXIBLE' ||
      a.tipoApoyo === 'REFUERZO_AULA' ||
      a.tipoApoyo === 'APOYO_DOCENTE' ||
      (a.tipoApoyo && /agrupaci|co.*docenc|codocenc|refuerzo|apoyo.*doc/i.test(a.tipoApoyo)) ||
      (a.asignatura && /agrupaci/i.test(a.asignatura)) ||
      (a.asignatura && /co.*docenc|codocenc|docenc.*compartida/i.test(a.asignatura) && !a.asignatura.toLowerCase().includes('pie'))
    );
  };

  const cursosMap = useMemo(() => new Map(cursos.map(c => [c.id, c])), [cursos]);
  const asigsByCursoId = useMemo(() => {
    const map = new Map<string, AsignacionHoraria[]>();
    const push = (cid: string, a: AsignacionHoraria) => {
      const list = map.get(cid);
      if (list) list.push(a);
      else map.set(cid, [a]);
    };
    for (const a of asignaciones) {
      if (a.cursoId) {
        push(a.cursoId, a);
      }
      if (a.cursosCompartidosIds && a.cursosCompartidosIds.length > 0) {
        for (const cid of a.cursosCompartidosIds) {
          if (cid && cid !== a.cursoId) {
            push(cid, a);
          }
        }
      }
    }
    return map;
  }, [asignaciones]);

  // Cálculo de disponibilidad y carga horaria de cada docente/asistente (cruzando tope 44h SLEP)
  const disponibilidadDocentes = useMemo(() => {
    const mapa = new Map<
      string,
      {
        horasAsignadas: number;
        horasLibres: number;
        excedeLimite44h: boolean;
        horasTotalesSlep: number;
      }
    >();
    const rbdActual = colegio?.rbd || '';
    for (const d of docentes) {
      const asigsPropias = asignaciones.filter(a => a.docenteId === d.id);
      const asigsCoDoc = asignaciones.filter(a => a.coDocenteId === d.id && a.tieneCoDocente);
      const integral = auditarCargaDocenteIntegral(
        d,
        asigsPropias,
        asigsCoDoc,
        cursosMap,
        colegio?.porcentajePrioritarios || 0,
        colegio?.regimenProporcion
      );
      const evalTerr = evaluarTopeTerritorialDocente({
        run: d.run,
        rbdActual: d.rbd || rbdActual,
        horasContratoActual: d.horasContrato,
        todosLosDocentes: (propsTodosLosDocentes && propsTodosLosDocentes.length > 0) ? propsTodosLosDocentes : docentes,
        todosLosColegios: propsTodosLosColegios || (colegio ? [colegio] : []),
        todasLasAsignaciones: propsTodasLasAsignaciones || asignaciones
      });
      mapa.set(d.id, {
        horasAsignadas: integral.horasComprometidasDocente,
        horasLibres: evalTerr.excedeLimite44h ? 0 : integral.horasLibresDocente,
        excedeLimite44h: evalTerr.excedeLimite44h,
        horasTotalesSlep: evalTerr.horasTotalesSlep
      });
    }
    return mapa;
  }, [docentes, asignaciones, cursosMap, colegio, propsTodosLosDocentes, propsTodosLosColegios, propsTodasLasAsignaciones]);

  const esModoTransversal = cursoSeleccionadoPlan === 'TRANSVERSAL';
  const cursoActivo = esModoTransversal ? null : (cursos.find(c => c.id === cursoSeleccionadoPlan) || cursos[0]);
  const infoPlanActivo = useMemo(() => {
    return resolverPlanCurso(cursoActivo || null, planesDb);
  }, [cursoActivo, planesDb]);

  const slugPlanSegment = (s: string) =>
    s
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '');

  const normEspecialidadTp = (esp?: string | null) => (esp || '').trim().toLowerCase();

  const planColegioExistente = useMemo<PlanEstudioCurricular | null>(() => {
    if (!cursoActivo || !colegio) return null;
    const espSlug = cursoActivo.especialidadTp ? slugPlanSegment(cursoActivo.especialidadTp) : '';
    const regObjetivo = cursoActivo.regimen === 'JEC' ? 'JEC' : 'No JEC';
    return (
      planesDb.find(p => {
        if (p.rbd !== colegio.rbd) return false;
        if (cursoActivo.planEstudioId && p.id === cursoActivo.planEstudioId) return true;
        const mismoNivelRegimen =
          p.nivel.trim().toLowerCase() === cursoActivo.nivel.trim().toLowerCase() &&
          p.regimen === regObjetivo;
        if (!mismoNivelRegimen) return false;
        if (espSlug) {
          return p.id.endsWith(`_${espSlug}`);
        }
        return true;
      }) || null
    );
  }, [planesDb, colegio, cursoActivo]);

  const construirPlanBaseColegio = (): PlanEstudioCurricular | null => {
    if (!cursoActivo || !colegio) return null;
    const regObjetivo: 'JEC' | 'No JEC' = cursoActivo.regimen === 'JEC' ? 'JEC' : 'No JEC';
    const espSlug = cursoActivo.especialidadTp ? slugPlanSegment(cursoActivo.especialidadTp) : '';
    const idBase = planColegioExistente?.id
      ? planColegioExistente.id
      : espSlug
        ? `colegio_${colegio.rbd}_${slugPlanSegment(cursoActivo.nivel)}_${slugPlanSegment(regObjetivo)}_${espSlug}`
        : `colegio_${colegio.rbd}_${slugPlanSegment(cursoActivo.nivel)}_${slugPlanSegment(regObjetivo)}`;

    const asignaturasBase: AsignaturaPlanEstudio[] =
      planColegioExistente && planColegioExistente.asignaturas.length > 0
        ? planColegioExistente.asignaturas.map((a, idx) => ({
            ...a,
            id: a.id || `asig-base-${idx}`
          }))
        : infoPlanActivo.asignaturas.map((a, idx) => ({
            id: `asig-base-${idx}`,
            nombre: a.nombre,
            horasSemanales: a.horas,
            caracter: (a.caracter as any) || 'Obligatoria'
          }));

    const horasLibre =
      planColegioExistente?.horasLibreDisposicion ?? infoPlanActivo.horasLibreDisposicion ?? 0;
    const sumaBase = asignaturasBase.reduce((s, a) => s + (Number(a.horasSemanales) || 0), 0);

    return {
      ...(planColegioExistente || {}),
      id: idBase,
      rbd: colegio.rbd,
      nivel: cursoActivo.nivel,
      regimen: regObjetivo,
      categoria: (planColegioExistente?.categoria || infoPlanActivo.categoria || 'OTRO') as any,
      documento: planColegioExistente?.documento || `Plan Personalizado ${colegio.nombre}`,
      decretoSupremo: planColegioExistente?.decretoSupremo || `Personalizado RBD ${colegio.rbd}`,
      totalHorasSemanalesObligatorias: sumaBase,
      horasLibreDisposicion: horasLibre,
      totalHorasPlan: sumaBase + horasLibre,
      asignaturas: asignaturasBase,
      esPersonalizado: true
    };
  };

  const handleGuardarPlanColegio = async (
    planColegio: PlanEstudioCurricular,
    renombres?: { anterior: string; nuevo: string }[]
  ) => {
    if (!colegio || !cursoActivo) return;
    const espSlug = cursoActivo.especialidadTp ? slugPlanSegment(cursoActivo.especialidadTp) : '';
    const regObjetivo: 'JEC' | 'No JEC' = planColegio.regimen === 'JEC' ? 'JEC' : 'No JEC';
    const planConId: PlanEstudioCurricular =
      planColegio.id && planColegio.id.startsWith(`colegio_${colegio.rbd}_`)
        ? planColegio
        : {
            ...planColegio,
            id: espSlug
              ? `colegio_${colegio.rbd}_${slugPlanSegment(planColegio.nivel)}_${slugPlanSegment(regObjetivo)}_${espSlug}`
              : `colegio_${colegio.rbd}_${slugPlanSegment(planColegio.nivel)}_${slugPlanSegment(regObjetivo)}`
          };

    const guardado = await guardarPlanEstudioColegio(colegio.rbd, planConId);
    await recargarPlanesColegio();

    const cursosMismoNivel = cursos.filter(
      c =>
        c.rbd === colegio.rbd &&
        c.nivel.trim().toLowerCase() === guardado.nivel.trim().toLowerCase() &&
        c.regimen === guardado.regimen &&
        normEspecialidadTp(c.especialidadTp) === normEspecialidadTp(cursoActivo.especialidadTp)
    );
    for (const c of cursosMismoNivel) {
      if (c.planEstudioId !== guardado.id) {
        await onGuardarCurso({ ...c, planEstudioId: guardado.id });
      }
    }

    if (renombres && renombres.length > 0 && onGuardarAsignacion) {
      const idsCursosNivel = new Set(cursosMismoNivel.map(c => c.id));
      for (const r of renombres) {
        const prevNorm = r.anterior.trim().toLowerCase();
        const asigsAfectadas = asignaciones.filter(
          a =>
            a.cursoId &&
            idsCursosNivel.has(a.cursoId) &&
            (a.asignatura || '').trim().toLowerCase() === prevNorm
        );
        for (const a of asigsAfectadas) {
          await onGuardarAsignacion({ ...a, asignatura: r.nuevo });
        }
      }
    }

    if (onSincronizarMalla) {
      await onSincronizarMalla();
    }
  };

  const handleRestaurarPlanOficial = async (planId: string) => {
    if (!colegio) return;
    await eliminarPlanEstudioColegio(colegio.rbd, planId);
    await recargarPlanesColegio();
    for (const c of cursos) {
      if (c.planEstudioId === planId) {
        await onGuardarCurso({ ...c, planEstudioId: undefined });
      }
    }
    if (onSincronizarMalla) {
      await onSincronizarMalla();
    }
  };

  const handleAgregarAsignaturaPlan = async (nueva: AsignaturaInputPlan) => {
    const base = construirPlanBaseColegio();
    if (!base) return;
    const nuevasAsigs: AsignaturaPlanEstudio[] = [
      ...base.asignaturas,
      {
        id: `asig-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        nombre: nueva.nombre.trim(),
        horasSemanales: nueva.horasSemanales,
        caracter: nueva.caracter
      }
    ];
    const suma = nuevasAsigs.reduce((s, a) => s + (Number(a.horasSemanales) || 0), 0);
    const libre = Math.max(0, Number(base.horasLibreDisposicion) || 0);
    await handleGuardarPlanColegio({
      ...base,
      asignaturas: nuevasAsigs,
      totalHorasSemanalesObligatorias: suma,
      totalHorasPlan: suma + libre
    });
  };

  const handleEditarAsignaturaPlan = async (
    idx: number,
    nombreAnterior: string,
    editada: AsignaturaInputPlan
  ) => {
    const base = construirPlanBaseColegio();
    if (!base) return;
    const nuevasAsigs = base.asignaturas.map((a, i) =>
      i === idx
        ? {
            ...a,
            nombre: editada.nombre.trim(),
            horasSemanales: editada.horasSemanales,
            caracter: editada.caracter
          }
        : a
    );
    const suma = nuevasAsigs.reduce((s, a) => s + (Number(a.horasSemanales) || 0), 0);
    const libre = Math.max(0, Number(base.horasLibreDisposicion) || 0);
    const renombres =
      nombreAnterior.trim().toLowerCase() !== editada.nombre.trim().toLowerCase()
        ? [{ anterior: nombreAnterior.trim(), nuevo: editada.nombre.trim() }]
        : undefined;
    await handleGuardarPlanColegio(
      {
        ...base,
        asignaturas: nuevasAsigs,
        totalHorasSemanalesObligatorias: suma,
        totalHorasPlan: suma + libre
      },
      renombres
    );
  };

  const handleEliminarAsignaturaPlan = async (idx: number) => {
    const base = construirPlanBaseColegio();
    if (!base || base.asignaturas.length <= 1) return;
    const nuevasAsigs = base.asignaturas.filter((_, i) => i !== idx);
    const suma = nuevasAsigs.reduce((s, a) => s + (Number(a.horasSemanales) || 0), 0);
    const libre = Math.max(0, Number(base.horasLibreDisposicion) || 0);
    await handleGuardarPlanColegio({
      ...base,
      asignaturas: nuevasAsigs,
      totalHorasSemanalesObligatorias: suma,
      totalHorasPlan: suma + libre
    });
  };

  useEffect(() => {
    setEditandoAsigId(null);
    setAgregandoAsig(false);
    setErrorAsig(null);
  }, [cursoActivo?.id]);

  const resetFormNuevaAsig = () => {
    setAgregandoAsig(false);
    setNuevaAsigNombre('');
    setNuevaAsigDocenteId('');
    setNuevaAsigHoras(2);
    setNuevaAsigAmbito('PLAN_COMUN');
    setErrorAsig(null);
  };

  const handleAgregarAsignacionRegular = async () => {
    if (!cursoActivo || !colegio || !onGuardarAsignacion) return;
    const nombreLimpio = nuevaAsigNombre.trim();
    if (!nombreLimpio) {
      setErrorAsig('Ingresa el nombre de la asignatura.');
      return;
    }
    if (!nuevaAsigDocenteId) {
      setErrorAsig('Selecciona el docente que imparte la asignatura.');
      return;
    }
    const hrs = Number(nuevaAsigHoras);
    if (!Number.isFinite(hrs) || hrs < 0.5 || hrs > 44) {
      setErrorAsig('Las horas aula deben estar entre 0.5 y 44 HA.');
      return;
    }
    setGuardandoAsig(true);
    setErrorAsig(null);
    try {
      const esJec = nuevaAsigAmbito === 'LIBRE_DISPOSICION_JEC';
      const cca = resolverCodigoYAmbitoAsignatura(nombreLimpio, {
        nivelCurso: cursoActivo.nivel,
        esJec,
        ambitoExplicito: nuevaAsigAmbito
      });
      const nuevaAsig: AsignacionHoraria = {
        id: `asig-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        rbd: colegio.rbd,
        periodo: periodoActivo,
        cursoId: cursoActivo.id,
        docenteId: nuevaAsigDocenteId,
        asignatura: nombreLimpio,
        horasPedagogicasAula: hrs,
        esTallerJec: esJec,
        codigoAsignatura: cca.codigo,
        ambitoCurricular: nuevaAsigAmbito
      };
      await onGuardarAsignacion(nuevaAsig);
      resetFormNuevaAsig();
    } catch (e: any) {
      setErrorAsig(e?.message || 'Error al agregar la asignación.');
    } finally {
      setGuardandoAsig(false);
    }
  };

  const iniciarEdicionAsignacionRegular = (a: AsignacionHoraria) => {
    setAgregandoAsig(false);
    setErrorAsig(null);
    setEditandoAsigId(a.id);
    setEditAsigNombre(a.asignatura || '');
    setEditAsigDocenteId(a.docenteId || '');
    setEditAsigHoras(Number(a.horasPedagogicasAula) || 1);
    setEditAsigAmbito(resolverAmbitoAsignacionCurso(a, cursoActivo || null, infoPlanActivo));
  };

  const cancelarEdicionAsignacionRegular = () => {
    setEditandoAsigId(null);
    setErrorAsig(null);
  };

  const handleGuardarEdicionAsignacionRegular = async (asigOriginal: AsignacionHoraria) => {
    if (!onGuardarAsignacion) return;
    const nombreLimpio = editAsigNombre.trim();
    if (!nombreLimpio) {
      setErrorAsig('El nombre de la asignatura no puede estar vacío.');
      return;
    }
    if (!editAsigDocenteId) {
      setErrorAsig('Selecciona el docente asignado.');
      return;
    }
    const hrs = Number(editAsigHoras);
    if (!Number.isFinite(hrs) || hrs < 0.5 || hrs > 44) {
      setErrorAsig('Las horas aula deben estar entre 0.5 y 44 HA.');
      return;
    }
    setGuardandoAsig(true);
    setErrorAsig(null);
    try {
      const esJec = editAsigAmbito === 'LIBRE_DISPOSICION_JEC';
      const cca = resolverCodigoYAmbitoAsignatura(nombreLimpio, {
        nivelCurso: cursoActivo?.nivel,
        esJec,
        ambitoExplicito: editAsigAmbito
      });
      await onGuardarAsignacion({
        ...asigOriginal,
        asignatura: nombreLimpio,
        docenteId: editAsigDocenteId,
        horasPedagogicasAula: hrs,
        esTallerJec: esJec,
        codigoAsignatura: cca.codigo,
        ambitoCurricular: editAsigAmbito
      });
      setEditandoAsigId(null);
    } catch (e: any) {
      setErrorAsig(e?.message || 'Error al guardar los cambios de la asignación.');
    } finally {
      setGuardandoAsig(false);
    }
  };

  const handleEliminarAsignacionRegular = async (a: AsignacionHoraria) => {
    if (!onEliminarAsignacion) return;
    const ok = window.confirm(
      `¿Eliminar la asignación de "${a.asignatura}" (${a.horasPedagogicasAula} HA) de este curso?`
    );
    if (!ok) return;
    setGuardandoAsig(true);
    setErrorAsig(null);
    try {
      await onEliminarAsignacion(a.id);
      if (editandoAsigId === a.id) setEditandoAsigId(null);
    } catch (e: any) {
      setErrorAsig(e?.message || 'Error al eliminar la asignación.');
    } finally {
      setGuardandoAsig(false);
    }
  };

  const esCursoTp = Boolean(
    cursoActivo && (
      esModalidadTp(cursoActivo.nivel) ||
      (cursoActivo.especialidadTp && esModalidadTp(cursoActivo.especialidadTp)) ||
      infoPlanActivo.categoria === 'MEDIA_TP' ||
      /\btp\b/i.test(cursoActivo.nivel) ||
      /t[eé]cnico/i.test(cursoActivo.nivel) ||
      (colegio && /t[eé]cnico|industrial|comercial|polit[eé]cnico|agr[ií]cola/i.test(colegio.nombre) && /^[34]°?\s*medio/i.test(cursoActivo.nivel))
    )
  );
  const planActivo = useMemo(() => {
    if (!cursoActivo) return null;
    if (infoPlanActivo.esPersonalizadoBd) {
      return convertirInfoPlanANivelMineduc(infoPlanActivo, cursoActivo);
    }
    return obtenerPlanPorCurso(cursoActivo.nivel, cursoActivo.regimen, cursoActivo.especialidadTp) ||
      convertirInfoPlanANivelMineduc(infoPlanActivo, cursoActivo);
  }, [cursoActivo, infoPlanActivo]);

  const horasPlanCurso = planActivo ? planActivo.totalHorasPlan : (
    cursoActivo ? calcularHorasPlanCurso(cursoActivo.nivel, cursoActivo.regimen, cursoActivo.especialidadTp) : 30
  );

  const resolverHorasPlanCursoConDb = (c: CursoSae) => {
    const infoPlan = resolverPlanCurso(c, planesDb);
    const plan = infoPlan.esPersonalizadoBd
      ? convertirInfoPlanANivelMineduc(infoPlan, c)
      : (obtenerPlanPorCurso(c.nivel, c.regimen, c.especialidadTp) || convertirInfoPlanANivelMineduc(infoPlan, c));
    const hrsPlan = plan ? plan.totalHorasPlan : calcularHorasPlanCurso(c.nivel, c.regimen, c.especialidadTp);
    return { infoPlan, plan, hrsPlan };
  };

  const es34MedioCurso = useMemo(() => {
    return esCursoNivelMedio34(cursoActivo || null, infoPlanActivo);
  }, [cursoActivo, infoPlanActivo]);

  // Asignaciones transversales / institucionales (sin curso asociado)
  const asignacionesTransversales = useMemo(() => {
    return asignaciones.filter(a => !a.cursoId || a.cursoId === 'TRANSVERSAL' || a.cursoId === 'SIN_CURSO');
  }, [asignaciones]);

  const totalHorasTransversales = asignacionesTransversales.reduce((sum, a) => sum + (a.horasPedagogicasAula || 0), 0);

  const esCursoParvulario = Boolean(cursoActivo && esNivelParvulario(cursoActivo.nivel));

  const mapaParvulario = useMemo(() => {
    if (!colegio) return new Map();
    return calcularEstadoCursosParvularios(
      cursos,
      docentes,
      asignaciones,
      colegio.porcentajePrioritarios || 0,
      colegio.regimenProporcion
    );
  }, [cursos, docentes, asignaciones, colegio]);

  const dotacionParvularia = useMemo(() => {
    if (!esCursoParvulario || !cursoActivo || !colegio) return null;
    return mapaParvulario.get(cursoActivo.id)?.resultado || null;
  }, [esCursoParvulario, cursoActivo, colegio, mapaParvulario]);

  const educadorasSobreasignadasIds = useMemo(() => {
    const set = new Set<string>();
    docentes.forEach(d => {
      const asigsD = asignaciones.filter(a => a.docenteId === d.id);
      const asigsCoD = asignaciones.filter(a => a.coDocenteId === d.id && a.tieneCoDocente);
      if (asigsD.length === 0 && asigsCoD.length === 0) return;
      const audit = auditarCargaDocenteIntegral(
        d,
        asigsD,
        asigsCoD,
        cursosMap,
        colegio?.porcentajePrioritarios || 0,
        colegio?.regimenProporcion
      );
      if (audit.auditDoc?.esInfractorExcesoLectivo || audit.estaSobreasignado) {
        set.add(d.id);
      }
    });
    return set;
  }, [docentes, asignaciones, cursosMap, colegio?.porcentajePrioritarios, colegio?.regimenProporcion]);

  // Asignaciones del curso activo (incluyendo asignaturas compartidas en paralelo con este curso)
  const asignacionesCurso = useMemo(() => {
    if (!cursoActivo) return [];
    return asignaciones.filter(a => {
      const pertenece = a.cursoId === cursoActivo.id || 
        Boolean(a.cursosCompartidosIds && a.cursosCompartidosIds.includes(cursoActivo.id));
      if (!pertenece) return false;
      // Si el curso no es 3° o 4° Medio, descartar inmediatamente cualquier asignación residual de Plan Común Electivo
      if (!es34MedioCurso && /plan com[uú]n electivo/i.test(a.asignatura)) {
        return false;
      }
      return true;
    });
  }, [asignaciones, cursoActivo, es34MedioCurso]);

  // Purga automática proactiva: Si el curso de básica/parvularia ya tenía creada dicha asignatura, eliminarla permanentemente
  React.useEffect(() => {
    if (!cursoActivo || !onEliminarAsignacion) return;
    if (!es34MedioCurso) {
      const invalidas = asignaciones.filter(a => 
        (a.cursoId === cursoActivo.id || (a.cursosCompartidosIds && a.cursosCompartidosIds.includes(cursoActivo.id))) &&
        /plan com[uú]n electivo/i.test(a.asignatura)
      );
      if (invalidas.length > 0) {
        invalidas.forEach(inv => {
          onEliminarAsignacion(inv.id);
        });
      }
    }
  }, [cursoActivo, asignaciones, es34MedioCurso, onEliminarAsignacion]);

  // Solo las horas de Malla Regular y Talleres JEC oficiales del plan suman a la cobertura del plan de estudio (38h/30h)
  // Las horas SEP, Co-Docencia no PIE, Agrupaciones Flexibles, Trabajo Colaborativo y PIE NO suman al plan de estudio del curso
  const asignacionesPlanRegularCurso = useMemo(() => {
    return asignacionesCurso.filter(
      a => !esApoyoPie(a) &&
           !esCoDocenciaNoPie(a) &&
           !a.esTallerSep &&
           a.tipoApoyo !== 'TALLER_SEP' &&
           !a.esTrabajoColaborativo &&
           a.tipoApoyo !== 'TRABAJO_COLABORATIVO'
    );
  }, [asignacionesCurso]);

  const disponibilidadCursoActivo = useMemo(() => {
    return calcularDisponibilidadCurso(cursoActivo || null, infoPlanActivo, asignacionesPlanRegularCurso);
  }, [cursoActivo, infoPlanActivo, asignacionesPlanRegularCurso]);

  // Asignaciones de Co-Docencia No PIE y Agrupaciones Flexibles
  const asignacionesCoDocenciaCurso = useMemo(() => {
    return asignacionesCurso.filter(a => esCoDocenciaNoPie(a));
  }, [asignacionesCurso]);

  // Asignaciones de Apoyo PIE (Decreto 170)
  const asignacionesPieCurso = useMemo(() => {
    return asignacionesCurso.filter(a => esApoyoPie(a));
  }, [asignacionesCurso]);

  // Asignaciones generales de docencia (no PIE)
  const asignacionesDocenciaCurso = useMemo(() => {
    return asignacionesCurso.filter(a => !esApoyoPie(a) && !esCoDocenciaNoPie(a));
  }, [asignacionesCurso]);

  // Sumas del curso activo: La co-docencia y talleres SEP NO inflan el plan de estudio regular
  const totalHorasDocenciaAsignadas = asignacionesPlanRegularCurso.reduce((sum, a) => sum + (a.horasPedagogicasAula || 0), 0);
  const totalHorasCoDocenciaAsignadas = asignacionesCoDocenciaCurso.reduce((sum, a) => sum + (a.horasPedagogicasAula || 0), 0);
  const totalHorasTallerSepAsignadas = asignacionesCurso.filter(a => a.esTallerSep || a.tipoApoyo === 'TALLER_SEP').reduce((sum, a) => sum + (a.horasPedagogicasAula || 0), 0);
  const totalHorasColaborativoAsignadas = asignacionesCurso.filter(a => a.esTrabajoColaborativo || a.tipoApoyo === 'TRABAJO_COLABORATIVO').reduce((sum, a) => sum + (a.horasPedagogicasAula || 0), 0);
  const totalHorasPieAsignadas = asignacionesPieCurso.reduce((sum, a) => sum + obtenerHorasCronologicasExactasAsig(a), 0);

  // Demanda normativa PIE según Decreto 170 y Ord. 2622/2026
  const demandaPieCurso = useMemo(() => {
    if (!cursoActivo) {
      return calcularDemandaNormativaPieCurso(0, 0, true);
    }
    const neet = cursoActivo.alumnosNeet !== undefined ? cursoActivo.alumnosNeet : 5;
    const neep = cursoActivo.alumnosNeep !== undefined ? cursoActivo.alumnosNeep : 2;
    const isJec = cursoActivo.regimen === 'JEC';
    return calcularDemandaNormativaPieCurso(neet, neep, isJec);
  }, [cursoActivo]);

  // Desglose de horas PIE asignadas en este curso por rol
  const desglosePieAsignado = useMemo(() => {
    let dif = 0;
    let pae = 0;
    let colab = 0;

    for (const a of asignacionesPieCurso) {
      const doc = docentes.find(d => d.id === a.docenteId);
      const hrs = obtenerHorasCronologicasExactasAsig(a);
      const tipo = (a.tipoApoyo || '').toLowerCase();

      if (doc?.estamento === 'DOCENTE_DIFERENCIAL' || tipo.includes('diferencial') || tipo.includes('co-docencia')) {
        dif += hrs;
      } else if (doc?.estamento === 'PROFESIONAL_PAE' || tipo.includes('pae') || tipo.includes('clínico') || tipo.includes('clinico') || tipo.includes('fono') || tipo.includes('psico')) {
        pae += hrs;
      } else if (doc?.estamento === 'DOCENTE_AULA' || tipo.includes('colaborativ')) {
        colab += hrs;
      } else {
        dif += hrs;
      }
    }

    return { dif, pae, colab, total: dif + pae + colab };
  }, [asignacionesPieCurso, docentes]);

  // Demanda total calculada de horas aula de todo el colegio (incluye cursos + talleres transversales)
  const totalHorasDemandaColegio = useMemo(() => {
    const sumCursos = cursos.reduce((sum, c) => {
      const { hrsPlan } = resolverHorasPlanCursoConDb(c);
      const horasTalleres = (c.talleresJec || []).reduce((s, t) => s + t.horas, 0);
      return sum + hrsPlan + horasTalleres;
    }, 0);
    return sumCursos + totalHorasTransversales;
  }, [cursos, planesDb, totalHorasTransversales]);

  // Total de horas docencia del plan regular asignadas en todo el colegio (sin inflar con SEP ni Co-Docencia)
  const totalHorasAsignadasDocenciaColegio = asignaciones.filter(a =>
    !esApoyoPie(a) &&
    !esCoDocenciaNoPie(a) &&
    !a.esTallerSep &&
    a.tipoApoyo !== 'TALLER_SEP' &&
    !a.esTrabajoColaborativo &&
    a.tipoApoyo !== 'TRABAJO_COLABORATIVO'
  ).reduce((sum, a) => sum + (a.horasPedagogicasAula || 0), 0);

  const hayFiltrosCursoActivos = busquedaCurso !== '' || filtroCicloCurso !== 'TODOS' || filtroRegimenCurso !== 'TODOS' || filtroCoberturaCurso !== 'TODOS';

  const limpiarFiltrosCurso = () => {
    setBusquedaCurso('');
    setFiltroCicloCurso('TODOS');
    setFiltroRegimenCurso('TODOS');
    setFiltroCoberturaCurso('TODOS');
  };

  // Cursos filtrados por búsqueda y filtros de ciclo / régimen / cobertura
  const cursosFiltrados = cursos.filter(c => {
    const q = busquedaCurso.toLowerCase().trim();
    const matchTexto = q === '' || `${c.nivel} ${c.letra} ${c.especialidadTp || ''}`.toLowerCase().includes(q);

    let matchCiclo = true;
    const n = c.nivel.toLowerCase();
    const esLiceoTp = Boolean(colegio && /t[eé]cnico|industrial|comercial|polit[eé]cnico|agr[ií]cola/i.test(colegio.nombre));
    const esTP = Boolean(
      esModalidadTp(c.nivel) ||
      (c.especialidadTp && esModalidadTp(c.especialidadTp)) ||
      n.includes('tp') ||
      n.includes('técnico') ||
      n.includes('tecnico') ||
      n.includes('profesional') ||
      n.includes('especialidad') ||
      (esLiceoTp && /^[34]°?\s*medio/i.test(c.nivel))
    );

    if (filtroCicloCurso === 'PARVULARIA') {
      matchCiclo = (n.includes('nt1') || n.includes('nt2') || n.includes('kínder') || n.includes('kinder') || ((n.includes('párv') || n.includes('parv')) && !n.includes('medio') && !esTP)) && !esModalidadAdultos(c.nivel) && !esModalidadEspecial(c.nivel);
    } else if (filtroCicloCurso === 'BASICA') {
      matchCiclo = (n.includes('básico') || n.includes('basico') || n.includes('básica') || n.includes('basica')) && !esModalidadAdultos(c.nivel) && !c.esMultigrado && !c.esCombinado && !esModalidadMultigradoOCombinado(c.nivel) && !esModalidadEspecial(c.nivel);
    } else if (filtroCicloCurso === 'MEDIA_HC') {
      matchCiclo = (n.includes('medio') || n.includes('media')) && !esTP && !esModalidadAdultos(c.nivel) && !esModalidadEspecial(c.nivel);
    } else if (filtroCicloCurso === 'MEDIA_TP') {
      matchCiclo = esTP && !esModalidadAdultos(c.nivel) && !esModalidadEspecial(c.nivel);
    } else if (filtroCicloCurso === 'MULTIGRADO_COMBINADO') {
      matchCiclo = Boolean(c.esMultigrado || c.esCombinado || esModalidadMultigradoOCombinado(c.nivel));
    } else if (filtroCicloCurso === 'EPJA') {
      matchCiclo = Boolean(esModalidadAdultos(c.nivel) || c.tipoModalidad?.startsWith('EPJA'));
    } else if (filtroCicloCurso === 'ESPECIAL') {
      matchCiclo = Boolean(esModalidadEspecial(c.nivel) || c.tipoModalidad === 'ESPECIAL' || c.tipoModalidad === 'LABORAL' || esModalidadLaboral(c.nivel));
    }

    const matchRegimen = filtroRegimenCurso === 'TODOS' || c.regimen === filtroRegimenCurso;

    let matchCobertura = true;
    if (filtroCoberturaCurso !== 'TODOS') {
      const { hrsPlan } = resolverHorasPlanCursoConDb(c);
      const asigsDoc = asignaciones.filter(a => 
        (a.cursoId === c.id || (a.cursosCompartidosIds && a.cursosCompartidosIds.includes(c.id))) && 
        !esApoyoPie(a) &&
        !esCoDocenciaNoPie(a) &&
        !a.esTallerSep &&
        a.tipoApoyo !== 'TALLER_SEP' &&
        !a.esTrabajoColaborativo &&
        a.tipoApoyo !== 'TRABAJO_COLABORATIVO'
      );
      const totDocAsig = asigsDoc.reduce((sum, a) => sum + (a.horasPedagogicasAula || 0), 0);

      // Si es curso parvulario, verificar permanencia cubierta usando el motor unificado DTO 306
      const esParvC = esNivelParvulario(c.nivel);
      if (esParvC) {
        const resParv = mapaParvulario.get(c.id)?.resultado;
        const completo = resParv ? resParv.coberturaCompletaPermanencia : false;
        const sobre = resParv ? resParv.minutosCubiertosTotales > resParv.permanenciaMinutos + 30 : false;

        if (filtroCoberturaCurso === 'COMPLETO') matchCobertura = completo && !sobre;
        else if (filtroCoberturaCurso === 'DEFICIT') matchCobertura = !completo;
        else if (filtroCoberturaCurso === 'SOBRE') matchCobertura = sobre;
      } else {
        if (filtroCoberturaCurso === 'COMPLETO') matchCobertura = totDocAsig === hrsPlan;
        else if (filtroCoberturaCurso === 'DEFICIT') matchCobertura = totDocAsig < hrsPlan;
        else if (filtroCoberturaCurso === 'SOBRE') matchCobertura = totDocAsig > hrsPlan;
      }
    }

    return matchTexto && matchCiclo && matchRegimen && matchCobertura;
  });

  return (
    <div className="space-y-6">
      {/* Resumen Superior Compacto */}
      <div className="card-elevated p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-black text-slate-800 dark:text-white flex items-center gap-2">
              <School className="w-4 h-4 text-orange-600" />
              <span>Planes de Estudio & Asignación Curricular</span>
            </h2>
            <span className="px-2 py-0.5 rounded-lg bg-orange-50 border border-orange-200 text-orange-700 text-[11px] font-bold">
              MINEDUC / Multigrado / EPJA / PIE
            </span>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Selecciona un curso a la izquierda para gestionar su plan de estudio obligatorio, co-docencia de inclusión y talleres SEP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 flex items-center gap-2.5">
            <div>
              <div className="text-[10px] uppercase font-bold text-slate-500">Demanda Malla</div>
              <div className="text-sm font-black text-[#002B49] font-mono">
                {totalHorasAsignadasDocenciaColegio} / {totalHorasDemandaColegio} HA ({totalHorasDemandaColegio > 0 ? Math.round((totalHorasAsignadasDocenciaColegio / totalHorasDemandaColegio) * 100) : 0}%)
              </div>
            </div>
          </div>

          {/* Botón Reconciliar / Sincronizar con Nómina Ley */}
          <button
            type="button"
            onClick={() => setModalReconciliarOpen(true)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg shadow-xs transition-all cursor-pointer border ${
              diagSincronizacion && !diagSincronizacion.estaSincronizado
                ? 'bg-amber-500 hover:bg-amber-600 text-white border-amber-600 animate-pulse'
                : 'bg-blue-50 hover:bg-blue-100 text-blue-700 border-blue-200'
            }`}
            title="Sincronizar la Malla Curricular con la última Nómina Ley de docentes"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Sincronizar Nómina</span>
            {diagSincronizacion && (diagSincronizacion.huerfanasCount > 0 || diagSincronizacion.duplicadasCount > 0) && (
              <span className="px-1.5 py-0.2 bg-white text-amber-900 rounded-full text-[10px] font-black">
                {diagSincronizacion.huerfanasCount + diagSincronizacion.duplicadasCount}
              </span>
            )}
          </button>

          {puedeCrearCursos && (
            <>
              <button
                type="button"
                onClick={() => setModalCombinarOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-bold rounded-lg transition-all cursor-pointer"
                title="Combinar dos o más cursos del establecimiento en un aula multigrado/combinada"
              >
                <Layers className="w-3.5 h-3.5 text-indigo-600" />
                <span>Combinar Cursos</span>
              </button>

              <button
                type="button"
                onClick={() => setModalCursoOpen(true)}
                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar Curso</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Banner de Diagnóstico / Alerta Preventiva de Duplicados o Precargas Obsoletas */}
      {diagSincronizacion && !diagSincronizacion.estaSincronizado && (
        <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs animate-in fade-in">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-950">
              <strong className="font-bold block">Discrepancias detectadas con la Nómina Ley:</strong>
              <span>{diagSincronizacion.resumenMensaje} Para evitar duplicación de horas o revisar todo manualmente, puedes sincronizar en 1 clic.</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setModalReconciliarOpen(true)}
            className="shrink-0 px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Reconciliar Ahora</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Columna Izquierda: Lista de Cursos del Colegio con Badges de Docencia y PIE */}
        <div className="lg:col-span-4 xl:col-span-3 card-elevated p-3.5 space-y-2.5 lg:sticky lg:top-28">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-800 flex items-center gap-1.5 truncate">
              <Layers className="w-4 h-4 text-slate-600 shrink-0" />
              <span>Cursos ({cursos.length})</span>
            </h3>
            <div className="flex items-center gap-1.5 shrink-0">
              {puedeCrearCursos && (
                <button
                  type="button"
                  onClick={() => {
                    setCursoInicialCombinar(undefined);
                    setModalCombinarOpen(true);
                  }}
                  className="text-[11px] font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-2 py-0.5 rounded-lg transition-colors flex items-center gap-1 cursor-pointer shadow-2xs"
                  title="Combinar 2 o más cursos creados"
                >
                  <Layers className="w-3 h-3 text-indigo-600" />
                  <span>Combinar</span>
                </button>
              )}
              <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2 py-0.5 rounded-lg">
                {cursosFiltrados.length} visibles
              </span>
            </div>
          </div>

          {/* Panel de Filtros de Cursos */}
          <div className="space-y-2 bg-slate-50/70 p-2.5 rounded-xl border border-slate-200/80">
            {/* Buscador de cursos */}
            <div className="relative">
              <input
                type="text"
                placeholder="Buscar curso (ej: 1° Básico, Multigrado, EPJA)..."
                value={busquedaCurso}
                onChange={e => setBusquedaCurso(e.target.value)}
                className="w-full px-3 pr-7 py-1.5 text-xs border border-slate-200 rounded-lg focus:ring-2 focus:ring-orange-500 focus:bg-white focus:outline-none"
              />
              {busquedaCurso && (
                <button
                  onClick={() => setBusquedaCurso('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-[11px]">
              {/* Ciclo */}
              <select
                value={filtroCicloCurso}
                onChange={(e) => setFiltroCicloCurso(e.target.value as any)}
                className="w-full px-2 py-1 text-[11px] font-semibold border border-slate-200 rounded-lg bg-white text-slate-700 focus:ring-2 focus:ring-orange-500"
              >
                <option value="TODOS">Todos los Ciclos</option>
                <option value="PARVULARIA">Parvularia Regular</option>
                <option value="BASICA">Básica Regular (1°-8°)</option>
                <option value="MEDIA_HC">Media HC Regular</option>
                <option value="MEDIA_TP">Media TP Regular</option>
                <option value="MULTIGRADO_COMBINADO">Multigrado / Combinados</option>
                <option value="EPJA">Adultos (EPJA)</option>
                <option value="ESPECIAL">Educación Especial / Laboral</option>
              </select>

              {/* Régimen */}
              <select
                value={filtroRegimenCurso}
                onChange={(e) => setFiltroRegimenCurso(e.target.value as any)}
                className="w-full px-2 py-1 text-[11px] font-semibold border border-slate-200 rounded-lg bg-white text-slate-700 focus:ring-2 focus:ring-orange-500"
              >
                <option value="TODOS">JEC y No JEC</option>
                <option value="JEC">Solo JEC</option>
                <option value="No JEC">Solo No JEC</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-1.5 pt-1">
              <select
                value={filtroCoberturaCurso}
                onChange={(e) => setFiltroCoberturaCurso(e.target.value as any)}
                className="w-full px-2 py-1 text-[11px] font-semibold border border-slate-200 rounded-lg bg-white text-slate-700 focus:ring-2 focus:ring-orange-500"
              >
                <option value="TODOS">Todas las Coberturas</option>
                <option value="COMPLETO">100% Cubierto</option>
                <option value="DEFICIT">Con Horas Faltantes</option>
                <option value="SOBRE">Con Sobreasignación</option>
              </select>

              {hayFiltrosCursoActivos && (
                <button
                  onClick={limpiarFiltrosCurso}
                  className="shrink-0 px-2 py-1 text-[10px] font-bold text-orange-700 bg-orange-100/70 hover:bg-orange-200/80 rounded-md transition-colors"
                  title="Restablecer filtros"
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="space-y-2 max-h-[580px] overflow-y-auto pr-1">
            {/* Card especial: Talleres Transversales / Institucionales */}
            <div
              onClick={() => setCursoSeleccionadoPlan('TRANSVERSAL')}
              className={`p-3 rounded-xl border text-xs cursor-pointer transition-all space-y-1.5 ${
                cursoSeleccionadoPlan === 'TRANSVERSAL'
                  ? 'border-amber-500 bg-amber-50/60 shadow-sm ring-1 ring-amber-400/30'
                  : 'border-slate-200 bg-amber-50/20 hover:bg-amber-50/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>Talleres Transversales</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-bold">
                    Institucional
                  </span>
                </div>
                <span className="text-[11px] font-extrabold text-amber-700">
                  {totalHorasTransversales} HA
                </span>
              </div>
              <div className="text-[10px] text-slate-500 flex items-center justify-between">
                <span>{asignacionesTransversales.length} taller(es) registrados</span>
                <span className="font-semibold text-slate-600">Sin curso fijo</span>
              </div>
            </div>

            {cursosFiltrados.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-6">No hay cursos registrados o que coincidan con la búsqueda.</p>
            ) : (
              cursosFiltrados.map(c => {
                const isSelected = cursoActivo?.id === c.id;
                const { plan, hrsPlan } = resolverHorasPlanCursoConDb(c);

                // Pre-indexación O(1) por curso: un solo recorrido para Plan Regular, Co-Docencia, SEP y PIE
                const asigsDelCurso = asigsByCursoId.get(c.id) || [];
                const asigsPlanReg: AsignacionHoraria[] = [];
                let totDocPlanAsig = 0;
                let totCoDoc = 0;
                let totSep = 0;
                let totPieAsig = 0;

                for (const a of asigsDelCurso) {
                  const esPie = esApoyoPie(a);
                  const esCoDoc = esCoDocenciaNoPie(a);
                  const esSep = Boolean(a.esTallerSep || a.tipoApoyo === 'TALLER_SEP');
                  const esColab = Boolean(a.esTrabajoColaborativo || a.tipoApoyo === 'TRABAJO_COLABORATIVO');
                  if (!esPie && !esCoDoc && !esSep && !esColab) {
                    asigsPlanReg.push(a);
                    totDocPlanAsig += a.horasPedagogicasAula || 0;
                  }
                  if (a.cursoId === c.id) {
                    if (esCoDoc) totCoDoc += a.horasPedagogicasAula || 0;
                    if (esSep) totSep += a.horasPedagogicasAula || 0;
                    if (esPie) totPieAsig += obtenerHorasCronologicasExactasAsig(a);
                  }
                }

                // Demanda y asignación PIE en este curso
                const cNeet = c.alumnosNeet !== undefined ? c.alumnosNeet : 5;
                const cNeep = c.alumnosNeep !== undefined ? c.alumnosNeep : 2;
                const demPie = calcularDemandaNormativaPieCurso(cNeet, cNeep, c.regimen === 'JEC');

                // Cobertura específica para Educación Parvularia en horas cronológicas (motor unificado DTO 306)
                const esParvC = esNivelParvulario(c.nivel);
                const parvInfo = esParvC && colegio ? (mapaParvulario.get(c.id)?.resultado || null) : null;
                const tieneEducadoraSobreasignada = esParvC && asigsPlanReg.some(a => educadorasSobreasignadasIds.has(a.docenteId));

                const coberturaDocPct = esParvC && parvInfo 
                  ? parvInfo.porcentajeCoberturaPermanencia
                  : (hrsPlan > 0 ? Math.round((totDocPlanAsig / hrsPlan) * 100) : 0);

                const docColor = esParvC && parvInfo
                  ? (tieneEducadoraSobreasignada
                      ? 'text-red-700 bg-red-50 border-red-200'
                      : parvInfo.coberturaCompletaPermanencia
                      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
                      : 'text-amber-700 bg-amber-50 border-amber-200')
                  : (totDocPlanAsig === hrsPlan ? 'text-emerald-700 bg-emerald-50 border-emerald-200' :
                     totDocPlanAsig > hrsPlan ? 'text-red-700 bg-red-50 border-red-200' :
                     'text-amber-700 bg-amber-50 border-amber-200');

                return (
                  <div
                    key={c.id}
                    onClick={() => setCursoSeleccionadoPlan(c.id)}
                    className={`p-3 rounded-xl border text-xs cursor-pointer transition-all space-y-2 ${
                      isSelected
                        ? 'border-orange-500 bg-orange-50/40 shadow-sm ring-1 ring-orange-400/30'
                        : 'border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-bold text-slate-800 flex flex-wrap items-center gap-1.5">
                          <span>{c.nivel} {c.letra}</span>
                          <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 text-slate-600 font-semibold">
                            {c.regimen}
                          </span>
                          {c.esMultigrado || esModalidadMultigradoOCombinado(c.nivel) ? (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-cyan-100 text-cyan-800 font-bold border border-cyan-200">
                              Multigrado
                            </span>
                          ) : null}
                          {c.esCombinado ? (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-purple-100 text-purple-800 font-bold border border-purple-200">
                              Combinado
                            </span>
                          ) : null}
                          {esModalidadAdultos(c.nivel) || c.tipoModalidad?.startsWith('EPJA') ? (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-indigo-100 text-indigo-800 font-bold border border-indigo-200">
                              EPJA
                            </span>
                          ) : null}
                          {plan?.categoria === 'MEDIA_TP' || esModalidadTp(c.nivel) || (c.especialidadTp && esModalidadTp(c.especialidadTp)) || c.nivel.toLowerCase().includes('tp') || c.nivel.toLowerCase().includes('especialidad') ? (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-amber-100 text-amber-800 font-bold border border-amber-200">
                              Técnico-Profesional
                            </span>
                          ) : null}
                          {esModalidadLaboral(c.nivel) || c.tipoModalidad === 'LABORAL' ? (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-100 text-emerald-800 font-bold border border-emerald-200">
                              Nivel Laboral (Dec. 87)
                            </span>
                          ) : ((esModalidadEspecial(c.nivel) || c.tipoModalidad === 'ESPECIAL') && !esModalidadTp(c.nivel) && !c.especialidadTp) ? (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-teal-100 text-teal-800 font-bold border border-teal-200">
                              Educación Especial (Dec. 83)
                            </span>
                          ) : null}
                        </div>
                        <div className="text-[10px] text-slate-500">
                          Matrícula: <strong className="text-slate-700">{c.matriculaProyectada}</strong> est. (Cupo {c.cupoSae})
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        {puedeCrearCursos && ((c.esCombinado || c.tipoModalidad === 'COMBINADO' || (c.gradosCombinados && c.gradosCombinados.length >= 2)) ? (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setModalDescombinarState({ isOpen: true, curso: c });
                            }}
                            title="Descombinar este curso en sus grados individuales"
                            className="text-purple-700 hover:text-purple-900 bg-purple-100/80 hover:bg-purple-200 border border-purple-300 px-2 py-0.5 rounded transition-colors text-[10px] font-bold flex items-center gap-1 shadow-2xs"
                          >
                            <Layers className="w-3 h-3 text-purple-700" />
                            <span>Descombinar</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setCursoInicialCombinar(c.id);
                              setModalCombinarOpen(true);
                            }}
                            title="Combinar este curso con otros cursos del establecimiento"
                            className="text-indigo-600 hover:text-indigo-800 hover:bg-indigo-50 px-1.5 py-0.5 rounded transition-colors text-[10px] font-semibold flex items-center gap-0.5 border border-indigo-200/60"
                          >
                            <Layers className="w-3 h-3 text-indigo-500" />
                            <span>Combinar</span>
                          </button>
                        ))}
                        {puedeEliminarCursos && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (confirm(`¿Eliminar ${c.nivel} ${c.letra} y todas sus asignaciones?`)) {
                                onEliminarCurso(c.id);
                              }
                            }}
                            title="Eliminar curso"
                            className="text-slate-400 hover:text-red-600 p-1 transition-colors rounded hover:bg-red-50"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Badges de Cobertura */}
                    <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100">
                      {/* Badge Docencia Plan Regular / Permanencia Parvularia */}
                      {esParvC && parvInfo ? (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${docColor}`} title={`Permanencia DTO 306: ${parvInfo.minutosCubiertosTotalesTexto} cubiertos de ${parvInfo.permanenciaTexto}`}>
                          <BookOpen className="w-3 h-3" />
                          {tieneEducadoraSobreasignada
                            ? `${parvInfo.minutosCubiertosTotalesTexto} / ${parvInfo.permanenciaTexto} (⚠️ Exceso)`
                            : parvInfo.coberturaCompletaPermanencia
                            ? `✓ ${parvInfo.minutosCubiertosTotalesTexto} / ${parvInfo.permanenciaTexto} (100% Cuadrado)`
                            : `${parvInfo.minutosCubiertosTotalesTexto} / ${parvInfo.permanenciaTexto} (${coberturaDocPct}%)`}
                        </span>
                      ) : (
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold ${docColor}`}>
                          <BookOpen className="w-3 h-3" />
                          {totDocPlanAsig}/{hrsPlan} HA ({coberturaDocPct}%)
                        </span>
                      )}

                      {/* Badge Co-Docencia no PIE */}
                      {totCoDoc > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold text-indigo-700 bg-indigo-50 border-indigo-200">
                          <Users className="w-3 h-3 text-indigo-600" />
                          {totCoDoc}h Co-Doc
                        </span>
                      )}

                      {/* Badge SEP */}
                      {totSep > 0 && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold text-emerald-700 bg-emerald-50 border-emerald-200">
                          <Sparkles className="w-3 h-3 text-emerald-600" />
                          {totSep}h SEP
                        </span>
                      )}

                      {/* Badge PIE */}
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-bold text-purple-700 bg-purple-50 border-purple-200">
                        <ShieldCheck className="w-3 h-3 text-purple-600" />
                        {totPieAsig.toFixed(1)}/{demPie.horasTotalCronologicas.toFixed(1)}h PIE
                      </span>

                      {/* Alumnos NEE */}
                      <span className="text-[10px] font-medium text-slate-500 ml-auto">
                        {cNeet}T • {cNeep}P
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Columna Derecha: Panel Principal del Curso con Subpestañas o Panel de Talleres Transversales */}
        <div className="lg:col-span-8 xl:col-span-9 card-elevated p-4 sm:p-5 space-y-4">
          {cursoSeleccionadoPlan === 'TRANSVERSAL' ? (
            <div className="space-y-6">
              {/* Cabecera de Talleres Transversales */}
              <div className="flex flex-col md:flex-row md:items-start justify-between border-b pb-4 gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 flex items-center gap-1">
                      <Sparkles className="w-3 h-3 text-amber-600" />
                      Nivel Institucional / Extraescolar
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                      Sin Curso Específico
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-slate-800 mt-1">
                    Talleres Institucionales & Transversales
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Talleres extraescolares, robótica, academias, deportes, artes, teatro y refuerzo pedagógico SEP transversal.
                  </p>
                </div>
              </div>

              {/* Métricas de Talleres Transversales */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3.5 bg-amber-50/50 rounded-xl border border-amber-200">
                  <span className="text-[10px] font-bold text-amber-800 uppercase block">Total Horas Transversales</span>
                  <div className="text-xl font-black text-amber-900 mt-1 flex items-baseline gap-1">
                    <span>{totalHorasTransversales}</span>
                    <span className="text-xs font-semibold text-amber-700">HA/sem</span>
                  </div>
                  <span className="text-[10px] text-amber-700 mt-0.5 block">Suman a la demanda del colegio</span>
                </div>

                <div className="p-3.5 bg-emerald-50/50 rounded-xl border border-emerald-200">
                  <span className="text-[10px] font-bold text-emerald-800 uppercase block">Talleres SEP</span>
                  <div className="text-xl font-black text-emerald-900 mt-1 flex items-baseline gap-1">
                    <span>{asignacionesTransversales.filter(a => a.esTallerSep).reduce((s, a) => s + (a.horasPedagogicasAula || 0), 0)}</span>
                    <span className="text-xs font-semibold text-emerald-700">HA/sem</span>
                  </div>
                  <span className="text-[10px] text-emerald-700 mt-0.5 block">Financiamiento SEP / Exento</span>
                </div>

                <div className="p-3.5 bg-blue-50/50 rounded-xl border border-blue-200">
                  <span className="text-[10px] font-bold text-blue-800 uppercase block">Talleres Regulares</span>
                  <div className="text-xl font-black text-blue-900 mt-1 flex items-baseline gap-1">
                    <span>{asignacionesTransversales.filter(a => !a.esTallerSep).reduce((s, a) => s + (a.horasPedagogicasAula || 0), 0)}</span>
                    <span className="text-xs font-semibold text-blue-700">HA/sem</span>
                  </div>
                  <span className="text-[10px] text-blue-700 mt-0.5 block">Subvención General</span>
                </div>
              </div>

              {/* Tabla de Talleres Transversales */}
              <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
                <table className="w-full text-left text-xs text-slate-600">
                  <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[11px] border-b">
                    <tr>
                      <th className="px-4 py-3">Nombre del Taller</th>
                      <th className="px-3 py-3">Docente a Cargo</th>
                      <th className="px-3 py-3 text-center">Horas Pedagógicas</th>
                      <th className="px-3 py-3 text-center">Tipo / Financiamiento</th>
                      <th className="px-4 py-3 text-center">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {asignacionesTransversales.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="p-8 text-center text-slate-400">
                          <p className="font-semibold text-sm">No hay talleres transversales registrados.</p>
                          <p className="text-xs mt-1">Agrega talleres transversales o academias institucionales desde el módulo <strong>Docentes Ley 20.903</strong> (botón <strong>"+ Taller Transversal"</strong>).</p>
                        </td>
                      </tr>
                    ) : (
                      asignacionesTransversales.map(asig => {
                        const doc = docentes.find(d => d.id === asig.docenteId);
                        return (
                          <tr key={asig.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 font-bold text-slate-800">
                              <div className="flex items-center gap-2">
                                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                                <span>{asig.asignatura}</span>
                              </div>
                            </td>
                            <td className="px-3 py-3">
                              {doc ? (
                                <div>
                                  <div className="font-semibold text-slate-800">{doc.nombres} {doc.apellidos}</div>
                                  <div className="text-[10px] text-slate-400 font-mono">{doc.run}</div>
                                </div>
                              ) : (
                                <span className="text-amber-600 italic font-semibold">Sin docente asignado</span>
                              )}
                            </td>
                            <td className="px-3 py-3 text-center font-black text-slate-900 text-sm">
                              {asig.horasPedagogicasAula} HA
                            </td>
                            <td className="px-3 py-3 text-center">
                              {asig.esTallerSep ? (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                                  SEP Extracurricular
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-blue-100 text-blue-800 border border-blue-200">
                                  Regular / Institucional
                                </span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-center text-[10px] text-slate-400">
                              Solo lectura
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-start gap-2">
                <Sparkles className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>
                  <strong>Cálculo Automático en Planta & Carga Horaria:</strong> Cada taller transversal se contabiliza automáticamente en la carga del docente asignado, se valida contra las tablas MINEDUC de la Ley 20.903 y se agrega a la demanda global del establecimiento.
                </span>
              </div>
            </div>
          ) : cursoActivo && planActivo ? (
            <div>
              {/* Cabecera del Curso Activo */}
              <div className="flex flex-col md:flex-row md:items-start justify-between border-b pb-4 gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-orange-600 bg-orange-50 px-2 py-0.5 rounded border border-orange-200">
                      {planActivo.nivel} ({cursoActivo.regimen})
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      Proporción: {cursoActivo.regimenProporcion === '60_40' ? '60/40' : '65/35'}
                    </span>
                    <button
                      onClick={() => {
                        setEditNeet(cursoActivo.alumnosNeet !== undefined ? cursoActivo.alumnosNeet : 5);
                        setEditNeep(cursoActivo.alumnosNeep !== undefined ? cursoActivo.alumnosNeep : 2);
                        setModalNeeOpen(true);
                      }}
                      className="text-[10px] font-bold uppercase tracking-wider text-purple-700 bg-purple-50 hover:bg-purple-100 px-2 py-0.5 rounded border border-purple-200 flex items-center gap-1 transition-colors"
                      title="Editar cupos PIE del curso"
                    >
                      <Users className="w-3 h-3" />
                      PIE: {cursoActivo.alumnosNeet || 0} NEET / {cursoActivo.alumnosNeep || 0} NEEP
                      <Edit2 className="w-2.5 h-2.5 ml-0.5 text-purple-500" />
                    </button>
                    {(cursoActivo.esCombinado || cursoActivo.tipoModalidad === 'COMBINADO' || (cursoActivo.gradosCombinados && cursoActivo.gradosCombinados.length >= 2)) && (
                      <button
                        type="button"
                        onClick={() => setModalDescombinarState({ isOpen: true, curso: cursoActivo })}
                        className="text-[10px] font-bold uppercase tracking-wider text-purple-700 bg-purple-100/70 hover:bg-purple-200/80 px-2 py-0.5 rounded border border-purple-300 flex items-center gap-1 transition-colors"
                        title="Descombinar este curso en grados individuales"
                      >
                        <Layers className="w-3 h-3 text-purple-600" />
                        <span>Descombinar Curso</span>
                      </button>
                    )}
                  </div>

                  <h3 className="text-xl font-black text-slate-800 mt-1">
                    {cursoActivo.nivel} {cursoActivo.letra}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Plan MINEDUC: {horasPlanCurso} HA | Matrícula: {cursoActivo.matriculaProyectada} estudiantes | Aforo SAE: {cursoActivo.cupoSae}
                  </p>

                  {esCursoTp && (
                    <div className="mt-2.5 p-2.5 bg-orange-50/90 rounded-xl border border-orange-200/80 flex flex-wrap items-center gap-2.5">
                      <div className="flex items-center gap-1.5 text-xs font-bold text-orange-950">
                        <Wrench className="w-3.5 h-3.5 text-orange-600" />
                        <span>Especialidad TP:</span>
                      </div>
                      <select
                        value={cursoActivo.especialidadTp || cursoActivo.nivel}
                        onChange={(e) => {
                          const nuevaEsp = e.target.value;
                          onGuardarCurso({
                            ...cursoActivo,
                            especialidadTp: nuevaEsp,
                            nivel: nuevaEsp
                          });
                        }}
                        className="px-2.5 py-1 text-xs font-semibold bg-white border border-orange-300 rounded-lg text-slate-800 focus:ring-2 focus:ring-orange-500 max-w-md truncate"
                      >
                        <option value="">-- Seleccionar Especialidad Oficial MINEDUC --</option>
                        {NIVELES_TP_ESPECIALIDADES.map((tp) => (
                          <option key={tp} value={tp}>
                            {tp}
                          </option>
                        ))}
                      </select>
                      {(!cursoActivo.especialidadTp && (cursoActivo.nivel.includes('Técnico-Profesional') || cursoActivo.nivel.toLowerCase().includes('tp'))) && (
                        <span className="text-[11px] font-bold text-orange-700">
                          ⚠️ Asigna una especialidad para ver los módulos técnicos de 42 HA.
                        </span>
                      )}
                    </div>
                  )}

                  {dotacionParvularia && (
                    <div className="mt-2.5 p-3.5 bg-gradient-to-r from-teal-50/95 via-emerald-50/90 to-teal-50/95 rounded-2xl border border-teal-200/90 shadow-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-teal-200/70 pb-2">
                        <div className="flex items-center gap-2">
                          <span className="p-1.5 bg-teal-600 text-white rounded-lg shadow-xs">
                            <GraduationCap className="w-4 h-4" />
                          </span>
                          <div>
                            <h4 className="text-xs font-black text-teal-950 uppercase tracking-wide">
                              Normativa Educación Parvularia (DTO 306/2007 & Ley 20.903)
                            </h4>
                            <p className="text-[11px] text-teal-700 font-medium">
                              Permanencia: <strong>{dotacionParvularia.permanenciaTexto}</strong> (60 min/hora) | Régimen: <strong>{dotacionParvularia.regimenNormativoProporcion === '60_40' ? '60/40 (Vulnerable ≥ 60% Prioritarios)' : '65/35'}</strong>
                            </p>
                          </div>
                        </div>
                        {dotacionParvularia.horasContratoSegundaEducadoraRestante > 0 && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold bg-teal-100 text-teal-900 rounded-xl border border-teal-200">
                            Requiere 2da Educadora ({dotacionParvularia.minutosDeficitRestanteTexto} aula / {dotacionParvularia.horasContratoSegundaEducadoraRestante}h contrato — gestionar en Docentes Ley 20.903)
                          </span>
                        )}
                      </div>

                      {/* Barra de Progreso de Permanencia en Tiempo Real */}
                      <div className="mt-2.5 p-2 bg-white/70 rounded-xl border border-teal-100 space-y-1.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-teal-900">
                            Cobertura de Permanencia: <strong className="text-teal-700">{dotacionParvularia.minutosCubiertosTotalesTexto}</strong> de {dotacionParvularia.permanenciaTexto}
                          </span>
                          <span className="font-extrabold text-teal-800">
                            {dotacionParvularia.porcentajeCoberturaPermanencia}%
                          </span>
                        </div>
                        <div className="w-full bg-slate-200 h-2.5 rounded-full overflow-hidden flex">
                          <div 
                            className="bg-teal-600 h-full transition-all duration-300"
                            style={{ width: `${Math.min(100, Math.round((dotacionParvularia.minutosAsignadosTitular / dotacionParvularia.permanenciaMinutos) * 100))}%` }}
                            title={`Titular: ${dotacionParvularia.minutosAsignadosTitularTexto}`}
                          />
                          <div 
                            className="bg-indigo-500 h-full transition-all duration-300"
                            style={{ width: `${Math.min(100 - Math.min(100, Math.round((dotacionParvularia.minutosAsignadosTitular / dotacionParvularia.permanenciaMinutos) * 100)), Math.round((dotacionParvularia.minutosAsignadosSegundaEducadora / dotacionParvularia.permanenciaMinutos) * 100))}%` }}
                            title={`2da Educadora: ${dotacionParvularia.minutosAsignadosSegundaTexto}`}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500 pt-0.5">
                          <span>🟢 Titular asignada: <strong>{dotacionParvularia.minutosAsignadosTitularTexto}</strong> (Tope disp: {dotacionParvularia.minutosAulaTitularTexto})</span>
                          <span>🟣 2da Educadora asignada: <strong>{dotacionParvularia.minutosAsignadosSegundaTexto}</strong></span>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-2.5 text-center">
                        <div className="bg-white/85 p-2 rounded-xl border border-teal-100">
                          <span className="block text-[10px] uppercase font-bold text-slate-500">Permanencia Niños</span>
                          <span className="text-sm font-black text-slate-800">{dotacionParvularia.permanenciaTexto}</span>
                        </div>
                        <div className="bg-white/85 p-2 rounded-xl border border-teal-100">
                          <span className="block text-[10px] uppercase font-bold text-slate-500">Aula Educadora Titular</span>
                          <span className="text-sm font-black text-teal-700">{dotacionParvularia.minutosAulaTitularTexto}</span>
                        </div>
                        <div className={`p-2 rounded-xl border ${dotacionParvularia.minutosDeficitRestante > 0 ? 'bg-amber-50/95 border-amber-300' : 'bg-emerald-50/95 border-emerald-300'}`}>
                          <span className="block text-[10px] uppercase font-bold text-slate-500">Déficit Restante en Vivo</span>
                          <span className={`text-sm font-black ${dotacionParvularia.minutosDeficitRestante > 0 ? 'text-amber-800' : 'text-emerald-700'}`}>
                            {dotacionParvularia.minutosDeficitRestanteTexto}
                          </span>
                        </div>
                        <div className="bg-white/85 p-2 rounded-xl border border-teal-100">
                          <span className="block text-[10px] uppercase font-bold text-slate-500">2da Educadora Restante</span>
                          <span className={`text-sm font-black ${dotacionParvularia.horasContratoSegundaEducadoraRestante > 0 ? 'text-indigo-700' : 'text-emerald-700'}`}>
                            {dotacionParvularia.horasContratoSegundaEducadoraRestante > 0 ? `${dotacionParvularia.horasContratoSegundaEducadoraRestante} hrs contrato` : '✓ Cuadrado'}
                          </span>
                        </div>
                      </div>

                      {dotacionParvularia.requiereTecnicoParvuloDto315 && (
                        <div className="mt-2 text-[11px] text-teal-900 flex items-center gap-1.5 font-medium bg-teal-100/70 px-2.5 py-1 rounded-lg">
                          <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                          <span>Exigencia Coeficiente Técnico (DTO 315/2010): Requiere obligatoriamente 1 Técnico en Educación Parvularia (TEP) por matrícula &gt; 15.</span>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Parámetros del Curso (Jornada y Proporción Docente) */}
                  <div className="flex flex-wrap items-center gap-3 mt-3 pt-3 border-t border-slate-100">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
                      <span className="font-bold text-slate-600">Jornada:</span>
                      <span className={`font-extrabold ${cursoActivo.regimen === 'JEC' ? 'text-orange-700' : 'text-slate-800'}`}>
                        {`${cursoActivo.regimen === 'JEC' ? 'JEC' : 'No JEC'} (${horasPlanCurso}h)`}
                      </span>
                    </div>

                    {puedeEditarProporcion ? (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-bold text-slate-600">Régimen Docente:</span>
                        <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                          <button
                            type="button"
                            onClick={() => onGuardarCurso({ ...cursoActivo, regimenProporcion: '65_35' })}
                            className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer ${
                              (cursoActivo.regimenProporcion || '65_35') === '65_35'
                                ? 'bg-blue-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            65/35 (Estándar)
                          </button>
                          <button
                            type="button"
                            onClick={() => onGuardarCurso({ ...cursoActivo, regimenProporcion: '60_40' })}
                            className={`px-2.5 py-1 text-[11px] font-bold rounded-md transition-all cursor-pointer ${
                              cursoActivo.regimenProporcion === '60_40'
                                ? 'bg-purple-600 text-white shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            60/40 (Vulnerabilidad)
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-50 border border-slate-200 text-[11px]">
                        <span className="font-bold text-slate-600">Régimen Docente:</span>
                        <span className={`font-extrabold ${cursoActivo.regimenProporcion === '60_40' ? 'text-purple-700' : 'text-blue-700'}`}>
                          {cursoActivo.regimenProporcion === '60_40' ? '60/40 (Vulnerabilidad)' : '65/35 (Estándar)'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Resumen Indicador de Cobertura del Curso */}
                <div className="bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-right min-w-[200px] flex-shrink-0">
                  {dotacionParvularia ? (
                    <>
                      <div className="text-[10px] uppercase font-bold text-teal-700">Permanencia Niños (DTO 306)</div>
                      <div className="text-2xl font-black text-[#002B49] flex items-center gap-1 justify-end">
                        <span>{dotacionParvularia.minutosCubiertosTotalesTexto}</span>
                        <span className="text-slate-400 text-sm font-bold">/ {dotacionParvularia.permanenciaTexto}</span>
                      </div>
                      <div className={`text-[11px] font-bold mt-0.5 ${
                        dotacionParvularia.coberturaCompletaPermanencia ? 'text-emerald-600' : 'text-amber-600'
                      }`}>
                        {dotacionParvularia.coberturaCompletaPermanencia
                          ? '✓ Permanencia 100% Cubierta'
                          : `Faltan ${dotacionParvularia.minutosDeficitRestanteTexto} (${dotacionParvularia.porcentajeCoberturaPermanencia}%)`}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="text-[10px] uppercase font-bold text-slate-500">Plan de Estudio (Malla + JEC)</div>
                      <div className="text-2xl font-black text-[#002B49] flex items-center gap-1 justify-end">
                        <span>{totalHorasDocenciaAsignadas}</span>
                        <span className="text-slate-400 text-sm font-bold">/ {horasPlanCurso} HA</span>
                      </div>
                      <div className={`text-[11px] font-bold mt-0.5 ${
                        totalHorasDocenciaAsignadas === horasPlanCurso ? 'text-emerald-600' :
                        totalHorasDocenciaAsignadas > horasPlanCurso ? 'text-red-600' : 'text-amber-600'
                      }`}>
                        {totalHorasDocenciaAsignadas === horasPlanCurso ? '✓ Plan 100% Cubierto' :
                         totalHorasDocenciaAsignadas > horasPlanCurso ? `⚠️ Exceso de ${totalHorasDocenciaAsignadas - horasPlanCurso} HA` :
                         `Faltan ${horasPlanCurso - totalHorasDocenciaAsignadas} HA`}
                      </div>
                    </>
                  )}
                  {(totalHorasCoDocenciaAsignadas > 0 || totalHorasTallerSepAsignadas > 0 || totalHorasColaborativoAsignadas > 0) && (
                    <div className="text-[10px] text-slate-500 mt-1 pt-1 border-t border-slate-200 flex justify-end gap-2 flex-wrap">
                      {totalHorasCoDocenciaAsignadas > 0 && (
                        <span className="text-indigo-700 font-semibold">+{totalHorasCoDocenciaAsignadas} HA Co-Docencia (Exenta de Plan)</span>
                      )}
                      {totalHorasTallerSepAsignadas > 0 && (
                        <span className="text-emerald-700 font-semibold">+{totalHorasTallerSepAsignadas} HA SEP (Exenta de Plan)</span>
                      )}
                      {totalHorasColaborativoAsignadas > 0 && (
                        <span className="text-purple-700 font-semibold">+{totalHorasColaborativoAsignadas} HA Colab (Exenta)</span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Selector de Subpestañas del Curso */}
              <div className="flex border-b border-slate-200 mt-2">
                <button
                  type="button"
                  onClick={() => setTabCurso('docencia')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
                    tabCurso === 'docencia'
                      ? 'border-orange-600 text-orange-600 bg-orange-50/50'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <BookOpen className="w-4 h-4" />
                  <span>
                    {esCursoParvulario && dotacionParvularia
                      ? `Docencia de Aula & Permanencia (${dotacionParvularia.minutosCubiertosTotalesTexto} / ${dotacionParvularia.permanenciaTexto})`
                      : `Docencia de Aula (${totalHorasDocenciaAsignadas}/${horasPlanCurso} HA)`}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTabCurso('codocencia')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
                    tabCurso === 'codocencia'
                      ? 'border-indigo-600 text-indigo-700 bg-indigo-50/50'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <Users className="w-4 h-4 text-indigo-600" />
                  <span>Co-Docencia & Agrupaciones ({totalHorasCoDocenciaAsignadas} HA)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTabCurso('pie')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
                    tabCurso === 'pie'
                      ? 'border-purple-600 text-purple-700 bg-purple-50/50'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 text-purple-600" />
                  <span>Apoyo PIE ({totalHorasPieAsignadas.toFixed(1)}/{demandaPieCurso.horasTotalCronologicas.toFixed(1)} hrs)</span>
                </button>

                <button
                  type="button"
                  onClick={() => setTabCurso('malla')}
                  className={`flex items-center gap-2 px-4 py-2.5 text-xs font-bold border-b-2 transition-all ${
                    tabCurso === 'malla'
                      ? 'border-blue-600 text-blue-700 bg-blue-50/50'
                      : 'border-transparent text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                  }`}
                >
                  <BookCheck className="w-4 h-4" />
                  <span>Malla Oficial MINEDUC</span>
                </button>
              </div>

              {/* ========================================================= */}
              {/* SUBPESTAÑA 1: DOCENCIA DE AULA CURRICULAR REGULAR         */}
              {/* ========================================================= */}
              {tabCurso === 'docencia' && (
                <div className="space-y-4 pt-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-orange-50/60 p-3 rounded-lg border border-orange-100">
                    <div>
                      <h4 className="text-xs font-bold text-orange-950">Malla Curricular y Cobertura del Curso</h4>
                      <p className="text-[11px] text-orange-800/80">
                        {puedePersonalizarPlan ? (
                          <>
                            Visualiza, agrega, edita o elimina asignaturas y asignaciones de este curso directamente aquí o en <strong>Docentes Ley 20.903</strong>.
                          </>
                        ) : (
                          <>
                            Visualiza la cobertura horaria del plan de estudio de este curso. La asignación de docentes se realiza en <strong>Docentes Ley 20.903</strong>.
                          </>
                        )}
                      </p>
                    </div>

                    {puedePersonalizarPlan && (
                      <div className="flex flex-wrap items-center gap-2">
                        {onGuardarAsignacion && (
                          <button
                            type="button"
                            disabled={guardandoAsig}
                            onClick={() => {
                              setEditandoAsigId(null);
                              setErrorAsig(null);
                              setAgregandoAsig(prev => !prev);
                            }}
                            className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all whitespace-nowrap cursor-pointer disabled:opacity-50"
                            title="Agregar una nueva asignación de asignatura a este curso"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Agregar Asignación</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setModalPersonalizarPlanOpen(true)}
                          className="flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-lg shadow-xs transition-all whitespace-nowrap cursor-pointer"
                          title="Crear asignaturas o personalizar las horas del plan exclusivamente para este establecimiento"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>Editar Asignaturas del Plan</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Autocompletado con las asignaturas del plan del curso */}
                  <datalist id="asigs-plan-curso-activa">
                    {Array.from(new Set(infoPlanActivo.asignaturas.map(x => x.nombre))).map(nombre => (
                      <option key={nombre} value={nombre} />
                    ))}
                  </datalist>

                  {errorAsig && (
                    <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
                      {errorAsig}
                    </div>
                  )}

                  {puedePersonalizarPlan && agregandoAsig && (
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2.5">
                      <div className="text-xs font-bold text-emerald-950 flex items-center gap-1.5">
                        <Plus className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Agregar Nueva Asignación de Asignatura a {cursoActivo?.nivel} {cursoActivo?.letra}</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          list="asigs-plan-curso-activa"
                          value={nuevaAsigNombre}
                          onChange={e => {
                            const val = e.target.value;
                            setNuevaAsigNombre(val);
                            setErrorAsig(null);
                            const matchDisp = disponibilidadCursoActivo.todas.find(
                              d => d.nombre.trim().toLowerCase() === val.trim().toLowerCase()
                            );
                            if (matchDisp) {
                              setNuevaAsigHoras(
                                matchDisp.horasDisponibles > 0 ? matchDisp.horasDisponibles : matchDisp.horasPlan
                              );
                            }
                            if (val.trim()) {
                              const sug = resolverCodigoYAmbitoAsignatura(val, {
                                nivelCurso: cursoActivo?.nivel
                              });
                              if (sug.ambito === 'LIBRE_DISPOSICION_JEC' && !infoPlanActivo.esJec) {
                                setNuevaAsigAmbito('PLAN_COMUN');
                              } else {
                                setNuevaAsigAmbito(sug.ambito);
                              }
                            }
                          }}
                          disabled={guardandoAsig}
                          placeholder="Asignatura (ej: Matemática, Taller...)"
                          className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                        <select
                          value={nuevaAsigDocenteId}
                          onChange={e => {
                            setNuevaAsigDocenteId(e.target.value);
                            setErrorAsig(null);
                          }}
                          disabled={guardandoAsig}
                          className="sm:col-span-4 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        >
                          <option value="">— Seleccionar docente —</option>
                          {docentesOrdenados.map(d => {
                            const dispD = disponibilidadDocentes.get(d.id);
                            return (
                              <option key={d.id} value={d.id}>
                                {d.nombres} {d.apellidos} — Contrato {d.horasContrato}h (Libres: {dispD?.horasLibres ?? d.horasContrato}h)
                              </option>
                            );
                          })}
                        </select>
                        <input
                          type="number"
                          min={0.5}
                          max={44}
                          step={0.5}
                          value={nuevaAsigHoras}
                          onChange={e => setNuevaAsigHoras(Number(e.target.value))}
                          disabled={guardandoAsig}
                          className="sm:col-span-1 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-center font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          title="Horas pedagógicas aula (HA)"
                        />
                        <select
                          value={nuevaAsigAmbito}
                          onChange={e => setNuevaAsigAmbito(e.target.value as AmbitoCurricular)}
                          disabled={guardandoAsig}
                          className="sm:col-span-2 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-500"
                          title="Tipo / Ámbito curricular"
                        >
                          <option value="PLAN_COMUN">Plan Común</option>
                          <option value="PLAN_COMUN_ELECTIVO">Plan Común Electivo</option>
                          <option value="DIFERENCIADA_HC">Plan Diferenciado HC</option>
                          <option value="DIFERENCIADA_TP">Plan Diferenciado TP</option>
                          <option value="DIFERENCIADA_ART">Plan Diferenciado Artístico</option>
                          {infoPlanActivo.esJec && (
                            <option value="LIBRE_DISPOSICION_JEC">Libre Disp. JEC</option>
                          )}
                          <option value="PERSONALIZADA">Personalizada</option>
                        </select>
                        <div className="sm:col-span-1 flex items-center gap-1 justify-end">
                          <button
                            type="button"
                            disabled={guardandoAsig}
                            onClick={handleAgregarAsignacionRegular}
                            className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors disabled:opacity-50"
                            title="Guardar asignación"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={guardandoAsig}
                            onClick={resetFormNuevaAsig}
                            className="p-1.5 text-slate-500 hover:text-slate-800 bg-white border border-slate-300 rounded-lg transition-colors"
                            title="Cancelar"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Tabla de Asignaciones de Aula Regular */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs text-slate-600">
                      <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[10px] border-b">
                        <tr>
                          <th className="px-4 py-2.5">Asignatura</th>
                          <th className="px-4 py-2.5">Docente Asignado</th>
                          <th className="px-4 py-2.5 text-center">{esCursoParvulario ? 'Horas Aula (60m)' : 'Horas Aula (HA)'}</th>
                          <th className="px-4 py-2.5 text-center">Tipo / Ámbito</th>
                          <th className="px-4 py-2.5 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {asignacionesPlanRegularCurso.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-6 text-center text-slate-400 italic">
                              No hay docentes asignados a este curso aún.{' '}
                              {puedePersonalizarPlan && onGuardarAsignacion
                                ? 'Usa el botón "Agregar Asignación" o gestiona las cargas desde Docentes Ley 20.903.'
                                : <>Las asignaciones docentes se gestionan desde el módulo <strong>Docentes Ley 20.903</strong>.</>}
                            </td>
                          </tr>
                        ) : (
                          asignacionesPlanRegularCurso.map(a => {
                            const doc = docentes.find(d => d.id === a.docenteId);
                            const disp = doc ? disponibilidadDocentes.get(doc.id) : null;
                            const esDocParv = Boolean(doc && esDocenteEducadoraParvulos(doc));
                            const editandoEsta = puedePersonalizarPlan && editandoAsigId === a.id;

                            return (
                              <tr key={a.id} className={editandoEsta ? 'bg-orange-50/40' : 'hover:bg-slate-50/70'}>
                                <td className="px-4 py-2.5 font-medium text-slate-800">
                                  {editandoEsta ? (
                                    <input
                                      type="text"
                                      list="asigs-plan-curso-activa"
                                      value={editAsigNombre}
                                      onChange={e => {
                                        setEditAsigNombre(e.target.value);
                                        setErrorAsig(null);
                                      }}
                                      onKeyDown={e => {
                                        if (e.key === 'Enter') {
                                          e.preventDefault();
                                          handleGuardarEdicionAsignacionRegular(a);
                                        } else if (e.key === 'Escape') {
                                          cancelarEdicionAsignacionRegular();
                                        }
                                      }}
                                      disabled={guardandoAsig}
                                      className="w-full min-w-[160px] px-2.5 py-1 text-xs bg-white border border-orange-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                                    />
                                  ) : (
                                    <div className="flex items-center gap-2">
                                      <BookOpen className="w-3.5 h-3.5 text-orange-600 flex-shrink-0" />
                                      <span>{a.asignatura}</span>
                                    </div>
                                  )}
                                  {a.cursosCompartidosIds && a.cursosCompartidosIds.length > 0 && (
                                    <div className="mt-0.5">
                                      <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                        <span>🤝 Electivo compartido en paralelo con:</span>
                                        <span className="font-extrabold">
                                          {(a.cursosCompartidosIds || [])
                                            .map(id => cursosMap.get(id))
                                            .filter((c): c is CursoSae => Boolean(c))
                                            .map(c => `${c.nivel} ${c.letra}`)
                                            .join(', ')}
                                        </span>
                                      </span>
                                    </div>
                                  )}
                                  {a.cursoId !== cursoActivo?.id && (() => {
                                    const cursoOrigen = a.cursoId ? cursosMap.get(a.cursoId) : undefined;
                                    return (
                                      <div className="mt-0.5">
                                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                          <span>🤝 Vinculado desde {cursoOrigen?.nivel} {cursoOrigen?.letra}</span>
                                        </span>
                                      </div>
                                    );
                                  })()}
                                </td>
                                <td className="px-4 py-2.5">
                                  {editandoEsta ? (
                                    <select
                                      value={editAsigDocenteId}
                                      onChange={e => {
                                        setEditAsigDocenteId(e.target.value);
                                        setErrorAsig(null);
                                      }}
                                      disabled={guardandoAsig}
                                      className="w-full min-w-[200px] px-2 py-1 text-xs bg-white border border-orange-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                                    >
                                      <option value="">— Seleccionar docente —</option>
                                      {docentesOrdenados.map(d => {
                                        const dispD = disponibilidadDocentes.get(d.id);
                                        return (
                                          <option key={d.id} value={d.id}>
                                            {d.nombres} {d.apellidos} ({d.horasContrato}h • Lib: {dispD?.horasLibres ?? d.horasContrato}h)
                                          </option>
                                        );
                                      })}
                                    </select>
                                  ) : doc ? (
                                    <div>
                                      <div className="font-bold text-slate-800">{doc.nombres} {doc.apellidos}</div>
                                      <div className="text-[10px] text-slate-500">
                                        RUN: {doc.run} • Contrato: {doc.horasContrato}h (Asig: {disp?.horasAsignadas || 0}h)
                                      </div>
                                      {disp?.excedeLimite44h && (
                                        <span className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                                          ⚠ Excede 44h SLEP ({disp.horasTotalesSlep}h)
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-red-500 italic">Docente no encontrado (ID: {a.docenteId})</span>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-center font-bold text-slate-800">
                                  {editandoEsta ? (
                                    <input
                                      type="number"
                                      min={0.5}
                                      max={44}
                                      step={0.5}
                                      value={editAsigHoras}
                                      onChange={e => setEditAsigHoras(Number(e.target.value))}
                                      disabled={guardandoAsig}
                                      className="w-16 px-2 py-1 text-xs bg-white border border-orange-300 rounded-md text-center font-bold focus:outline-none focus:ring-2 focus:ring-orange-500"
                                    />
                                  ) : (
                                    `${a.horasPedagogicasAula} ${esCursoParvulario && esDocParv ? 'h (60m)' : 'HA'}`
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-center">
                                  {editandoEsta ? (
                                    <select
                                      value={editAsigAmbito}
                                      onChange={e => setEditAsigAmbito(e.target.value as AmbitoCurricular)}
                                      disabled={guardandoAsig}
                                      className="px-2 py-1 text-[11px] bg-white border border-orange-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                                      title="Tipo / Ámbito curricular"
                                    >
                                      <option value="PLAN_COMUN">Plan Común</option>
                                      <option value="PLAN_COMUN_ELECTIVO">Plan Común Electivo</option>
                                      <option value="DIFERENCIADA_HC">Plan Diferenciado HC</option>
                                      <option value="DIFERENCIADA_TP">Plan Diferenciado TP</option>
                                      <option value="DIFERENCIADA_ART">Plan Diferenciado Artístico</option>
                                      {infoPlanActivo.esJec && (
                                        <option value="LIBRE_DISPOSICION_JEC">Libre Disp. JEC</option>
                                      )}
                                      <option value="PERSONALIZADA">Personalizada</option>
                                    </select>
                                  ) : (() => {
                                    const ambitoReal = resolverAmbitoAsignacionCurso(
                                      a,
                                      cursoActivo || null,
                                      infoPlanActivo
                                    );
                                    const meta = AMBITOS_CURRICULARES_META[ambitoReal];
                                    return (
                                      <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-bold whitespace-nowrap ${meta.badgeClass}`}>
                                        {meta.label}
                                      </span>
                                    );
                                  })()}
                                </td>
                                <td className="px-4 py-2.5 text-right whitespace-nowrap">
                                  {puedePersonalizarPlan ? (
                                    editandoEsta ? (
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          disabled={guardandoAsig}
                                          onClick={() => handleGuardarEdicionAsignacionRegular(a)}
                                          className="p-1 text-emerald-700 hover:bg-emerald-50 rounded transition-colors disabled:opacity-50"
                                          title="Guardar cambios"
                                        >
                                          <Check className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={guardandoAsig}
                                          onClick={cancelarEdicionAsignacionRegular}
                                          className="p-1 text-slate-500 hover:bg-slate-100 rounded transition-colors"
                                          title="Cancelar edición"
                                        >
                                          <X className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="inline-flex items-center gap-1">
                                        {onGuardarAsignacion && (
                                          <button
                                            type="button"
                                            disabled={guardandoAsig}
                                            onClick={() => iniciarEdicionAsignacionRegular(a)}
                                            className="p-1 text-slate-500 hover:text-orange-700 hover:bg-orange-50 rounded transition-colors disabled:opacity-50"
                                            title="Editar asignatura, docente u horas"
                                          >
                                            <Edit2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                        {onEliminarAsignacion && (
                                          <button
                                            type="button"
                                            disabled={guardandoAsig}
                                            onClick={() => handleEliminarAsignacionRegular(a)}
                                            className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-50"
                                            title="Eliminar asignación de este curso"
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        )}
                                      </div>
                                    )
                                  ) : (
                                    <span className="text-[10px] text-slate-400">Solo lectura</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Sugerencias Rápidas de Asignaturas del Plan MINEDUC / Núcleos BCEP Parvularia */}
                  <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2.5">
                    <h5 className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center justify-between gap-1.5">
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 text-orange-600" />
                        {esCursoParvulario
                          ? `Núcleos BCEP y Permanencia del Curso (${cursoActivo?.regimen === 'JEC' ? '35h 25m' : '22h 00m'} en Horas Cronológicas de 60 min)`
                          : `Asignaturas Sugeridas por el Plan Oficial (${planActivo.nivel})`}
                      </span>
                      {esCursoParvulario && dotacionParvularia && (
                        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                          dotacionParvularia.coberturaCompletaPermanencia
                            ? 'text-emerald-800 bg-emerald-100 border-emerald-300'
                            : 'text-teal-800 bg-teal-100 border-teal-200'
                        }`}>
                          {dotacionParvularia.coberturaCompletaPermanencia
                            ? `✓ Permanencia 100% cubierta (${dotacionParvularia.permanenciaTexto})`
                            : `Por cubrir: ${dotacionParvularia.minutosDeficitRestanteTexto} (${dotacionParvularia.horasAulaSegundaEducadoraRestante}h)`}
                        </span>
                      )}
                    </h5>
                    {esCursoParvulario && dotacionParvularia?.coberturaCompletaPermanencia && (
                      <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-1.5 font-medium">
                        ✓ La permanencia total del curso ({dotacionParvularia.permanenciaTexto}) ya está 100% cubierta entre Educadora Titular y Co-Docencia. Los núcleos BCEP siguientes son referenciales para organización curricular.
                      </div>
                    )}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      {esCursoParvulario && cursoActivo ? (
                        CATALOGO_BCEP_PARVULARIA.map((b) => {
                          const hrsSug = cursoActivo.regimen === 'JEC' ? b.horasJecCronologicas : b.horasMediaJornadaCronologicas;
                          const asigsNucleo = asignacionesCurso.filter(a => !a.esTallerSep && !a.esTrabajoColaborativo && coincideAsignacionConNucleoBcep(a.asignatura, b));
                          const hrsAsig = asigsNucleo.reduce((s, a) => s + (a.horasPedagogicasAula || a.horasCronologicasPie || 0), 0);
                          const hrsRestantes = Math.max(0, Math.round((hrsSug - hrsAsig) * 100) / 100);
                          const cubierto = hrsRestantes <= 0.01;
                          const permanenciaGlobalCubierta = Boolean(dotacionParvularia?.coberturaCompletaPermanencia);

                          return (
                            <div
                              key={b.id}
                              className={`p-2.5 rounded-lg border text-xs flex items-center justify-between transition-all ${
                                cubierto
                                  ? 'bg-emerald-50/60 border-emerald-200 text-emerald-900'
                                  : permanenciaGlobalCubierta
                                  ? 'bg-slate-50/80 border-slate-200 text-slate-700'
                                  : hrsAsig > 0
                                  ? 'bg-amber-50/70 border-amber-300 text-amber-950'
                                  : 'bg-white border-slate-200 hover:border-teal-400'
                              }`}
                            >
                              <div>
                                <div className="font-bold flex items-center gap-1">
                                  {cubierto ? <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" /> : null}
                                  <span className="truncate max-w-[145px]" title={b.nucleo}>{b.nucleo}</span>
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  {b.ambito} • Meta: <strong>{hrsSug}h</strong> {hrsAsig > 0 && !cubierto ? `(Cubierto: ${hrsAsig}h)` : ''}
                                </div>
                              </div>

                              {!cubierto && (
                                permanenciaGlobalCubierta ? (
                                  <span className="px-2 py-0.5 bg-slate-100 text-slate-600 border border-slate-200 text-[10px] font-semibold rounded shrink-0">
                                    Referencial
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold rounded shrink-0">
                                    Faltan {hrsRestantes}h
                                  </span>
                                )
                              )}
                            </div>
                          );
                        })
                      ) : (
                        disponibilidadCursoActivo.todas.map((asigDisp, i) => {
                        const yaAsignada = asigDisp.estado !== 'DISPONIBLE';
                        const horasRestantesAsig = asigDisp.horasDisponibles > 0 ? asigDisp.horasDisponibles : asigDisp.horasPlan;
                        const deltaJecCompensado = asigDisp.horasCompensadasLibreDisposicion || 0;

                        return (
                          <div
                            key={i}
                            className={`p-2.5 rounded-lg border text-xs flex items-center justify-between transition-all ${
                              yaAsignada
                                ? 'bg-emerald-50/50 border-emerald-200 text-emerald-900'
                                : asigDisp.horasAsignadas > 0
                                ? 'bg-amber-50/60 border-amber-300 text-amber-950'
                                : 'bg-white border-slate-200 hover:border-orange-400'
                            }`}
                          >
                            <div>
                              <div className="font-bold flex items-center gap-1">
                                {yaAsignada ? <CheckCircle2 className="w-3 h-3 text-emerald-600" /> : null}
                                <span className="truncate max-w-[130px]" title={asigDisp.nombre}>{asigDisp.nombre}</span>
                              </div>
                              <div className="text-[10px] text-slate-500">
                                Plan: {asigDisp.horasPlan} HA
                                {asigDisp.horasAsignadas > 0 && !yaAsignada ? ` • Faltan ${asigDisp.horasDisponibles} HA` : ''}
                                {deltaJecCompensado > 0 ? ` (+${deltaJecCompensado}h JEC)` : ''}
                              </div>
                            </div>

                            {!yaAsignada && (
                              <span className="px-2 py-0.5 bg-orange-50 text-orange-800 border border-orange-200 text-[10px] font-bold rounded shrink-0">
                                Faltan {horasRestantesAsig}h
                              </span>
                            )}
                          </div>
                        );
                      })
                      )}

                      {/* Si el plan cuenta con horas de libre disposición JEC (y no es parvulario ni EPJA), mostrar tarjeta rápida para asignarlas */}
                      {!esCursoParvulario && !esCursoModalidadEpja(cursoActivo, infoPlanActivo) && disponibilidadCursoActivo.horasLibrePlan > 0 && (
                        (() => {
                          const horasJecPlan = disponibilidadCursoActivo.horasLibrePlan;
                          const horasJecAsignadas = disponibilidadCursoActivo.horasLibreAsignadas;
                          const horasJecRestantes = disponibilidadCursoActivo.horasLibreDisponibles;
                          const yaCompletada = horasJecRestantes <= 0.01;

                          return (
                            <div
                              className={`p-2.5 rounded-lg border text-xs flex items-center justify-between transition-all ${
                                yaCompletada
                                  ? 'bg-amber-50/50 border-amber-200 text-amber-900'
                                  : 'bg-amber-50/90 border-amber-300 text-amber-950 hover:border-amber-400'
                              }`}
                            >
                              <div>
                                <div className="font-bold flex items-center gap-1 text-amber-900">
                                  {yaCompletada ? <CheckCircle2 className="w-3 h-3 text-amber-600" /> : <Sparkles className="w-3 h-3 text-amber-600" />}
                                  <span className="truncate max-w-[140px]">⚡ Libre Disposición JEC</span>
                                </div>
                                <div className="text-[10px] text-amber-700">
                                  Plan: {horasJecPlan} HA ({horasJecAsignadas} HA asignadas{horasJecRestantes > 0 ? `, ${horasJecRestantes} HA disp.` : ''})
                                </div>
                              </div>

                              {horasJecRestantes > 0 && (
                                <span className="px-2 py-0.5 bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-bold rounded shrink-0">
                                  Disp: {horasJecRestantes}h
                                </span>
                              )}
                            </div>
                          );
                        })()
                      )}

                      {/* En 3° y 4° Medio TP, el Plan Común Electivo se imparte con cargo a Libre Disposición (2h) */}
                      {Boolean(cursoActivo && (
                        !/b[aá]sic[oa]|parvulari|k[ií]nder|transici[oó]n|nt[12]|sala\s*cuna/i.test(cursoActivo.nivel) &&
                        (
                          (esCursoTp || (planActivo?.categoria as string) === 'MEDIA_TP') ||
                          /([34][°ºo]?\s*(medio|em|tp)|tercer[oa]?\s*(medio|em)|cuart[oa]?\s*(medio|em))/i.test(cursoActivo.nivel) ||
                          (((planActivo?.categoria as string) === 'MEDIA_HC' || (planActivo?.categoria as string) === 'MEDIA_TP') && /[34]/i.test(planActivo?.nivel || ''))
                        )
                      )) &&
                        !planActivo?.asignaturasBase.some(a => a.nombre.toLowerCase().includes('electivo')) && (
                          (() => {
                            const electivoAsignado = asignacionesPlanRegularCurso.some(a =>
                              /electivo/i.test(a.asignatura) ||
                              (!planActivo.asignaturasBase.some(b => b.nombre.toLowerCase() === a.asignatura.toLowerCase()) && /religion|artes|educacion fisica|historia/i.test(a.asignatura))
                            );

                            return (
                              <div
                                className={`p-2.5 rounded-lg border text-xs flex items-center justify-between transition-all ${
                                  electivoAsignado
                                    ? 'bg-blue-50/50 border-blue-200 text-blue-900'
                                    : 'bg-blue-50/90 border-blue-300 text-blue-950 hover:border-blue-400'
                                }`}
                              >
                                <div>
                                  <div className="font-bold flex items-center gap-1 text-blue-900">
                                    {electivoAsignado ? <CheckCircle2 className="w-3 h-3 text-blue-600" /> : <BookOpen className="w-3 h-3 text-blue-600" />}
                                    <span className="truncate max-w-[140px]">Plan Común Electivo</span>
                                  </div>
                                  <div className="text-[10px] text-blue-700">
                                    Plan: 2 HA (Historia / Artes / Ed. Física / Religión)
                                  </div>
                                </div>

                                {!electivoAsignado && (
                                  <span className="px-2 py-0.5 bg-blue-100 text-blue-900 border border-blue-200 text-[10px] font-bold rounded shrink-0">
                                    Pendiente (2h)
                                  </span>
                                )}
                              </div>
                            );
                          })()
                        )}
                    </div>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* SUBPESTAÑA 2: CO-DOCENCIA & AGRUPACIONES FLEXIBLES (NO PIE) */}
              {/* ========================================================= */}
              {tabCurso === 'codocencia' && (
                <div className="space-y-4 pt-2">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-indigo-50/70 p-4 rounded-xl border border-indigo-200">
                    <div>
                      <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 text-[11px] font-bold mb-1">
                        <Users className="w-3.5 h-3.5 text-indigo-700" />
                        Co-Enseñanza & Apoyo Pedagógico en Sala (No PIE)
                      </div>
                      <h4 className="text-sm font-bold text-indigo-950">
                        Co-Docencia, Agrupaciones Flexibles y Refuerzo de Aula
                      </h4>
                      <p className="text-[11px] text-indigo-900/80 mt-0.5 max-w-xl">
                        Visualiza docentes o funcionarios de apoyo en sala. Las asignaciones se gestionan desde el módulo <strong>Docentes Ley 20.903</strong> y no inflan el plan de estudio oficial del curso ({horasPlanCurso} HA).
                      </p>
                    </div>
                  </div>

                  {/* Tarjetas Resumen de Co-Docencia */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 bg-indigo-50/40 rounded-xl border border-indigo-100">
                      <span className="text-[10px] uppercase font-bold text-indigo-800 block">Total Horas Co-Docencia</span>
                      <div className="text-xl font-black text-indigo-950 mt-0.5 flex items-baseline gap-1">
                        <span>{totalHorasCoDocenciaAsignadas}</span>
                        <span className="text-xs font-semibold text-indigo-700">HA</span>
                      </div>
                      <span className="text-[10px] text-indigo-600 mt-0.5 block">Suma a carga de docentes</span>
                    </div>

                    <div className="p-3 bg-white rounded-xl border border-slate-200">
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Agrupaciones Flexibles</span>
                      <div className="text-xl font-black text-slate-800 mt-0.5 flex items-baseline gap-1">
                        <span>
                          {asignacionesCoDocenciaCurso.filter(a => a.esAgrupacionFlexible || a.tipoApoyo === 'AGRUPACION_FLEXIBLE').reduce((s, a) => s + (a.horasPedagogicasAula || 0), 0)}
                        </span>
                        <span className="text-xs font-semibold text-slate-500">HA</span>
                      </div>
                      <span className="text-[10px] text-slate-400 mt-0.5 block">División modular de cursos</span>
                    </div>

                    <div className="p-3 bg-emerald-50/40 rounded-xl border border-emerald-100">
                      <span className="text-[10px] uppercase font-bold text-emerald-800 block">Financiadas con SEP</span>
                      <div className="text-xl font-black text-emerald-950 mt-0.5 flex items-baseline gap-1">
                        <span>
                          {asignacionesCoDocenciaCurso.filter(a => a.esTallerSep).reduce((s, a) => s + (a.horasPedagogicasAula || 0), 0)}
                        </span>
                        <span className="text-xs font-semibold text-emerald-700">HA</span>
                      </div>
                      <span className="text-[10px] text-emerald-600 mt-0.5 block">Refuerzo SEP en aula</span>
                    </div>
                  </div>

                  {/* Tabla de Asignaciones de Co-Docencia */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs text-slate-600">
                      <thead className="bg-indigo-50/60 text-indigo-950 uppercase font-semibold text-[10px] border-b border-indigo-100">
                        <tr>
                          <th className="px-4 py-2.5">Asignatura Apoyada</th>
                          <th className="px-4 py-2.5">Docente / Funcionario de Apoyo</th>
                          <th className="px-4 py-2.5">Modalidad de Apoyo</th>
                          <th className="px-4 py-2.5 text-center">Horas Aula (HA)</th>
                          <th className="px-4 py-2.5 text-center">Financiamiento</th>
                          <th className="px-4 py-2.5 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {asignacionesCoDocenciaCurso.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="p-6 text-center text-slate-400 italic">
                              No hay registros de co-docencia ni agrupaciones flexibles en este curso. Las asignaciones se gestionan desde el módulo <strong>Docentes Ley 20.903</strong>.
                            </td>
                          </tr>
                        ) : (
                          asignacionesCoDocenciaCurso.map(a => {
                            const doc = docentes.find(d => d.id === a.docenteId);
                            const disp = doc ? disponibilidadDocentes.get(doc.id) : null;

                            return (
                              <tr key={a.id} className="hover:bg-indigo-50/30">
                                <td className="px-4 py-2.5 font-bold text-slate-800 flex items-center gap-2">
                                  <Users className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
                                  <span>{a.asignatura}</span>
                                </td>
                                <td className="px-4 py-2.5">
                                  {doc ? (
                                    <div>
                                      <div className="font-bold text-slate-800">{doc.nombres} {doc.apellidos}</div>
                                      <div className="text-[10px] text-slate-500">
                                        RUN: {doc.run} • {doc.estamento} • Contrato: {doc.horasContrato}h (Asig: {disp?.horasAsignadas || 0}h)
                                      </div>
                                      {disp?.excedeLimite44h && (
                                        <span className="inline-flex items-center gap-1 mt-0.5 px-1.5 py-0.5 rounded text-[9px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                                          ⚠ Excede 44h SLEP ({disp.horasTotalesSlep}h)
                                        </span>
                                      )}
                                    </div>
                                  ) : (
                                    <span className="text-amber-600 italic">Docente no especificado</span>
                                  )}
                                </td>
                                <td className="px-4 py-2.5">
                                  {a.esAgrupacionFlexible || a.tipoApoyo === 'AGRUPACION_FLEXIBLE' ? (
                                    <span className="px-2 py-0.5 rounded bg-indigo-100 text-indigo-800 font-bold text-[10px]">
                                      Agrupación Flexible
                                    </span>
                                  ) : a.tipoApoyo === 'REFUERZO_AULA' ? (
                                    <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                      Refuerzo en Sala
                                    </span>
                                  ) : a.tipoApoyo === 'APOYO_DOCENTE' ? (
                                    <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 font-bold text-[10px]">
                                      Apoyo Docente
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 font-bold text-[10px]">
                                      Co-Docencia (2° Docente)
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-center font-bold text-indigo-900 text-sm">
                                  {a.horasPedagogicasAula} HA
                                </td>
                                <td className="px-4 py-2.5 text-center">
                                  {a.esTallerSep ? (
                                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                                      SEP (Exento)
                                    </span>
                                  ) : (
                                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                      Subv. General
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-right text-[10px] text-slate-400">
                                  Solo lectura
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* ========================================================= */}
              {/* SUBPESTAÑA 3: APOYO PIE (DECRETO 170 / CO-DOCENCIA & PAE) */}
              {/* ========================================================= */}
              {tabCurso === 'pie' && (
                <div className="space-y-4 pt-2">
                  {/* Banner Normativo Decreto 170 / Ord. 2398 */}
                  <div className="bg-gradient-to-r from-purple-950 via-slate-900 to-indigo-950 text-white p-5 rounded-xl border border-purple-900 shadow-sm space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded bg-purple-600/30 border border-purple-500/40 text-purple-300 text-[11px] font-bold">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Decreto 170/2009 & Ordinario N° 2398 MINEDUC
                        </div>
                        <h4 className="text-base font-bold text-white mt-1">
                          Demanda y Co-Docencia PIE: {cursoActivo.nivel} {cursoActivo.letra}
                        </h4>
                        <p className="text-xs text-purple-200/80 mt-0.5 max-w-xl">
                          Calculado según los {demandaPieCurso.neetCount} estudiantes NEET y {demandaPieCurso.neepCount} NEEP en régimen {cursoActivo.regimen}.
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditNeet(cursoActivo.alumnosNeet !== undefined ? cursoActivo.alumnosNeet : 5);
                            setEditNeep(cursoActivo.alumnosNeep !== undefined ? cursoActivo.alumnosNeep : 2);
                            setModalNeeOpen(true);
                          }}
                          className="px-3 py-1.5 bg-purple-800/60 hover:bg-purple-700 text-purple-100 text-xs font-bold rounded-lg border border-purple-600 transition-colors"
                        >
                          Ajustar Cupos PIE
                        </button>
                      </div>
                    </div>

                    {/* Tarjetas de Demanda Normativa Calculada */}
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
                      <div className="bg-white/10 p-3 rounded-lg border border-white/10">
                        <div className="text-[10px] uppercase font-bold text-purple-200">Educador(a) Diferencial</div>
                        <div className="text-lg font-black text-white">
                          {cronologicasAPedagogicasPie(demandaPieCurso.horasDiferencialDecimal)} HA <span className="text-xs font-normal text-purple-300">({demandaPieCurso.horasDiferencialHHMM}h cron.)</span>
                        </div>
                        <div className={`text-[10px] font-bold ${desglosePieAsignado.dif >= demandaPieCurso.horasDiferencialDecimal ? 'text-emerald-400' : 'text-amber-300'}`}>
                          Asignadas: {cronologicasAPedagogicasPie(desglosePieAsignado.dif)} HA ({desglosePieAsignado.dif.toFixed(2).replace(/\.00$/, '')}h cron.)
                        </div>
                      </div>

                      <div className="bg-white/10 p-3 rounded-lg border border-white/10">
                        <div className="text-[10px] uppercase font-bold text-purple-200">Profesional Asistente PAE</div>
                        <div className="text-lg font-black text-white">
                          {demandaPieCurso.horasPaeHHMM} <span className="text-xs font-normal text-purple-300">({demandaPieCurso.horasPaeDecimal}h)</span>
                        </div>
                        <div className={`text-[10px] font-bold ${desglosePieAsignado.pae >= demandaPieCurso.horasPaeDecimal ? 'text-emerald-400' : 'text-amber-300'}`}>
                          Asignadas: {desglosePieAsignado.pae.toFixed(1)}h
                        </div>
                      </div>

                      <div className="bg-white/10 p-3 rounded-lg border border-white/10">
                        <div className="text-[10px] uppercase font-bold text-purple-200">Trabajo Colaborativo</div>
                        <div className="text-lg font-black text-white">
                          03:00 <span className="text-xs font-normal text-purple-300">(3.0h Art.86)</span>
                        </div>
                        <div className={`text-[10px] font-bold ${desglosePieAsignado.colab >= 3.0 ? 'text-emerald-400' : 'text-amber-300'}`}>
                          Asignadas: {desglosePieAsignado.colab.toFixed(1)}h
                        </div>
                      </div>

                      <div className="bg-white/10 p-3 rounded-lg border border-white/10">
                        <div className="text-[10px] uppercase font-bold text-purple-200">Total Demanda Dec. 170</div>
                        <div className="text-lg font-black text-amber-300">
                          {demandaPieCurso.horasTotalCronologicas.toFixed(1)} hrs
                        </div>
                        <div className={`text-[10px] font-bold ${demandaPieCurso.cumpleAforo ? 'text-emerald-400' : 'text-red-400'}`}>
                          {demandaPieCurso.cumpleAforo ? '✓ Aforo Cumplido' : '⚠️ Aforo Excedido'}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Listado de Profesionales PIE (solo lectura) */}
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-slate-800">
                        Profesionales y Asistentes Asignados al Apoyo PIE ({asignacionesPieCurso.length})
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Incluye Educadoras Diferenciales, Asistentes de la Educación Profesionales (PAE) y Técnicos (asignación desde Auditoría PIE / Docentes).
                      </p>
                    </div>
                  </div>

                  {/* Tabla de Asignaciones PIE */}
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-left text-xs text-slate-600">
                      <thead className="bg-purple-50/60 text-purple-950 uppercase font-semibold text-[10px] border-b border-purple-100">
                        <tr>
                          <th className="px-4 py-2.5">Profesional / Asistente</th>
                          <th className="px-4 py-2.5">Estamento / Rol</th>
                          <th className="px-4 py-2.5">Tipo de Apoyo Decreto 170</th>
                          <th className="px-4 py-2.5 text-center">Horas Cronológicas</th>
                          <th className="px-4 py-2.5 text-right">Acciones</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {asignacionesPieCurso.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="p-6 text-center text-slate-400 italic">
                              No se han asignado profesionales PIE a este curso. Las asignaciones PIE se gestionan desde <strong>Auditoría PIE</strong> o <strong>Docentes Ley 20.903</strong>.
                            </td>
                          </tr>
                        ) : (
                          asignacionesPieCurso.map(a => {
                            const doc = docentes.find(d => d.id === a.docenteId);
                            const disp = doc ? disponibilidadDocentes.get(doc.id) : null;

                            // Badge de rol
                            let estamentoBadge = (
                              <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-bold">
                                {doc?.estamento || 'Personal'}
                              </span>
                            );

                            if (doc?.estamento === 'DOCENTE_DIFERENCIAL') {
                              estamentoBadge = (
                                <span className="px-2 py-0.5 rounded bg-purple-100 text-purple-800 text-[10px] font-bold inline-flex items-center gap-1">
                                  <GraduationCap className="w-3 h-3" />
                                  Docente Diferencial
                                </span>
                              );
                            } else if (doc?.estamento === 'PROFESIONAL_PAE') {
                              estamentoBadge = (
                                <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-800 text-[10px] font-bold inline-flex items-center gap-1">
                                  <Stethoscope className="w-3 h-3" />
                                  Asistente Profesional PAE
                                </span>
                              );
                            } else if (doc?.estamento === 'TECNICO_ESPECIAL' || doc?.estamento === 'ASISTENTE_AULA') {
                              estamentoBadge = (
                                <span className="px-2 py-0.5 rounded bg-cyan-100 text-cyan-800 text-[10px] font-bold inline-flex items-center gap-1">
                                  <HeartHandshake className="w-3 h-3" />
                                  Asistente Técnico
                                </span>
                              );
                            } else if (doc?.estamento === 'DOCENTE_AULA') {
                              estamentoBadge = (
                                <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold inline-flex items-center gap-1">
                                  <BookOpen className="w-3 h-3" />
                                  Docente Regular (Colaborativo)
                                </span>
                              );
                            }

                            return (
                              <tr key={a.id} className="hover:bg-slate-50/70">
                                <td className="px-4 py-2.5">
                                  {doc ? (
                                    <div>
                                      <div className="font-bold text-slate-800">{doc.nombres} {doc.apellidos}</div>
                                      <div className="text-[10px] text-slate-500">
                                        RUN: {doc.run} {doc.titulo ? `• ${doc.titulo}` : ''} • Contrato: {doc.horasContrato}h (Asig: {disp?.horasAsignadas || 0}h)
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-red-500 italic">Funcionario no encontrado (ID: {a.docenteId})</span>
                                  )}
                                </td>
                                <td className="px-4 py-2.5">
                                  {estamentoBadge}
                                </td>
                                <td className="px-4 py-2.5 font-medium text-slate-700">
                                  <div className="flex items-center gap-1.5">
                                    <ShieldCheck className="w-3.5 h-3.5 text-purple-600 flex-shrink-0" />
                                    <span>{a.tipoApoyo || a.asignatura}</span>
                                  </div>
                                </td>
                                <td className="px-4 py-2.5 text-center font-bold text-purple-900">
                                  {doc && esDocenteEducacionEspecialPie(doc) && !a.esTrabajoColaborativo ? (
                                    <span>
                                      {getHorasAulaLectivaAsig(a)} HA <span className="text-[10px] font-normal text-purple-600">({obtenerHorasCronologicasExactasAsig(a)}h cron.)</span>
                                    </span>
                                  ) : (
                                    <span>{obtenerHorasCronologicasExactasAsig(a)} hrs cron.</span>
                                  )}
                                </td>
                                <td className="px-4 py-2.5 text-right text-[10px] text-slate-400">
                                  Solo lectura
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* SUBPESTAÑA 3: MALLA Y PLAN OFICIAL MINEDUC */}
              {tabCurso === 'malla' && (
                <MallaPlanPanel
                  planActivo={planActivo}
                  infoPlanActual={infoPlanActivo}
                  puedeEditarAsignaturas={puedePersonalizarPlan}
                  onGestionarPlanes={onGestionarPlanes}
                  onPersonalizarPlanColegio={puedePersonalizarPlan ? () => setModalPersonalizarPlanOpen(true) : undefined}
                  onAgregarAsignatura={puedePersonalizarPlan ? handleAgregarAsignaturaPlan : undefined}
                  onEditarAsignatura={puedePersonalizarPlan ? handleEditarAsignaturaPlan : undefined}
                  onEliminarAsignatura={puedePersonalizarPlan ? handleEliminarAsignaturaPlan : undefined}
                  onRestaurarPlanOficial={
                    puedePersonalizarPlan && planColegioExistente
                      ? () => handleRestaurarPlanOficial(planColegioExistente.id)
                      : undefined
                  }
                />
              )}
            </div>
          ) : (
            <div className="p-8 text-center text-slate-400 text-xs">
              Selecciona un curso para inspeccionar su docencia, apoyo PIE y requerimientos curriculares oficiales.
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: AGREGAR CURSO (SOLO ASESORES, COORDINADORES Y SUPER USUARIO) */}
      {puedeCrearCursos && (
        <CursoModalForm
          isOpen={modalCursoOpen}
          onClose={() => setModalCursoOpen(false)}
          rbd={colegio.rbd}
          colegio={colegio}
          periodoActivo={periodoActivo}
          cursosExistentes={cursos}
          onGuardarCurso={onGuardarCurso}
          onCombinarCursos={handleConfirmarCombinarCursos}
          onCursoCreado={(nuevoId) => setCursoSeleccionadoPlan(nuevoId)}
        />
      )}

      {/* MODAL PERSONALIZAR PLAN DE ESTUDIO DEL ESTABLECIMIENTO (SIN AFECTAR BASE GENERAL) */}
      {puedePersonalizarPlan && cursoActivo && (
        <PersonalizarPlanColegioModal
          isOpen={modalPersonalizarPlanOpen}
          onClose={() => setModalPersonalizarPlanOpen(false)}
          colegio={colegio}
          curso={cursoActivo}
          infoPlanActual={infoPlanActivo}
          planColegioExistente={planColegioExistente}
          onGuardarPlanColegio={handleGuardarPlanColegio}
          onRestaurarPlanOficial={handleRestaurarPlanOficial}
        />
      )}

      {/* MODAL 4: AJUSTAR ALUMNOS NEET / NEEP DEL CURSO */}
      {cursoActivo && (
        <CursoNeeModal
          isOpen={modalNeeOpen}
          onClose={() => setModalNeeOpen(false)}
          cursoNivel={cursoActivo.nivel}
          cursoLetra={cursoActivo.letra}
          regimen={cursoActivo.regimen}
          editNeet={editNeet}
          setEditNeet={setEditNeet}
          editNeep={editNeep}
          setEditNeep={setEditNeep}
          onGuardar={() => {
            onGuardarCurso({
              ...cursoActivo,
              alumnosNeet: Number(editNeet),
              alumnosNeep: Number(editNeep)
            });
            setModalNeeOpen(false);
          }}
        />
      )}

      {/* MODAL 5: COMBINAR CURSOS EXISTENTES */}
      <ModalCombinarCursos
        isOpen={modalCombinarOpen}
        onClose={() => {
          setModalCombinarOpen(false);
          setCursoInicialCombinar(undefined);
        }}
        cursos={cursos}
        cursoInicialId={cursoInicialCombinar}
        onConfirmarCombinacion={handleConfirmarCombinarCursos}
      />

      {/* MODAL 6: DESCOMBINAR CURSO COMBINADO */}
      <ModalDescombinarCurso
        isOpen={modalDescombinarState.isOpen}
        onClose={() => setModalDescombinarState({ isOpen: false, curso: null })}
        curso={modalDescombinarState.curso}
        onConfirmarDescombinacion={handleConfirmarDescombinarCurso}
      />

      {/* MODAL 7: RECONCILIACIÓN Y SINCRONIZACIÓN NÓMINA-MALLA */}
      <ModalReconciliarMalla
        isOpen={modalReconciliarOpen}
        onClose={() => setModalReconciliarOpen(false)}
        colegio={colegio}
        cursos={cursos}
        docentes={docentes}
        asignaciones={asignaciones}
        periodoActivo={periodoActivo}
        onSincronizacionCompletada={async () => {
          if (onSincronizarMalla) {
            await onSincronizarMalla();
          }
        }}
      />
    </div>
  );
};
