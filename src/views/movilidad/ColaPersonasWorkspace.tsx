import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Search,
  Trash2,
  UserCheck
} from 'lucide-react';
import {
  Docente,
  Establecimiento,
  PropuestaCalce,
  SolicitudMovilidad
} from '../../types';
import {
  AsistenteNoContinuidadItem,
  ContradiccionIntraEscuelaItem,
  ETIQUETAS_FLUJO,
  FLUJO_MOVILIDAD_SECUENCIA,
  FiltroCalidadContractual,
  OrigenSeleccionado,
  cumpleFiltroCalidadContractual,
  esTitularOIndefinidoPrioritario
} from './movilidadHelpers';

export type TipoCarrilCola =
  | 'NO_CONTINUIDAD_DOC'
  | 'GDP_PENDIENTE_DOC'
  | 'TRASLADO'
  | 'AAEE_21109'
  | 'REMANENTE';

export interface PersonaColaUnificada {
  id: string;
  origen: OrigenSeleccionado;
  tipoCarril: TipoCarrilCola;
  carrilEtiqueta: string;
  establecimientoNombre: string;
  comuna: string;
  horasTitulares: number;
  horasContrata: number;
  horasHolgura?: number;
  horasComprometidas?: number;
  calidadEtiqueta: string;
  especialidadCargo: string;
  solicitud?: SolicitudMovilidad;
  docentePendiente?: Docente;
  asistentePendiente?: AsistenteNoContinuidadItem;
}

export interface ColaPersonasWorkspaceProps {
  personas: PersonaColaUnificada[];
  colegios: Establecimiento[];
  comunasDisponibles: string[];
  colegiosByRbd: Map<string, Establecimiento>;
  propuestasPorDocenteId: Map<string, PropuestaCalce[]>;
  contradiccionesPorFuncionarioId: Map<string, ContradiccionIntraEscuelaItem[]>;
  filtroComuna: string;
  onChangeFiltroComuna: (val: string) => void;
  filtroEscuela: string;
  onChangeFiltroEscuela: (val: string) => void;
  filtroCalidad: FiltroCalidadContractual;
  onChangeFiltroCalidad: (val: FiltroCalidadContractual) => void;
  puedeEditarMovilidad: boolean;
  puedeEliminarMovilidad: boolean;
  operacionEnCurso: string | null;
  onAbrirMatchPersona: (persona: PersonaColaUnificada) => void;
  onAbrirNuevoTraslado: () => void;
  onFormalizarGdp: (doc: Docente) => void;
  onFormalizarAsistente: (item: AsistenteNoContinuidadItem) => void;
  onAvanzarFlujo: (sol: SolicitudMovilidad) => void;
  onRetrocederFlujo: (sol: SolicitudMovilidad) => void;
  onEliminarSolicitud: (sol: SolicitudMovilidad) => void;
  onVerMovimientos: () => void;
}

const ETIQUETA_CARRIL_BADGE: Record<TipoCarrilCola, string> = {
  NO_CONTINUIDAD_DOC: 'bg-rose-50 text-rose-800 border-rose-200',
  GDP_PENDIENTE_DOC: 'bg-amber-50 text-amber-900 border-amber-300',
  TRASLADO: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  AAEE_21109: 'bg-teal-50 text-teal-900 border-teal-200',
  REMANENTE: 'bg-slate-100 text-slate-700 border-slate-300'
};

