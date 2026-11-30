import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Building2,
  Download,
  ExternalLink,
  Filter,
  Search,
  ShieldAlert,
  Users
} from 'lucide-react';
import {
  AsignacionHoraria,
  CursoSae,
  Docente,
  Establecimiento
} from '../../types';
import {
  calcularImprocedenciasSepPieTerritorio,
  CasoImprocedenciaDocente,
  FuenteImprocedenciaSepPie,
  ResumenImprocedenciaColegio
} from '../../services/improcedenciasSepPieTerritorialService';

type VistaImprocedencia = 'por_colegio' | 'por_docente';
type FiltroFuente = 'TODAS' | FuenteImprocedenciaSepPie;

interface ImprocedenciasSepPieTerritorialPanelProps {
  colegios: Establecimiento[];
  cursos: CursoSae[];
  docentes: Docente[];
  asignaciones: AsignacionHoraria[];
  periodoActivo: number;
  comunaFiltroInicial?: string;
  onAbrirColegio?: (est: Establecimiento) => void;
}

function fmtNum(n: number): string {
  const r = Math.round((Number(n) || 0) * 100) / 100;
  return Number.isInteger(r) ? r.toLocaleString('es-CL') : r.toLocaleString('es-CL', { maximumFractionDigits: 2 });
}

function badgeFuente(fuente: FuenteImprocedenciaSepPie) {
  if (fuente === 'SEP') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
        SEP
      </span>
    );
  }
  if (fuente === 'PIE') {
    return (
      <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-900 border border-purple-300">
        PIE
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-900 border border-rose-300">
      SEP y PIE
    </span>
  );
}

