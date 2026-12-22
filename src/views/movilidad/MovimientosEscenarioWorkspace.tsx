import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCheck2,
  Layers,
  Printer,
  Sparkles,
  Trash2
} from 'lucide-react';
import {
  EscenarioCalce,
  Establecimiento,
  PropuestaCalce,
  SolicitudMovilidad
} from '../../types';

export interface MovimientosEscenarioWorkspaceProps {
  escenarioActivo: EscenarioCalce | null;
  escenarios: EscenarioCalce[];
  onChangeEscenarioActivoId: (id: string) => void;
  propuestas: PropuestaCalce[];
  rebotesPendientesCount: number;
  trasladosSinFirmaCount: number;
  colegiosByRbd: Map<string, Establecimiento>;
  solicitudesById: Map<string, SolicitudMovilidad>;
  puedeEditarMovilidad: boolean;
  puedeConsolidar: boolean;
  consolidacionDeshabilitada: boolean;
  tooltipConsolidacion: string;
  operacionEnCurso: string | null;
  flagCalceAutomatico: boolean;
  onSugerirAutomatico: () => void;
  onAbrirConsolidar: () => void;
  onEliminarPropuesta: (propuestaId: string) => void;
  onResolverRebote: (
    propuestaId: string,
    estadoResolucion: 'CUBIERTA_EN_CADENA' | 'DERIVADA_A_CONCURSO_GDP'
  ) => void;
  onImprimirNotificacion: (sol: SolicitudMovilidad, prop: PropuestaCalce) => void;
  onIrATraslados: () => void;
  onIrACola: () => void;
}

