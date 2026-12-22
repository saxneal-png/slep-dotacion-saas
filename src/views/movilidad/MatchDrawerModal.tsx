import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Building2,
  CheckCircle2,
  Search,
  Sparkles,
  UserCheck,
  X
} from 'lucide-react';
import {
  AsignacionHoraria,
  Docente,
  Establecimiento,
  PropuestaCalce
} from '../../types';
import {
  ContradiccionIntraEscuelaItem,
  ETIQUETAS_TIPO_VACANTE,
  FiltroCalidadContractual,
  OrigenSeleccionado,
  ResumenAsignaturasVacante,
  cumpleFiltroCalidadContractual,
  inferirFuenteVacante,
  preEvaluarCalceRapido
} from './movilidadHelpers';
import { PersonaColaUnificada, TipoCarrilCola } from './ColaPersonasWorkspace';

export type MatchDrawerTarget =
  | { modo: 'PERSONA_A_CUPOS'; persona: PersonaColaUnificada }
  | { modo: 'CUPO_A_PERSONAS'; vacante: Docente };

export interface MatchDrawerModalProps {
  target: MatchDrawerTarget;
  vacantes: Docente[];
  personas: PersonaColaUnificada[];
  docentesById: Map<string, Docente>;
  colegiosByRbd: Map<string, Establecimiento>;
  comunasDisponibles: string[];
  propuestas: PropuestaCalce[];
  propuestasPorVacanteId: Map<string, PropuestaCalce>;
  propuestasPorDocenteId: Map<string, PropuestaCalce[]>;
  asignaturasPorCubrirPorVacante?: Map<string, ResumenAsignaturasVacante>;
  asignacionesTerritorio?: AsignacionHoraria[];
  periodoActivo?: number;
  contradiccionesPorVacanteId?: Map<string, ContradiccionIntraEscuelaItem[]>;
  puedeCalzarRapido: boolean;
  operacionEnCurso: string | null;
  onAsignar: (origen: OrigenSeleccionado, vacante: Docente) => void;
  onClose: () => void;
}

const RANK_SEMAFORO: Record<'VERDE' | 'AMARILLO' | 'ROJO', number> = {
  VERDE: 0,
  AMARILLO: 1,
  ROJO: 2
};

const RANK_CARRIL_PRIORIDAD: Record<TipoCarrilCola, number> = {
  NO_CONTINUIDAD_DOC: 0,
  AAEE_21109: 0,
  GDP_PENDIENTE_DOC: 1,
  TRASLADO: 2,
  REMANENTE: 3
};

function badgeCondicionCandidato(p: PersonaColaUnificada): { label: string; cls: string } {
  switch (p.tipoCarril) {
    case 'NO_CONTINUIDAD_DOC':
      return {
        label: 'Sin Continuidad (Cola Art. 42)',
        cls: 'bg-rose-100 text-rose-900 border-rose-300'
      };
    case 'GDP_PENDIENTE_DOC':
      return {
        label: 'Sin Continuidad (Propuesta GDP)',
        cls: 'bg-amber-100 text-amber-950 border-amber-300'
      };
    case 'TRASLADO':
      return {
        label: 'Traslado Voluntario',
        cls: 'bg-indigo-100 text-indigo-900 border-indigo-300'
      };
    case 'AAEE_21109':
      return {
        label: 'AA.EE. Sin Continuidad (Ley 21.109)',
        cls: 'bg-teal-100 text-teal-950 border-teal-300'
      };
    case 'REMANENTE':
      return {
        label: `Holgura / Remanente (+${p.origen.horas}h libres)`,
        cls: 'bg-sky-100 text-sky-900 border-sky-300'
      };
  }
}