export const ImprocedenciasSepPieTerritorialPanel: React.FC<ImprocedenciasSepPieTerritorialPanelProps> = ({
  colegios,
  cursos,
  docentes,
  asignaciones,
  periodoActivo,
  comunaFiltroInicial = 'TODAS',
  onAbrirColegio
}) => {
  const [vista, setVista] = useState<VistaImprocedencia>('por_colegio');
  const [filtroFuente, setFiltroFuente] = useState<FiltroFuente>('TODAS');
  const [comunaFiltro, setComunaFiltro] = useState<string>(comunaFiltroInicial || 'TODAS');
  const [soloConImprocedencia, setSoloConImprocedencia] = useState<boolean>(true);
  const [busqueda, setBusqueda] = useState('');

  const comunasDisponibles = useMemo(() => {
    const set = new Set(colegios.map(c => c.comuna).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [colegios]);

  const colegiosPorComuna = useMemo(() => {
    if (comunaFiltro === 'TODAS') return colegios;
    return colegios.filter(c => c.comuna === comunaFiltro);
  }, [colegios, comunaFiltro]);

  const resumenTerritorial = useMemo(() => {
    const rbds = new Set(colegiosPorComuna.map(c => c.rbd));
    return calcularImprocedenciasSepPieTerritorio({
      colegios: colegiosPorComuna,
      cursos: cursos.filter(c => rbds.has(c.rbd)),
      docentes: docentes.filter(d => rbds.has(d.rbd)),
      asignaciones: asignaciones.filter(a => rbds.has(a.rbd))
    });
  }, [colegiosPorComuna, cursos, docentes, asignaciones]);

  const colegiosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return resumenTerritorial.colegios.filter((c: ResumenImprocedenciaColegio) => {
      if (soloConImprocedencia && c.docentesImprocedentesCount === 0) return false;
      if (filtroFuente === 'SEP' && c.horasImprocedentesSep <= 0) return false;
      if (filtroFuente === 'PIE' && c.horasImprocedentesPie <= 0) return false;
      if (filtroFuente === 'SEP_Y_PIE' && c.horasImprocedentesMixto <= 0) return false;
      if (q) {
        const matchCol = c.nombre.toLowerCase().includes(q) || c.rbd.toLowerCase().includes(q);
        const matchDoc = c.casos.some(
          d => d.nombreDocente.toLowerCase().includes(q) || d.run.toLowerCase().includes(q)
        );
        if (!matchCol && !matchDoc) return false;
      }
      return true;
    });
  }, [resumenTerritorial.colegios, soloConImprocedencia, filtroFuente, busqueda]);

  const casosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return resumenTerritorial.casos.filter((d: CasoImprocedenciaDocente) => {
      if (filtroFuente !== 'TODAS' && d.fuenteAfectada !== filtroFuente) return false;
      if (q) {
        const match =
          d.nombreDocente.toLowerCase().includes(q) ||
          d.run.toLowerCase().includes(q) ||
          d.establecimientoNombre.toLowerCase().includes(q) ||
          d.rbd.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [resumenTerritorial.casos, filtroFuente, busqueda]);

  const handleExportarExcel = () => {
    const wb = XLSX.utils.book_new();

    const rowsColegios = colegiosFiltrados.map(c => ({
      RBD: c.rbd,
      Establecimiento: c.nombre,
      Comuna: c.comuna,
      'Docentes Evaluados': c.totalDocentesEvaluados,
      'Docentes con Improcedencia': c.docentesImprocedentesCount,
      'Total Horas Improcedentes (h)': c.horasImprocedentesTotal,
      'Horas Improcedentes SEP (h)': c.horasImprocedentesSep,
      'Horas Improcedentes PIE (h)': c.horasImprocedentesPie,
      'Horas Improcedentes SEP y PIE (h)': c.horasImprocedentesMixto
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsColegios), 'Por_Establecimiento');

    const rowsDocentes = casosFiltrados.map(d => ({
      RBD: d.rbd,
      Establecimiento: d.establecimientoNombre,
      Comuna: d.comuna,
      RUN: d.run,
      Docente: d.nombreDocente,
      Estamento: d.estamento,
      'Calidad Jurídica': d.calidadJuridica,
      'Contrato Total (h)': d.horasContrato,
      'Subv. General Contratada (h)': d.horasSubvGenContrato,
      'SEP Contratada (h)': d.horasSepContrato,
      'PIE Contratada (h)': d.horasPieContrato,
      'HA Plan Estudio Titular': d.haPlanEstudioTitular,
      'Req. Subv. General (h)': d.reqSubvGenHoras,
      'Horas Improcedentes (h)': d.horasImprocedentes,
      'Fuente Afectada': d.fuenteAfectada === 'SEP_Y_PIE' ? 'SEP y PIE' : d.fuenteAfectada,
      'Asignaturas / Cursos Afectados': d.cursosAfectados.join(' | ')
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsDocentes), 'Detalle_Docentes');

    XLSX.writeFile(wb, `Improcedencias_PIE_SEP_SLEP_${periodoActivo}.xlsx`);
  };

  const { totales } = resumenTerritorial;

  return (
    <div className="space-y-5">
      {/* Cabecera Ejecutiva */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/50 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-black uppercase tracking-wider inline-flex items-center gap-1">
              <ShieldAlert className="w-3 h-3" />
              Control de Financiamiento · DFL 1 / SEP / Dec. 170
            </span>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
              Improcedencias Financieras PIE / SEP en el Territorio
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Detecta docentes cuyo Plan de Estudio regular (Subvención General) excede sus horas contratadas en Subvención General y está siendo cubierto improcedentemente con recursos SEP o PIE ({totales.totalColegiosEvaluados} establecimientos evaluados).
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportarExcel}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0 w-fit"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exportar Excel (2 Hojas)</span>
        </button>
      </div>

      {/* 4 Tarjetas KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-rose-800 uppercase">
            <span>Horas Improcedentes</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-rose-700 mt-1">
            {fmtNum(totales.totalHorasImprocedentes)}h
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            En <strong>{totales.totalColegiosConImprocedencia}</strong> de {totales.totalColegiosEvaluados} establecimientos
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-slate-700 uppercase">
            <span>Docentes Afectados</span>
            <Users className="w-4 h-4 text-slate-600" />
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-1">
            {totales.totalDocentesImprocedentes}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Con déficit de respaldo Subvención General
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-amber-800 uppercase">
            <span>Financiamiento SEP</span>
            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px]">Ley 20.248</span>
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-amber-700 mt-1">
            {fmtNum(totales.horasSoloSep)}h
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            <strong>{totales.casosSoloSep}</strong> docente(s) solo con SEP
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-purple-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-bold text-purple-800 uppercase">
            <span>Financiamiento PIE / Mixto</span>
            <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-900 text-[10px]">Dto. 170</span>
          </div>
          <div className="text-2xl font-black font-mono tabular-nums text-purple-700 mt-1">
            {fmtNum(totales.horasSoloPie + totales.horasMixtoSepPie)}h
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            PIE: <strong>{totales.casosSoloPie}</strong> ({fmtNum(totales.horasSoloPie)}h) · Mixto: <strong>{totales.casosMixtoSepPie}</strong> ({fmtNum(totales.horasMixtoSepPie)}h)
          </div>
        </div>
      </div>

      {/* Controles y Filtros */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
            <button
              type="button"
              onClick={() => setVista('por_colegio')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                vista === 'por_colegio' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Por Establecimiento ({colegiosFiltrados.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setVista('por_docente')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                vista === 'por_docente' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>Detalle por Docente ({casosFiltrados.length})</span>
            </button>
          </div>

          <div className="inline-flex items-center gap-1 text-[11px] bg-slate-100 p-1 rounded-xl border border-slate-200">
            <Filter className="w-3 h-3 text-slate-500 ml-1" />
            {(
              [
                { id: 'TODAS', label: 'Todas' },
                { id: 'SEP', label: 'Solo SEP' },
                { id: 'PIE', label: 'Solo PIE' },
                { id: 'SEP_Y_PIE', label: 'SEP y PIE' }
              ] as { id: FiltroFuente; label: string }[]
            ).map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFiltroFuente(f.id)}
                className={`px-2 py-0.5 rounded-lg font-bold cursor-pointer transition-colors ${
                  filtroFuente === f.id ? 'bg-rose-700 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {vista === 'por_colegio' && (
            <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none px-2">
              <input
                type="checkbox"
                checked={soloConImprocedencia}
                onChange={e => setSoloConImprocedencia(e.target.checked)}
                className="rounded border-slate-300 text-rose-600 focus:ring-rose-500"
              />
              <span>Solo con improcedencia</span>
            </label>
          )}

          <select
            value={comunaFiltro}
            onChange={e => setComunaFiltro(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
          >
            <option value="TODAS">Todas las comunas</option>
            {comunasDisponibles.map(c => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar escuela, RBD, docente o RUN..."
              className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs w-56 focus:outline-none focus:ring-2 focus:ring-rose-300"
            />
          </div>
        </div>
      </div>

      {/* Tabla Vista 1: Por Establecimiento */}
      {vista === 'por_colegio' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-700 uppercase font-bold text-[10px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Establecimiento</th>
                  <th className="px-3 py-3 text-center">Comuna</th>
                  <th className="px-3 py-3 text-center">Docentes Afectados</th>
                  <th className="px-3 py-3 text-center bg-rose-50/70 text-rose-900">Horas Improcedentes</th>
                  <th className="px-3 py-3 text-center bg-amber-50/70 text-amber-900">SEP</th>
                  <th className="px-3 py-3 text-center bg-purple-50/70 text-purple-900">PIE</th>
                  <th className="px-3 py-3 text-center bg-rose-50/40 text-rose-900">Mixto SEP/PIE</th>
                  <th className="px-3 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {colegiosFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-8 text-center text-slate-400 font-sans italic">
                      No hay establecimientos con improcedencias PIE/SEP bajo los filtros seleccionados.
                    </td>
                  </tr>
                ) : (
                  colegiosFiltrados.map(item => {
                    const estOriginal = colegios.find(c => c.rbd === item.rbd);
                    return (
                      <tr key={item.rbd} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-2.5 font-sans">
                          <div className="font-bold text-slate-900">{item.nombre}</div>
                          <div className="text-[10px] text-slate-500">
                            RBD {item.rbd} · {item.totalDocentesEvaluados} docentes evaluados
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center font-sans text-[11px] font-semibold text-slate-600">
                          {item.comuna}
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold">
                          {item.docentesImprocedentesCount > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-black text-[11px]">
                              {item.docentesImprocedentesCount}
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-bold">✓ 0</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center bg-rose-50/20">
                          {item.horasImprocedentesTotal > 0 ? (
                            <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 font-black text-[11px]">
                              {fmtNum(item.horasImprocedentesTotal)}h
                            </span>
                          ) : (
                            <span className="text-emerald-700 font-bold">0h</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-center bg-amber-50/20 font-bold text-amber-800">
                          {item.horasImprocedentesSep > 0 ? `${fmtNum(item.horasImprocedentesSep)}h` : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-center bg-purple-50/20 font-bold text-purple-800">
                          {item.horasImprocedentesPie > 0 ? `${fmtNum(item.horasImprocedentesPie)}h` : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-center bg-rose-50/10 font-bold text-rose-800">
                          {item.horasImprocedentesMixto > 0 ? `${fmtNum(item.horasImprocedentesMixto)}h` : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-right font-sans">
                          {estOriginal && onAbrirColegio && (
                            <button
                              type="button"
                              onClick={() => onAbrirColegio(estOriginal)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-rose-900 font-bold text-[11px] transition-colors cursor-pointer"
                            >
                              <span>Gestionar</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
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

      {/* Tabla Vista 2: Detalle Nominal por Docente */}
      {vista === 'por_docente' && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-700 uppercase font-bold text-[10px] border-b border-slate-200">
                <tr>
                  <th className="px-4 py-3">Docente</th>
                  <th className="px-3 py-3">Establecimiento</th>
                  <th className="px-3 py-3 text-center">Fuente</th>
                  <th className="px-3 py-3 text-center">Plan Estudio</th>
                  <th className="px-3 py-3 text-center">Subv. Gen. Cto / Req.</th>
                  <th className="px-3 py-3 text-center bg-rose-50/70 text-rose-900">Hrs Improcedentes</th>
                  <th className="px-3 py-3">Asignaturas / Cursos Afectados</th>
                  <th className="px-3 py-3 text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {casosFiltrados.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-6 py-8 text-center text-slate-400 font-sans italic">
                      No se encontraron docentes con improcedencias PIE/SEP bajo los filtros actuales.
                    </td>
                  </tr>
                ) : (
                  casosFiltrados.map(d => {
                    const estOriginal = colegios.find(c => c.rbd === d.rbd);
                    return (
                      <tr key={`${d.rbd}-${d.docenteId}`} className="hover:bg-slate-50/80 transition-colors">
                        <td className="px-4 py-2.5 font-sans">
                          <div className="font-bold text-slate-900">{d.nombreDocente}</div>
                          <div className="text-[10px] text-slate-500">
                            {d.run} · {d.calidadJuridica} · {d.horasContrato}h cto ({d.horasSepContrato}h SEP / {d.horasPieContrato}h PIE)
                          </div>
                        </td>
                        <td className="px-3 py-2.5 font-sans">
                          <div className="font-semibold text-slate-800">{d.establecimientoNombre}</div>
                          <div className="text-[10px] text-slate-500">
                            {d.comuna} · RBD {d.rbd}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-center font-sans">{badgeFuente(d.fuenteAfectada)}</td>
                        <td className="px-3 py-2.5 text-center font-bold text-slate-800">
                          {fmtNum(d.haPlanEstudioTitular)} HA
                        </td>
                        <td className="px-3 py-2.5 text-center font-bold text-slate-700">
                          {fmtNum(d.horasSubvGenContrato)} / {fmtNum(d.reqSubvGenHoras)}h
                        </td>
                        <td className="px-3 py-2.5 text-center bg-rose-50/20">
                          <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-900 font-black text-[11px]">
                            {fmtNum(d.horasImprocedentes)}h
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-sans max-w-xs">
                          <div className="flex flex-wrap gap-1">
                            {d.cursosAfectados.slice(0, 3).map((ca, idx) => (
                              <span
                                key={idx}
                                className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold border border-slate-200"
                              >
                                {ca}
                              </span>
                            ))}
                            {d.cursosAfectados.length > 3 && (
                              <span className="text-[10px] text-slate-500 font-bold">
                                +{d.cursosAfectados.length - 3} más
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-sans">
                          {estOriginal && onAbrirColegio && (
                            <button
                              type="button"
                              onClick={() => onAbrirColegio(estOriginal)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-100 text-slate-700 hover:text-rose-900 font-bold text-[11px] transition-colors cursor-pointer"
                            >
                              <span>Gestionar</span>
                              <ExternalLink className="w-3 h-3" />
                            </button>
                          )}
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
    </div>
  );
};