export const MovimientosEscenarioWorkspace: React.FC<MovimientosEscenarioWorkspaceProps> = ({
  escenarioActivo,
  escenarios,
  onChangeEscenarioActivoId,
  propuestas,
  rebotesPendientesCount,
  trasladosSinFirmaCount,
  colegiosByRbd,
  solicitudesById,
  puedeEditarMovilidad,
  puedeConsolidar,
  consolidacionDeshabilitada,
  tooltipConsolidacion,
  operacionEnCurso,
  flagCalceAutomatico,
  onSugerirAutomatico,
  onAbrirConsolidar,
  onEliminarPropuesta,
  onResolverRebote,
  onImprimirNotificacion,
  onIrATraslados,
  onIrACola
}) => {
  const [filtro, setFiltro] = useState<'TODAS' | 'BLOQUEADAS' | 'REBOTES_PEND'>('TODAS');
  const escenarioConsolidado =
    escenarioActivo?.estado === 'CONSOLIDADO' ||
    escenarioActivo?.estado === 'RESOLUCION_EMITIDA';

  const bloqueadasCount = propuestas.filter(p => p.bloqueaConsolidacion).length;
  const checklistOk =
    (bloqueadasCount === 0 ? 1 : 0) +
    (rebotesPendientesCount === 0 ? 1 : 0) +
    (trasladosSinFirmaCount === 0 ? 1 : 0);

  const visibles = propuestas.filter(p => {
    if (filtro === 'BLOQUEADAS') return p.bloqueaConsolidacion;
    if (filtro === 'REBOTES_PEND') {
      const est = p.estadoResolucionRebote || 'PENDIENTE';
      return p.generaRebote && Boolean(p.vacanteRebote) && est === 'PENDIENTE';
    }
    return true;
  });

  return (
    <section className="card-elevated p-4 sm:p-5 space-y-4">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
              <Layers className="w-4 h-4 text-indigo-600" />
              <span>Movimientos del Escenario</span>
            </h2>
            {escenarios.length > 0 && (
              <select
                aria-label="Escenario seleccionado"
                value={escenarioActivo?.id || ''}
                onChange={e => onChangeEscenarioActivoId(e.target.value)}
                className="px-2.5 py-1 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl"
              >
                {escenarios.map(e => (
                  <option key={e.id} value={e.id}>
                    {e.nombre}
                  </option>
                ))}
              </select>
            )}
          </div>
          <p className="text-xs text-slate-500">
            {escenarioConsolidado
              ? 'Estos movimientos ya fueron aplicados a la nómina.'
              : 'Aquí ves todos los movimientos en borrador antes de aplicarlos definitivamente a las escuelas.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {flagCalceAutomatico && puedeEditarMovilidad && !escenarioConsolidado && (
            <button
              type="button"
              disabled={!escenarioActivo || Boolean(operacionEnCurso)}
              onClick={onSugerirAutomatico}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-900 border border-indigo-200 text-xs font-bold disabled:opacity-45"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Optimizar automáticamente</span>
            </button>
          )}
          {puedeConsolidar && !escenarioConsolidado && (
            <button
              type="button"
              disabled={consolidacionDeshabilitada}
              title={tooltipConsolidacion}
              onClick={onAbrirConsolidar}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Aplicar en Nómina</span>
            </button>
          )}
        </div>
      </div>

      {/* Checklist de 3 pasos */}
      {escenarioActivo && !escenarioConsolidado && propuestas.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-2 text-xs">
          <button
            type="button"
            disabled={bloqueadasCount === 0}
            onClick={() => setFiltro(f => (f === 'BLOQUEADAS' ? 'TODAS' : 'BLOQUEADAS'))}
            className={`px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 font-bold disabled:cursor-default ${
              bloqueadasCount === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : filtro === 'BLOQUEADAS'
                ? 'bg-rose-600 border-rose-700 text-white'
                : 'bg-rose-50 border-rose-300 text-rose-900 hover:bg-rose-100'
            }`}
          >
            <span>
              {bloqueadasCount === 0
                ? '✓ Sin bloqueos normativos'
                : `${bloqueadasCount} con bloqueo normativo`}
            </span>
            {bloqueadasCount > 0 && <span className="text-[10px] underline">Filtrar</span>}
          </button>

          <button
            type="button"
            disabled={rebotesPendientesCount === 0}
            onClick={() => setFiltro(f => (f === 'REBOTES_PEND' ? 'TODAS' : 'REBOTES_PEND'))}
            className={`px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 font-bold disabled:cursor-default ${
              rebotesPendientesCount === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : filtro === 'REBOTES_PEND'
                ? 'bg-amber-600 border-amber-700 text-white'
                : 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
            }`}
          >
            <span>
              {rebotesPendientesCount === 0
                ? '✓ Vacantes de salida definidas'
                : `${rebotesPendientesCount} vacante(s) de salida por definir`}
            </span>
            {rebotesPendientesCount > 0 && <span className="text-[10px] underline">Filtrar</span>}
          </button>

          <button
            type="button"
            disabled={trasladosSinFirmaCount === 0}
            onClick={onIrATraslados}
            className={`px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-2 font-bold disabled:cursor-default ${
              trasladosSinFirmaCount === 0
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
            }`}
          >
            <span>
              {trasladosSinFirmaCount === 0
                ? '✓ Firmas de traslados completas'
                : `${trasladosSinFirmaCount} traslado(s) sin firma`}
            </span>
            {trasladosSinFirmaCount > 0 && <span className="text-[10px] underline">Ir a Cola</span>}
          </button>
        </div>
      )}

      {filtro !== 'TODAS' && (
        <div className="flex items-center gap-2 text-xs">
          <span className="text-slate-600">
            Filtro activo: <strong>{filtro === 'BLOQUEADAS' ? 'Solo bloqueadas' : 'Vacantes de salida pendientes'}</strong>
          </span>
          <button
            type="button"
            onClick={() => setFiltro('TODAS')}
            className="px-2 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-[11px]"
          >
            Ver todas ({propuestas.length})
          </button>
        </div>
      )}

      {visibles.length === 0 ? (
        <div className="p-10 text-center rounded-2xl border border-dashed border-slate-300 space-y-2">
          <div className="text-xs font-bold text-slate-700">
            {propuestas.length === 0
              ? 'Aún no hay movimientos en este escenario.'
              : 'No hay movimientos que coincidan con este filtro.'}
          </div>
          {propuestas.length === 0 && (
            <button
              type="button"
              onClick={onIrACola}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
            >
              <span>Ir a Cola de Personas para asignar cupos</span>
            </button>
          )}
        </div>
      ) : (
        <div className="border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Funcionario</th>
                <th className="py-2.5 px-3">Movimiento (Origen → Destino)</th>
                <th className="py-2.5 px-3">Horas y Calce</th>
                <th className="py-2.5 px-3">Vacante de Salida</th>
                <th className="py-2.5 px-3 text-right">Estado / Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {visibles.map(p => {
                const orig = colegiosByRbd.get(p.rbdOrigen)?.nombre || p.rbdOrigen;
                const dest = colegiosByRbd.get(p.rbdDestino)?.nombre || p.rbdDestino;
                const sol = p.solicitudMovilidadId ? solicitudesById.get(p.solicitudMovilidadId) : undefined;
                const estadoRebote = p.estadoResolucionRebote || 'PENDIENTE';

                return (
                  <tr key={p.id} className={p.bloqueaConsolidacion ? 'bg-rose-50/40' : 'hover:bg-slate-50/70'}>
                    <td className="py-2.5 px-3">
                      <div className="font-black text-slate-900">{p.nombreDocente}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {p.runDocente}
                        {p.estamentoPersonal === 'ASISTENTE' ? ' · AA.EE. 21.109' : ''}
                      </div>
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="text-slate-600">
                        {orig} → <span className="font-bold text-slate-900">{dest}</span>
                      </div>
                      {p.motivoBloqueo && (
                        <div className="text-[10px] font-bold text-rose-800 mt-0.5 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{p.motivoBloqueo}</span>
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 whitespace-nowrap tabular-nums">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[11px]">
                        {p.horasAsignadas}h
                      </span>{' '}
                      <span
                        className={`px-2 py-0.5 rounded font-black text-[11px] ${
                          p.indiceCompatibilidad >= 75
                            ? 'bg-emerald-50 text-emerald-800'
                            : p.indiceCompatibilidad >= 50
                            ? 'bg-amber-50 text-amber-900'
                            : 'bg-rose-50 text-rose-800'
                        }`}
                      >
                        {p.indiceCompatibilidad}%
                      </span>
                    </td>

                    <td className="py-2.5 px-3">
                      {!p.generaRebote || !p.vacanteRebote ? (
                        <span className="text-[11px] text-slate-400">No deja vacante</span>
                      ) : (
                        <div className="inline-flex items-center gap-1 flex-wrap">
                          <button
                            type="button"
                            disabled={!puedeEditarMovilidad || escenarioConsolidado || Boolean(operacionEnCurso)}
                            onClick={() => onResolverRebote(p.id, 'CUBIERTA_EN_CADENA')}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border disabled:opacity-45 ${
                              estadoRebote === 'CUBIERTA_EN_CADENA'
                                ? 'bg-indigo-600 text-white border-indigo-700'
                                : 'bg-white hover:bg-indigo-50 text-indigo-900 border-slate-300'
                            }`}
                          >
                            {estadoRebote === 'CUBIERTA_EN_CADENA' ? '✓ ' : ''}Cadena
                          </button>
                          <button
                            type="button"
                            disabled={!puedeEditarMovilidad || escenarioConsolidado || Boolean(operacionEnCurso)}
                            onClick={() => onResolverRebote(p.id, 'DERIVADA_A_CONCURSO_GDP')}
                            className={`px-2 py-1 rounded-lg text-[10px] font-bold border disabled:opacity-45 ${
                              estadoRebote === 'DERIVADA_A_CONCURSO_GDP'
                                ? 'bg-emerald-600 text-white border-emerald-700'
                                : 'bg-white hover:bg-emerald-50 text-emerald-900 border-slate-300'
                            }`}
                          >
                            {estadoRebote === 'DERIVADA_A_CONCURSO_GDP' ? '✓ ' : ''}Concurso GDP
                          </button>
                          {estadoRebote === 'PENDIENTE' && (
                            <span className="text-[10px] font-bold text-amber-800 ml-1">Pendiente</span>
                          )}
                        </div>
                      )}
                    </td>

                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold border inline-flex items-center gap-1 ${
                            p.bloqueaConsolidacion
                              ? 'bg-rose-100 text-rose-800 border-rose-300'
                              : p.estado === 'CONSOLIDADA'
                              ? 'bg-emerald-600 text-white border-emerald-700'
                              : 'bg-amber-50 text-amber-950 border-amber-300'
                          }`}
                        >
                          {p.estado === 'CONSOLIDADA' && <CheckCircle2 className="w-3 h-3" />}
                          <span>
                            {p.bloqueaConsolidacion
                              ? 'Bloqueada'
                              : p.estado === 'CONSOLIDADA'
                              ? 'Aplicada'
                              : 'En borrador'}
                          </span>
                        </span>
                        {sol && (
                          <button
                            type="button"
                            onClick={() => onImprimirNotificacion(sol, p)}
                            className="p-1.5 rounded-lg bg-slate-100 hover:bg-indigo-100 text-indigo-700"
                            title="Emitir notificación"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {puedeEditarMovilidad && !escenarioConsolidado && (
                          <button
                            type="button"
                            onClick={() => onEliminarPropuesta(p.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600"
                            title="Quitar movimiento"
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

      {escenarioActivo && !escenarioConsolidado && propuestas.length > 0 && checklistOk === 3 && (
        <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>Todo en orden (3/3). Ya puedes pulsar "Aplicar en Nómina".</span>
        </div>
      )}
    </section>
  );
};
