import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  Search,
  Sparkles,
  UserCheck,
  X
} from 'lucide-react';
import {
  Docente,
  Establecimiento,
  PropuestaCalce
} from '../../types';
import {
  FiltroCalidadContractual,
  OrigenSeleccionado,
  cumpleFiltroCalidadContractual,
  preEvaluarCalceRapido
} from './movilidadHelpers';
import { PersonaColaUnificada } from './ColaPersonasWorkspace';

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
  puedeCalzarRapido,
  operacionEnCurso,
  onAsignar,
  onClose
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [filtroComuna, setFiltroComuna] = useState('TODAS');
  const [filtroCalidad, setFiltroCalidad] = useState<FiltroCalidadContractual>('TODAS');
  const [soloDisponibles, setSoloDisponibles] = useState(true);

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
        const txt = `${v.asignaturaPrincipal || ''} ${v.cargoInstitucional || ''} ${v.nombres} ${v.apellidos} ${est?.nombre || ''} ${est?.comuna || ''}`.toLowerCase();
        return txt.includes(q);
      })
      .map(v => ({
        vacante: v,
        est: colegiosByRbd.get(v.rbd),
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
  }, [target, vacantes, docentesById, colegiosByRbd, propuestas, propuestasPorVacanteId, busqueda, filtroComuna, soloDisponibles]);

  const resultadosVacante = useMemo(() => {
    if (target.modo !== 'CUPO_A_PERSONAS') return [];
    const { vacante } = target;
    const tipoCob = vacante.vacanteCondicional ? 'TRANSITORIA_CONDICIONAL' : 'DEFINITIVA';
    const q = busqueda.toLowerCase().trim();

    return personas
      .filter(p => {
        if (soloDisponibles && (propuestasPorDocenteId.get(p.origen.docenteId)?.length || 0) > 0) return false;
        if (filtroComuna !== 'TODAS' && p.comuna !== filtroComuna) return false;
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
        const txt = `${p.origen.nombreDocente} ${p.origen.runDocente} ${p.especialidadCargo} ${p.establecimientoNombre} ${p.comuna}`.toLowerCase();
        return txt.includes(q);
      })
      .map(p => ({
        persona: p,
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
        return b.preEval.indiceCompatibilidad - a.preEval.indiceCompatibilidad;
      });
  }, [target, personas, docentesById, colegiosByRbd, propuestas, propuestasPorDocenteId, busqueda, filtroComuna, filtroCalidad, soloDisponibles]);

  const badgeSem = (s: 'VERDE' | 'AMARILLO' | 'ROJO') =>
    s === 'VERDE'
      ? { box: 'bg-emerald-50/60 border-emerald-300', dot: 'bg-emerald-500', pill: 'bg-emerald-100 text-emerald-900' }
      : s === 'AMARILLO'
      ? { box: 'bg-amber-50/60 border-amber-300', dot: 'bg-amber-500', pill: 'bg-amber-100 text-amber-950' }
      : { box: 'bg-rose-50/50 border-rose-200', dot: 'bg-rose-500', pill: 'bg-rose-100 text-rose-900' };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-3 bg-slate-50">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
            <h3 className="font-black text-sm text-slate-900 truncate">
              {target.modo === 'PERSONA_A_CUPOS'
                ? `Buscar cupo para ${target.persona.origen.nombreDocente}`
                : `Buscar candidato para ${
                    target.vacante.asignaturaPrincipal || target.vacante.cargoInstitucional || target.vacante.nombres
                  }`}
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
          {/* Izquierda: Ficha */}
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
                    <div>
                      <span className="text-slate-500">Motivo:</span>{' '}
                      <strong className="text-slate-900">{target.persona.carrilEtiqueta}</strong>
                    </div>
                  </div>
                </div>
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
                    {target.vacante.vacanteCondicional && (
                      <div className="text-rose-800 font-bold flex items-center gap-1 pt-1">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Vacante condicional (solo transitoria)</span>
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}

            <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-[11px] text-indigo-950">
              Las opciones de la derecha están ordenadas automáticamente de mayor a menor compatibilidad normativa (Verde → Amarillo → Rojo).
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
                  placeholder={target.modo === 'PERSONA_A_CUPOS' ? 'Filtrar cupo o escuela...' : 'Filtrar candidato o escuela...'}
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
                <select
                  value={filtroCalidad}
                  onChange={e => setFiltroCalidad(e.target.value as FiltroCalidadContractual)}
                  className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
                >
                  <option value="TODAS">Toda calidad</option>
                  <option value="TITULAR_O_MIXTO">Titulares / Indef.</option>
                  <option value="SOLO_CONTRATA">Contrata / PF</option>
                </select>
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
                  resultadosPersona.map(({ vacante: v, est, preEval }) => {
                    const st = badgeSem(preEval.semaforo);
                    const bloqueadoDuro =
                      preEval.yaExisteDuplicadoEnEscenario ||
                      (preEval.bloqueaConsolidacion && preEval.indiceCompatibilidad === 0);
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
                          </div>
                          <div className="text-[11px] text-slate-700">
                            <strong>{est?.nombre || `RBD ${v.rbd}`}</strong>
                            {est?.comuna ? ` (${est.comuna})` : ''} · {preEval.resumenCorto}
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
                resultadosVacante.map(({ persona: p, preEval }) => {
                  const st = badgeSem(preEval.semaforo);
                  const bloqueadoDuro =
                    preEval.yaExisteDuplicadoEnEscenario ||
                    (preEval.bloqueaConsolidacion && preEval.indiceCompatibilidad === 0);
                  return (
                    <div key={p.id} className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${st.box}`}>
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${st.dot}`} />
                          <span className="text-xs font-black text-slate-900">{p.origen.nombreDocente}</span>
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-black tabular-nums ${st.pill}`}>
                            {preEval.indiceCompatibilidad}%
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-white border border-slate-300 text-slate-800 text-[10px] font-bold">
                            {p.calidadEtiqueta}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-700">
                          <strong>{p.establecimientoNombre}</strong>
                          {p.comuna ? ` (${p.comuna})` : ''} · {p.especialidadCargo} · {preEval.resumenCorto}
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
