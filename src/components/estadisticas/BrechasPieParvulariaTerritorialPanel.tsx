import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Baby,
  Download,
  ExternalLink,
  Filter,
  Search,
  Sparkles,
  Stethoscope,
  UserCheck
} from 'lucide-react';
import {
  AsignacionHoraria,
  AsistenteEducacion,
  CursoSae,
  Docente,
  Establecimiento
} from '../../types';
import {
  BrechaColegioTerritorial,
  calcularBrechasPieParvulariaTerritorio
} from '../../services/brechasPieParvulariaTerritorialService';

type EjeBrechaView = 'consolidado' | 'pie_docentes' | 'pie_asistentes' | 'parvularia';
type FiltroEstadoBrecha = 'TODOS' | 'CON_BRECHA' | 'CON_HOLGURA' | 'CUBIERTOS';

interface BrechasPieParvulariaTerritorialPanelProps {
  colegios: Establecimiento[];
  cursos: CursoSae[];
  docentes: Docente[];
  asistentes: AsistenteEducacion[];
  asignaciones: AsignacionHoraria[];
  periodoActivo: number;
  comunaFiltroInicial?: string;
  onAbrirColegio?: (est: Establecimiento) => void;
}

function fmtNum(n: number): string {
  const r = Math.round((Number(n) || 0) * 100) / 100;
  return Number.isInteger(r) ? r.toLocaleString('es-CL') : r.toLocaleString('es-CL', { maximumFractionDigits: 2 });
}

