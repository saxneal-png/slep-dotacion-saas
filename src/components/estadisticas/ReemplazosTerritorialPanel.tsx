import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  Clock,
  Download,
  GraduationCap,
  MapPin,
  Repeat,
  Search,
  UserCheck,
  Users
} from 'lucide-react';
import {
  AsistenteEducacion,
  ComunaValleDiguillin,
  Docente,
  Establecimiento
} from '../../types';
import {
  esAsistenteReemplazo,
  esDocenteReemplazo,
  esPropuestaNoContinuidad
} from '../../services/estadisticasHorasService';
import { normalizarRut } from '../../utils/rutUtils';

interface ReemplazosTerritorialPanelProps {
  colegios: Establecimiento[];
  docentes: Docente[];
  asistentes: AsistenteEducacion[];
  periodoActivo: number;
  comunaFiltroInicial?: string;
  onAbrirColegio?: (est: Establecimiento) => void;
}

interface FilaReemplazo {
  id: string;
  tipo: 'DOCENTE' | 'ASISTENTE';
  run: string;
  nombre: string;
  rbd: string;
  colegioNombre: string;
  comuna: ComunaValleDiguillin | 'Sin comuna';
  cargoOAsignatura: string;
  horasContrato: number;
  propuestaGdp: string;
  esNoContinuidad: boolean;
  reemplazoDeRun?: string;
  reemplazaANombre?: string;
  observacion?: string;
}

const COMUNAS: ComunaValleDiguillin[] = [
  'Bulnes',
  'Chillán',
  'Chillán Viejo',
  'El Carmen',
  'Pemuco',
  'San Ignacio',
  'Yungay'
];

