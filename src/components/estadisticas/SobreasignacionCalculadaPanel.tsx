import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowUpRight,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  Filter,
  Scale,
  Search,
  ShieldAlert,
  TrendingUp,
  Users
} from 'lucide-react';
import { ComunaValleDiguillin, Establecimiento } from '../../types';
import {
  CategoriaExcesoContratoCalculado,
  DocenteContratoCalculadoExcedido
} from '../../services/estadisticasHorasService';
import { normalizarRut } from '../../utils/rutUtils';

interface SobreasignacionCalculadaPanelProps {
  docentesExcedidos: DocenteContratoCalculadoExcedido[];
  colegios: Establecimiento[];
  periodoActivo: number;
  comunaFiltroInicial?: string;
  onAbrirColegio?: (est: Establecimiento) => void;
}

type CriterioFiltroExceso = 'TODOS' | 'AMBOS' | 'SUPERA_44' | 'SOLO_SUPERIOR_REAL';
type CalidadFiltro =
  | 'TODAS'
  | 'TITULAR'
  | 'CONTRATA'
  | 'REEMPLAZANTE'
  | 'POSTULANDO_A_TITULARIDAD';
type VistaPanel = 'por_docente' | 'por_colegio';

const COMUNAS: ComunaValleDiguillin[] = [
  'Bulnes',
  'Chillán',
  'Chillán Viejo',
  'El Carmen',
  'Pemuco',
  'San Ignacio',
  'Yungay'
];

function fmtHoras(horas: number): string {
  const r = Math.round((Number(horas) || 0) * 100) / 100;
  return `${r.toLocaleString('es-CL', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}h`;
}

function badgeCondicion(categoria: CategoriaExcesoContratoCalculado) {
  if (categoria === 'AMBOS') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950/60 dark:text-rose-200 dark:border-rose-700/70 whitespace-nowrap">
        <ShieldAlert className="w-3 h-3" />
        &gt; 44h y &gt; Real
      </span>
    );
  }
  if (categoria === 'SOLO_SUPERIOR_44') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-100 text-purple-800 border border-purple-300 dark:bg-purple-950/60 dark:text-purple-200 dark:border-purple-700/70 whitespace-nowrap">
        <Scale className="w-3 h-3" />
        Solo &gt; 44h
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-800 border border-amber-300 dark:bg-amber-950/60 dark:text-amber-200 dark:border-amber-700/70 whitespace-nowrap">
      <TrendingUp className="w-3 h-3" />
      &gt; Real (≤ 44h)
    </span>
  );
}

function etiquetaCategoriaTexto(categoria: CategoriaExcesoContratoCalculado): string {
  if (categoria === 'AMBOS') return 'Crítico (> 44h y > Real)';
  if (categoria === 'SOLO_SUPERIOR_44') return 'Solo > 44h';
  return '> Contrato Real (<= 44h)';
}

function etiquetaCalidad(calidad: string): string {
  const norm = String(calidad || '').toUpperCase();
  if (norm === 'TITULAR') return 'Titular';
  if (norm === 'CONTRATA') return 'Contrata';
  if (norm === 'REEMPLAZANTE') return 'Reemplazante';
  if (norm === 'POSTULANDO_A_TITULARIDAD') return 'Post. Titularidad';
  return calidad || 'Sin dato';
}

