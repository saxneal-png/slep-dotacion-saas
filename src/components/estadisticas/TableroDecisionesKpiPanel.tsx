import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Coins,
  Download,
  Filter,
  Layers,
  MapPin,
  PieChart,
  Scale,
  Search,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  UserX,
  Wand2
} from 'lucide-react';
import { ComunaValleDiguillin, Establecimiento } from '../../types';
import { EstadisticasTerritorialesHoras } from '../../services/estadisticasHorasService';

interface TableroDecisionesKpiPanelProps {
  statsTerritoriales: EstadisticasTerritorialesHoras;
  colegios: Establecimiento[];
  periodoActivo: number;
  comunaFiltroInicial?: string;
  onAbrirColegio?: (est: Establecimiento) => void;
  onOptimizarColegio?: (est: Establecimiento) => void;
  onIrAImprocedencias?: () => void;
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

function fmtHrs(horas: number): string {
  const signo = horas < 0 ? '-' : '';
  const totalMin = Math.round(Math.abs(Number(horas) || 0) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `${signo}${h.toLocaleString('es-CL')}h` : `${signo}${h.toLocaleString('es-CL')}h ${m}m`;
}

function fmtHa(ha: number): string {
  const val = Math.round((Number(ha) || 0) * 10) / 10;
  return `${val.toLocaleString('es-CL')} HA`;
}

type FiltroEstadoDocente = 'TODOS' | 'SIN_FUNCION_TOTAL' | 'PARCIAL';

export const TableroDecisionesKpiPanel: React.FC<TableroDecisionesKpiPanelProps> = ({
  statsTerritoriales,
  colegios,
  periodoActivo,
  comunaFiltroInicial = 'TODAS',
  onAbrirColegio,
  onOptimizarColegio,
  onIrAImprocedencias
}) => {
  const [comunaSeleccionada, setComunaSeleccionada] = useState<string>(comunaFiltroInicial || 'TODAS');
  const [busquedaDocente, setBusquedaDocente] = useState<string>('');
  const [filtroEstadoDocente, setFiltroEstadoDocente] = useState<FiltroEstadoDocente>('TODOS');
  const [puntoHoverRbd, setPuntoHoverRbd] = useState<string | null>(null);

  useEffect(() => {
    setComunaSeleccionada(comunaFiltroInicial || 'TODAS');
  }, [comunaFiltroInicial]);

  const colegiosPorRbd = useMemo(() => {
    const map = new Map<string, Establecimiento>();
    for (const c of colegios) {
      map.set(c.rbd, c);
    }
    return map;
  }, [colegios]);

  // Métricas filtradas dinámicamente por comuna (cuando comunaSeleccionada !== 'TODAS')
  const resumenFiltrado = useMemo(() => {
    const esTodas = comunaSeleccionada === 'TODAS';
    const cols = esTodas
      ? statsTerritoriales.porColegio
      : statsTerritoriales.porColegio.filter(c => c.comuna === comunaSeleccionada);

    const docentesLibresContrata = esTodas
      ? statsTerritoriales.indicadoresDecision.docentesContrataSinFuncion
      : statsTerritoriales.indicadoresDecision.docentesContrataSinFuncion.filter(
          d => d.comuna === comunaSeleccionada
        );

    let minLibresContrata = 0;
    let minLibresTitular = 0;
    let minHolguraTotal = 0;
    let docentesConLibresContrata = 0;
    let docentesConLibresTitular = 0;
    let docentesSinFuncionTotal = 0;
    let minSinFuncionTotal = 0;
    let docentesSobreasignados = 0;
    let docentesImprocedencia = 0;
    let minImprocedencia = 0;
    let colegiosIncumplen8020 = 0;
    let excesoHorasContrata8020 = 0;
    let colegiosConDesajuste = 0;
    let colegiosConDeficit = 0;
    let colegiosConHolguraContrata = 0;
    let sepSinAsignar = 0;
    let pieSinAsignar = 0;
    let subvGenSinAsignar = 0;
    let horasDemandaPlan = 0;
    let deficitCurricularTotal = 0;
    let horasContratoTotal = 0;
    let minComprometidasTotal = 0;

    for (const c of cols) {
      const ind = c.indicadoresDecision;
      minLibresContrata += Math.round(ind.horasLibresContrata * 60);
      minLibresTitular += Math.round(ind.horasLibresTitular * 60);
      minHolguraTotal += Math.round(c.horasVacantesLibresTotal * 60);
      docentesConLibresContrata += ind.docentesConLibresContrata;
      docentesConLibresTitular += ind.docentesConLibresTitular;
      docentesSinFuncionTotal += ind.docentesSinFuncionTotal;
      minSinFuncionTotal += Math.round(ind.horasSinFuncionTotal * 60);
      docentesSobreasignados += ind.docentesSobreasignadosCount;
      docentesImprocedencia += ind.docentesImprocedenciaSepPieCount;
      minImprocedencia += Math.round(ind.horasImprocedentesSepPie * 60);
      if (!c.calidadJuridica.cumpleNorma8020) {
        colegiosIncumplen8020++;
        excesoHorasContrata8020 = Number((excesoHorasContrata8020 + ind.excesoHorasContrata8020).toFixed(2));
      }
      if (ind.tieneDesajusteInterno) colegiosConDesajuste++;
      if (c.deficitAulaCurricular > 0) colegiosConDeficit++;
      if (ind.horasLibresContrata > 0) colegiosConHolguraContrata++;
      sepSinAsignar = Number((sepSinAsignar + c.horasSepSinAsignarTotal).toFixed(2));
      pieSinAsignar = Number((pieSinAsignar + c.horasPieSinAsignarTotal).toFixed(2));
      subvGenSinAsignar = Number((subvGenSinAsignar + c.horasSubvGeneralSinAsignarTotal).toFixed(2));
      horasDemandaPlan += c.horasAulaDemandadasPlan;
      deficitCurricularTotal += c.deficitAulaCurricular;
      horasContratoTotal += c.horasContratoTotal;
      minComprometidasTotal += Math.round((Number(c.horasComprometidasTotal) || 0) * 60);
    }

    const horasLibresContrataTotal = Number((minLibresContrata / 60).toFixed(2));
    const horasLibresTitularTotal = Number((minLibresTitular / 60).toFixed(2));
    const horasHolguraTotal = Number((minHolguraTotal / 60).toFixed(2));
    const horasComprometidasTotal = Number((minComprometidasTotal / 60).toFixed(2));
    const horasSinFuncionTotal = Number((minSinFuncionTotal / 60).toFixed(2));
    const horasImprocedentesSepPie = Number((minImprocedencia / 60).toFixed(2));

    const pctHolguraEnContrata =
      horasHolguraTotal > 0
        ? Math.min(100, Math.round((horasLibresContrataTotal / horasHolguraTotal) * 100))
        : 0;

    const totalAulaAsignadaPlan = Math.max(0, horasDemandaPlan - deficitCurricularTotal);
    const coberturaCurricularPct =
      horasDemandaPlan > 0
        ? Math.min(100, Math.round((totalAulaAsignadaPlan / horasDemandaPlan) * 100))
        : 100;

    const topColegios = cols
      .filter(c => c.indicadoresDecision.horasLibresContrata > 0)
      .map(c => ({
        rbd: c.rbd,
        nombre: c.nombre,
        comuna: c.comuna,
        horasLibresContrata: c.indicadoresDecision.horasLibresContrata,
        horasLibresTitular: c.indicadoresDecision.horasLibresTitular,
        horasLibresTotal: c.horasVacantesLibresTotal,
        docentesConLibresContrata: c.indicadoresDecision.docentesConLibresContrata,
        porcentajeContrata: c.calidadJuridica.porcentajeContrata
      }))
      .sort((a, b) => b.horasLibresContrata - a.horasLibresContrata)
      .slice(0, 10);

    const puntosCalce = cols
      .filter(c => c.deficitAulaCurricular > 0 || c.horasVacantesLibresTotal > 0)
      .map(c => ({
        rbd: c.rbd,
        nombre: c.nombre,
        comuna: c.comuna,
        deficitAulaCurricular: c.deficitAulaCurricular,
        horasVacantesLibresTotal: c.horasVacantesLibresTotal,
        horasLibresContrata: c.indicadoresDecision.horasLibresContrata,
        coberturaCurricularPorcentaje: c.coberturaCurricularPorcentaje,
        tieneDesajusteInterno: c.indicadoresDecision.tieneDesajusteInterno
      }));

    return {
      totalColegios: cols.length,
      horasContratoTotal,
      horasComprometidasTotal,
      horasLibresContrataTotal,
      horasLibresTitularTotal,
      horasHolguraTotal,
      pctHolguraEnContrata,
      docentesConLibresContrata,
      docentesConLibresTitular,
      docentesSinFuncionTotal,
      horasSinFuncionTotal,
      docentesSobreasignados,
      docentesImprocedencia,
      horasImprocedentesSepPie,
      colegiosIncumplen8020,
      excesoHorasContrata8020,
      colegiosConDesajuste,
      colegiosConDeficit,
      colegiosConHolguraContrata,
      sepSinAsignar,
      pieSinAsignar,
      subvGenSinAsignar,
      coberturaCurricularPct,
      deficitCurricularTotal,
      topColegios,
      puntosCalce,
      docentesLibresContrata
    };
  }, [statsTerritoriales, comunaSeleccionada]);

  // Tabla filtrada de docentes con horas a contrata sin función
  const docentesTablaFiltrados = useMemo(() => {
    const q = busquedaDocente.trim().toLowerCase();
    return resumenFiltrado.docentesLibresContrata.filter(d => {
      if (filtroEstadoDocente === 'SIN_FUNCION_TOTAL' && !d.sinFuncionTotal) return false;
      if (filtroEstadoDocente === 'PARCIAL' && d.sinFuncionTotal) return false;
      if (!q) return true;
      return (
        d.nombreCompleto.toLowerCase().includes(q) ||
        d.run.toLowerCase().includes(q) ||
        d.nombreColegio.toLowerCase().includes(q) ||
        d.rbd.includes(q)
      );
    });
  }, [resumenFiltrado.docentesLibresContrata, busquedaDocente, filtroEstadoDocente]);

  const handleExportarExcel = () => {
    const rows = docentesTablaFiltrados.map(d => ({
      RBD: d.rbd,
      Establecimiento: d.nombreColegio,
      Comuna: d.comuna,
      RUN: d.run,
      Docente: d.nombreCompleto,
      Estamento: d.estamento,
      Calidad_Juridica: d.calidadJuridica,
      Horas_Contrato: d.horasContrato,
      Horas_Contrata: d.horasContrataDoc,
      Horas_Comprometidas: d.horasComprometidasDocente,
      Horas_Contrata_Sin_Funcion: d.horasLibresContrataDoc,
      Horas_Titular_Sin_Funcion: d.horasLibresTitularDoc,
      SEP_Sin_Asignar: d.horasSepSinAsignar,
      PIE_Sin_Asignar: d.horasPieSinAsignar,
      Subv_Gral_Sin_Asignar: d.horasSubvGeneralSinAsignar,
      Situacion: d.sinFuncionTotal ? '100% Sin Función Asignada' : 'Parcialmente Sin Función'
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Contrata Sin Función');
    XLSX.writeFile(wb, `horas_contrata_sin_funcion_${periodoActivo}.xlsx`);
  };

  // Parámetros del Donut SVG (Holgura Contrata vs Titular)
  const radioDonut = 52;
  const circunferenciaDonut = 2 * Math.PI * radioDonut;
  const totalHolguraDonut = Math.max(
    0.001,
    resumenFiltrado.horasLibresContrataTotal + resumenFiltrado.horasLibresTitularTotal
  );
  const fracContrata =
    resumenFiltrado.horasHolguraTotal > 0
      ? resumenFiltrado.horasLibresContrataTotal / totalHolguraDonut
      : 0;
  const dashContrata = fracContrata * circunferenciaDonut;
  const dashTitular =
    resumenFiltrado.horasHolguraTotal > 0 ? circunferenciaDonut - dashContrata : 0;

  // Subvenciones ociosas barras
  const maxSubvOciosa = Math.max(
    1,
    resumenFiltrado.subvGenSinAsignar,
    resumenFiltrado.sepSinAsignar,
    resumenFiltrado.pieSinAsignar
  );
  const totalSubvOciosa =
    resumenFiltrado.subvGenSinAsignar +
    resumenFiltrado.sepSinAsignar +
    resumenFiltrado.pieSinAsignar;

  // Datos por comuna para Gráfico B
  const datosComunas = useMemo(() => {
    return COMUNAS.map(com => {
      const pc = statsTerritoriales.porComuna[com];
      return {
        comuna: com,
        horasLibresContrata: pc?.horasLibresContrata || 0,
        horasLibresTitular: pc?.horasLibresTitular || 0,
        horasLibresTotal: pc?.horasLibresTotal || 0,
        deficitCurricular: pc?.deficitCurricular || 0,
        pctContrata: pc?.pctContrata || 0
      };
    });
  }, [statsTerritoriales.porComuna]);

  const maxValorComuna = Math.max(
    1,
    ...datosComunas.map(d => Math.max(d.horasLibresTotal, d.deficitCurricular))
  );

  // Parámetros del Gráfico D (Cuadrante SVG Calce Interno)
  const maxHolguraX = Math.max(
    10,
    ...resumenFiltrado.puntosCalce.map(p => p.horasVacantesLibresTotal)
  );
  const maxDeficitY = Math.max(
    10,
    ...resumenFiltrado.puntosCalce.map(p => p.deficitAulaCurricular)
  );
  const puntoHover = useMemo(
    () => resumenFiltrado.puntosCalce.find(p => p.rbd === puntoHoverRbd) || null,
    [resumenFiltrado.puntosCalce, puntoHoverRbd]
  );

  const maxTopColegio = Math.max(
    1,
    ...resumenFiltrado.topColegios.map(c => c.horasLibresTotal)
  );

  const abrirColegioPorRbd = (rbd: string) => {
    if (!onAbrirColegio) return;
    const est = colegiosPorRbd.get(rbd);
    if (est) onAbrirColegio(est);
  };

  const optimizarColegioPorRbd = (rbd: string) => {
    if (!onOptimizarColegio) return;
    const est = colegiosPorRbd.get(rbd);
    if (est) onOptimizarColegio(est);
  };

  return (
    <div className="space-y-6">
      {/* Barra de Contexto y Filtro Ejecutivo por Comuna */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 shrink-0">
            <Target className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 flex-wrap">
              <span>Tablero Ejecutivo de KPIs &amp; Toma de Decisiones</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                {resumenFiltrado.totalColegios} establecimientos
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold font-mono bg-blue-50 text-blue-800 border border-blue-200" title="Horas docentes contratadas vs. efectivamente comprometidas/asignadas">
                Comprometidas: {fmtHrs(resumenFiltrado.horasComprometidasTotal)} / {fmtHrs(resumenFiltrado.horasContratoTotal)}
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Identifica horas a Contrata sin función asignada (optimizables), desajustes internos entre déficit curricular y holgura, subvenciones ociosas y alertas legales.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <MapPin className="w-3.5 h-3.5 text-slate-400" />
            <span className="font-bold text-slate-600">Comuna:</span>
            <select
              value={comunaSeleccionada}
              onChange={e => setComunaSeleccionada(e.target.value)}
              className="text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-800 focus:ring-2 focus:ring-amber-500"
            >
              <option value="TODAS">Todas las Comunas (Territorio)</option>
              {COMUNAS.map(c => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          {comunaSeleccionada !== 'TODAS' && (
            <button
              type="button"
              onClick={() => setComunaSeleccionada('TODAS')}
              className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
            >
              Ver todo el territorio
            </button>
          )}
        </div>
      </div>

      {/* Grilla de 6 Tarjetas KPI Ejecutivas */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {/* KPI 1: Horas a Contrata Sin Función Asignada (Protagonista) */}
        <div className="bg-white p-5 rounded-2xl border-2 border-amber-300 bg-gradient-to-br from-amber-50/60 to-white shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black text-amber-800 uppercase tracking-wider">
              Horas a Contrata Sin Función
            </span>
            <span className="p-2 bg-amber-100 text-amber-700 rounded-xl">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-amber-950 mt-2">
            {fmtHrs(resumenFiltrado.horasLibresContrataTotal)}
          </div>
          <div className="text-xs text-amber-900 font-semibold mt-1">
            {resumenFiltrado.docentesConLibresContrata} docentes en {resumenFiltrado.colegiosConHolguraContrata} escuelas
          </div>
          <div className="mt-3 pt-2.5 border-t border-amber-200/70 flex items-center justify-between text-[11px]">
            <span className="text-amber-800 font-medium">Peso en holgura total:</span>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
              {resumenFiltrado.pctHolguraEnContrata}% optimizable
            </span>
          </div>
        </div>

        {/* KPI 2: Horas Titulares Sin Función */}
        <div className="bg-white p-5 rounded-2xl border border-indigo-200 bg-indigo-50/20 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-indigo-800 uppercase tracking-wider">
              Horas Titulares Sin Función
            </span>
            <span className="p-2 bg-indigo-100 text-indigo-700 rounded-xl">
              <Scale className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-indigo-950 mt-2">
            {fmtHrs(resumenFiltrado.horasLibresTitularTotal)}
          </div>
          <div className="text-xs text-indigo-900 font-semibold mt-1">
            {resumenFiltrado.docentesConLibresTitular} titulares con holgura horaria
          </div>
          <div className="mt-3 pt-2.5 border-t border-indigo-100 flex items-center justify-between text-[11px] text-indigo-800">
            <span>Rigidez de planta (requiere reasignación)</span>
            <span className="font-mono font-bold">
              {resumenFiltrado.horasHolguraTotal > 0
                ? `${100 - resumenFiltrado.pctHolguraEnContrata}%`
                : '0%'}
            </span>
          </div>
        </div>

        {/* KPI 3: Subvenciones Ociosas (SEP / PIE) */}
        <div className="bg-white p-5 rounded-2xl border border-purple-200 bg-purple-50/20 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-purple-800 uppercase tracking-wider">
              Subvenciones Ociosas (SEP + PIE)
            </span>
            <span className="p-2 bg-purple-100 text-purple-700 rounded-xl">
              <Coins className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-purple-950 mt-2">
            {fmtHrs(resumenFiltrado.sepSinAsignar + resumenFiltrado.pieSinAsignar)}
          </div>
          <div className="text-xs text-purple-900 font-semibold mt-1 font-mono">
            SEP: {fmtHrs(resumenFiltrado.sepSinAsignar)} • PIE: {fmtHrs(resumenFiltrado.pieSinAsignar)}
          </div>
          <div className="mt-3 pt-2.5 border-t border-purple-100 flex items-center justify-between text-[11px] text-purple-800">
            <span>Subv. General sin asignar:</span>
            <span className="font-mono font-bold">{fmtHrs(resumenFiltrado.subvGenSinAsignar)}</span>
          </div>
        </div>

        {/* KPI 4: Riesgo Legal & Financiero */}
        <div className="bg-white p-5 rounded-2xl border border-rose-200 bg-rose-50/20 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-rose-800 uppercase tracking-wider">
              Riesgo Legal y Financiero
            </span>
            <span className="p-2 bg-rose-100 text-rose-700 rounded-xl">
              <ShieldAlert className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-rose-950 mt-2">
            {resumenFiltrado.docentesSobreasignados + resumenFiltrado.docentesImprocedencia}{' '}
            <span className="text-xs font-sans font-bold text-rose-600">alertas</span>
          </div>
          <div className="text-xs text-rose-900 font-semibold mt-1">
            Sobreasignados: <strong>{resumenFiltrado.docentesSobreasignados}</strong> • Improcedencias SEP/PIE:{' '}
            <strong>{resumenFiltrado.docentesImprocedencia}</strong> ({fmtHrs(resumenFiltrado.horasImprocedentesSepPie)})
          </div>
          <div className="mt-3 pt-2.5 border-t border-rose-100 flex items-center justify-between text-[11px]">
            <span className="text-rose-800">Infracción Art. 69 / Ley 20.903 / Imputación</span>
            {onIrAImprocedencias && (
              <button
                type="button"
                onClick={onIrAImprocedencias}
                className="text-rose-700 hover:text-rose-900 font-bold underline inline-flex items-center gap-0.5"
              >
                Auditar <ArrowUpRight className="w-3 h-3" />
              </button>
            )}
          </div>
        </div>

        {/* KPI 5: Desajuste Interno (Déficit + Holgura Simultánea) */}
        <div className="bg-white p-5 rounded-2xl border border-sky-200 bg-sky-50/20 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-sky-800 uppercase tracking-wider">
              Desajuste Interno (Calce)
            </span>
            <span className="p-2 bg-sky-100 text-sky-700 rounded-xl">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-sky-950 mt-2">
            {resumenFiltrado.colegiosConDesajuste}{' '}
            <span className="text-xs font-sans font-bold text-sky-600">escuelas</span>
          </div>
          <div className="text-xs text-sky-900 font-semibold mt-1">
            Tienen déficit curricular y holgura docente al mismo tiempo
          </div>
          <div className="mt-3 pt-2.5 border-t border-sky-100 flex items-center justify-between text-[11px] text-sky-800">
            <span>Cobertura curricular: <strong>{resumenFiltrado.coberturaCurricularPct}%</strong></span>
            <span className="font-mono font-bold text-rose-700">
              Déficit: {fmtHa(resumenFiltrado.deficitCurricularTotal)}
            </span>
          </div>
        </div>

        {/* KPI 6: Brecha Regla 80/20 & Docentes 100% Sin Carga */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-slate-600 uppercase tracking-wider">
              Brecha 80/20 &amp; Sin Carga Total
            </span>
            <span className="p-2 bg-slate-100 text-slate-700 rounded-xl">
              <UserX className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl font-bold font-mono text-slate-900 mt-2">
            {resumenFiltrado.colegiosIncumplen8020}{' '}
            <span className="text-xs font-sans font-bold text-slate-500">escuelas &gt;20%</span>
          </div>
          <div className="text-xs text-slate-700 font-semibold mt-1">
            Exceso sobre tope 20%: <strong className="font-mono">{fmtHrs(resumenFiltrado.excesoHorasContrata8020)}</strong>
          </div>
          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px]">
            <span className="text-slate-600">Docentes 0% asignados:</span>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              resumenFiltrado.docentesSinFuncionTotal > 0
                ? 'bg-rose-100 text-rose-800'
                : 'bg-emerald-100 text-emerald-800'
            }`}>
              {resumenFiltrado.docentesSinFuncionTotal} ({fmtHrs(resumenFiltrado.horasSinFuncionTotal)})
            </span>
          </div>
        </div>
      </div>

      {/* Fila de Gráficos 1: Donut Holgura + Comparativa Comunal */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Gráfico A: Composición de Holgura + Subvenciones Ociosas */}
        <div className="lg:col-span-5 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <PieChart className="w-4 h-4 text-amber-600" />
                Composición de Holgura Sin Función
              </h4>
              <p className="text-[11px] text-slate-500">
                Horas pagadas sin función asignada: Contrata (optimizable) vs. Titular (planta).
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-5">
            {/* Donut SVG */}
            <div className="relative w-36 h-36 shrink-0">
              <svg viewBox="0 0 130 130" className="w-full h-full -rotate-90">
                <circle
                  cx="65"
                  cy="65"
                  r={radioDonut}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="16"
                />
                {resumenFiltrado.horasHolguraTotal > 0 && (
                  <>
                    <circle
                      cx="65"
                      cy="65"
                      r={radioDonut}
                      fill="none"
                      stroke="#6366f1"
                      strokeWidth="16"
                      strokeDasharray={`${dashTitular} ${circunferenciaDonut}`}
                      strokeDashoffset={-dashContrata}
                    />
                    <circle
                      cx="65"
                      cy="65"
                      r={radioDonut}
                      fill="none"
                      stroke="#f59e0b"
                      strokeWidth="16"
                      strokeDasharray={`${dashContrata} ${circunferenciaDonut}`}
                      strokeDashoffset={0}
                    />
                  </>
                )}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                <span className="text-[10px] font-bold uppercase text-slate-400">Total Libre</span>
                <span className="text-base font-black font-mono text-slate-900">
                  {fmtHrs(resumenFiltrado.horasHolguraTotal)}
                </span>
              </div>
            </div>

            <div className="flex-1 w-full space-y-2.5 text-xs">
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-amber-500 shrink-0" />
                  <div>
                    <div className="font-bold text-amber-950">Contrata Optimizable</div>
                    <div className="text-[10px] text-amber-700">
                      {resumenFiltrado.docentesConLibresContrata} docentes
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="font-black text-amber-950">{fmtHrs(resumenFiltrado.horasLibresContrataTotal)}</div>
                  <div className="text-[10px] text-amber-700">{resumenFiltrado.pctHolguraEnContrata}%</div>
                </div>
              </div>

              <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="w-3 h-3 rounded-full bg-indigo-500 shrink-0" />
                  <div>
                    <div className="font-bold text-indigo-950">Titular (Planta)</div>
                    <div className="text-[10px] text-indigo-700">
                      {resumenFiltrado.docentesConLibresTitular} docentes
                    </div>
                  </div>
                </div>
                <div className="text-right font-mono">
                  <div className="font-black text-indigo-950">{fmtHrs(resumenFiltrado.horasLibresTitularTotal)}</div>
                  <div className="text-[10px] text-indigo-700">
                    {resumenFiltrado.horasHolguraTotal > 0 ? `${100 - resumenFiltrado.pctHolguraEnContrata}%` : '0%'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Subvenciones sin asignar por fuente */}
          <div className="pt-3 border-t border-slate-100 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700">Horas Sin Asignar por Fuente de Financiamiento</span>
              <span className="font-mono font-bold text-slate-500">{fmtHrs(totalSubvOciosa)}</span>
            </div>

            {[
              {
                label: 'Subvención General',
                valor: resumenFiltrado.subvGenSinAsignar,
                barClass: 'bg-slate-600',
                textClass: 'text-slate-800'
              },
              {
                label: 'SEP (Ley 20.248)',
                valor: resumenFiltrado.sepSinAsignar,
                barClass: 'bg-sky-600',
                textClass: 'text-sky-800'
              },
              {
                label: 'PIE (Decreto 170)',
                valor: resumenFiltrado.pieSinAsignar,
                barClass: 'bg-purple-600',
                textClass: 'text-purple-800'
              }
            ].map(item => (
              <div key={item.label} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className={`font-semibold ${item.textClass}`}>{item.label}</span>
                  <span className="font-mono font-bold text-slate-800">
                    {fmtHrs(item.valor)}{' '}
                    <span className="text-slate-400 font-normal">
                      ({totalSubvOciosa > 0 ? Math.round((item.valor / totalSubvOciosa) * 100) : 0}%)
                    </span>
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${item.barClass} transition-all`}
                    style={{ width: `${Math.max(item.valor > 0 ? 3 : 0, Math.round((item.valor / maxSubvOciosa) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Gráfico B: Comparativa Comunal (Holgura Contrata + Titular vs Déficit Curricular) */}
        <div className="lg:col-span-7 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-blue-600" />
                Comparativa Comunal: Holgura Docente vs. Déficit Curricular
              </h4>
              <p className="text-[11px] text-slate-500">
                Haz clic en una comuna para filtrar todo el tablero y detectar oportunidades de redistribución local.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold">
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-amber-500" /> Contrata Libre
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-indigo-500" /> Titular Libre
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm bg-rose-500" /> Déficit (HA)
              </span>
            </div>
          </div>

          <div className="space-y-2.5">
            {datosComunas.map(row => {
              const seleccionada = comunaSeleccionada === row.comuna;
              const pctContrataBar = Math.round((row.horasLibresContrata / maxValorComuna) * 100);
              const pctTitularBar = Math.round((row.horasLibresTitular / maxValorComuna) * 100);
              const pctDeficitBar = Math.round((row.deficitCurricular / maxValorComuna) * 100);

              return (
                <button
                  key={row.comuna}
                  type="button"
                  onClick={() => setComunaSeleccionada(seleccionada ? 'TODAS' : row.comuna)}
                  className={`w-full text-left p-2.5 rounded-xl border transition-all ${
                    seleccionada
                      ? 'bg-amber-50/70 border-amber-400 shadow-xs'
                      : 'bg-slate-50/60 border-slate-200/80 hover:bg-slate-50 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900">{row.comuna}</span>
                      <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold ${
                        row.pctContrata <= 20
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}>
                        {row.pctContrata}% Contrata
                      </span>
                    </div>
                    <div className="font-mono text-[11px] flex items-center gap-3">
                      <span className="text-amber-800 font-bold" title="Horas a Contrata sin función">
                        Con: {fmtHrs(row.horasLibresContrata)}
                      </span>
                      <span className="text-indigo-700 font-semibold" title="Horas Titulares sin función">
                        Tit: {fmtHrs(row.horasLibresTitular)}
                      </span>
                      <span className="text-rose-700 font-bold" title="Déficit curricular en Horas Pedagógicas">
                        Déf: {fmtHa(row.deficitCurricular)}
                      </span>
                    </div>
                  </div>

                  {/* Barra apilada de Holgura */}
                  <div className="space-y-1">
                    <div className="w-full h-2.5 rounded-full bg-slate-200/70 overflow-hidden flex">
                      {row.horasLibresContrata > 0 && (
                        <div
                          className="h-full bg-amber-500 transition-all"
                          style={{ width: `${Math.max(2, pctContrataBar)}%` }}
                          title={`Contrata libre: ${fmtHrs(row.horasLibresContrata)}`}
                        />
                      )}
                      {row.horasLibresTitular > 0 && (
                        <div
                          className="h-full bg-indigo-500 transition-all"
                          style={{ width: `${Math.max(2, pctTitularBar)}%` }}
                          title={`Titular libre: ${fmtHrs(row.horasLibresTitular)}`}
                        />
                      )}
                    </div>
                    {/* Barra de Déficit */}
                    <div className="w-full h-1.5 rounded-full bg-slate-200/60 overflow-hidden">
                      {row.deficitCurricular > 0 && (
                        <div
                          className="h-full bg-rose-500 rounded-full transition-all"
                          style={{ width: `${Math.max(2, pctDeficitBar)}%` }}
                          title={`Déficit curricular: ${fmtHa(row.deficitCurricular)}`}
                        />
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Fila de Gráficos 2: Top 10 Colegios + Matriz Cuadrante de Calce Interno */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Gráfico C: Top 10 Establecimientos con Mayor Holgura a Contrata */}
        <div className="lg:col-span-6 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <TrendingUp className="w-4 h-4 text-amber-600" />
                Top 10 Escuelas con Mayor Holgura a Contrata
              </h4>
              <p className="text-[11px] text-slate-500">
                Prioridad de revisión para ajuste de contratos o reasignación de funciones.
              </p>
            </div>
          </div>

          {resumenFiltrado.topColegios.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-500" />
              <span>Sin horas a Contrata ociosas en la selección actual.</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {resumenFiltrado.topColegios.map((col, idx) => {
                const wContrata = Math.round((col.horasLibresContrata / maxTopColegio) * 100);
                const wTitular = Math.round((col.horasLibresTitular / maxTopColegio) * 100);
                return (
                  <div
                    key={col.rbd}
                    className="p-2.5 rounded-xl border border-slate-200/80 hover:bg-slate-50 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                      <div className="min-w-0 flex items-center gap-2">
                        <span className="w-5 h-5 rounded-full bg-amber-100 text-amber-900 text-[10px] font-black flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">{col.nombre}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            RBD {col.rbd} • {col.comuna} • {col.docentesConLibresContrata} doc.
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                          col.porcentajeContrata <= 20
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}>
                          {col.porcentajeContrata}% Con
                        </span>
                        <span className="font-mono font-black text-amber-900">
                          {fmtHrs(col.horasLibresContrata)}
                        </span>
                        {onOptimizarColegio && (
                          <button
                            type="button"
                            onClick={() => optimizarColegioPorRbd(col.rbd)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-600 text-amber-900 hover:text-white text-[10px] font-bold transition-colors"
                            title="Abrir Optimizador de Horas para este establecimiento"
                          >
                            <Wand2 className="w-3 h-3" />
                            <span>Optimizar</span>
                          </button>
                        )}
                        {onAbrirColegio && (
                          <button
                            type="button"
                            onClick={() => abrirColegioPorRbd(col.rbd)}
                            className="p-1 rounded-lg bg-slate-100 hover:bg-blue-100 text-slate-600 hover:text-blue-700 transition-colors"
                            title="Abrir detalle intra-escuela"
                          >
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                    <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden flex">
                      <div
                        className="h-full bg-amber-500"
                        style={{ width: `${Math.max(3, wContrata)}%` }}
                        title={`Contrata sin función: ${fmtHrs(col.horasLibresContrata)}`}
                      />
                      {col.horasLibresTitular > 0 && (
                        <div
                          className="h-full bg-indigo-500"
                          style={{ width: `${Math.max(2, wTitular)}%` }}
                          title={`Titular sin función: ${fmtHrs(col.horasLibresTitular)}`}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Gráfico D: Matriz de Calce Interno (Cuadrante SVG: Holgura vs Déficit Curricular) */}
        <div className="lg:col-span-6 bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b pb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-sky-600" />
                Matriz de Calce Interno (Holgura vs. Déficit)
              </h4>
              <p className="text-[11px] text-slate-500">
                Pasa el cursor sobre un punto para inspeccionar; haz clic para abrir el establecimiento.
              </p>
            </div>
          </div>

          {resumenFiltrado.puntosCalce.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500">
              No hay establecimientos con déficit curricular ni holgura horaria registrada.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative bg-slate-50/70 rounded-xl border border-slate-200 p-2">
                <svg viewBox="0 0 420 250" className="w-full h-60 overflow-visible">
                  {/* Fondo de cuadrantes */}
                  <rect x="48" y="14" width="176" height="98" fill="#fff1f2" fillOpacity="0.65" />
                  <rect x="224" y="14" width="176" height="98" fill="#fef3c7" fillOpacity="0.75" />
                  <rect x="48" y="112" width="176" height="98" fill="#ecfdf5" fillOpacity="0.6" />
                  <rect x="224" y="112" width="176" height="98" fill="#eff6ff" fillOpacity="0.65" />

                  {/* Líneas divisorias de cuadrantes */}
                  <line x1="224" y1="14" x2="224" y2="210" stroke="#94a3b8" strokeDasharray="4 3" strokeWidth="1" />
                  <line x1="48" y1="112" x2="400" y2="112" stroke="#94a3b8" strokeDasharray="4 3" strokeWidth="1" />

                  {/* Ejes */}
                  <line x1="48" y1="14" x2="48" y2="210" stroke="#475569" strokeWidth="1.5" />
                  <line x1="48" y1="210" x2="400" y2="210" stroke="#475569" strokeWidth="1.5" />

                  {/* Etiquetas de cuadrantes */}
                  <text x="54" y="27" fontSize="9" fontWeight="700" fill="#be123c">
                    Déficit Neto
                  </text>
                  <text x="394" y="27" fontSize="9" fontWeight="700" fill="#b45309" textAnchor="end">
                    Desajuste Interno (Reasignar)
                  </text>
                  <text x="54" y="203" fontSize="9" fontWeight="700" fill="#047857">
                    Equilibrado
                  </text>
                  <text x="394" y="203" fontSize="9" fontWeight="700" fill="#1d4ed8" textAnchor="end">
                    Superávit Optimizable
                  </text>

                  {/* Títulos de ejes */}
                  <text x="224" y="238" fontSize="10" fontWeight="700" fill="#334155" textAnchor="middle">
                    Holgura Docente Total (hrs sin función) → [máx {Math.round(maxHolguraX)}h]
                  </text>
                  <text
                    x="14"
                    y="112"
                    fontSize="10"
                    fontWeight="700"
                    fill="#334155"
                    textAnchor="middle"
                    transform="rotate(-90 14 112)"
                  >
                    Déficit Curricular (HA) →
                  </text>

                  {/* Puntos */}
                  {resumenFiltrado.puntosCalce.map(p => {
                    const cx = 48 + (p.horasVacantesLibresTotal / maxHolguraX) * 344;
                    const cy = 210 - (p.deficitAulaCurricular / maxDeficitY) * 188;
                    const fill = p.tieneDesajusteInterno
                      ? '#d97706'
                      : p.deficitAulaCurricular > 0
                      ? '#e11d48'
                      : '#2563eb';
                    const isHover = puntoHoverRbd === p.rbd;

                    return (
                      <circle
                        key={p.rbd}
                        cx={cx}
                        cy={cy}
                        r={isHover ? 7.5 : p.horasLibresContrata > 0 ? 5.5 : 4.5}
                        fill={fill}
                        fillOpacity={isHover ? 1 : 0.85}
                        stroke="#ffffff"
                        strokeWidth={isHover ? 2 : 1.2}
                        className="cursor-pointer transition-all"
                        onMouseEnter={() => setPuntoHoverRbd(p.rbd)}
                        onMouseLeave={() => setPuntoHoverRbd(prev => (prev === p.rbd ? null : prev))}
                        onClick={() => abrirColegioPorRbd(p.rbd)}
                      />
                    );
                  })}
                </svg>
              </div>

              {/* Tooltip / Ficha de punto activo */}
              <div className="min-h-[56px] p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between gap-3">
                {puntoHover ? (
                  <>
                    <div className="min-w-0">
                      <div className="font-bold text-slate-900 truncate">
                        {puntoHover.nombre}{' '}
                        <span className="font-mono text-[10px] text-slate-500">
                          (RBD {puntoHover.rbd} • {puntoHover.comuna})
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5 font-mono">
                        Déficit: <strong className="text-rose-700">{fmtHa(puntoHover.deficitAulaCurricular)}</strong> •{' '}
                        Holgura Total: <strong>{fmtHrs(puntoHover.horasVacantesLibresTotal)}</strong> •{' '}
                        Contrata Libre: <strong className="text-amber-700">{fmtHrs(puntoHover.horasLibresContrata)}</strong>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                        puntoHover.tieneDesajusteInterno
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-slate-200 text-slate-800'
                      }`}>
                        Cobertura {puntoHover.coberturaCurricularPorcentaje}%
                      </span>
                      {onOptimizarColegio && puntoHover.horasLibresContrata > 0 && (
                        <button
                          type="button"
                          onClick={() => optimizarColegioPorRbd(puntoHover.rbd)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[10px] font-bold transition-colors"
                        >
                          <Wand2 className="w-3 h-3" />
                          <span>Optimizar</span>
                        </button>
                      )}
                    </div>
                  </>
                ) : (
                  <span className="text-slate-500 text-[11px]">
                    Pasa el mouse por un círculo del gráfico para ver detalle de déficit curricular vs. holgura a Contrata.
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Tabla Accionable: Nómina de Docentes con Horas a Contrata Sin Función Asignada */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b pb-3">
          <div>
            <h4 className="text-sm font-bold text-slate-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Nómina Accionable: Docentes con Horas a Contrata Sin Función Asignada ({docentesTablaFiltrados.length})
            </h4>
            <p className="text-xs text-slate-500">
              Listado nominal ordenado por mayor cantidad de horas a Contrata pagadas sin carga horaria ni funciones asignadas.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex p-0.5 rounded-lg bg-slate-100 border border-slate-200 text-[11px] font-bold">
              {(
                [
                  { id: 'TODOS', label: 'Todos' },
                  { id: 'SIN_FUNCION_TOTAL', label: '100% Sin Función' },
                  { id: 'PARCIAL', label: 'Parcialmente Libre' }
                ] as const
              ).map(opt => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFiltroEstadoDocente(opt.id)}
                  className={`px-2.5 py-1 rounded-md transition-colors ${
                    filtroEstadoDocente === opt.id
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <div className="relative w-60">
              <input
                type="text"
                value={busquedaDocente}
                onChange={e => setBusquedaDocente(e.target.value)}
                placeholder="Buscar docente, RUN o colegio..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-amber-500 focus:bg-white"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
            </div>

            <button
              type="button"
              onClick={handleExportarExcel}
              disabled={docentesTablaFiltrados.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs transition-colors disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto max-h-[440px]">
          <table className="w-full text-left text-xs text-slate-600">
            <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[11px] border-b sticky top-0 z-10">
              <tr>
                <th className="px-3 py-2.5">Docente</th>
                <th className="px-2 py-2.5">Establecimiento</th>
                <th className="px-2 py-2.5 text-center">Calidad</th>
                <th className="px-2 py-2.5 text-center">Contrato</th>
                <th className="px-2 py-2.5 text-center text-blue-700">Hrs Contrata</th>
                <th className="px-2 py-2.5 text-center">Comprometido</th>
                <th className="px-2 py-2.5 text-center text-amber-800">Contrata Sin Función</th>
                <th className="px-2 py-2.5 text-center">Subvención Ociosa</th>
                <th className="px-2 py-2.5 text-center">Situación</th>
                <th className="px-2 py-2.5 text-center">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {docentesTablaFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                    <div className="flex flex-col items-center gap-1.5">
                      <Filter className="w-5 h-5 text-slate-400" />
                      <span>No se encontraron docentes con horas a Contrata sin función según los filtros activos.</span>
                    </div>
                  </td>
                </tr>
              ) : (
                docentesTablaFiltrados.map(d => (
                  <tr key={`${d.rbd}-${d.id}`} className="hover:bg-slate-50 transition-colors">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900">{d.nombreCompleto}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        {d.run} • {d.estamento}
                      </div>
                    </td>
                    <td className="px-2 py-2.5">
                      <div className="font-semibold text-slate-800">{d.nombreColegio}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        RBD {d.rbd} • {d.comuna}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {d.calidadJuridica}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono font-bold text-slate-800">
                      {fmtHrs(d.horasContrato)}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono font-bold text-blue-800">
                      {fmtHrs(d.horasContrataDoc)}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono text-slate-700">
                      {fmtHrs(d.horasComprometidasDocente)}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-black bg-amber-100 text-amber-900 border border-amber-300">
                        +{fmtHrs(d.horasLibresContrataDoc)}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono text-[10px]">
                      <div className="flex items-center justify-center gap-1 flex-wrap">
                        {d.horasSubvGeneralSinAsignar > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                            SG:{fmtHrs(d.horasSubvGeneralSinAsignar)}
                          </span>
                        )}
                        {d.horasSepSinAsignar > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800">
                            SEP:{fmtHrs(d.horasSepSinAsignar)}
                          </span>
                        )}
                        {d.horasPieSinAsignar > 0 && (
                          <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800">
                            PIE:{fmtHrs(d.horasPieSinAsignar)}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      {d.sinFuncionTotal ? (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                          0% asignado
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                          Parcial
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      {onAbrirColegio && (
                        <button
                          type="button"
                          onClick={() => abrirColegioPorRbd(d.rbd)}
                          className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-blue-100 text-slate-700 hover:text-blue-800 rounded text-[10px] font-bold transition-colors"
                        >
                          <span>Ir a Escuela</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
