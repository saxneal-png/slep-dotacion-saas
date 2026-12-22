import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  Search
} from 'lucide-react';
import {
  Docente,
  Establecimiento,
  PropuestaCalce,
  TipoRequerimientoVacante
} from '../../types';
import { esVacanteCargoDocente } from '../../services/movilidadTerritorialService';
import {
  ContradiccionIntraEscuelaItem,
  ETIQUETAS_TIPO_VACANTE,
  ResumenAsignaturasVacante,
  inferirFuenteVacante
} from './movilidadHelpers';

export interface CuposVacantesWorkspaceProps {
  vacantes: Docente[];
  colegios: Establecimiento[];
  comunasDisponibles: string[];
  colegiosByRbd: Map<string, Establecimiento>;
  propuestasPorVacanteId: Map<string, PropuestaCalce>;
  contradiccionesPorVacanteId: Map<string, ContradiccionIntraEscuelaItem[]>;
  asignaturasPorCubrirPorVacante: Map<string, ResumenAsignaturasVacante>;
  onAbrirMatchVacante: (vacante: Docente) => void;
  onVerAsignaturas: (vacante: Docente) => void;
}

export const CuposVacantesWorkspace: React.FC<CuposVacantesWorkspaceProps> = ({
  vacantes,
  colegios,
  comunasDisponibles,
  colegiosByRbd,
  propuestasPorVacanteId,
  contradiccionesPorVacanteId,
  asignaturasPorCubrirPorVacante,
  onAbrirMatchVacante,
  onVerAsignaturas
}) => {
  const [busqueda, setBusqueda] = useState('');
  const [filtroComuna, setFiltroComuna] = useState('TODAS');
  const [filtroEscuela, setFiltroEscuela] = useState('TODAS');
  const [filtroNaturaleza, setFiltroNaturaleza] = useState<'TODAS' | TipoRequerimientoVacante>('TODAS');
  const [filtroFuente, setFiltroFuente] = useState<'TODAS' | 'SUBVENCION_GENERAL' | 'SEP' | 'PIE'>('TODAS');
  const [filtroEstado, setFiltroEstado] = useState<'TODOS' | 'LIBRE' | 'BORRADOR' | 'APLICADA' | 'ALERTA'>('TODOS');

  const escuelasDisponibles = useMemo(
    () =>
      colegios
        .filter(c => filtroComuna === 'TODAS' || c.comuna === filtroComuna)
        .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es')),
    [colegios, filtroComuna]
  );

  const estadoVacante = (v: Docente): 'LIBRE' | 'BORRADOR' | 'APLICADA' => {
    const pr = propuestasPorVacanteId.get(v.id);
    if (!pr) return 'LIBRE';
    return pr.estado === 'CONSOLIDADA' ? 'APLICADA' : 'BORRADOR';
  };

  const conteos = useMemo(() => {
    let libres = 0;
    let borrador = 0;
    let aplicadas = 0;
    let conAlerta = 0;
    for (const v of vacantes) {
      const est = estadoVacante(v);
      if (est === 'LIBRE') libres += 1;
      else if (est === 'BORRADOR') borrador += 1;
      else aplicadas += 1;
      if ((contradiccionesPorVacanteId.get(v.id)?.length || 0) > 0) conAlerta += 1;
    }
    return { total: vacantes.length, libres, borrador, aplicadas, conAlerta };
  }, [vacantes, propuestasPorVacanteId, contradiccionesPorVacanteId]);

  const filtradas = useMemo(() => {
    const q = busqueda.toLowerCase().trim();
    return vacantes.filter(v => {
      const est = estadoVacante(v);
      const alertas = contradiccionesPorVacanteId.get(v.id) || [];
      if (filtroEstado === 'ALERTA' && alertas.length === 0) return false;
      if (
        (filtroEstado === 'LIBRE' || filtroEstado === 'BORRADOR' || filtroEstado === 'APLICADA') &&
        est !== filtroEstado
      ) {
        return false;
      }
      if (filtroNaturaleza !== 'TODAS') {
        const nat: TipoRequerimientoVacante = v.id.startsWith('vac_ast_')
          ? 'CARGO_ASISTENTE'
          : esVacanteCargoDocente(v)
          ? 'CARGO_DOCENTE'
          : 'HORAS_AULA';
        if (nat !== filtroNaturaleza) return false;
      }
      const colegio = colegiosByRbd.get(v.rbd);
      if (filtroComuna !== 'TODAS' && (colegio?.comuna || '') !== filtroComuna) return false;
      if (filtroEscuela !== 'TODAS' && v.rbd !== filtroEscuela) return false;
      if (filtroFuente !== 'TODAS' && inferirFuenteVacante(v) !== filtroFuente) return false;
      if (!q) return true;
      const txt = `${v.asignaturaPrincipal || ''} ${v.cargoInstitucional || ''} ${v.nombres} ${v.apellidos} ${v.rbd} ${colegio?.nombre || ''} ${colegio?.comuna || ''}`.toLowerCase();
      return txt.includes(q);
    });
  }, [
    vacantes,
    busqueda,
    filtroComuna,
    filtroEscuela,
    filtroNaturaleza,
    filtroFuente,
    filtroEstado,
    colegiosByRbd,
    propuestasPorVacanteId,
    contradiccionesPorVacanteId
  ]);

  const horasFiltradas = filtradas.reduce((acc, v) => acc + Number(v.horasContrato || 0), 0);

  return (
    <section className="card-elevated p-4 sm:p-5 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-amber-600" />
            <span>Cupos y Vacantes Disponibles</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
            {filtradas.length} cupo(s) mostrados · <strong>{horasFiltradas}h</strong> totales. Pulsa <strong>Buscar candidato →</strong> para ver quién calza mejor.
          </p>
        </div>
      </div>

      {/* Píldoras de estado */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: 'TODOS', label: `Todos (${conteos.total})` },
            { id: 'LIBRE', label: `Libres (${conteos.libres})` },
            { id: 'BORRADOR', label: `En borrador (${conteos.borrador})` },
            { id: 'APLICADA', label: `Aplicados (${conteos.aplicadas})` }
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
        {conteos.conAlerta > 0 && (
          <button
            type="button"
            onClick={() => setFiltroEstado(prev => (prev === 'ALERTA' ? 'TODOS' : 'ALERTA'))}
            className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-bold border tabular-nums transition-colors ${
              filtroEstado === 'ALERTA'
                ? 'bg-amber-600 text-white border-amber-700'
                : 'bg-amber-50 text-amber-950 border-amber-300 hover:bg-amber-100'
            }`}
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>Con alerta interna ({conteos.conAlerta})</span>
          </button>
        )}
      </div>

      {/* Fila única de filtros */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
        <div className="relative lg:col-span-2">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
          <input
            type="text"
            value={busqueda}
            onChange={e => setBusqueda(e.target.value)}
            placeholder="Buscar por especialidad, cargo, escuela o comuna..."
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-xl"
          />
        </div>

        <select
          aria-label="Filtrar cupos por comuna"
          value={filtroComuna}
          onChange={e => {
            const val = e.target.value;
            setFiltroComuna(val);
            if (val !== 'TODAS' && filtroEscuela !== 'TODAS' && colegiosByRbd.get(filtroEscuela)?.comuna !== val) {
              setFiltroEscuela('TODAS');
            }
          }}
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
          aria-label="Filtrar cupos por escuela"
          value={filtroEscuela}
          onChange={e => setFiltroEscuela(e.target.value)}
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
          aria-label="Filtrar cupos por tipo de personal"
          value={filtroNaturaleza}
          onChange={e => setFiltroNaturaleza(e.target.value as 'TODAS' | TipoRequerimientoVacante)}
          className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
        >
          <option value="TODAS">Tipo: Todos</option>
          <option value="HORAS_AULA">Horas Aula</option>
          <option value="CARGO_DOCENTE">Cargos Docentes</option>
          <option value="CARGO_ASISTENTE">Asistentes 21.109</option>
        </select>

        <select
          aria-label="Filtrar cupos por fuente"
          value={filtroFuente}
          onChange={e =>
            setFiltroFuente(e.target.value as 'TODAS' | 'SUBVENCION_GENERAL' | 'SEP' | 'PIE')
          }
          className="px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-300 rounded-xl"
        >
          <option value="TODAS">Fuente: Todas</option>
          <option value="SUBVENCION_GENERAL">Subv. General</option>
          <option value="SEP">SEP</option>
          <option value="PIE">PIE</option>
        </select>
      </div>

      {/* Tabla limpia */}
      {filtradas.length === 0 ? (
        <div className="p-10 text-center rounded-2xl border border-dashed border-slate-300 text-xs text-slate-500">
          No hay vacantes que coincidan con los filtros seleccionados.
        </div>
      ) : (
        <div className="border border-slate-200 rounded-2xl overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-2.5 px-3">Cupo / Especialidad</th>
                <th className="py-2.5 px-3">Establecimiento</th>
                <th className="py-2.5 px-3 text-right">Horas</th>
                <th className="py-2.5 px-3">Estado</th>
                <th className="py-2.5 px-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {filtradas.map(v => {
                const est = colegiosByRbd.get(v.rbd);
                const pr = propuestasPorVacanteId.get(v.id);
                const alertas = contradiccionesPorVacanteId.get(v.id) || [];
                const tipoMeta = ETIQUETAS_TIPO_VACANTE[v.tipoVacante || 'NN_DETECTADO'];
                const fuente = inferirFuenteVacante(v);
                const esAst = v.id.startsWith('vac_ast_');
                const esCargoDoc = !esAst && esVacanteCargoDocente(v);
                const resumenAsig = !esAst && !esCargoDoc ? asignaturasPorCubrirPorVacante.get(v.id) : undefined;

                return (
                  <tr key={v.id} className="hover:bg-slate-50/70 align-middle">
                    <td className="py-2.5 px-3">
                      <div className="font-black text-slate-900">
                        {v.asignaturaPrincipal || v.cargoInstitucional || `${v.nombres} ${v.apellidos}`}
                      </div>
                      <div className="flex flex-wrap items-center gap-1 mt-0.5 text-[10px]">
                        <span className={`px-1.5 py-0.2 rounded font-bold border ${tipoMeta.className}`}>
                          {tipoMeta.label}
                        </span>
                        <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-semibold">
                          {fuente === 'SUBVENCION_GENERAL' ? 'Subv. General' : fuente}
                        </span>
                        {esAst && (
                          <span className="px-1.5 py-0.2 rounded bg-teal-50 text-teal-900 border border-teal-200 font-bold">
                            AA.EE. Ley 21.109
                          </span>
                        )}
                        {v.vacanteCondicional && (
                          <span className="px-1.5 py-0.2 rounded bg-rose-50 text-rose-800 border border-rose-200 font-bold">
                            Condicional
                          </span>
                        )}
                        {!esAst && !esCargoDoc && resumenAsig && (
                          <button
                            type="button"
                            onClick={() => onVerAsignaturas(v)}
                            className="inline-flex items-center gap-0.5 text-indigo-700 hover:underline font-bold"
                          >
                            <Eye className="w-3 h-3" />
                            <span>Ver cursos</span>
                          </button>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800">{est?.nombre || `RBD ${v.rbd}`}</div>
                      <div className="text-[10px] text-slate-500">
                        RBD {v.rbd}
                        {est?.comuna ? ` · ${est.comuna}` : ''}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right">
                      <span className="px-2 py-0.5 rounded-lg bg-slate-900 text-white text-[11px] font-black tabular-nums">
                        {v.horasContrato}h
                      </span>
                    </td>

                    <td className="py-2.5 px-3">
                      <div className="space-y-1">
                        {!pr ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                            <span>Libre</span>
                          </span>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                              pr.estado === 'CONSOLIDADA'
                                ? 'bg-emerald-50 text-emerald-900 border-emerald-300'
                                : 'bg-amber-50 text-amber-950 border-amber-300'
                            }`}
                          >
                            <CheckCircle2 className={`w-3 h-3 shrink-0 ${pr.estado === 'CONSOLIDADA' ? 'text-emerald-600' : 'text-amber-600'}`} />
                            <span>
                              {pr.estado === 'CONSOLIDADA' ? 'Aplicada' : 'En borrador'} · {pr.nombreDocente}
                            </span>
                          </span>
                        )}
                        {alertas.length > 0 && (
                          <div
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-amber-100 text-amber-950 border border-amber-300 text-[10px] font-bold"
                            title={alertas
                              .map(a => `${a.funcionarioNombre} (${a.funcionarioCalidad} · ${a.funcionarioHoras}h) — ${a.motivoCoincidencia}`)
                              .join('\n')}
                          >
                            <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
                            <span>
                              Sin continuidad en misma escuela: {alertas[0].funcionarioNombre}
                            </span>
                          </div>
                        )}
                      </div>
                    </td>

                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onAbrirMatchVacante(v)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-[11px] font-bold transition-colors ${
                          !pr
                            ? 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300'
                        }`}
                      >
                        <span>{!pr ? 'Buscar candidato' : 'Ver / Cambiar'}</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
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