export const ColaPersonasWorkspace: React.FC<ColaPersonasWorkspaceProps> = ({
  personas,
  colegios,
  comunasDisponibles,
  colegiosByRbd,
  propuestasPorDocenteId,
  contradiccionesPorFuncionarioId,
  filtroComuna,
  onChangeFiltroComuna,
  filtroEscuela,
  onChangeFiltroEscuela,
  filtroCalidad,
  onChangeFiltroCalidad,
  puedeEditarMovilidad,
  puedeEliminarMovilidad,
  operacionEnCurso,
  onAbrirMatchPersona,
  onAbrirNuevoTraslado,
  onFormalizarGdp,
  onFormalizarAsistente,
  onAvanzarFlujo,
  onRetrocederFlujo,
  onEliminarSolicitud,
  onVerMovimientos
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [filtroCarril, setFiltroCarril] = useState<'TODOS' | TipoCarrilCola>('TODOS');
  const [filtroEstado, setFiltroEstado] = useState<'TODOS' | 'ESPERANDO' | 'BORRADOR' | 'APLICADO'>('TODOS');

  const escuelasDisponibles = useMemo(
    () =>
      colegios
        .filter(c => filtroComuna === 'TODAS' || c.comuna === filtroComuna)
        .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es')),
    [colegios, filtroComuna]
  );

  const estadoDePersona = (p: PersonaColaUnificada): 'ESPERANDO' | 'BORRADOR' | 'APLICADO' => {
    const props = propuestasPorDocenteId.get(p.origen.docenteId) || [];
    if (props.some(pr => pr.estado === 'CONSOLIDADA')) return 'APLICADO';
    if (props.length > 0) return 'BORRADOR';
    return 'ESPERANDO';
  };

  const conteos = useMemo(() => {
    let esperando = 0;
    let borrador = 0;
    let aplicado = 0;
    for (const p of personas) {
      const est = estadoDePersona(p);
      if (est === 'ESPERANDO') esperando += 1;
      else if (est === 'BORRADOR') borrador += 1;
      else aplicado += 1;
    }
    return { total: personas.length, esperando, borrador, aplicado };
  }, [personas, propuestasPorDocenteId]);

  const filtradas = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return personas
      .filter(p => {
        const est = estadoDePersona(p);
        if (filtroEstado !== 'TODOS' && est !== filtroEstado) return false;
        if (filtroCarril !== 'TODOS' && p.tipoCarril !== filtroCarril) return false;
        if (filtroComuna !== 'TODAS' && p.comuna !== filtroComuna) return false;
        if (filtroEscuela !== 'TODAS' && p.origen.rbdOrigen !== filtroEscuela) return false;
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
        const txt = `${p.origen.nombreDocente} ${p.origen.runDocente} ${p.establecimientoNombre} ${p.comuna} ${p.especialidadCargo} ${p.carrilEtiqueta}`.toLowerCase();
        return txt.includes(q);
      })
      .sort((a, b) => {
        const pa = esTitularOIndefinidoPrioritario({
          horasTitulares: a.horasTitulares,
          horasContrata: a.horasContrata,
          calidadJuridica: a.origen.calidadJuridica
        });
        const pb = esTitularOIndefinidoPrioritario({
          horasTitulares: b.horasTitulares,
          horasContrata: b.horasContrata,
          calidadJuridica: b.origen.calidadJuridica
        });
        if (pa !== pb) return pa - pb;
        return a.origen.nombreDocente.localeCompare(b.origen.nombreDocente, 'es');
      });
  }, [personas, busqueda, filtroCarril, filtroEstado, filtroComuna, filtroEscuela, filtroCalidad, propuestasPorDocenteId]);

  const hayFiltros =
    busqueda.trim() !== '' ||
    filtroCarril !== 'TODOS' ||
    filtroEstado !== 'TODOS' ||
    filtroComuna !== 'TODAS' ||
    filtroEscuela !== 'TODAS' ||
    filtroCalidad !== 'TODAS';

  return (
    <section className="card-elevated p-4 sm:p-5 space-y-4">
      {/* Cabecera de la Cola */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <UserCheck className="w-4 h-4 text-indigo-600" />
            <span>Cola de Personas por Ubicar</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Todos los funcionarios esperando reubicación en un solo lugar. Titulares e indefinidos aparecen primero.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {puedeEditarMovilidad && (
            <button
              type="button"
              onClick={onAbrirNuevoTraslado}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nuevo Traslado</span>
            </button>
          )}
          {conteos.borrador > 0 && (
            <button
              type="button"
              onClick={onVerMovimientos}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-950 border border-amber-300 text-xs font-bold tabular-nums"
            >
              <span>Ver {conteos.borrador} en borrador</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Píldoras de Estado */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'TODOS', label: `Todas (${conteos.total})` },
            { id: 'ESPERANDO', label: `Esperando cupo (${conteos.esperando})` },
            { id: 'BORRADOR', label: `En borrador (${conteos.borrador})` },
            { id: 'APLICADO', label: `Aplicadas (${conteos.aplicado})` }
          ] as const
        ).map(tab => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFiltroEstado(tab.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold tabular-nums transition-colors ${
              filtroEstado === tab.id
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Fila única de filtros */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, RUN, escuela o especialidad..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl"
          />
        </div>

        <select
          aria-label="Filtrar cola por comuna"
          value={filtroComuna}
          onChange={e => onChangeFiltroComuna(e.target.value)}
          className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
        >
          <option value="TODAS">Comuna: Todas</option>
          {comunasDisponibles.map(c => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar cola por escuela"
          value={filtroEscuela}
          onChange={e => onChangeFiltroEscuela(e.target.value)}
          className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
        >
          <option value="TODAS">Escuela: Todas</option>
          {escuelasDisponibles.map(c => (
            <option key={c.rbd} value={c.rbd}>
              {c.nombre}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar cola por calidad contractual"
          value={filtroCalidad}
          onChange={e => onChangeFiltroCalidad(e.target.value as FiltroCalidadContractual)}
          className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
        >
          <option value="TODAS">Calidad: Todas</option>
          <option value="TITULAR_O_MIXTO">Titulares / Indef. (incl. mixtos)</option>
          <option value="SOLO_TITULAR">Solo Titular / Indefinido</option>
          <option value="MIXTO">Mixto (Tit. + Cont.)</option>
          <option value="SOLO_CONTRATA">Solo Contrata / Plazo Fijo</option>
          <option value="REEMPLAZANTE">Reemplazante</option>
        </select>

        <select
          aria-label="Filtrar cola por motivo"
          value={filtroCarril}
          onChange={e => setFiltroCarril(e.target.value as 'TODOS' | TipoCarrilCola)}
          className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
        >
          <option value="TODOS">Motivo: Todos</option>
          <option value="NO_CONTINUIDAD_DOC">Sin Continuidad (Cola)</option>
          <option value="GDP_PENDIENTE_DOC">Propuesta GDP pendiente</option>
          <option value="TRASLADO">Traslado Voluntario</option>
          <option value="AAEE_21109">AA.EE. Ley 21.109</option>
          <option value="REMANENTE">Horas Remanentes</option>
        </select>
      </div>

      {hayFiltros && (
        <div className="flex items-center justify-between text-[11px] text-slate-600">
          <span>
            Mostrando <strong className="text-slate-900">{filtradas.length}</strong> de {personas.length} personas
          </span>
          <button
            type="button"
            onClick={() => {
              setBusqueda('');
              setFiltroCarril('TODOS');
              setFiltroEstado('TODOS');
              onChangeFiltroComuna('TODAS');
              onChangeFiltroEscuela('TODAS');
              onChangeFiltroCalidad('TODAS');
            }}
            className="px-2.5 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold"
          >
            Limpiar filtros
          </button>
        </div>
      )}

      {/* Tabla limpia a ancho completo */}
      {filtradas.length === 0 ? (
        <div className="p-10 text-center rounded-2xl border border-dashed border-slate-300 text-xs text-slate-500">
          No hay personas en la cola que coincidan con los filtros seleccionados.
        </div>
      ) : (
        <div className="border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Funcionario</th>
                <th className="py-2.5 px-3">Escuela de Origen</th>
                <th className="py-2.5 px-3">Especialidad / Horas</th>
                <th className="py-2.5 px-3">Motivo y Etapa</th>
                <th className="py-2.5 px-3">Estado en Mesa</th>
                <th className="py-2.5 px-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtradas.map(p => {
                const propsDoc = propuestasPorDocenteId.get(p.origen.docenteId) || [];
                const estEstado = estadoDePersona(p);
                const alertas = contradiccionesPorFuncionarioId.get(p.origen.docenteId) || [];
                const sol = p.solicitud;
                const idxFlujo = sol ? FLUJO_MOVILIDAD_SECUENCIA.indexOf(sol.estadoFlujo) : -1;
                const esAsistente = p.origen.estamentoPersonal === 'ASISTENTE';

                return (
                  <tr key={p.id} className="hover:bg-slate-50/70 align-middle">
                    <td className="py-2.5 px-3">
                      <div className="font-black text-slate-900">{p.origen.nombreDocente}</div>
                      <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                        <span className="font-mono text-[10px] text-slate-500">{p.origen.runDocente}</span>
                        <span
                          className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${
                            p.horasTitulares > 0 && p.horasContrata > 0
                              ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                              : p.horasTitulares > 0
                              ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                              : 'bg-slate-100 text-slate-700 border-slate-300'
                          }`}
                        >
                          {p.calidadEtiqueta}
                        </span>
                      </div>
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800">{p.establecimientoNombre}</div>
                      <div className="text-[10px] text-slate-500">{p.comuna || `RBD ${p.origen.rbdOrigen}`}</div>
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-900">{p.especialidadCargo || 'Sin especificar'}</div>
                      <div className="text-[10px] text-slate-600 tabular-nums">
                        {p.origen.horas}h disp. ·{' '}
                        {esAsistente
                          ? `${p.horasTitulares}h Indef. + ${p.horasContrata}h PF`
                          : `${p.horasTitulares}h Tit. + ${p.horasContrata}h Cont.`}
                      </div>
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="space-y-1">
                        <span className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-bold border ${ETIQUETA_CARRIL_BADGE[p.tipoCarril]}`}>
                          {p.carrilEtiqueta}
                        </span>
                        {sol && (
                          <div className="flex items-center gap-1">
                            <span className={`px-1.5 py-0.2 rounded text-[10px] font-bold border ${ETIQUETAS_FLUJO[sol.estadoFlujo].badgeClass}`}>
                              {ETIQUETAS_FLUJO[sol.estadoFlujo].label}
                            </span>
                            {puedeEditarMovilidad && idxFlujo > 0 && idxFlujo <= 3 && (
                              <button
                                type="button"
                                disabled={Boolean(operacionEnCurso)}
                                onClick={() => onRetrocederFlujo(sol)}
                                className="p-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-600 disabled:opacity-40"
                                title="Retroceder etapa"
                              >
                                <ChevronLeft className="w-3 h-3" />
                              </button>
                            )}
                            {puedeEditarMovilidad && idxFlujo >= 0 && idxFlujo < FLUJO_MOVILIDAD_SECUENCIA.length - 1 && (
                              <button
                                type="button"
                                disabled={Boolean(operacionEnCurso)}
                                onClick={() => onAvanzarFlujo(sol)}
                                className="p-0.5 rounded bg-slate-100 hover:bg-indigo-100 text-indigo-700 disabled:opacity-40"
                                title={`Avanzar a ${ETIQUETAS_FLUJO[FLUJO_MOVILIDAD_SECUENCIA[idxFlujo + 1]].label}`}
                              >
                                <ChevronRight className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="space-y-1">
                        {estEstado === 'ESPERANDO' ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-slate-400" />
                            <span>Esperando cupo</span>
                          </span>
                        ) : (
                          propsDoc.map(pr => (
                            <span
                              key={pr.id}
                              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                                pr.estado === 'CONSOLIDADA'
                                  ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                                  : 'bg-amber-50 text-amber-950 border-amber-300'
                              }`}
                            >
                              <CheckCircle2 className={`w-3 h-3 shrink-0 ${pr.estado === 'CONSOLIDADA' ? 'text-emerald-600' : 'text-amber-600'}`} />
                              <span>
                                {pr.estado === 'CONSOLIDADA' ? 'Aplicado' : 'En borrador'} →{' '}
                                {colegiosByRbd.get(pr.rbdDestino)?.nombre || pr.rbdDestino}
                              </span>
                            </span>
                          ))
                        )}
                        {alertas.length > 0 && (
                          <div
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-950 border border-amber-300 text-[10px] font-bold"
                            title={alertas.map(a => `${a.vacanteTitulo} (${a.vacanteHoras}h): ${a.motivoCoincidencia}`).join('\n')}
                          >
                            <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                            <span>Su escuela pide: {alertas[0].vacanteTitulo}</span>
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {p.docentePendiente && puedeEditarMovilidad && (
                          <button
                            type="button"
                            disabled={Boolean(operacionEnCurso)}
                            onClick={() => onFormalizarGdp(p.docentePendiente!)}
                            className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-[10px] font-bold disabled:opacity-45"
                            title="Formalizar en cola Art. 42"
                          >
                            Formalizar
                          </button>
                        )}
                        {p.asistentePendiente && puedeEditarMovilidad && (
                          <button
                            type="button"
                            disabled={Boolean(operacionEnCurso)}
                            onClick={() => onFormalizarAsistente(p.asistentePendiente!)}
                            className="px-2 py-1 rounded-lg bg-teal-50 hover:bg-teal-100 text-teal-900 border border-teal-200 text-[10px] font-bold disabled:opacity-45"
                            title="Agregar a cola Ley 21.109"
                          >
                            Formalizar
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onAbrirMatchPersona(p)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
                            estEstado === 'ESPERANDO'
                              ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                              : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
                          }`}
                        >
                          <span>{estEstado === 'ESPERANDO' ? 'Buscar cupo' : 'Ver / Cambiar'}</span>
                          <ArrowRight className="w-3 h-3" />
                        </button>
                        {sol &&
                          puedeEliminarMovilidad &&
                          sol.estadoFlujo !== 'CONSOLIDADO' &&
                          sol.estadoFlujo !== 'RESOLUCION_EMITIDA' && (
                            <button
                              type="button"
                              onClick={() => onEliminarSolicitud(sol)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg"
                              title="Eliminar solicitud"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