export const ReemplazosTerritorialPanel: React.FC<ReemplazosTerritorialPanelProps> = ({
  colegios,
  docentes,
  asistentes,
  periodoActivo,
  comunaFiltroInicial = 'TODAS',
  onAbrirColegio
}) => {
  const [comunaFiltro, setComunaFiltro] = useState<string>(comunaFiltroInicial || 'TODAS');
  const [tipoFiltro, setTipoFiltro] = useState<'TODOS' | 'DOCENTE' | 'ASISTENTE'>('TODOS');
  const [estadoFiltro, setEstadoFiltro] = useState<'TODOS' | 'CONTINUIDAD' | 'NO_CONTINUIDAD'>('TODOS');
  const [busqueda, setBusqueda] = useState<string>('');

  const { colegiosPorRbd, docentesPorRun, asistentesPorRun } = useMemo(() => {
    const cMap = new Map<string, Establecimiento>();
    for (const c of colegios) {
      cMap.set(c.rbd, c);
    }

    const dMap = new Map<string, string>();
    for (const d of docentes) {
      const rutNorm = normalizarRut(d.run || '');
      if (rutNorm) {
        dMap.set(rutNorm, `${d.nombres || ''} ${d.apellidos || ''}`.trim());
      }
    }

    const aMap = new Map<string, string>();
    for (const a of asistentes) {
      const rutNorm = normalizarRut(a.run || '');
      if (rutNorm) {
        aMap.set(rutNorm, `${a.nombres || ''} ${a.apellidos || ''}`.trim());
      }
    }

    return { colegiosPorRbd: cMap, docentesPorRun: dMap, asistentesPorRun: aMap };
  }, [colegios, docentes, asistentes]);

  const todasLasFilas = useMemo<FilaReemplazo[]>(() => {
    const filas: FilaReemplazo[] = [];

    for (const d of docentes) {
      if (!esDocenteReemplazo(d)) continue;
      const est = colegiosPorRbd.get(d.rbd);
      const rutReempNorm = d.reemplazoDeRun ? normalizarRut(d.reemplazoDeRun) : '';
      filas.push({
        id: `doc-${d.id}`,
        tipo: 'DOCENTE',
        run: d.run || 'Sin RUN',
        nombre: `${d.nombres || ''} ${d.apellidos || ''}`.trim() || 'Sin nombre',
        rbd: d.rbd,
        colegioNombre: est?.nombre || `RBD ${d.rbd}`,
        comuna: est?.comuna || 'Sin comuna',
        cargoOAsignatura: d.asignaturaPrincipal || d.funcionPrincipal || 'Docente',
        horasContrato: Number(d.horasContrato) || 0,
        propuestaGdp: d.propuestaGdp || 'Sin propuesta',
        esNoContinuidad: esPropuestaNoContinuidad(d.propuestaGdp),
        reemplazoDeRun: d.reemplazoDeRun || undefined,
        reemplazaANombre: rutReempNorm ? docentesPorRun.get(rutReempNorm) || aMapFallback(asistentesPorRun, rutReempNorm) : undefined,
        observacion: d.observacionesDirector || undefined
      });
    }

    for (const a of asistentes) {
      if (a.activo === false) continue;
      if (!esAsistenteReemplazo(a)) continue;
      const est = colegiosPorRbd.get(a.rbd);
      const rutReempNorm = a.reemplazoDeRun ? normalizarRut(a.reemplazoDeRun) : '';
      filas.push({
        id: `asi-${a.id}`,
        tipo: 'ASISTENTE',
        run: a.run || 'Sin RUN',
        nombre: `${a.nombres || ''} ${a.apellidos || ''}`.trim() || 'Sin nombre',
        rbd: a.rbd,
        colegioNombre: est?.nombre || `RBD ${a.rbd}`,
        comuna: est?.comuna || 'Sin comuna',
        cargoOAsignatura: a.cargoFuncion || a.estamento || 'Asistente',
        horasContrato: Number(a.horasContrato) || 0,
        propuestaGdp: a.propuestaGdp || 'Sin propuesta',
        esNoContinuidad: esPropuestaNoContinuidad(a.propuestaGdp),
        reemplazoDeRun: a.reemplazoDeRun || undefined,
        reemplazaANombre: rutReempNorm ? asistentesPorRun.get(rutReempNorm) || docentesPorRun.get(rutReempNorm) : undefined,
        observacion: a.observaciones || undefined
      });
    }

    return filas.sort((x, y) => {
      const cCmp = String(x.comuna).localeCompare(String(y.comuna), 'es');
      if (cCmp !== 0) return cCmp;
      const eCmp = x.colegioNombre.localeCompare(y.colegioNombre, 'es');
      if (eCmp !== 0) return eCmp;
      return x.nombre.localeCompare(y.nombre, 'es');
    });
  }, [docentes, asistentes, colegiosPorRbd, docentesPorRun, asistentesPorRun]);

  const filasFiltradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const qRut = normalizarRut(q);
    return todasLasFilas.filter(f => {
      if (comunaFiltro !== 'TODAS' && f.comuna !== comunaFiltro) return false;
      if (tipoFiltro !== 'TODOS' && f.tipo !== tipoFiltro) return false;
      if (estadoFiltro === 'CONTINUIDAD' && f.esNoContinuidad) return false;
      if (estadoFiltro === 'NO_CONTINUIDAD' && !f.esNoContinuidad) return false;
      if (!q) return true;
      return (
        f.nombre.toLowerCase().includes(q) ||
        f.colegioNombre.toLowerCase().includes(q) ||
        f.rbd.toLowerCase().includes(q) ||
        f.cargoOAsignatura.toLowerCase().includes(q) ||
        f.run.toLowerCase().includes(q) ||
        (qRut.length >= 4 && normalizarRut(f.run).includes(qRut)) ||
        (f.reemplazaANombre?.toLowerCase().includes(q) ?? false) ||
        (f.reemplazoDeRun?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [todasLasFilas, comunaFiltro, tipoFiltro, estadoFiltro, busqueda]);

  const resumen = useMemo(() => {
    let docentesCount = 0;
    let docentesHoras = 0;
    let asistentesCount = 0;
    let asistentesHoras = 0;
    let conVinculo = 0;
    const colegiosSet = new Set<string>();

    for (const f of filasFiltradas) {
      colegiosSet.add(f.rbd);
      if (f.tipo === 'DOCENTE') {
        docentesCount++;
        docentesHoras += f.horasContrato;
      } else {
        asistentesCount++;
        asistentesHoras += f.horasContrato;
      }
      if (f.reemplazoDeRun) conVinculo++;
    }

    return {
      totalCount: filasFiltradas.length,
      totalHoras: docentesHoras + asistentesHoras,
      docentesCount,
      docentesHoras,
      asistentesCount,
      asistentesHoras,
      conVinculo,
      colegiosCount: colegiosSet.size
    };
  }, [filasFiltradas]);

  const exportarCsv = () => {
    const encabezados = [
      'Estamento',
      'Nombre',
      'RUN',
      'Comuna',
      'Establecimiento',
      'RBD',
      'Cargo / Asignatura',
      'Horas Contrato',
      'Propuesta GDP',
      'Reemplaza a (Nombre)',
      'Reemplaza a (RUN)'
    ];
    const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const lineas = [
      encabezados.map(escape).join(';'),
      ...filasFiltradas.map(f =>
        [
          f.tipo === 'DOCENTE' ? 'Docente' : 'Asistente',
          f.nombre,
          f.run,
          f.comuna,
          f.colegioNombre,
          f.rbd,
          f.cargoOAsignatura,
          f.horasContrato,
          f.propuestaGdp,
          f.reemplazaANombre || '',
          f.reemplazoDeRun || ''
        ]
          .map(escape)
          .join(';')
      )
    ];
    const blob = new Blob(['\uFEFF' + lineas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reemplazos_slep_${periodoActivo}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-800/60 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-amber-700 dark:text-amber-300 uppercase tracking-wider">
            <span>Total Reemplazos</span>
            <Repeat className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {resumen.totalCount}
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            en {resumen.colegiosCount} {resumen.colegiosCount === 1 ? 'establecimiento' : 'establecimientos'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <span>Horas Totales</span>
            <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {resumen.totalHoras.toLocaleString('es-CL')} <span className="text-sm font-bold text-slate-500">hrs</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            ≈ {(resumen.totalHoras / 44).toFixed(1)} jornadas de 44h
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-200 dark:border-blue-800/60 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-blue-700 dark:text-blue-300 uppercase tracking-wider">
            <span>Docentes</span>
            <GraduationCap className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {resumen.docentesCount}
          </div>
          <div className="mt-1 text-xs text-blue-700 dark:text-blue-300 font-semibold tabular-nums">
            {resumen.docentesHoras.toLocaleString('es-CL')} hrs contrato
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-800/60 p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-300 uppercase tracking-wider">
            <span>Asistentes</span>
            <Briefcase className="w-4 h-4" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {resumen.asistentesCount}
          </div>
          <div className="mt-1 text-xs text-emerald-700 dark:text-emerald-300 font-semibold tabular-nums">
            {resumen.asistentesHoras.toLocaleString('es-CL')} hrs contrato
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 shadow-sm col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            <span>Con Vínculo</span>
            <UserCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="mt-2 text-2xl font-black text-slate-900 dark:text-white tabular-nums">
            {resumen.conVinculo}
            <span className="text-sm font-semibold text-slate-400"> / {resumen.totalCount}</span>
          </div>
          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            con titular/reemplazado asignado
          </div>
        </div>
      </div>

      {/* Barra de filtros */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 shadow-sm flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[220px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar nombre, RUN, colegio o RBD..."
              className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={comunaFiltro}
              onChange={e => setComunaFiltro(e.target.value)}
              className="text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="TODAS">Todas las comunas</option>
              {COMUNAS.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={tipoFiltro}
              onChange={e => setTipoFiltro(e.target.value as 'TODOS' | 'DOCENTE' | 'ASISTENTE')}
              className="text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-500"
            >
              <option value="TODOS">Todos los estamentos</option>
              <option value="DOCENTE">Solo Docentes</option>
              <option value="ASISTENTE">Solo Asistentes</option>
            </select>
          </div>

          <select
            value={estadoFiltro}
            onChange={e => setEstadoFiltro(e.target.value as 'TODOS' | 'CONTINUIDAD' | 'NO_CONTINUIDAD')}
            className="text-xs font-semibold rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-100 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-amber-500"
          >
            <option value="TODOS">Todas las propuestas GDP</option>
            <option value="CONTINUIDAD">Solo Continuidad</option>
            <option value="NO_CONTINUIDAD">Solo No Continuidad</option>
          </select>
        </div>

        <button
          type="button"
          onClick={exportarCsv}
          disabled={filasFiltradas.length === 0}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-40 text-white text-xs font-bold shadow-sm transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exportar CSV</span>
        </button>
      </div>

      {/* Tabla detallada */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Repeat className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Nómina de Funcionarios en Reemplazo ({periodoActivo})
            </h3>
          </div>
          <span className="text-xs font-mono text-slate-500 dark:text-slate-400">
            {resumen.totalCount} registros • {resumen.totalHoras.toLocaleString('es-CL')} hrs
          </span>
        </div>

        {filasFiltradas.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-slate-500 dark:text-slate-400">
            No se encontraron funcionarios de reemplazo con los filtros actuales.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 uppercase tracking-wider text-[11px] font-bold border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="py-2.5 px-4">Funcionario</th>
                  <th className="py-2.5 px-3">Estamento / Cargo</th>
                  <th className="py-2.5 px-3">Establecimiento</th>
                  <th className="py-2.5 px-3 text-right">Horas</th>
                  <th className="py-2.5 px-3">Propuesta GDP</th>
                  <th className="py-2.5 px-3">A quién reemplaza</th>
                  <th className="py-2.5 px-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filasFiltradas.map(f => {
                  const estObj = colegiosPorRbd.get(f.rbd);
                  return (
                    <tr
                      key={f.id}
                      className="hover:bg-amber-50/40 dark:hover:bg-slate-800/60 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">{f.nombre}</div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                          {f.run}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            f.tipo === 'DOCENTE'
                              ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-200'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-200'
                          }`}
                        >
                          {f.tipo === 'DOCENTE' ? (
                            <GraduationCap className="w-3 h-3" />
                          ) : (
                            <Briefcase className="w-3 h-3" />
                          )}
                          {f.tipo === 'DOCENTE' ? 'Docente' : 'Asistente'}
                        </span>
                        <div className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
                          {f.cargoOAsignatura}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-100 flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{f.colegioNombre}</span>
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {f.comuna} • RBD {f.rbd}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                        {f.horasContrato.toLocaleString('es-CL')}h
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            f.esNoContinuidad
                              ? 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200'
                              : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                          }`}
                        >
                          {f.propuestaGdp}
                        </span>
                      </td>
                      <td className="py-2.5 px-3">
                        {f.reemplazoDeRun ? (
                          <div>
                            <div className="font-semibold text-slate-800 dark:text-slate-100">
                              {f.reemplazaANombre || 'RUN vinculado'}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {f.reemplazoDeRun}
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] italic text-slate-400 dark:text-slate-500">
                            Sin vincular
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        {estObj && onAbrirColegio && (
                          <button
                            type="button"
                            onClick={() => onAbrirColegio(estObj)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-amber-100 dark:bg-slate-800 dark:hover:bg-amber-900/40 text-slate-700 hover:text-amber-800 dark:text-slate-200 dark:hover:text-amber-200 text-[11px] font-bold transition-colors"
                          >
                            <span>Abrir</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

function aMapFallback(map: Map<string, string>, key: string): string | undefined {
  return map.get(key);
}