export const SobreasignacionCalculadaPanel: React.FC<SobreasignacionCalculadaPanelProps> = ({
  docentesExcedidos,
  colegios,
  periodoActivo,
  comunaFiltroInicial = 'TODAS',
  onAbrirColegio
}) => {
  const [criterioFiltro, setCriterioFiltro] = useState<CriterioFiltroExceso>('TODOS');
  const [comunaFiltro, setComunaFiltro] = useState<string>(comunaFiltroInicial || 'TODAS');
  const [calidadFiltro, setCalidadFiltro] = useState<CalidadFiltro>('TODAS');
  const [vista, setVista] = useState<VistaPanel>('por_docente');
  const [busqueda, setBusqueda] = useState<string>('');

  useEffect(() => {
    setComunaFiltro(comunaFiltroInicial || 'TODAS');
  }, [comunaFiltroInicial]);

  const colegiosPorRbd = useMemo(() => {
    const map = new Map<string, Establecimiento>();
    for (const c of colegios) {
      map.set(c.rbd, c);
    }
    return map;
  }, [colegios]);

  // Subconjunto base filtrado por comuna, calidad jurídica y búsqueda (antes del filtro KPI)
  const docentesBaseFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const qRut = normalizarRut(q);
    return docentesExcedidos.filter(d => {
      if (comunaFiltro !== 'TODAS' && d.comuna !== comunaFiltro) return false;
      if (calidadFiltro !== 'TODAS' && String(d.calidadJuridica || '').toUpperCase() !== calidadFiltro) {
        return false;
      }
      if (!q) return true;
      return (
        d.nombreCompleto.toLowerCase().includes(q) ||
        d.nombreColegio.toLowerCase().includes(q) ||
        d.rbd.toLowerCase().includes(q) ||
        d.run.toLowerCase().includes(q) ||
        (qRut.length >= 4 && normalizarRut(d.run).includes(qRut))
      );
    });
  }, [docentesExcedidos, comunaFiltro, calidadFiltro, busqueda]);

  // Métricas KPI sobre el subconjunto base
  const kpis = useMemo(() => {
    const runsUnicos = new Set<string>();
    const colegiosSet = new Set<string>();
    let ambosCount = 0;
    let ambosExceso44 = 0;
    let supera44Count = 0;
    let supera44Exceso = 0;
    let soloRealCount = 0;
    let totalExcesoSobreReal = 0;

    for (const d of docentesBaseFiltrados) {
      const rutNorm = normalizarRut(d.run);
      if (rutNorm) runsUnicos.add(rutNorm);
      colegiosSet.add(d.rbd);
      totalExcesoSobreReal += d.excesoSobreReal;

      if (d.categoria === 'AMBOS') {
        ambosCount++;
        ambosExceso44 += d.excesoSobre44;
      }
      if (d.supera44) {
        supera44Count++;
        supera44Exceso += d.excesoSobre44;
      }
      if (d.categoria === 'SOLO_SUPERIOR_REAL') {
        soloRealCount++;
      }
    }

    return {
      totalCount: docentesBaseFiltrados.length,
      runsUnicos: runsUnicos.size,
      colegiosCount: colegiosSet.size,
      ambosCount,
      ambosExceso44: Number(ambosExceso44.toFixed(2)),
      supera44Count,
      supera44Exceso: Number(supera44Exceso.toFixed(2)),
      soloRealCount,
      totalExcesoSobreReal: Number(totalExcesoSobreReal.toFixed(2))
    };
  }, [docentesBaseFiltrados]);

  // Filas finales aplicando criterioFiltro
  const filasFiltradas = useMemo(() => {
    if (criterioFiltro === 'TODOS') return docentesBaseFiltrados;
    if (criterioFiltro === 'AMBOS') {
      return docentesBaseFiltrados.filter(d => d.categoria === 'AMBOS');
    }
    if (criterioFiltro === 'SUPERA_44') {
      return docentesBaseFiltrados.filter(d => d.supera44);
    }
    return docentesBaseFiltrados.filter(d => d.categoria === 'SOLO_SUPERIOR_REAL');
  }, [docentesBaseFiltrados, criterioFiltro]);

  // Agrupación por establecimiento
  const resumenPorColegio = useMemo(() => {
    const mapa = new Map<
      string,
      {
        rbd: string;
        nombre: string;
        comuna: ComunaValleDiguillin;
        totalExcedidos: number;
        casosAmbos: number;
        casosSolo44: number;
        casosSoloReal: number;
        totalExcesoSobreReal: number;
        totalExcesoSobre44: number;
      }
    >();

    for (const d of filasFiltradas) {
      let item = mapa.get(d.rbd);
      if (!item) {
        item = {
          rbd: d.rbd,
          nombre: d.nombreColegio,
          comuna: d.comuna,
          totalExcedidos: 0,
          casosAmbos: 0,
          casosSolo44: 0,
          casosSoloReal: 0,
          totalExcesoSobreReal: 0,
          totalExcesoSobre44: 0
        };
        mapa.set(d.rbd, item);
      }
      item.totalExcedidos++;
      if (d.categoria === 'AMBOS') item.casosAmbos++;
      else if (d.categoria === 'SOLO_SUPERIOR_44') item.casosSolo44++;
      else item.casosSoloReal++;
      item.totalExcesoSobreReal += d.excesoSobreReal;
      item.totalExcesoSobre44 += d.excesoSobre44;
    }

    return Array.from(mapa.values())
      .map(c => ({
        ...c,
        totalExcesoSobreReal: Number(c.totalExcesoSobreReal.toFixed(2)),
        totalExcesoSobre44: Number(c.totalExcesoSobre44.toFixed(2))
      }))
      .sort((a, b) => {
        if (b.casosAmbos !== a.casosAmbos) return b.casosAmbos - a.casosAmbos;
        if (b.totalExcedidos !== a.totalExcedidos) return b.totalExcedidos - a.totalExcedidos;
        return b.totalExcesoSobreReal - a.totalExcesoSobreReal;
      });
  }, [filasFiltradas]);

  const handleExportarExcel = () => {
    if (filasFiltradas.length === 0) return;

    const rowsDocentes = filasFiltradas.map(d => ({
      RBD: d.rbd,
      Establecimiento: d.nombreColegio,
      Comuna: d.comuna,
      RUN: d.run,
      Docente: d.nombreCompleto,
      Estamento: d.estamento,
      'Calidad Jurídica': etiquetaCalidad(d.calidadJuridica),
      'Aula (HA)': d.horasAulaPedagogicas,
      'No Lectivas (h)': Number(d.horasNoLectivas.toFixed(2)),
      'Recreo (h)': Number(d.horasRecreo.toFixed(2)),
      'Institucional (h)': d.horasInstitucionales,
      'Colaborativo (h)': d.horasColaborativo,
      'Contrato Real (h)': d.contratoReal,
      'Contrato Calculado (h)': d.contratoCalculado,
      'Exceso vs Real (h)': d.excesoSobreReal,
      'Exceso vs 44h (h)': d.excesoSobre44,
      Condición: etiquetaCategoriaTexto(d.categoria)
    }));

    const rowsColegios = resumenPorColegio.map(c => ({
      RBD: c.rbd,
      Establecimiento: c.nombre,
      Comuna: c.comuna,
      'Total Docentes Excedidos': c.totalExcedidos,
      'Casos > 44h y > Real': c.casosAmbos,
      'Solo > 44h': c.casosSolo44,
      '> Real (<= 44h)': c.casosSoloReal,
      'Total Exceso vs Real (h)': c.totalExcesoSobreReal,
      'Total Exceso vs 44h (h)': c.totalExcesoSobre44
    }));

    const wb = XLSX.utils.book_new();
    const wsDoc = XLSX.utils.json_to_sheet(rowsDocentes);
    XLSX.utils.book_append_sheet(wb, wsDoc, 'Docentes Excedidos');
    const wsCol = XLSX.utils.json_to_sheet(rowsColegios);
    XLSX.utils.book_append_sheet(wb, wsCol, 'Resumen por Colegio');
    XLSX.writeFile(wb, `Sobreasignacion_Contrato_Calculado_${periodoActivo}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* Encabezado */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-200 text-[10px] font-black uppercase tracking-wider border border-rose-200 dark:border-rose-800/70">
                <AlertTriangle className="w-3 h-3" />
                Auditoría de Jornada • Periodo {periodoActivo}
              </span>
            </div>
            <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
              Docentes con Contrato Calculado &gt; 44h y/o &gt; Contrato Real
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 max-w-3xl">
              Compara el contrato calculado normativo (<strong className="text-slate-800 dark:text-slate-200">Ley 20.903</strong>)
              frente al tope legal máximo de <strong className="text-slate-800 dark:text-slate-200">44 horas semanales</strong> (Art. 68 Estatuto Docente)
              y al <strong className="text-slate-800 dark:text-slate-200">contrato real vigente</strong> de cada docente.
            </p>
          </div>

          <button
            type="button"
            onClick={handleExportarExcel}
            disabled={filasFiltradas.length === 0}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl text-xs font-bold shadow-sm transition-colors whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>Exportar Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* 4 Tarjetas KPI Interactivas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setCriterioFiltro('TODOS')}
          className={`text-left p-4 rounded-2xl border shadow-sm transition-all ${
            criterioFiltro === 'TODOS'
              ? 'bg-slate-900 text-white border-slate-900 ring-2 ring-slate-400/50 dark:bg-slate-800 dark:border-slate-500'
              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-slate-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${criterioFiltro === 'TODOS' ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'}`}>
              Total Excedidos
            </span>
            <Users className={`w-4 h-4 ${criterioFiltro === 'TODOS' ? 'text-white' : 'text-slate-500'}`} />
          </div>
          <div className="text-3xl font-black mt-2 tabular-nums">
            {kpis.totalCount.toLocaleString('es-CL')}
          </div>
          <div className={`text-[11px] mt-1 font-medium ${criterioFiltro === 'TODOS' ? 'text-slate-300' : 'text-slate-600 dark:text-slate-400'}`}>
            {kpis.runsUnicos} RUNs únicos • {kpis.colegiosCount} colegios
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCriterioFiltro('AMBOS')}
          className={`text-left p-4 rounded-2xl border shadow-sm transition-all ${
            criterioFiltro === 'AMBOS'
              ? 'bg-rose-600 text-white border-rose-600 ring-2 ring-rose-300 dark:ring-rose-500/40'
              : 'bg-white dark:bg-slate-900 border-rose-200 dark:border-rose-900/60 hover:border-rose-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${criterioFiltro === 'AMBOS' ? 'text-rose-100' : 'text-rose-700 dark:text-rose-300'}`}>
              Crítico (&gt; 44h y &gt; Real)
            </span>
            <ShieldAlert className={`w-4 h-4 ${criterioFiltro === 'AMBOS' ? 'text-white' : 'text-rose-600 dark:text-rose-400'}`} />
          </div>
          <div className={`text-3xl font-black mt-2 tabular-nums ${criterioFiltro === 'AMBOS' ? 'text-white' : 'text-rose-700 dark:text-rose-300'}`}>
            {kpis.ambosCount.toLocaleString('es-CL')}
          </div>
          <div className={`text-[11px] mt-1 font-medium ${criterioFiltro === 'AMBOS' ? 'text-rose-100' : 'text-rose-700/80 dark:text-rose-300/80'}`}>
            Exceso sobre 44h: <strong className="font-mono tabular-nums">{fmtHoras(kpis.ambosExceso44)}</strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCriterioFiltro('SUPERA_44')}
          className={`text-left p-4 rounded-2xl border shadow-sm transition-all ${
            criterioFiltro === 'SUPERA_44'
              ? 'bg-purple-600 text-white border-purple-600 ring-2 ring-purple-300 dark:ring-purple-500/40'
              : 'bg-white dark:bg-slate-900 border-purple-200 dark:border-purple-900/60 hover:border-purple-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${criterioFiltro === 'SUPERA_44' ? 'text-purple-100' : 'text-purple-700 dark:text-purple-300'}`}>
              Supera 44h Legales
            </span>
            <Scale className={`w-4 h-4 ${criterioFiltro === 'SUPERA_44' ? 'text-white' : 'text-purple-600 dark:text-purple-400'}`} />
          </div>
          <div className={`text-3xl font-black mt-2 tabular-nums ${criterioFiltro === 'SUPERA_44' ? 'text-white' : 'text-purple-700 dark:text-purple-300'}`}>
            {kpis.supera44Count.toLocaleString('es-CL')}
          </div>
          <div className={`text-[11px] mt-1 font-medium ${criterioFiltro === 'SUPERA_44' ? 'text-purple-100' : 'text-purple-700/80 dark:text-purple-300/80'}`}>
            Exceso total &gt; 44h: <strong className="font-mono tabular-nums">{fmtHoras(kpis.supera44Exceso)}</strong>
          </div>
        </button>

        <button
          type="button"
          onClick={() => setCriterioFiltro('SOLO_SUPERIOR_REAL')}
          className={`text-left p-4 rounded-2xl border shadow-sm transition-all ${
            criterioFiltro === 'SOLO_SUPERIOR_REAL'
              ? 'bg-amber-600 text-white border-amber-600 ring-2 ring-amber-300 dark:ring-amber-500/40'
              : 'bg-white dark:bg-slate-900 border-amber-200 dark:border-amber-900/60 hover:border-amber-400'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className={`text-[11px] font-bold uppercase tracking-wider ${criterioFiltro === 'SOLO_SUPERIOR_REAL' ? 'text-amber-100' : 'text-amber-700 dark:text-amber-300'}`}>
              &gt; Contrato Real (≤ 44h)
            </span>
            <Clock className={`w-4 h-4 ${criterioFiltro === 'SOLO_SUPERIOR_REAL' ? 'text-white' : 'text-amber-600 dark:text-amber-400'}`} />
          </div>
          <div className={`text-3xl font-black mt-2 tabular-nums ${criterioFiltro === 'SOLO_SUPERIOR_REAL' ? 'text-white' : 'text-amber-700 dark:text-amber-300'}`}>
            {kpis.soloRealCount.toLocaleString('es-CL')}
          </div>
          <div className={`text-[11px] mt-1 font-medium ${criterioFiltro === 'SOLO_SUPERIOR_REAL' ? 'text-amber-100' : 'text-amber-700/80 dark:text-amber-300/80'}`}>
            Exceso vs real (global): <strong className="font-mono tabular-nums">{fmtHoras(kpis.totalExcesoSobreReal)}</strong>
          </div>
        </button>
      </div>

      {/* Barra de Filtros y Selector de Vista */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 shadow-sm flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[220px] sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
              placeholder="Buscar docente, RUN, colegio o RBD..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={comunaFiltro}
              onChange={e => setComunaFiltro(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
            >
              <option value="TODAS">Todas las comunas</option>
              {COMUNAS.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <select
            value={calidadFiltro}
            onChange={e => setCalidadFiltro(e.target.value as CalidadFiltro)}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-rose-500/40"
          >
            <option value="TODAS">Todas las calidades</option>
            <option value="TITULAR">Titular</option>
            <option value="CONTRATA">Contrata</option>
            <option value="POSTULANDO_A_TITULARIDAD">Post. Titularidad</option>
            <option value="REEMPLAZANTE">Reemplazante</option>
          </select>

          <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setCriterioFiltro('AMBOS')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                criterioFiltro === 'AMBOS'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              &gt; 44h y &gt; Real
            </button>
            <button
              type="button"
              onClick={() => setCriterioFiltro('TODOS')}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                criterioFiltro === 'TODOS'
                  ? 'bg-slate-900 text-white dark:bg-slate-600 shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              Todos
            </button>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="inline-flex p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => setVista('por_docente')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                vista === 'por_docente'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Por Docente ({filasFiltradas.length})
            </button>
            <button
              type="button"
              onClick={() => setVista('por_colegio')}
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-colors ${
                vista === 'por_colegio'
                  ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Por Colegio ({resumenPorColegio.length})
            </button>
          </div>
        </div>
      </div>

      {/* Contenido Principal o Estado Vacío */}
      {filasFiltradas.length === 0 ? (
        <div className="bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 rounded-2xl p-10 text-center">
          <CheckCircle2 className="w-10 h-10 text-emerald-600 dark:text-emerald-400 mx-auto mb-3" />
          <h4 className="text-sm font-black text-emerald-900 dark:text-emerald-200">
            Sin docentes excedidos para los filtros seleccionados
          </h4>
          <p className="text-xs text-emerald-700 dark:text-emerald-300/80 mt-1 max-w-md mx-auto">
            No se registran docentes con contrato calculado superior a 44h ni superior a su contrato real en el subconjunto actual.
          </p>
        </div>
      ) : vista === 'por_docente' ? (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3">Docente</th>
                  <th className="px-3 py-3">Establecimiento</th>
                  <th className="px-3 py-3">Desglose Carga</th>
                  <th className="px-3 py-3 text-right">Contrato Real</th>
                  <th className="px-3 py-3 text-right">Contrato Calculado</th>
                  <th className="px-3 py-3 text-right">Exceso vs Real</th>
                  <th className="px-3 py-3 text-right">Exceso vs 44h</th>
                  <th className="px-3 py-3 text-center">Condición</th>
                  {onAbrirColegio && <th className="px-3 py-3 text-center">Acción</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {filasFiltradas.map(d => {
                  const est = colegiosPorRbd.get(d.rbd);
                  return (
                    <tr
                      key={`${d.rbd}-${d.id}`}
                      className={`transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 ${
                        d.categoria === 'AMBOS'
                          ? 'bg-rose-50/30 dark:bg-rose-950/15'
                          : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900 dark:text-white leading-tight">
                          {d.nombreCompleto}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[10px] text-slate-500 dark:text-slate-400">
                          <span className="font-mono">{d.run}</span>
                          <span>•</span>
                          <span>{d.estamento}</span>
                          <span>•</span>
                          <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                            {etiquetaCalidad(d.calidadJuridica)}
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200 leading-tight">
                          {d.nombreColegio}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                          RBD {d.rbd} • {d.comuna}
                        </div>
                      </td>
                      <td className="px-3 py-3 font-mono tabular-nums text-[11px] text-slate-600 dark:text-slate-300 whitespace-nowrap">
                        <div>
                          Aula: <strong>{d.horasAulaPedagogicas.toLocaleString('es-CL')} HA</strong> · HNL: {fmtHoras(d.horasNoLectivas)}
                        </div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          Recreo: {fmtHoras(d.horasRecreo)} · Inst: {fmtHoras(d.horasInstitucionales)}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-bold text-slate-800 dark:text-slate-200 whitespace-nowrap">
                        {fmtHoras(d.contratoReal)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-black text-rose-700 dark:text-rose-300 whitespace-nowrap">
                        {fmtHoras(d.contratoCalculado)}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {d.excesoSobreReal > 0 ? (
                          <span className="font-bold text-amber-700 dark:text-amber-300">
                            +{fmtHoras(d.excesoSobreReal)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums whitespace-nowrap">
                        {d.excesoSobre44 > 0 ? (
                          <span className="font-black text-rose-700 dark:text-rose-300">
                            +{fmtHoras(d.excesoSobre44)}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-center">
                        {badgeCondicion(d.categoria)}
                      </td>
                      {onAbrirColegio && (
                        <td className="px-3 py-3 text-center">
                          <button
                            type="button"
                            disabled={!est}
                            onClick={() => est && onAbrirColegio(est)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-600 hover:text-white dark:bg-slate-800 dark:hover:bg-rose-600 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition-colors disabled:opacity-40"
                          >
                            <span>Abrir</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 uppercase font-bold text-[10px] tracking-wider border-b border-slate-200 dark:border-slate-700">
                <tr>
                  <th className="px-4 py-3">Establecimiento</th>
                  <th className="px-3 py-3 text-center">Total Excedidos</th>
                  <th className="px-3 py-3 text-center text-rose-700 dark:text-rose-300">Casos &gt; 44h y &gt; Real</th>
                  <th className="px-3 py-3 text-center text-purple-700 dark:text-purple-300">Solo &gt; 44h</th>
                  <th className="px-3 py-3 text-center text-amber-700 dark:text-amber-300">&gt; Real (≤ 44h)</th>
                  <th className="px-3 py-3 text-right">Total Exceso vs Real</th>
                  <th className="px-3 py-3 text-right">Total Exceso vs 44h</th>
                  {onAbrirColegio && <th className="px-3 py-3 text-center">Acción</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {resumenPorColegio.map(c => {
                  const est = colegiosPorRbd.get(c.rbd);
                  return (
                    <tr
                      key={c.rbd}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-bold text-slate-900 dark:text-white">{c.nombre}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400">
                          RBD {c.rbd} • {c.comuna}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-center font-mono tabular-nums font-black text-slate-900 dark:text-white">
                        {c.totalExcedidos}
                      </td>
                      <td className="px-3 py-3 text-center font-mono tabular-nums font-black text-rose-700 dark:text-rose-300">
                        {c.casosAmbos > 0 ? c.casosAmbos : <span className="text-slate-400 font-normal">0</span>}
                      </td>
                      <td className="px-3 py-3 text-center font-mono tabular-nums font-bold text-purple-700 dark:text-purple-300">
                        {c.casosSolo44 > 0 ? c.casosSolo44 : <span className="text-slate-400 font-normal">0</span>}
                      </td>
                      <td className="px-3 py-3 text-center font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300">
                        {c.casosSoloReal > 0 ? c.casosSoloReal : <span className="text-slate-400 font-normal">0</span>}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-bold text-amber-700 dark:text-amber-300">
                        {c.totalExcesoSobreReal > 0 ? `+${fmtHoras(c.totalExcesoSobreReal)}` : <span className="text-slate-400">—</span>}
                      </td>
                      <td className="px-3 py-3 text-right font-mono tabular-nums font-black text-rose-700 dark:text-rose-300">
                        {c.totalExcesoSobre44 > 0 ? `+${fmtHoras(c.totalExcesoSobre44)}` : <span className="text-slate-400">—</span>}
                      </td>
                      {onAbrirColegio && (
                        <td className="px-3 py-3 text-center">
                          <button
                            type="button"
                            disabled={!est}
                            onClick={() => est && onAbrirColegio(est)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-rose-600 hover:text-white dark:bg-slate-800 dark:hover:bg-rose-600 text-slate-700 dark:text-slate-200 text-[11px] font-bold transition-colors disabled:opacity-40"
                          >
                            <span>Abrir</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