export const MatchDrawerModal: React.FC<MatchDrawerModalProps> = ({
  target,
  vacantes,
  personas,
  docentesById,
  colegiosByRbd,
  comunasDisponibles,
  propuestas,
  propuestasPorVacanteId,
  propuestasPorDocenteId,
  asignaturasPorCubrirPorVacante,
  asignacionesTerritorio = [],
  periodoActivo,
  contradiccionesPorVacanteId,
  puedeCalzarRapido,
  operacionEnCurso,
  onAsignar,
  onClose
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [filtroComuna, setFiltroComuna] = useState('TODAS');
  const [filtroCalidad, setFiltroCalidad] = useState<FiltroCalidadContractual>('TODAS');
  const [filtroCondicion, setFiltroCondicion] = useState<
    'TODAS' | 'SIN_CONTINUIDAD' | 'TRASLADO' | 'REMANENTE' | 'AAEE'
  >('TODAS');
  const [soloDisponibles, setSoloDisponibles] = useState(true);

  // Asignaturas actuales del docente seleccionado (en modo PERSONA_A_CUPOS)
  const asignaturasActualesPersona = useMemo(() => {
    if (target.modo !== 'PERSONA_A_CUPOS') return [];
    if (target.persona.origen.estamentoPersonal === 'ASISTENTE') return [];
    const docId = target.persona.origen.docenteId;
    const mapa = new Map<string, number>();
    for (const a of asignacionesTerritorio) {
      if (periodoActivo !== undefined && a.periodo !== undefined && a.periodo !== periodoActivo) continue;
      if (a.docenteId !== docId) continue;
      const nombre = (a.asignatura || '').trim() || 'Asignatura';
      mapa.set(nombre, (mapa.get(nombre) || 0) + Number(a.horasPedagogicasAula || 0));
    }
    return Array.from(mapa.entries())
      .map(([asignatura, horasHa]) => ({ asignatura, horasHa }))
      .sort((a, b) => b.horasHa - a.horasHa);
  }, [target, asignacionesTerritorio, periodoActivo]);

  // Personal Sin Continuidad en la MISMA escuela del cupo seleccionado (en modo CUPO_A_PERSONAS)
  const sinContinuidadMismaEscuela = useMemo(() => {
    if (target.modo !== 'CUPO_A_PERSONAS') return [];
    const vac = target.vacante;
    const esVacAst = vac.id.startsWith('vac_ast_');
    const contradiccionesIds = new Set(
      (contradiccionesPorVacanteId?.get(vac.id) || []).map(c => c.funcionarioId)
    );
    return personas
      .filter(p => {
        if (p.origen.rbdOrigen !== vac.rbd) return false;
        const esAstP = p.origen.estamentoPersonal === 'ASISTENTE';
        if (esAstP !== esVacAst) return false;
        return (
          p.tipoCarril === 'NO_CONTINUIDAD_DOC' ||
          p.tipoCarril === 'GDP_PENDIENTE_DOC' ||
          p.tipoCarril === 'AAEE_21109'
        );
      })
      .map(p => ({
        persona: p,
        coincidePerfil: contradiccionesIds.has(p.origen.docenteId)
      }))
      .sort((a, b) => Number(b.coincidePerfil) - Number(a.coincidePerfil));
  }, [target, personas, contradiccionesPorVacanteId]);

  const resumenAsigVacanteSel = useMemo(() => {
    if (target.modo !== 'CUPO_A_PERSONAS') return undefined;
    if (target.vacante.id.startsWith('vac_ast_')) return undefined;
    return asignaturasPorCubrirPorVacante?.get(target.vacante.id);
  }, [target, asignaturasPorCubrirPorVacante]);

  const resultadosPersona = useMemo(() => {
    if (target.modo !== 'PERSONA_A_CUPOS') return [];
    const { persona } = target;
    const docOrig = docentesById.get(persona.origen.docenteId) || null;
    const esTraslado = persona.tipoCarril !== 'REMANENTE';
    const q = busqueda.toLowerCase().trim();

    return vacantes
      .filter(v => {
        if (soloDisponibles && propuestasPorVacanteId.has(v.id)) return false;
        const est = colegiosByRbd.get(v.rbd);
        if (filtroComuna !== 'TODAS' && (est?.comuna || '') !== filtroComuna) return false;
        if (!q) return true;
        const resAsig = asignaturasPorCubrirPorVacante?.get(v.id);
        const asigTxt = (resAsig?.directas || []).map(d => `${d.asignatura} ${d.cursoNombre}`).join(' ');
        const txt = `${v.asignaturaPrincipal || ''} ${v.cargoInstitucional || ''} ${v.nombres} ${v.apellidos} ${est?.nombre || ''} ${est?.comuna || ''} ${asigTxt}`.toLowerCase();
        return txt.includes(q);
      })
      .map(v => ({
        vacante: v,
        est: colegiosByRbd.get(v.rbd),
        resumenAsig: v.id.startsWith('vac_ast_') ? undefined : asignaturasPorCubrirPorVacante?.get(v.id),
        preEval: preEvaluarCalceRapido({
          origen: persona.origen,
          vacante: v,
          docenteOrigen: docOrig,
          colegiosByRbd,
          esTrasladoCompleto: esTraslado,
          tipoCobertura: v.vacanteCondicional ? 'TRANSITORIA_CONDICIONAL' : 'DEFINITIVA',
          propuestasEscenario: propuestas
        })
      }))
      .sort((a, b) => {
        if (RANK_SEMAFORO[a.preEval.semaforo] !== RANK_SEMAFORO[b.preEval.semaforo]) {
          return RANK_SEMAFORO[a.preEval.semaforo] - RANK_SEMAFORO[b.preEval.semaforo];
        }
        return b.preEval.indiceCompatibilidad - a.preEval.indiceCompatibilidad;
      });
  }, [target, vacantes, docentesById, colegiosByRbd, propuestas, propuestasPorVacanteId, asignaturasPorCubrirPorVacante, busqueda, filtroComuna, soloDisponibles]);

  const resultadosVacante = useMemo(() => {
    if (target.modo !== 'CUPO_A_PERSONAS') return [];
    const { vacante } = target;
    const tipoCob = vacante.vacanteCondicional ? 'TRANSITORIA_CONDICIONAL' : 'DEFINITIVA';
    const q = busqueda.toLowerCase().trim();

    return personas
      .filter(p => {
        if (soloDisponibles && (propuestasPorDocenteId.get(p.origen.docenteId)?.length || 0) > 0) return false;
        if (filtroComuna !== 'TODAS' && p.comuna !== filtroComuna) return false;
        if (filtroCondicion === 'SIN_CONTINUIDAD') {
          if (p.tipoCarril !== 'NO_CONTINUIDAD_DOC' && p.tipoCarril !== 'GDP_PENDIENTE_DOC' && p.tipoCarril !== 'AAEE_21109') return false;
        } else if (filtroCondicion === 'TRASLADO' && p.tipoCarril !== 'TRASLADO') {
          return false;
        } else if (filtroCondicion === 'REMANENTE' && p.tipoCarril !== 'REMANENTE') {
          return false;
        } else if (filtroCondicion === 'AAEE' && p.tipoCarril !== 'AAEE_21109') {
          return false;
        }
        if (
          !cumpleFiltroCalidadContractual(
            {
              horasTitulares: p.horasTitulares,
              horasContrata: p.horasContrata,
              calidadJuridica: p.origen.calidadJuridica
            },
            filtroCalidad
          )
        ) {
          return false;
        }
        if (!q) return true;
        const txt = `${p.origen.nombreDocente} ${p.origen.runDocente} ${p.especialidadCargo} ${p.establecimientoNombre} ${p.comuna} ${p.carrilEtiqueta}`.toLowerCase();
        return txt.includes(q);
      })
      .map(p => ({
        persona: p,
        mismaEscuela: p.origen.rbdOrigen === vacante.rbd,
        preEval: preEvaluarCalceRapido({
          origen: p.origen,
          vacante,
          docenteOrigen: docentesById.get(p.origen.docenteId) || null,
          colegiosByRbd,
          esTrasladoCompleto: p.tipoCarril !== 'REMANENTE',
          tipoCobertura: tipoCob,
          propuestasEscenario: propuestas
        })
      }))
      .sort((a, b) => {
        if (RANK_SEMAFORO[a.preEval.semaforo] !== RANK_SEMAFORO[b.preEval.semaforo]) {
          return RANK_SEMAFORO[a.preEval.semaforo] - RANK_SEMAFORO[b.preEval.semaforo];
        }
        const prioridadOrden = (p: PersonaColaUnificada): number => {
          if (p.tipoCarril === 'NO_CONTINUIDAD_DOC' || p.tipoCarril === 'AAEE_21109') return 0;
          if (p.tipoCarril === 'GDP_PENDIENTE_DOC') return 1;
          if (p.tipoCarril === 'REMANENTE' && (p.horasHolgura ?? 0) >= vacante.horasContrato) return 2;
          if (p.tipoCarril === 'TRASLADO') return 3;
          return 4;
        };
        const ra = prioridadOrden(a.persona);
        const rb = prioridadOrden(b.persona);
        if (ra !== rb && Math.abs(a.preEval.indiceCompatibilidad - b.preEval.indiceCompatibilidad) <= 15) {
          return ra - rb;
        }
        if (b.preEval.indiceCompatibilidad !== a.preEval.indiceCompatibilidad) {
          return b.preEval.indiceCompatibilidad - a.preEval.indiceCompatibilidad;
        }
        return (b.persona.horasHolgura ?? 0) - (a.persona.horasHolgura ?? 0);
      });
  }, [target, personas, docentesById, colegiosByRbd, propuestas, propuestasPorDocenteId, busqueda, filtroComuna, filtroCalidad, filtroCondicion, soloDisponibles]);

  const badgeSem = (s: 'VERDE' | 'AMARILLO' | 'ROJO') =>
    s === 'VERDE'
      ? { box: 'bg-emerald-50/60 border-emerald-300', dot: 'bg-emerald-500', pill: 'bg-emerald-100 text-emerald-900' }
      : s === 'AMARILLO'
      ? { box: 'bg-amber-50/60 border-amber-300', dot: 'bg-amber-500', pill: 'bg-amber-100 text-amber-950' }
      : { box: 'bg-rose-50/50 border-rose-200', dot: 'bg-rose-500', pill: 'bg-rose-100 text-rose-900' };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-6xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
            <h3 className="font-black text-sm text-slate-900 truncate">
              {target.modo === 'PERSONA_A_CUPOS'
                ? `Buscar cupo para ${target.persona.origen.nombreDocente}`
                : `Buscar candidato para ${
                    target.vacante.asignaturaPrincipal || target.vacante.cargoInstitucional || target.vacante.nombres
                  } — ${colegiosByRbd.get(target.vacante.rbd)?.nombre || `RBD ${target.vacante.rbd}`}`}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200"
            aria-label="Cerrar panel de match"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body 2 columnas amplias */}
        <div className="flex-1 grid grid-cols-1 md:grid-cols-12 min-h-0 overflow-hidden">
          {/* Izquierda: Ficha enriquecida */}
          <div className="md:col-span-4 border-b md:border-b-0 md:border-r border-slate-200 p-4 bg-slate-50/70 space-y-3 overflow-y-auto">
            {target.modo === 'PERSONA_A_CUPOS' ? (
              <>
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-indigo-700">
                  <UserCheck className="w-4 h-4" />
                  <span>Funcionario seleccionado</span>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                  <div className="text-sm font-black text-slate-900">{target.persona.origen.nombreDocente}</div>
                  <div className="text-[11px] font-mono text-slate-500">{target.persona.origen.runDocente}</div>
                  <div className="text-xs font-semibold text-slate-700">
                    {target.persona.establecimientoNombre}
                    {target.persona.comuna ? ` (${target.persona.comuna})` : ''}
                  </div>
                  <div className="pt-1">
                    <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black border ${badgeCondicionCandidato(target.persona).cls}`}>
                      {badgeCondicionCandidato(target.persona).label}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-100 space-y-1 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-500">Perfil:</span>{' '}
                      <strong className="text-slate-900">{target.persona.especialidadCargo || 'Sin especificar'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Calidad:</span>{' '}
                      <strong className="text-slate-900">{target.persona.calidadEtiqueta}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Horas:</span>{' '}
                      <strong className="text-slate-900">{target.persona.origen.horas}h</strong> ({target.persona.horasTitulares}h Tit./Indef. + {target.persona.horasContrata}h Cont./PF)
                    </div>
                  </div>
                </div>

                {asignaturasActualesPersona.length > 0 && (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-black text-slate-800">
                      <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Asignaturas que imparte hoy</span>
                    </div>
                    <div className="space-y-1 max-h-48 overflow-y-auto">
                      {asignaturasActualesPersona.map(a => (
                        <div key={a.asignatura} className="flex items-center justify-between gap-2 text-[11px]">
                          <span className="text-slate-700 truncate">{a.asignatura}</span>
                          <span className="font-bold text-slate-900 tabular-nums shrink-0">{a.horasHa} HA</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            ) : (
              <>
                <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-amber-700">
                  <Building2 className="w-4 h-4" />
                  <span>Cupo seleccionado</span>
                </div>
                <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                  <div className="text-sm font-black text-slate-900">
                    {target.vacante.asignaturaPrincipal || target.vacante.cargoInstitucional || target.vacante.nombres}
                  </div>
                  <div className="text-xs font-semibold text-slate-700">
                    {colegiosByRbd.get(target.vacante.rbd)?.nombre || `RBD ${target.vacante.rbd}`}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {colegiosByRbd.get(target.vacante.rbd)?.comuna || ''} · RBD {target.vacante.rbd}
                  </div>
                  <div className="flex flex-wrap gap-1 pt-1 text-[10px]">
                    <span className={`px-1.5 py-0.5 rounded font-bold border ${ETIQUETAS_TIPO_VACANTE[target.vacante.tipoVacante || 'NN_DETECTADO'].className}`}>
                      {ETIQUETAS_TIPO_VACANTE[target.vacante.tipoVacante || 'NN_DETECTADO'].label}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                      {inferirFuenteVacante(target.vacante) === 'SUBVENCION_GENERAL' ? 'Subv. General' : inferirFuenteVacante(target.vacante)}
                    </span>
                  </div>
                  <div className="pt-2 border-t border-slate-100 space-y-1 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-500">Horas:</span>{' '}
                      <strong className="text-slate-900">{target.vacante.horasContrato}h</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">Personal:</span>{' '}
                      <strong className="text-slate-900">
                        {target.vacante.id.startsWith('vac_ast_') ? 'Asistente Ley 21.109' : 'Docente Ley 20.903'}
                      </strong>
                    </div>
                    {target.vacante.justificacionVacante && (
                      <div className="text-[11px] text-slate-600 pt-1 leading-snug">
                        {target.vacante.justificacionVacante}
                      </div>
                    )}
                    {target.vacante.vacanteCondicional && (
                      <div className="text-rose-800 font-bold flex items-center gap-1 pt-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Vacante condicional (solo transitoria)</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Desglose de asignaturas / cursos por cubrir */}
                {!target.vacante.id.startsWith('vac_ast_') && (
                  <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-black text-slate-800">
                      <span className="inline-flex items-center gap-1.5">
                        <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Asignaturas y cursos por cubrir</span>
                      </span>
                      {resumenAsigVacanteSel && resumenAsigVacanteSel.totalHorasDirectas > 0 && (
                        <span className="text-indigo-700 tabular-nums">
                          {resumenAsigVacanteSel.totalHorasDirectas} HA
                        </span>
                      )}
                    </div>

                    {resumenAsigVacanteSel && resumenAsigVacanteSel.directas.length > 0 ? (
                      <div className="space-y-1 max-h-44 overflow-y-auto pr-0.5">
                        {resumenAsigVacanteSel.directas.map((d, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded-lg bg-indigo-50/70 border border-indigo-100">
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 truncate">{d.asignatura}</div>
                              <div className="text-[10px] text-slate-500">{d.cursoNombre}</div>
                            </div>
                            <span className="font-black text-indigo-800 tabular-nums shrink-0">
                              {d.horasPedagogicas} HA
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : resumenAsigVacanteSel && resumenAsigVacanteSel.deficitEstablecimiento.length > 0 ? (
                      <div className="space-y-1 max-h-44 overflow-y-auto pr-0.5">
                        <div className="text-[10px] font-semibold text-amber-800 mb-1">
                          Sin cursos asignados directo; déficit curricular del establecimiento:
                        </div>
                        {resumenAsigVacanteSel.deficitEstablecimiento.slice(0, 6).map((def, idx) => (
                          <div key={idx} className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded-lg bg-amber-50 border border-amber-200">
                            <span className="font-bold text-slate-900 truncate">{def.asignatura}</span>
                            <span className="font-black text-amber-900 tabular-nums shrink-0">
                              -{def.horasPorCubrir} HA
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-[11px] text-slate-500">
                        Sin asignaciones horarias vinculadas a esta vacante todavía.
                      </div>
                    )}
                  </div>
                )}

                {/* Alerta de personal Sin Continuidad en la MISMA escuela */}
                {sinContinuidadMismaEscuela.length > 0 && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 space-y-2">
                    <div className="flex items-start gap-1.5 text-[11px] font-black text-amber-950">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <span>
                        Esta escuela tiene {sinContinuidadMismaEscuela.length} funcionario(s) Sin Continuidad
                      </span>
                    </div>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                      {sinContinuidadMismaEscuela.map(({ persona: p, coincidePerfil }) => (
                        <div
                          key={p.id}
                          className={`p-2 rounded-lg border text-[10px] ${
                            coincidePerfil
                              ? 'bg-rose-50 border-rose-300 text-rose-950'
                              : 'bg-white border-amber-200 text-slate-800'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 font-black">
                            <span className="truncate">{p.origen.nombreDocente}</span>
                            {coincidePerfil && (
                              <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white text-[9px] shrink-0">
                                Mismo perfil
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-slate-600 tabular-nums">
                            {p.calidadEtiqueta} · {p.origen.horas}h · {p.especialidadCargo || 'Sin esp.'}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}

            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-950">
              Las opciones están ordenadas por compatibilidad normativa (Verde → Amarillo → Rojo) priorizando personal <strong>Sin Continuidad</strong> antes que <strong>Holguras / Remanentes</strong>.
            </div>
          </div>

          {/* Derecha: Lista rankeada */}
          <div className="md:col-span-8 flex flex-col min-h-0">
            <div className="p-3 border-b border-slate-200 flex flex-wrap items-center gap-2 bg-white">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  type="text"
                  value={busqueda}
                  onChange={e => setBusqueda(e.target.value)}
                  placeholder={target.modo === 'PERSONA_A_CUPOS' ? 'Filtrar cupo, asignatura o escuela...' : 'Filtrar candidato, especialidad o escuela...'}
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl"
                />
              </div>

              <select
                value={filtroComuna}
                onChange={e => setFiltroComuna(e.target.value)}
                className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
              >
                <option value="TODAS">Todas comunas</option>
                {comunasDisponibles.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              {target.modo === 'CUPO_A_PERSONAS' && (
                <>
                  <select
                    aria-label="Filtrar candidatos por condición"
                    value={filtroCondicion}
                    onChange={e =>
                      setFiltroCondicion(
                        e.target.value as 'TODAS' | 'SIN_CONTINUIDAD' | 'TRASLADO' | 'REMANENTE' | 'AAEE'
                      )
                    }
                    className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    <option value="TODAS">Todas las condiciones</option>
                    <option value="SIN_CONTINUIDAD">Solo Sin Continuidad</option>
                    <option value="TRASLADO">Solo Traslados</option>
                    <option value="REMANENTE">Solo Holguras / Remanentes</option>
                    <option value="AAEE">Solo AA.EE. Ley 21.109</option>
                  </select>

                  <select
                    aria-label="Filtrar candidatos por calidad contractual"
                    value={filtroCalidad}
                    onChange={e => setFiltroCalidad(e.target.value as FiltroCalidadContractual)}
                    className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    <option value="TODAS">Toda calidad</option>
                    <option value="TITULAR_O_MIXTO">Titulares / Indef.</option>
                    <option value="SOLO_CONTRATA">Contrata / PF</option>
                  </select>
                </>
              )}

              <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={soloDisponibles}
                  onChange={e => setSoloDisponibles(e.target.checked)}
                  className="w-3.5 h-3.5 rounded accent-indigo-600"
                />
                <span>{target.modo === 'PERSONA_A_CUPOS' ? 'Solo libres' : 'Solo esperando cupo'}</span>
              </label>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {target.modo === 'PERSONA_A_CUPOS' ? (
                resultadosPersona.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-500">
                    No se encontraron cupos con los filtros actuales.
                  </div>
                ) : (
                  resultadosPersona.map(({ vacante: v, est, resumenAsig, preEval }) => {
                    const st = badgeSem(preEval.semaforo);
                    const bloqueadoDuro =
                      preEval.yaExisteDuplicadoEnEscenario ||
                      (preEval.bloqueaConsolidacion && preEval.indiceCompatibilidad === 0);
                    const fuente = inferirFuenteVacante(v);
                    const directas = resumenAsig?.directas || [];
                    return (
                      <div key={v.id} className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${st.box}`}>
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.dot}`} />
                            <span className="text-xs font-black text-slate-900">
                              {v.asignaturaPrincipal || v.cargoInstitucional || `${v.nombres} ${v.apellidos}`}
                            </span>
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-black tabular-nums ${st.pill}`}>
                              {preEval.indiceCompatibilidad}%
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold tabular-nums">
                              {v.horasContrato}h
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-700 text-[10px] font-bold">
                              {fuente === 'SUBVENCION_GENERAL' ? 'Subv. General' : fuente}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-700">
                            <strong>{est?.nombre || `RBD ${v.rbd}`}</strong>
                            {est?.comuna ? ` (${est.comuna})` : ''} · {preEval.resumenCorto}
                          </div>
                          {directas.length > 0 && (
                            <div className="flex flex-wrap gap-1 pt-0.5">
                              {directas.slice(0, 3).map((d, idx) => (
                                <span
                                  key={idx}
                                  className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold tabular-nums"
                                >
                                  {d.asignatura} · {d.horasPedagogicas} HA ({d.cursoNombre})
                                </span>
                              ))}
                              {directas.length > 3 && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-bold">
                                  +{directas.length - 3} más
                                </span>
                              )}
                            </div>
                          )}
                          {preEval.motivoBloqueo && (
                            <div className="text-[10px] font-bold text-rose-800">{preEval.motivoBloqueo}</div>
                          )}
                        </div>

                        {puedeCalzarRapido && (
                          <button
                            type="button"
                            disabled={Boolean(operacionEnCurso) || bloqueadoDuro}
                            onClick={() => {
                              onAsignar(target.persona.origen, v);
                              onClose();
                            }}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed ${
                              preEval.bloqueaConsolidacion
                                ? 'bg-rose-600 hover:bg-rose-700 text-white'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{preEval.yaExisteDuplicadoEnEscenario ? 'Ya asignado' : 'Asignar aquí'}</span>
                          </button>
                        )}
                      </div>
                    );
                  })
                )
              ) : resultadosVacante.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  No se encontraron candidatos con los filtros actuales.
                </div>
              ) : (
                resultadosVacante.map(({ persona: p, mismaEscuela, preEval }) => {
                  const st = badgeSem(preEval.semaforo);
                  const condBadge = badgeCondicionCandidato(p);
                  const bloqueadoDuro =
                    preEval.yaExisteDuplicadoEnEscenario ||
                    (preEval.bloqueaConsolidacion && preEval.indiceCompatibilidad === 0);
                  const esAsistente = p.origen.estamentoPersonal === 'ASISTENTE';
                  return (
                    <div key={p.id} className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${st.box}`}>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.dot}`} />
                          <span className="text-xs font-black text-slate-900">{p.origen.nombreDocente}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-black tabular-nums ${st.pill}`}>
                            {preEval.indiceCompatibilidad}%
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-[10px] font-bold">
                            {p.calidadEtiqueta}
                          </span>
                          {mismaEscuela && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 border border-amber-400 text-[10px] font-black">
                              Misma escuela
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${condBadge.cls}`}>
                            {condBadge.label}
                          </span>
                          {!esAsistente && p.horasHolgura !== undefined && (() => {
                            const hContratoTotal = Math.max(p.horasTitulares + p.horasContrata, p.origen.horas);
                            if (p.horasHolgura >= 1 && p.horasHolgura >= target.vacante.horasContrato) {
                              return (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300 tabular-nums">
                                  ✓ Holgura suficiente (+{Math.round(p.horasHolgura * 10) / 10}h libres)
                                </span>
                              );
                            }
                            if (p.horasHolgura >= 1) {
                              return (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 text-sky-900 border border-sky-300 tabular-nums">
                                  Holgura: +{Math.round(p.horasHolgura * 10) / 10}h libres (contrato {hContratoTotal}h)
                                </span>
                              );
                            }
                            return (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-300 tabular-nums">
                                Contrato exacto ({Math.round((p.horasComprometidas ?? hContratoTotal) * 10) / 10}h/{hContratoTotal}h)
                              </span>
                            );
                          })()}
                          <span className="text-[10px] font-semibold text-slate-600 tabular-nums">
                            {esAsistente
                              ? `${p.horasTitulares}h Indef. + ${p.horasContrata}h PF`
                              : `${p.horasTitulares}h Tit. + ${p.horasContrata}h Cont.`}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-700">
                          <strong>{p.establecimientoNombre}</strong>
                          {p.comuna ? ` (${p.comuna})` : ''} · {p.especialidadCargo || 'Sin esp.'} · {preEval.resumenCorto}
                        </div>
                        {preEval.motivoBloqueo && (
                          <div className="text-[10px] font-bold text-rose-800">{preEval.motivoBloqueo}</div>
                        )}
                      </div>

                      {puedeCalzarRapido && (
                        <button
                          type="button"
                          disabled={Boolean(operacionEnCurso) || bloqueadoDuro}
                          onClick={() => {
                            onAsignar(p.origen, target.vacante);
                            onClose();
                          }}
                          className={`px-3 py-1.5 rounded-xl text-xs font-bold shrink-0 inline-flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed ${
                            preEval.bloqueaConsolidacion
                              ? 'bg-rose-600 hover:bg-rose-700 text-white'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{preEval.yaExisteDuplicadoEnEscenario ? 'Ya asignado' : 'Asignar aquí'}</span>
                        </button>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