export const BrechasPieParvulariaTerritorialPanel: React.FC<BrechasPieParvulariaTerritorialPanelProps> = ({
  colegios,
  cursos,
  docentes,
  asistentes,
  asignaciones,
  periodoActivo,
  comunaFiltroInicial = 'TODAS',
  onAbrirColegio
}) => {
  const [ejeActivo, setEjeActivo] = useState<EjeBrechaView>('consolidado');
  const [comunaFiltro, setComunaFiltro] = useState<string>(comunaFiltroInicial || 'TODAS');
  const [estadoFiltro, setEstadoFiltro] = useState<FiltroEstadoBrecha>('TODOS');
  const [ordenPor, setOrdenPor] = useState<'BRECHA' | 'HOLGURA' | 'NOMBRE'>('BRECHA');
  const [busqueda, setBusqueda] = useState('');

  const resumenTerritorial = useMemo(() => {
    return calcularBrechasPieParvulariaTerritorio({
      colegios,
      cursos,
      docentes,
      asistentes,
      asignaciones
    });
  }, [colegios, cursos, docentes, asistentes, asignaciones]);

  const comunasDisponibles = useMemo(() => {
    const set = new Set(colegios.map(c => c.comuna).filter(Boolean));
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [colegios]);

  const colegiosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    return resumenTerritorial.colegios
      .filter(item => {
        if (comunaFiltro !== 'TODAS' && item.comuna !== comunaFiltro) return false;
        if (q && !item.nombre.toLowerCase().includes(q) && !item.rbd.toLowerCase().includes(q)) return false;

        if (ejeActivo === 'pie_docentes') {
          if (estadoFiltro === 'CON_BRECHA') return item.pieDocentes.haPorCubrir > 0 || item.pieDocentes.saldoContrato < 0;
          if (estadoFiltro === 'CON_HOLGURA') return item.pieDocentes.haLibresDisponibles > 0;
          if (estadoFiltro === 'CUBIERTOS') return item.pieDocentes.cursosConPie > 0 && item.pieDocentes.haPorCubrir === 0;
        } else if (ejeActivo === 'pie_asistentes') {
          if (estadoFiltro === 'CON_BRECHA') return item.pieAsistentes.horasPorCubrir > 0 || item.pieAsistentes.saldoHoras < 0;
          if (estadoFiltro === 'CON_HOLGURA') return item.pieAsistentes.horasLibresDisponibles > 0;
          if (estadoFiltro === 'CUBIERTOS') return item.pieAsistentes.horasDemanda > 0 && item.pieAsistentes.horasPorCubrir === 0;
        } else if (ejeActivo === 'parvularia') {
          if (estadoFiltro === 'CON_BRECHA') {
            return (
              item.parvularia.horasDeficitPermanenciaRestante > 0 ||
              item.parvularia.horasContratoSegundaEducadoraRestante > 0 ||
              item.parvularia.tecnicosPorCubrir > 0
            );
          }
          if (estadoFiltro === 'CUBIERTOS') {
            return (
              item.parvularia.cursosParvularia > 0 &&
              item.parvularia.horasDeficitPermanenciaRestante === 0 &&
              item.parvularia.tecnicosPorCubrir === 0
            );
          }
        } else {
          if (estadoFiltro === 'CON_BRECHA') return item.tieneAlgunaBrecha;
          if (estadoFiltro === 'CON_HOLGURA') return item.tieneAlgunaHolgura;
          if (estadoFiltro === 'CUBIERTOS') return !item.tieneAlgunaBrecha;
        }
        return true;
      })
      .sort((a, b) => {
        if (ordenPor === 'NOMBRE') {
          return a.nombre.localeCompare(b.nombre);
        }
        if (ordenPor === 'HOLGURA') {
          const holgA =
            ejeActivo === 'pie_docentes'
              ? a.pieDocentes.haLibresDisponibles
              : ejeActivo === 'pie_asistentes'
              ? a.pieAsistentes.horasLibresDisponibles
              : a.pieDocentes.haLibresDisponibles + a.pieAsistentes.horasLibresDisponibles;
          const holgB =
            ejeActivo === 'pie_docentes'
              ? b.pieDocentes.haLibresDisponibles
              : ejeActivo === 'pie_asistentes'
              ? b.pieAsistentes.horasLibresDisponibles
              : b.pieDocentes.haLibresDisponibles + b.pieAsistentes.horasLibresDisponibles;
          return holgB - holgA;
        }
        // Ordenar por mayor brecha según la pestaña activa
        const scoreA =
          ejeActivo === 'pie_docentes'
            ? a.pieDocentes.haPorCubrir
            : ejeActivo === 'pie_asistentes'
            ? a.pieAsistentes.horasPorCubrir
            : ejeActivo === 'parvularia'
            ? a.parvularia.horasContratoSegundaEducadoraRestante + a.parvularia.tecnicosPorCubrir * 10
            : a.pieDocentes.haPorCubrir +
              a.pieAsistentes.horasPorCubrir +
              a.parvularia.horasContratoSegundaEducadoraRestante +
              a.parvularia.tecnicosPorCubrir * 10;
        const scoreB =
          ejeActivo === 'pie_docentes'
            ? b.pieDocentes.haPorCubrir
            : ejeActivo === 'pie_asistentes'
            ? b.pieAsistentes.horasPorCubrir
            : ejeActivo === 'parvularia'
            ? b.parvularia.horasContratoSegundaEducadoraRestante + b.parvularia.tecnicosPorCubrir * 10
            : b.pieDocentes.haPorCubrir +
              b.pieAsistentes.horasPorCubrir +
              b.parvularia.horasContratoSegundaEducadoraRestante +
              b.parvularia.tecnicosPorCubrir * 10;
        if (scoreB !== scoreA) return scoreB - scoreA;
        return a.nombre.localeCompare(b.nombre);
      });
  }, [resumenTerritorial.colegios, comunaFiltro, busqueda, ejeActivo, estadoFiltro, ordenPor]);

  // Totales dinámicos según el filtro de comuna activo
  const totalesVista = useMemo(() => {
    const base =
      comunaFiltro === 'TODAS'
        ? resumenTerritorial.colegios
        : resumenTerritorial.colegios.filter(c => c.comuna === comunaFiltro);
    return calcularBrechasPieParvulariaTerritorio({
      colegios: colegios.filter(c => base.some(b => b.rbd === c.rbd)),
      cursos,
      docentes,
      asistentes,
      asignaciones
    }).totales;
  }, [comunaFiltro, resumenTerritorial.colegios, colegios, cursos, docentes, asistentes, asignaciones]);

  const handleExportarExcel = () => {
    const wb = XLSX.utils.book_new();

    const rowsDoc = colegiosFiltrados.map((c: BrechaColegioTerritorial) => ({
      RBD: c.rbd,
      Establecimiento: c.nombre,
      Comuna: c.comuna,
      '% Prioritarios': c.porcentajePrioritarios,
      'Cursos PIE': c.pieDocentes.cursosConPie,
      'Demanda PIE Doc. (HA 45m)': c.pieDocentes.haDemanda,
      'Asignado PIE Doc. (HA)': c.pieDocentes.haAsignadas,
      'HA por Cubrir en Cursos': c.pieDocentes.haPorCubrir,
      'Contrato Req. Ley 20.903 (h)': c.pieDocentes.contratoRequerido,
      'Contrato Directo PIE (h)': c.pieDocentes.horasContratadasDirectas,
      'Saldo Contrato (h)': c.pieDocentes.saldoContrato,
      'Capacidad Máx. Docente (HA)': c.pieDocentes.haCapacidadMax,
      'HA Libres Redistribuibles': c.pieDocentes.haLibresDisponibles,
      'N° Educadoras Dif.': c.pieDocentes.docentesCount
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsDoc), 'PIE_Docentes_HA');

    const rowsPae = colegiosFiltrados.map((c: BrechaColegioTerritorial) => ({
      RBD: c.rbd,
      Establecimiento: c.nombre,
      Comuna: c.comuna,
      'Demanda PAE (hrs cron.)': c.pieAsistentes.horasDemanda,
      'Asignado PAE en Cursos (h)': c.pieAsistentes.horasAsignadas,
      'Horas PAE por Cubrir (h)': c.pieAsistentes.horasPorCubrir,
      'Horas PAE Contratadas (h)': c.pieAsistentes.horasContratadas,
      'Horas Libres PAE (h)': c.pieAsistentes.horasLibresDisponibles,
      'Saldo Contrato vs Demanda (h)': c.pieAsistentes.saldoHoras,
      'N° Profesionales PAE': c.pieAsistentes.profesionalesCount,
      'Horas Técnico Diferencial PIE (h)': c.pieAsistentes.horasTecnicosDiferencialesPie,
      'N° Técnicos Diferenciales PIE': c.pieAsistentes.tecnicosDiferencialesPieCount
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsPae), 'PIE_Asistentes_PAE');

    const rowsParv = colegiosFiltrados.map((c: BrechaColegioTerritorial) => ({
      RBD: c.rbd,
      Establecimiento: c.nombre,
      Comuna: c.comuna,
      'Cursos Parvularia': c.parvularia.cursosParvularia,
      'Matrícula Parvularia': c.parvularia.matriculaParvularia,
      'Permanencia Requerida (h)': c.parvularia.horasPermanenciaRequeridas,
      'Permanencia Cubierta (h)': c.parvularia.horasCubiertasPermanencia,
      'Horas Permanencia por Cubrir (h)': c.parvularia.horasDeficitPermanenciaRestante,
      'Contrato 2da Educadora Restante (h)': c.parvularia.horasContratoSegundaEducadoraRestante,
      'Pool Sugerido 2da Educadora (h)': c.parvularia.contratoPoolSugeridoHoras,
      'Educadoras Párvulos': c.parvularia.educadorasContratadasCount,
      'Técnicos TEP Requeridos (Dto. 315)': c.parvularia.tecnicosRequeridosDto315,
      'Técnicos TEP Contratados': c.parvularia.tecnicosContratados,
      'Técnicos TEP por Cubrir': c.parvularia.tecnicosPorCubrir
    }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(rowsParv), 'Educacion_Parvularia');

    XLSX.writeFile(wb, `Brechas_PIE_Parvularia_SLEP_${periodoActivo}.xlsx`);
  };

  return (
    <div className="space-y-5">
      {/* Cabecera Ejecutiva */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-2 py-0.5 rounded-md bg-purple-100 text-purple-800 text-[10px] font-black uppercase tracking-wider">
              Gestión Territorial · 3 Ejes
            </span>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
              Necesidades por Cubrir: PIE (Docentes y Asistentes) &amp; Educación Parvularia
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Vista separada de brechas y holguras redistribuibles en {totalesVista.totalColegios} establecimientos ({comunaFiltro === 'TODAS' ? 'todo el territorio SLEP' : comunaFiltro}).
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportarExcel}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition-colors cursor-pointer shrink-0 w-fit"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Exportar Excel (3 Hojas)</span>
        </button>
      </div>

      {/* 3 Tarjetas KPI Ejecutivas Separadas */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Eje 1: PIE Docentes Diferenciales */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-purple-200 dark:border-purple-900/60 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
                <UserCheck className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black uppercase tracking-wide text-purple-900 dark:text-purple-300">
                  PIE · Docentes Diferenciales
                </h3>
                <p className="text-[10px] text-slate-500">
                  {totalesVista.pieDocentes.docentesCount} educadoras · {totalesVista.pieDocentes.cursosConPie} cursos PIE
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-purple-50 text-purple-800 border border-purple-200">
              {totalesVista.colegiosConBrechaPieDocentes} con brecha
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-[9px] font-bold uppercase text-rose-800">HA por Cubrir</div>
              <div className="text-sm font-black font-mono tabular-nums text-rose-700">
                {fmtNum(totalesVista.pieDocentes.haPorCubrir)} HA
              </div>
              <div className="text-[9px] text-rose-600">de {fmtNum(totalesVista.pieDocentes.haDemanda)} req.</div>
            </div>
            <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-[9px] font-bold uppercase text-emerald-800">HA Libres</div>
              <div className="text-sm font-black font-mono tabular-nums text-emerald-700">
                {fmtNum(totalesVista.pieDocentes.haLibresDisponibles)} HA
              </div>
              <div className="text-[9px] text-emerald-600">redistribuibles</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[9px] font-bold uppercase text-slate-600">Saldo Cto.</div>
              <div
                className={`text-sm font-black font-mono tabular-nums ${
                  totalesVista.pieDocentes.saldoContrato >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {totalesVista.pieDocentes.saldoContrato >= 0 ? '+' : ''}
                {fmtNum(totalesVista.pieDocentes.saldoContrato)}h
              </div>
              <div className="text-[9px] text-slate-500">
                {fmtNum(totalesVista.pieDocentes.horasContratadasDirectas)}/{fmtNum(totalesVista.pieDocentes.contratoRequerido)}h
              </div>
            </div>
          </div>
        </div>

        {/* Eje 2: PIE Asistentes PAE */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-blue-200 dark:border-blue-900/60 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
                <Stethoscope className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black uppercase tracking-wide text-blue-900 dark:text-blue-300">
                  PIE · Asistentes PAE (60m)
                </h3>
                <p className="text-[10px] text-slate-500">
                  {totalesVista.pieAsistentes.profesionalesCount} profesionales (Fono, Psic, TO, TS)
                  {totalesVista.pieAsistentes.horasTecnicosDiferencialesPie > 0 &&
                    ` · Téc. Dif. PIE: ${fmtNum(totalesVista.pieAsistentes.horasTecnicosDiferencialesPie)}h (${totalesVista.pieAsistentes.tecnicosDiferencialesPieCount})`}
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-blue-50 text-blue-800 border border-blue-200">
              {totalesVista.colegiosConBrechaPieAsistentes} con brecha
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-[9px] font-bold uppercase text-rose-800">Hrs por Cubrir</div>
              <div className="text-sm font-black font-mono tabular-nums text-rose-700">
                {fmtNum(totalesVista.pieAsistentes.horasPorCubrir)}h
              </div>
              <div className="text-[9px] text-rose-600">de {fmtNum(totalesVista.pieAsistentes.horasDemanda)}h req.</div>
            </div>
            <div className="p-2 rounded-xl bg-emerald-50 border border-emerald-200">
              <div className="text-[9px] font-bold uppercase text-emerald-800">Hrs Libres</div>
              <div className="text-sm font-black font-mono tabular-nums text-emerald-700">
                {fmtNum(totalesVista.pieAsistentes.horasLibresDisponibles)}h
              </div>
              <div className="text-[9px] text-emerald-600">redistribuibles</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[9px] font-bold uppercase text-slate-600">Saldo Global</div>
              <div
                className={`text-sm font-black font-mono tabular-nums ${
                  totalesVista.pieAsistentes.saldoHoras >= 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {totalesVista.pieAsistentes.saldoHoras >= 0 ? '+' : ''}
                {fmtNum(totalesVista.pieAsistentes.saldoHoras)}h
              </div>
              <div className="text-[9px] text-slate-500">
                {fmtNum(totalesVista.pieAsistentes.horasContratadas)}/{fmtNum(totalesVista.pieAsistentes.horasDemanda)}h
              </div>
            </div>
          </div>
        </div>

        {/* Eje 3: Educación Parvularia */}
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-900/60 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
                <Baby className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-black uppercase tracking-wide text-amber-900 dark:text-amber-300">
                  Educación Parvularia (Dto. 306/315)
                </h3>
                <p className="text-[10px] text-slate-500">
                  {totalesVista.parvularia.cursosParvularia} cursos · {totalesVista.parvularia.matriculaParvularia} alumnos
                </p>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-50 text-amber-800 border border-amber-200">
              {totalesVista.colegiosConBrechaParvularia} con brecha
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-2 rounded-xl bg-rose-50 border border-rose-200">
              <div className="text-[9px] font-bold uppercase text-rose-800">Perm. x Cubrir</div>
              <div className="text-sm font-black font-mono tabular-nums text-rose-700">
                {fmtNum(totalesVista.parvularia.horasDeficitPermanenciaRestante)}h
              </div>
              <div className="text-[9px] text-rose-600">de {fmtNum(totalesVista.parvularia.horasPermanenciaRequeridas)}h</div>
            </div>
            <div className="p-2 rounded-xl bg-amber-50 border border-amber-200">
              <div className="text-[9px] font-bold uppercase text-amber-800">Cto. 2da Educ.</div>
              <div className="text-sm font-black font-mono tabular-nums text-amber-800">
                {fmtNum(totalesVista.parvularia.horasContratoSegundaEducadoraRestante)}h
              </div>
              <div className="text-[9px] text-amber-700">Pool: {fmtNum(totalesVista.parvularia.contratoPoolSugeridoHoras)}h</div>
            </div>
            <div className="p-2 rounded-xl bg-slate-50 border border-slate-200">
              <div className="text-[9px] font-bold uppercase text-slate-600">Técnicos TEP</div>
              <div
                className={`text-sm font-black font-mono tabular-nums ${
                  totalesVista.parvularia.tecnicosPorCubrir === 0 ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {totalesVista.parvularia.tecnicosPorCubrir > 0 ? `-${totalesVista.parvularia.tecnicosPorCubrir}` : '✓ 0'}
              </div>
              <div className="text-[9px] text-slate-500">
                {totalesVista.parvularia.tecnicosContratados}/{totalesVista.parvularia.tecnicosRequeridosDto315} Dto. 315
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Barra de Filtros y Sub-vistas */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-3.5 shadow-xs flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
          {(
            [
              { id: 'consolidado', label: 'Consolidado (3 Ejes)' },
              { id: 'pie_docentes', label: 'PIE Docentes (HA)' },
              { id: 'pie_asistentes', label: 'PIE Asistentes PAE' },
              { id: 'parvularia', label: 'Educación Parvularia' }
            ] as { id: EjeBrechaView; label: string }[]
          ).map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setEjeActivo(tab.id)}
              className={`px-3 py-1.5 rounded-lg font-bold transition-all cursor-pointer ${
                ejeActivo === tab.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1 text-[11px] bg-slate-100 p-1 rounded-xl border border-slate-200">
            <Filter className="w-3 h-3 text-slate-500 ml-1" />
            {(
              [
                { id: 'TODOS', label: 'Todos' },
                { id: 'CON_BRECHA', label: 'Con Horas por Cubrir' },
                { id: 'CON_HOLGURA', label: 'Con Holgura' },
                { id: 'CUBIERTOS', label: 'Cubiertos' }
              ] as { id: FiltroEstadoBrecha; label: string }[]
            ).map(f => (
              <button
                key={f.id}
                type="button"
                onClick={() => setEstadoFiltro(f.id)}
                className={`px-2 py-0.5 rounded-lg font-bold cursor-pointer transition-colors ${
                  estadoFiltro === f.id ? 'bg-slate-800 text-white' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <select
            value={ordenPor}
            onChange={e => setOrdenPor(e.target.value as 'BRECHA' | 'HOLGURA' | 'NOMBRE')}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
            title="Ordenar establecimientos"
          >
            <option value="BRECHA">Orden: Mayor brecha</option>
            <option value="HOLGURA">Orden: Mayor holgura</option>
            <option value="NOMBRE">Orden: Alfabético (A-Z)</option>
          </select>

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
              placeholder="Buscar escuela o RBD..."
              className="pl-8 pr-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs w-48 focus:outline-none focus:ring-2 focus:ring-purple-300"
            />
          </div>
        </div>
      </div>

      {/* Tabla Comparativa por Establecimiento */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="bg-slate-50 text-slate-700 uppercase font-bold text-[10px] border-b border-slate-200">
              <tr>
                <th className="px-4 py-3">Establecimiento</th>
                <th className="px-3 py-3 text-center">Comuna</th>

                {ejeActivo === 'consolidado' && (
                  <>
                    <th className="px-3 py-3 text-center bg-purple-50/70 text-purple-900">PIE Doc. Asig / Req.</th>
                    <th className="px-3 py-3 text-center bg-purple-50/70 text-purple-900">HA x Cubrir</th>
                    <th className="px-3 py-3 text-center bg-purple-50/70 text-purple-900">HA Libres</th>
                  </>
                )}

                {ejeActivo === 'pie_docentes' && (
                  <>
                    <th className="px-3 py-3 text-center bg-purple-50/70 text-purple-900">Cursos PIE</th>
                    <th className="px-3 py-3 text-center bg-purple-50/70 text-purple-900">Exigido (HA)</th>
                    <th className="px-3 py-3 text-center bg-purple-50/70 text-purple-900">Asignado (HA)</th>
                    <th className="px-3 py-3 text-center bg-purple-50/70 text-purple-900">Falta Cubrir</th>
                    <th className="px-3 py-3 text-center bg-purple-50/70 text-purple-900">HA Libres</th>
                    <th
                      className="px-3 py-3 text-center bg-purple-50/70 text-purple-900 cursor-help"
                      title="Cto. Directo = horas cronológicas de contrato PIE disponibles para docencia directa (descontando Coordinación PIE y otras funciones). Req. = horas cronológicas de contrato mínimo requeridas bajo Ley 20.903 (65/35 y 60/40) para cubrir todas las HA exigidas por Dto. 170."
                    >
                      <span className="inline-flex items-center gap-1 justify-center">
                        <span>Cto. Directo / Req.</span>
                        <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-purple-200 text-purple-900 text-[9px] font-black">
                          ?
                        </span>
                      </span>
                    </th>
                    <th
                      className="px-3 py-3 text-center bg-purple-50/70 text-purple-900 cursor-help"
                      title="Diferencia entre Contrato Directo PIE y Contrato Requerido (Ley 20.903). Positivo (+) indica horas contratadas suficientes (eventual brecha se resuelve redistribuyendo cursos); negativo (-) indica déficit real de horas por contratar."
                    >
                      <span className="inline-flex items-center gap-1 justify-center">
                        <span>Saldo Cto.</span>
                        <span className="inline-flex items-center justify-center w-3.5 h-3.5 rounded-full bg-purple-200 text-purple-900 text-[9px] font-black">
                          ?
                        </span>
                      </span>
                    </th>
                  </>
                )}

                {ejeActivo === 'consolidado' && (
                  <>
                    <th className="px-3 py-3 text-center bg-blue-50/70 text-blue-900">PAE Cto / Req.</th>
                    <th className="px-3 py-3 text-center bg-blue-50/70 text-blue-900">PAE x Cubrir</th>
                    <th className="px-3 py-3 text-center bg-blue-50/70 text-blue-900">PAE Libres</th>
                    <th
                      className="px-3 py-3 text-center bg-slate-100/80 text-slate-700 cursor-help"
                      title="Horas cronológicas de Técnicos y Asistentes Diferenciales contratados con fondos PIE (solo informativo; no cubren horas PAE según Ord. N° 2622/2026)."
                    >
                      Téc. Dif. PIE
                    </th>
                  </>
                )}

                {ejeActivo === 'pie_asistentes' && (
                  <>
                    <th className="px-3 py-3 text-center bg-blue-50/70 text-blue-900">Prof. PAE</th>
                    <th className="px-3 py-3 text-center bg-blue-50/70 text-blue-900">Exigido (h)</th>
                    <th className="px-3 py-3 text-center bg-blue-50/70 text-blue-900">Contratado (h)</th>
                    <th className="px-3 py-3 text-center bg-blue-50/70 text-blue-900">Asignado (h)</th>
                    <th className="px-3 py-3 text-center bg-blue-50/70 text-blue-900">Falta Cubrir</th>
                    <th className="px-3 py-3 text-center bg-blue-50/70 text-blue-900">PAE Libres</th>
                    <th
                      className="px-3 py-3 text-center bg-slate-100/80 text-slate-700 cursor-help"
                      title="Horas cronológicas de Técnicos y Asistentes Diferenciales contratados con fondos PIE (solo informativo; no cubren horas PAE según Ord. N° 2622/2026)."
                    >
                      Téc. Dif. PIE
                    </th>
                  </>
                )}

                {(ejeActivo === 'consolidado' || ejeActivo === 'parvularia') && (
                  <>
                    <th className="px-3 py-3 text-center bg-amber-50/70 text-amber-900">Parv. Cursos / Mat.</th>
                    <th className="px-3 py-3 text-center bg-amber-50/70 text-amber-900">Perm. x Cubrir</th>
                    <th className="px-3 py-3 text-center bg-amber-50/70 text-amber-900">Cto 2da Educ.</th>
                    <th className="px-3 py-3 text-center bg-amber-50/70 text-amber-900">TEP x Cubrir</th>
                  </>
                )}

                <th className="px-3 py-3 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
              {colegiosFiltrados.length === 0 ? (
                <tr>
                  <td colSpan={12} className="px-6 py-8 text-center text-slate-400 font-sans italic">
                    No se encontraron establecimientos que coincidan con los filtros actuales.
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
                          RBD {item.rbd} · {item.porcentajePrioritarios}% Prior.
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-center font-sans text-[11px] font-semibold text-slate-600">
                        {item.comuna}
                      </td>

                      {ejeActivo === 'consolidado' && (
                        <>
                          <td className="px-3 py-2.5 text-center bg-purple-50/20">
                            <span className="font-bold text-slate-800">
                              {fmtNum(item.pieDocentes.haAsignadas)} / {fmtNum(item.pieDocentes.haDemanda)} HA
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center bg-purple-50/20">
                            {item.pieDocentes.haPorCubrir > 0 ? (
                              <span
                                className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-black text-[11px]"
                                title={
                                  item.pieDocentes.haAsignadas > item.pieDocentes.haDemanda
                                    ? 'Existen cursos con déficit específico aunque otros cursos tengan horas asignadas por sobre su demanda.'
                                    : undefined
                                }
                              >
                                {fmtNum(item.pieDocentes.haPorCubrir)} HA
                              </span>
                            ) : item.pieDocentes.cursosConPie > 0 ? (
                              <span className="text-emerald-700 font-bold text-[11px]">✓ 0</span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-purple-50/20">
                            {item.pieDocentes.haLibresDisponibles > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[11px]">
                                +{fmtNum(item.pieDocentes.haLibresDisponibles)} HA
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                        </>
                      )}

                      {ejeActivo === 'pie_docentes' && (
                        <>
                          <td className="px-3 py-2.5 text-center bg-purple-50/20 font-bold text-slate-700">
                            {item.pieDocentes.cursosConPie}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-purple-50/20 font-bold text-slate-800">
                            {fmtNum(item.pieDocentes.haDemanda)} HA
                          </td>
                          <td className="px-3 py-2.5 text-center bg-purple-50/20">
                            <span className="font-bold text-purple-900">{fmtNum(item.pieDocentes.haAsignadas)} HA</span>
                            {item.pieDocentes.haAsignadas > item.pieDocentes.haDemanda && item.pieDocentes.haPorCubrir > 0 && (
                              <div className="text-[9px] font-sans text-amber-700 font-semibold">
                                incluye exceso en otros cursos
                              </div>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-purple-50/20">
                            {item.pieDocentes.haPorCubrir > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-black text-[11px]">
                                {fmtNum(item.pieDocentes.haPorCubrir)} HA
                              </span>
                            ) : item.pieDocentes.cursosConPie > 0 ? (
                              <span className="text-emerald-700 font-bold text-[11px]">✓ 0</span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-purple-50/20">
                            {item.pieDocentes.haLibresDisponibles > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[11px]">
                                +{fmtNum(item.pieDocentes.haLibresDisponibles)} HA
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td
                            className="px-3 py-2.5 text-center bg-purple-50/20 font-bold text-slate-700 cursor-help"
                            title={`Contrato PIE directo: ${fmtNum(item.pieDocentes.horasContratadasDirectas)}h (descontando Coord. PIE) vs ${fmtNum(item.pieDocentes.contratoRequerido)}h requeridas por Ley 20.903 para cubrir ${fmtNum(item.pieDocentes.haDemanda)} HA.`}
                          >
                            {fmtNum(item.pieDocentes.horasContratadasDirectas)} / {fmtNum(item.pieDocentes.contratoRequerido)}h
                          </td>
                          <td className="px-3 py-2.5 text-center bg-purple-50/20">
                            <span
                              title={
                                item.pieDocentes.saldoContrato >= 0
                                  ? `Tiene +${fmtNum(item.pieDocentes.saldoContrato)}h de contrato sobre lo requerido; si faltan HA en cursos, se resuelve redistribuyendo sin contratar.`
                                  : `Faltan ${fmtNum(Math.abs(item.pieDocentes.saldoContrato))}h de contrato docente diferencial para cubrir la demanda normativa.`
                              }
                              className={`font-black text-[11px] px-2 py-0.5 rounded cursor-help ${
                                item.pieDocentes.saldoContrato >= 0
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-rose-50 text-rose-700'
                              }`}
                            >
                              {item.pieDocentes.saldoContrato >= 0 ? '+' : ''}
                              {fmtNum(item.pieDocentes.saldoContrato)}h
                            </span>
                          </td>
                        </>
                      )}

                      {ejeActivo === 'consolidado' && (
                        <>
                          <td className="px-3 py-2.5 text-center bg-blue-50/20">
                            <span className="font-bold text-slate-800">
                              {fmtNum(item.pieAsistentes.horasContratadas)} / {fmtNum(item.pieAsistentes.horasDemanda)}h
                            </span>
                          </td>
                          <td className="px-3 py-2.5 text-center bg-blue-50/20">
                            {item.pieAsistentes.horasPorCubrir > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-black text-[11px]">
                                {fmtNum(item.pieAsistentes.horasPorCubrir)}h
                              </span>
                            ) : item.pieAsistentes.horasDemanda > 0 ? (
                              <span className="text-emerald-700 font-bold text-[11px]">✓ 0</span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-blue-50/20">
                            {item.pieAsistentes.horasLibresDisponibles > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[11px]">
                                +{fmtNum(item.pieAsistentes.horasLibresDisponibles)}h
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-slate-50/60">
                            {item.pieAsistentes.horasTecnicosDiferencialesPie > 0 ? (
                              <span
                                className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[11px] border border-slate-200 cursor-help"
                                title={`${item.pieAsistentes.tecnicosDiferencialesPieCount} Técnico(s)/Asistente(s) Diferencial(es) financiado(s) con PIE (no cubre horas PAE).`}
                              >
                                {fmtNum(item.pieAsistentes.horasTecnicosDiferencialesPie)}h
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                        </>
                      )}

                      {ejeActivo === 'pie_asistentes' && (
                        <>
                          <td className="px-3 py-2.5 text-center bg-blue-50/20 font-bold text-slate-700">
                            {item.pieAsistentes.profesionalesCount}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-blue-50/20 font-bold text-slate-800">
                            {fmtNum(item.pieAsistentes.horasDemanda)}h
                          </td>
                          <td className="px-3 py-2.5 text-center bg-blue-50/20 font-bold text-blue-900">
                            {fmtNum(item.pieAsistentes.horasContratadas)}h
                          </td>
                          <td className="px-3 py-2.5 text-center bg-blue-50/20 font-bold text-slate-700">
                            {fmtNum(item.pieAsistentes.horasAsignadas)}h
                          </td>
                          <td className="px-3 py-2.5 text-center bg-blue-50/20">
                            {item.pieAsistentes.horasPorCubrir > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-black text-[11px]">
                                {fmtNum(item.pieAsistentes.horasPorCubrir)}h
                              </span>
                            ) : item.pieAsistentes.horasDemanda > 0 ? (
                              <span className="text-emerald-700 font-bold text-[11px]">✓ 0</span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-blue-50/20">
                            {item.pieAsistentes.horasLibresDisponibles > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-black text-[11px]">
                                +{fmtNum(item.pieAsistentes.horasLibresDisponibles)}h
                              </span>
                            ) : (
                              <span className="text-slate-400">0</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-slate-50/60">
                            {item.pieAsistentes.horasTecnicosDiferencialesPie > 0 ? (
                              <span
                                className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 font-bold text-[11px] border border-slate-200 cursor-help"
                                title={`${item.pieAsistentes.tecnicosDiferencialesPieCount} Técnico(s)/Asistente(s) Diferencial(es) financiado(s) con PIE (no cubre horas PAE).`}
                              >
                                {fmtNum(item.pieAsistentes.horasTecnicosDiferencialesPie)}h ({item.pieAsistentes.tecnicosDiferencialesPieCount})
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                        </>
                      )}

                      {(ejeActivo === 'consolidado' || ejeActivo === 'parvularia') && (
                        <>
                          <td className="px-3 py-2.5 text-center bg-amber-50/20">
                            {item.parvularia.cursosParvularia > 0 ? (
                              <span className="font-bold text-slate-800">
                                {item.parvularia.cursosParvularia} c · {item.parvularia.matriculaParvularia} alm.
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-amber-50/20">
                            {item.parvularia.horasDeficitPermanenciaRestante > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-black text-[11px]">
                                {fmtNum(item.parvularia.horasDeficitPermanenciaRestante)}h
                              </span>
                            ) : item.parvularia.cursosParvularia > 0 ? (
                              <span className="text-emerald-700 font-bold text-[11px]">✓ 0</span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-amber-50/20">
                            {item.parvularia.horasContratoSegundaEducadoraRestante > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-black text-[11px]">
                                {fmtNum(item.parvularia.horasContratoSegundaEducadoraRestante)}h
                              </span>
                            ) : item.parvularia.cursosParvularia > 0 ? (
                              <span className="text-emerald-700 font-bold text-[11px]">0</span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5 text-center bg-amber-50/20">
                            {item.parvularia.tecnicosPorCubrir > 0 ? (
                              <span className="px-2 py-0.5 rounded bg-rose-100 text-rose-800 font-black text-[11px]">
                                {item.parvularia.tecnicosPorCubrir} TEP
                              </span>
                            ) : item.parvularia.cursosParvularia > 0 ? (
                              <span className="text-emerald-700 font-bold text-[11px]">
                                ✓ {item.parvularia.tecnicosContratados}/{item.parvularia.tecnicosRequeridosDto315}
                              </span>
                            ) : (
                              <span className="text-slate-300">-</span>
                            )}
                          </td>
                        </>
                      )}

                      <td className="px-3 py-2.5 text-right font-sans">
                        {estOriginal && onAbrirColegio && (
                          <button
                            type="button"
                            onClick={() => onAbrirColegio(estOriginal)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-purple-100 text-slate-700 hover:text-purple-900 font-bold text-[11px] transition-colors cursor-pointer"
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

      {/* Nota metodológica */}
      <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 flex items-start gap-2">
        <Sparkles className="w-4 h-4 text-purple-600 shrink-0 mt-0.5" />
        <div>
          <strong>Criterios normativos aplicados:</strong> PIE Docentes audita en Horas Pedagógicas (45m) bajo Ley 20.903 descontando Coordinación PIE y segundas funciones (excluyendo docentes de aula con Art. 86); PIE Asistentes PAE audita en horas cronológicas (60m) excluyendo Técnicos Diferenciales según Ord. N° 2622/2026; Educación Parvularia evalúa permanencia Dto. 306/2007 y coeficiente Técnico TEP Dto. 315/2010.
        </div>
      </div>
    </div>
  );
};
