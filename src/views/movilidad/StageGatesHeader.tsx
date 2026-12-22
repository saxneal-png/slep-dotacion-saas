import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  Award,
  CheckCircle2,
  ChevronDown,
  Copy,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  History,
  Layers,
  MoreHorizontal,
  PauseCircle,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Scale,
  ScanSearch,
  Sparkles,
  X
} from 'lucide-react';
import { EscenarioCalce } from '../../types';
import { EstadoPausaRevision } from '../../types/authTypes';
import type { ProyeccionTechoPisoHoras } from '../../services/movilidadTerritorialService';
import { SubTabCol1 } from './movilidadHelpers';
import { evaluarEstadoHitosMovilidad, obtenerHitosDefectoPeriodo } from './movilidadCalendario';

export interface StageGatesHeaderProps {
  periodoActivo: number;
  puedeEditarMovilidad: boolean;
  puedeValidarGdp: boolean;
  puedeConsolidar: boolean;
  operacionEnCurso: string | null;
  escenariosCount: number;
  escenarioActivo: EscenarioCalce | null;
  escenarios?: EscenarioCalce[];
  onChangeEscenarioActivoId?: (id: string) => void;
  pausaRevision: EstadoPausaRevision | null;
  previewNnPendientes: number;
  proyeccionTechoPiso: ProyeccionTechoPisoHoras | null;
  kpis: {
    vacantesActivas: number;
    vacantesCondicionales: number;
    egresosConfirmados: number;
    egresosEnTramite: number;
    egresosTotales: number;
    egresosArt19SinReposicionFirme: number;
    solicitudesActivas: number;
    totalSolicitudes: number;
    remanentesCount: number;
    ncTitularesColaCount: number;
    ncTitularesPendientesCount: number;
    asistentesIndefinidosCount: number;
    trasladosCount: number;
  };
  metricasEscenario: {
    totalPropuestas: number;
    propuestasValidas: number;
    propuestasBloqueadas: number;
    rebotesGenerados: number;
    rebotesPendientesCount: number;
    trasladosSinFirmaCount: number;
  };
  consolidacionDeshabilitada: boolean;
  tooltipConsolidacion: string;
  vistaInternaMesa: 'cola_personas' | 'cupos_vacantes' | 'movimientos_escenario' | 'la_mesa' | 'tablero' | 'analisis_no_continuidad' | 'registro_movimientos' | 'solicitudes_nomina';
  casosNoContinuidadCount: number;
  colaEsperandoCount?: number;
  cuposLibresCount?: number;
  movimientosEscenarioCount?: number;
  onCambiarVistaInterna: (vista: 'cola_personas' | 'cupos_vacantes' | 'movimientos_escenario' | 'la_mesa' | 'tablero' | 'analisis_no_continuidad' | 'registro_movimientos' | 'solicitudes_nomina') => void;
  onSelectSubTabCola: (tab: SubTabCol1) => void;
  onAbrirNuevoEscenario: () => void;
  onAbrirClonarEscenario: () => void;
  onAbrirEscaneoNn: () => void;
  onActivarPausaRevision: () => void;
  onAbrirConsolidar: () => void;
  onAbrirCompararGemini: () => void;
  onAbrirResolucionExenta: () => void;
  onExportarNominaActosGdp: () => void;
  onAbrirRevertirConsolidacion?: () => void;
  onImprimirActaMesa?: () => void;
  onDescargarActaWord?: () => void;
  onExportarVacantesConcurso?: () => void;
  syncPendientes: number;
  onReintentarSync: () => void;
  reintentandoSync: boolean;
  contradiccionesIntraEscuelaCount?: number;
  onAbrirContradicciones?: () => void;
}

export const StageGatesHeader: React.FC<StageGatesHeaderProps> = ({
  periodoActivo,
  puedeEditarMovilidad,
  puedeValidarGdp,
  puedeConsolidar,
  operacionEnCurso,
  escenariosCount,
  escenarioActivo,
  escenarios,
  onChangeEscenarioActivoId,
  pausaRevision,
  previewNnPendientes,
  proyeccionTechoPiso,
  kpis,
  metricasEscenario,
  consolidacionDeshabilitada,
  tooltipConsolidacion,
  vistaInternaMesa,
  casosNoContinuidadCount,
  colaEsperandoCount,
  cuposLibresCount,
  movimientosEscenarioCount,
  onCambiarVistaInterna,
  onSelectSubTabCola,
  onAbrirNuevoEscenario,
  onAbrirClonarEscenario,
  onAbrirEscaneoNn,
  onActivarPausaRevision,
  onAbrirConsolidar,
  onAbrirCompararGemini,
  onAbrirResolucionExenta,
  onExportarNominaActosGdp,
  onAbrirRevertirConsolidacion,
  onImprimirActaMesa,
  onDescargarActaWord,
  onExportarVacantesConcurso,
  syncPendientes,
  onReintentarSync,
  reintentandoSync,
  contradiccionesIntraEscuelaCount = 0,
  onAbrirContradicciones
}) => {
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [pasoDetalle, setPasoDetalle] = useState<1 | 2 | 3 | 4 | 5 | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuAbierto) return;
    const onClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuAbierto(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuAbierto(false);
    };
    document.addEventListener('mousedown', onClickOutside);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onClickOutside);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [menuAbierto]);

  const gate1Abierta = Boolean(pausaRevision?.activa) && previewNnPendientes === 0;
  const gate2Abierta =
    kpis.egresosEnTramite === 0 && kpis.egresosArt19SinReposicionFirme === 0;
  const totalColaPriorizada =
    kpis.ncTitularesColaCount +
    kpis.asistentesIndefinidosCount +
    kpis.trasladosCount +
    kpis.remanentesCount;
  const gate3Abierta =
    totalColaPriorizada > 0 && kpis.ncTitularesPendientesCount === 0;
  const gate4Abierta =
    Boolean(escenarioActivo) &&
    metricasEscenario.totalPropuestas > 0 &&
    metricasEscenario.propuestasBloqueadas === 0 &&
    metricasEscenario.rebotesPendientesCount === 0 &&
    metricasEscenario.trasladosSinFirmaCount === 0;
  const esConsolidado = escenarioActivo?.estado === 'CONSOLIDADO';
  const esResolucionEmitida = escenarioActivo?.estado === 'RESOLUCION_EMITIDA';
  const gate5Abierta = esConsolidado || esResolucionEmitida;

  const hoyIso = new Date().toISOString().slice(0, 10);
  const hitosAndon = evaluarEstadoHitosMovilidad(
    obtenerHitosDefectoPeriodo(periodoActivo),
    hoyIso,
    { 1: gate1Abierta, 2: gate2Abierta, 3: gate3Abierta, 4: gate4Abierta, 5: gate5Abierta }
  );
  const hitosAtrasados = hitosAndon.filter(h => h.estado === 'ATRASADO');
  const hitosProximos = hitosAndon.filter(h => h.estado === 'PROXIMO_VENCER');
  const hitoUrgente = hitosAtrasados[0] || hitosProximos[0] || null;

  const pasos: Array<{
    num: 1 | 2 | 3 | 4 | 5;
    titulo: string;
    resumen: string;
    estado: 'ok' | 'alerta' | 'pendiente';
  }> = [
    {
      num: 1,
      titulo: 'Cierre y NN',
      resumen:
        previewNnPendientes === 0
          ? pausaRevision?.activa
            ? 'Pausa activa · 0 pend.'
            : '0 pend. · Pausa inact.'
          : `${previewNnPendientes} NN pend.`,
      estado: gate1Abierta ? 'ok' : previewNnPendientes > 0 ? 'alerta' : 'pendiente'
    },
    {
      num: 2,
      titulo: 'Egresos GDP',
      resumen: `${kpis.egresosConfirmados} conf. · ${kpis.egresosEnTramite} trám.`,
      estado: gate2Abierta ? 'ok' : kpis.egresosEnTramite > 0 ? 'alerta' : 'pendiente'
    },
    {
      num: 3,
      titulo: 'Cola Prioritaria',
      resumen:
        kpis.ncTitularesPendientesCount > 0
          ? `${totalColaPriorizada} · ${kpis.ncTitularesPendientesCount} sin form.`
          : `${totalColaPriorizada} en cola`,
      estado: gate3Abierta
        ? 'ok'
        : kpis.ncTitularesPendientesCount > 0
        ? 'alerta'
        : 'pendiente'
    },
    {
      num: 4,
      titulo: 'Simulación',
      resumen: `${metricasEscenario.propuestasValidas} vál. · ${metricasEscenario.propuestasBloqueadas} bloq.`,
      estado: gate4Abierta
        ? 'ok'
        : metricasEscenario.propuestasBloqueadas > 0 ||
          metricasEscenario.rebotesPendientesCount > 0 ||
          metricasEscenario.trasladosSinFirmaCount > 0
        ? 'alerta'
        : 'pendiente'
    },
    {
      num: 5,
      titulo: 'Actos GDP',
      resumen: esResolucionEmitida
        ? escenarioActivo?.numeroResolucion || 'Res. emitida'
        : esConsolidado
        ? 'Aplicado · Falta Res.'
        : 'Pendiente',
      estado: esResolucionEmitida ? 'ok' : esConsolidado ? 'alerta' : 'pendiente'
    }
  ];

  const handleClickPaso = (num: 1 | 2 | 3 | 4 | 5) => {
    if (num === 2) {
      onSelectSubTabCola('egresos_gdp');
      setPasoDetalle(prev => (prev === 2 ? null : 2));
      return;
    }
    if (num === 3) {
      onSelectSubTabCola('no_continuidad');
      setPasoDetalle(prev => (prev === 3 ? null : 3));
      return;
    }
    setPasoDetalle(prev => (prev === num ? null : num));
  };

  const ejecutarAccionMenu = (fn?: () => void) => {
    setMenuAbierto(false);
    fn?.();
  };

  return (
    <div className="card-elevated p-3.5 sm:p-4 space-y-3">
      {/* ══ Fila 1: Cabecera Ejecutiva Única + Andon de Estado y Sincronización ══ */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="flex items-center gap-2.5 flex-wrap min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-indigo-600 to-cyan-600 text-white flex items-center justify-center shadow-xs shrink-0">
            <ArrowRightLeft className="w-4 h-4" />
          </div>
          <h1 className="text-base font-black text-slate-900 dark:text-white tracking-tight whitespace-nowrap">
            Mesa de Movilidad {periodoActivo}
          </h1>

          {/* Selector rápido de escenario si se provee */}
          {escenarios && escenarios.length > 0 && onChangeEscenarioActivoId && (
            <select
              aria-label="Escenario activo"
              value={escenarioActivo?.id || ''}
              onChange={e => onChangeEscenarioActivoId(e.target.value)}
              className="max-w-[210px] px-2.5 py-1 text-xs font-bold bg-slate-50 border border-slate-300 rounded-xl text-slate-800 truncate"
            >
              {escenarios.map(esc => (
                <option key={esc.id} value={esc.id}>
                  {esc.nombre}
                </option>
              ))}
            </select>
          )}

          {/* Píldora Andon: Borrador vs Aplicado */}
          {escenarioActivo ? (
            esResolucionEmitida ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-cyan-100 text-cyan-950 border border-cyan-300">
                <Award className="w-3.5 h-3.5 text-cyan-700 shrink-0" />
                <span>
                  Resolución Emitida
                  {escenarioActivo.numeroResolucion
                    ? ` · ${escenarioActivo.numeroResolucion}`
                    : ''}
                </span>
              </span>
            ) : esConsolidado ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-950 border border-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                <span>Aplicado en nómina · Pendiente Resolución</span>
              </span>
            ) : (
              <span
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-50 text-amber-950 border border-amber-300"
                title={`Escenario "${escenarioActivo.nombre}" en simulación: aún no altera las escuelas reales`}
              >
                <span className="w-2 h-2 rounded-full bg-amber-500 shrink-0" />
                <span>
                  Borrador · No modifica escuelas
                  {!escenarios ? ` (${escenarioActivo.nombre})` : ''}
                </span>
              </span>
            )
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-700 border border-slate-300">
              Sin escenario activo
            </span>
          )}

          {/* Píldora Andon: Sincronización / Operación en curso */}
          {operacionEnCurso ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
              <RefreshCw className="w-3 h-3 animate-spin shrink-0" />
              <span className="truncate max-w-[220px]">{operacionEnCurso}</span>
            </span>
          ) : syncPendientes > 0 ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold bg-amber-100 text-amber-950 border border-amber-300 tabular-nums">
              <AlertTriangle className="w-3 h-3 text-amber-700 shrink-0" />
              <span>{syncPendientes} pend.</span>
              <button
                type="button"
                onClick={onReintentarSync}
                disabled={reintentandoSync}
                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-amber-700 hover:bg-amber-800 text-white text-[10px] font-bold disabled:opacity-50"
              >
                <RefreshCw className={`w-2.5 h-2.5 ${reintentandoSync ? 'animate-spin' : ''}`} />
                <span>Reintentar</span>
              </button>
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
              <span>Sincronizado</span>
            </span>
          )}
        </div>

        {/* Acción Primaria Única + Menú "Más acciones" */}
        <div className="flex items-center gap-2 shrink-0">
          {puedeConsolidar && !gate5Abierta ? (
            <button
              type="button"
              onClick={onAbrirConsolidar}
              disabled={consolidacionDeshabilitada}
              title={tooltipConsolidacion}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <FileCheck2 className="w-3.5 h-3.5" />
              <span>Aplicar en Nómina</span>
            </button>
          ) : (esConsolidado || esResolucionEmitida) && (puedeConsolidar || puedeValidarGdp) ? (
            <button
              type="button"
              onClick={onAbrirResolucionExenta}
              disabled={Boolean(operacionEnCurso)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-xs font-bold shadow-xs transition-colors disabled:opacity-45"
            >
              <Award className="w-3.5 h-3.5" />
              <span>{esResolucionEmitida ? 'Ver / Editar Resolución' : 'Registrar Resolución'}</span>
            </button>
          ) : null}

          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuAbierto(o => !o)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 rounded-xl text-xs font-bold transition-colors"
              aria-expanded={menuAbierto}
            >
              <MoreHorizontal className="w-4 h-4" />
              <span>Más acciones</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${menuAbierto ? 'rotate-180' : ''}`} />
            </button>

            {menuAbierto && (
              <div className="absolute right-0 mt-1.5 w-64 rounded-2xl bg-white border border-slate-200 shadow-xl py-1.5 z-40 text-xs">
                <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Escenarios y Preparación
                </div>
                {puedeEditarMovilidad && (
                  <button
                    type="button"
                    disabled={Boolean(operacionEnCurso)}
                    onClick={() => ejecutarAccionMenu(onAbrirNuevoEscenario)}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-800 font-semibold disabled:opacity-45"
                  >
                    <Plus className="w-3.5 h-3.5 text-indigo-600" />
                    <span>Nuevo Escenario</span>
                  </button>
                )}
                {puedeEditarMovilidad && escenarioActivo && (
                  <button
                    type="button"
                    disabled={Boolean(operacionEnCurso)}
                    onClick={() => ejecutarAccionMenu(onAbrirClonarEscenario)}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-800 font-semibold disabled:opacity-45"
                  >
                    <Copy className="w-3.5 h-3.5 text-slate-600" />
                    <span>Clonar Escenario Activo</span>
                  </button>
                )}
                {puedeEditarMovilidad && (
                  <button
                    type="button"
                    disabled={Boolean(operacionEnCurso)}
                    onClick={() => ejecutarAccionMenu(onAbrirEscaneoNn)}
                    className="w-full px-3 py-1.5 text-left flex items-center justify-between gap-2 hover:bg-amber-50 text-slate-800 font-semibold disabled:opacity-45"
                  >
                    <span className="flex items-center gap-2">
                      <ScanSearch className="w-3.5 h-3.5 text-amber-600" />
                      <span>Sanear Vacantes NN</span>
                    </span>
                    {previewNnPendientes > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 tabular-nums">
                        {previewNnPendientes}
                      </span>
                    )}
                  </button>
                )}
                {!pausaRevision?.activa && puedeConsolidar && (
                  <button
                    type="button"
                    disabled={Boolean(operacionEnCurso)}
                    onClick={() => ejecutarAccionMenu(onActivarPausaRevision)}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-800 font-semibold disabled:opacity-45"
                  >
                    <PauseCircle className="w-3.5 h-3.5 text-slate-700" />
                    <span>Activar Pausa UATP</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={escenariosCount < 2 || Boolean(operacionEnCurso)}
                  onClick={() => ejecutarAccionMenu(onAbrirCompararGemini)}
                  className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-indigo-50 text-slate-800 font-semibold disabled:opacity-40"
                >
                  <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Comparar Escenarios (IA)</span>
                </button>

                <div className="my-1 border-t border-slate-100" />
                <div className="px-3 py-1 text-[10px] font-black uppercase tracking-wider text-slate-400">
                  Documentos y Actas
                </div>
                {escenarioActivo && metricasEscenario.totalPropuestas > 0 && (
                  <button
                    type="button"
                    disabled={Boolean(operacionEnCurso)}
                    onClick={() => ejecutarAccionMenu(onExportarNominaActosGdp)}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-emerald-50 text-slate-800 font-semibold disabled:opacity-45"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-700" />
                    <span>Exportar Nómina Actos GDP (.xlsx)</span>
                  </button>
                )}
                {escenarioActivo && onImprimirActaMesa && (
                  <button
                    type="button"
                    disabled={Boolean(operacionEnCurso)}
                    onClick={() => ejecutarAccionMenu(onImprimirActaMesa)}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-800 font-semibold disabled:opacity-45"
                  >
                    <Printer className="w-3.5 h-3.5 text-indigo-700" />
                    <span>Imprimir Acta de Mesa</span>
                  </button>
                )}
                {escenarioActivo && onDescargarActaWord && (
                  <button
                    type="button"
                    disabled={Boolean(operacionEnCurso)}
                    onClick={() => ejecutarAccionMenu(onDescargarActaWord)}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-800 font-semibold disabled:opacity-45"
                  >
                    <FileText className="w-3.5 h-3.5 text-blue-700" />
                    <span>Descargar Acta Word (.doc)</span>
                  </button>
                )}
                {escenarioActivo && onExportarVacantesConcurso && (
                  <button
                    type="button"
                    disabled={Boolean(operacionEnCurso)}
                    onClick={() => ejecutarAccionMenu(onExportarVacantesConcurso)}
                    className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-slate-50 text-slate-800 font-semibold disabled:opacity-45"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-amber-700" />
                    <span>Vacantes Concurso (.xlsx)</span>
                  </button>
                )}

                {puedeConsolidar && esConsolidado && onAbrirRevertirConsolidacion && (
                  <>
                    <div className="my-1 border-t border-slate-100" />
                    <button
                      type="button"
                      disabled={Boolean(operacionEnCurso)}
                      onClick={() => ejecutarAccionMenu(onAbrirRevertirConsolidacion)}
                      className="w-full px-3 py-1.5 text-left flex items-center gap-2 hover:bg-rose-50 text-rose-800 font-bold disabled:opacity-45"
                    >
                      <RotateCcw className="w-3.5 h-3.5 text-rose-600" />
                      <span>Revertir Consolidación</span>
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ══ Fila 2: Stepper Horizontal Compacto de 5 Compuertas ══ */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-2 border-t border-slate-200/80">
        {pasos.map(p => {
          const dotClass =
            p.estado === 'ok'
              ? 'bg-emerald-500'
              : p.estado === 'alerta'
              ? 'bg-amber-500'
              : 'bg-slate-300';
          const activo = pasoDetalle === p.num;
          return (
            <button
              key={p.num}
              type="button"
              onClick={() => handleClickPaso(p.num)}
              className={`px-2.5 py-1.5 rounded-xl border text-left transition-all flex items-center gap-2 min-w-0 ${
                activo
                  ? 'bg-indigo-50 border-indigo-400 ring-1 ring-indigo-200'
                  : p.estado === 'ok'
                  ? 'bg-emerald-50/50 border-emerald-200 hover:border-emerald-300'
                  : p.estado === 'alerta'
                  ? 'bg-amber-50/50 border-amber-200 hover:border-amber-300'
                  : 'bg-slate-50 border-slate-200 hover:border-slate-300'
              }`}
            >
              <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${dotClass}`} />
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-black uppercase tracking-wide text-slate-800 truncate">
                  {p.num}. {p.titulo}
                </div>
                <div className="text-[10px] font-semibold text-slate-600 tabular-nums truncate">
                  {p.resumen}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* Micro-panel de detalle bajo demanda del paso seleccionado */}
      {pasoDetalle !== null && (
        <div className="px-3 py-2 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-700 tabular-nums">
            {pasoDetalle === 1 && (
              <>
                <span>
                  Pausa UATP: <strong>{pausaRevision?.activa ? 'Activa' : 'Inactiva'}</strong>
                </span>
                <span>
                  Vacantes NN pendientes de saneamiento: <strong>{previewNnPendientes}</strong>
                </span>
                <span>
                  Vacantes NN activas: <strong>{kpis.vacantesActivas}</strong> ({kpis.vacantesCondicionales} condicionales)
                </span>
              </>
            )}
            {pasoDetalle === 2 && (
              <>
                <span>
                  Egresos: <strong>{kpis.egresosConfirmados}</strong> confirmados ·{' '}
                  <strong>{kpis.egresosEnTramite}</strong> en trámite
                </span>
                {kpis.egresosArt19SinReposicionFirme > 0 && (
                  <span className="text-rose-800 font-bold">
                    {kpis.egresosArt19SinReposicionFirme} Art. 19 S sin CPEIP firme
                  </span>
                )}
                {proyeccionTechoPiso && (
                  <span>
                    Techo/Piso 1° mar: <strong>{proyeccionTechoPiso.horasTechoAntes1Marzo}h</strong> /{' '}
                    <strong>{proyeccionTechoPiso.horasPisoSiEgresanCondicionales}h</strong>
                  </span>
                )}
              </>
            )}
            {pasoDetalle === 3 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <button type="button" onClick={() => onSelectSubTabCola('no_continuidad')} className="px-2 py-0.5 rounded bg-white border border-rose-200 text-rose-800 font-bold hover:bg-rose-50">
                  Sin Continuidad: {kpis.ncTitularesColaCount} (+{kpis.ncTitularesPendientesCount} pend.)
                </button>
                <button type="button" onClick={() => onSelectSubTabCola('asistentes_indefinidos')} className="px-2 py-0.5 rounded bg-white border border-teal-200 text-teal-800 font-bold hover:bg-teal-50">
                  AA.EE.: {kpis.asistentesIndefinidosCount}
                </button>
                <button type="button" onClick={() => onSelectSubTabCola('traslados')} className="px-2 py-0.5 rounded bg-white border border-indigo-200 text-indigo-800 font-bold hover:bg-indigo-50">
                  Traslados: {kpis.trasladosCount}
                </button>
                <button type="button" onClick={() => onSelectSubTabCola('remanentes')} className="px-2 py-0.5 rounded bg-white border border-amber-200 text-amber-900 font-bold hover:bg-amber-50">
                  Remanentes: {kpis.remanentesCount}
                </button>
              </div>
            )}
            {pasoDetalle === 4 && (
              <>
                <span>
                  Propuestas válidas: <strong className="text-emerald-800">{metricasEscenario.propuestasValidas}</strong>
                </span>
                <span>
                  Bloqueadas: <strong className="text-rose-800">{metricasEscenario.propuestasBloqueadas}</strong>
                </span>
                <span>
                  Vacantes de salida pendientes: <strong className="text-amber-900">{metricasEscenario.rebotesPendientesCount}</strong>
                </span>
                <span>
                  Traslados sin firma: <strong className="text-amber-900">{metricasEscenario.trasladosSinFirmaCount}</strong>
                </span>
              </>
            )}
            {pasoDetalle === 5 && (
              <>
                <span>
                  Estado: <strong>{esResolucionEmitida ? 'Resolución Emitida' : esConsolidado ? 'Aplicado en nómina' : 'Aún en borrador'}</strong>
                </span>
                {escenarioActivo?.numeroResolucion && (
                  <span>N° Res. Ex.: <strong>{escenarioActivo.numeroResolucion}</strong></span>
                )}
              </>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {pasoDetalle === 1 && !pausaRevision?.activa && puedeConsolidar && (
              <button type="button" onClick={onActivarPausaRevision} disabled={Boolean(operacionEnCurso)} className="px-2 py-0.5 rounded-lg bg-slate-900 text-white font-bold text-[10px] disabled:opacity-50">
                Activar Pausa
              </button>
            )}
            {pasoDetalle === 1 && puedeEditarMovilidad && (
              <button type="button" onClick={onAbrirEscaneoNn} disabled={Boolean(operacionEnCurso)} className="px-2 py-0.5 rounded-lg bg-amber-600 text-white font-bold text-[10px] disabled:opacity-50">
                Sanear NN
              </button>
            )}
            <button type="button" onClick={() => setPasoDetalle(null)} className="p-0.5 text-slate-400 hover:text-slate-700" aria-label="Cerrar detalle">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Franja Andon de Calendario (compacta, 1 línea) */}
      {hitoUrgente && (
        <div
          className={`px-2.5 py-1.5 rounded-lg border text-[11px] flex flex-wrap items-center justify-between gap-2 tabular-nums ${
            hitosAtrasados.length > 0
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-amber-50 border-amber-200 text-amber-900'
          }`}
        >
          <span className="inline-flex items-center gap-1.5 font-bold">
            <AlertTriangle className={`w-3.5 h-3.5 shrink-0 ${hitosAtrasados.length > 0 ? 'text-rose-600' : 'text-amber-600'}`} />
            <span>
              Calendario: {hitosAtrasados.length} atrasado(s) · {hitosProximos.length} próximo(s)
            </span>
          </span>
          <span className="font-medium">
            Más urgente: <strong>{hitoUrgente.titulo}</strong> (límite{' '}
            <span className="font-mono font-bold">{hitoUrgente.fechaLimiteIso}</span>)
          </span>
        </div>
      )}

      {/* ══ Fila 3: Navegación Principal (3 pasos claros) + Herramientas Secundarias ══ */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/80">
        <div className="flex flex-wrap items-center gap-1.5">
          {/* 3 vistas principales */}
          <button
            type="button"
            onClick={() => onCambiarVistaInterna('cola_personas')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
              vistaInternaMesa === 'cola_personas'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'bg-indigo-50 text-indigo-900 border border-indigo-200 hover:bg-indigo-100'
            }`}
          >
            <span>1. Cola de Personas</span>
            {colaEsperandoCount !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-black tabular-nums ${
                  vistaInternaMesa === 'cola_personas'
                    ? 'bg-white/25 text-white'
                    : 'bg-indigo-200 text-indigo-950'
                }`}
              >
                {colaEsperandoCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onCambiarVistaInterna('cupos_vacantes')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
              vistaInternaMesa === 'cupos_vacantes'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'bg-amber-50 text-amber-950 border border-amber-200 hover:bg-amber-100'
            }`}
          >
            <span>2. Cupos / Vacantes</span>
            {cuposLibresCount !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-black tabular-nums ${
                  vistaInternaMesa === 'cupos_vacantes'
                    ? 'bg-white/25 text-white'
                    : 'bg-amber-200 text-amber-950'
                }`}
              >
                {cuposLibresCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onCambiarVistaInterna('movimientos_escenario')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-black transition-all ${
              vistaInternaMesa === 'movimientos_escenario'
                ? 'bg-emerald-600 text-white shadow-xs'
                : 'bg-emerald-50 text-emerald-950 border border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <span>3. Movimientos</span>
            {movimientosEscenarioCount !== undefined && (
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-black tabular-nums ${
                  vistaInternaMesa === 'movimientos_escenario'
                    ? 'bg-white/25 text-white'
                    : 'bg-emerald-200 text-emerald-950'
                }`}
              >
                {movimientosEscenarioCount}
              </span>
            )}
          </button>

          <span className="h-5 w-px bg-slate-300 mx-0.5 hidden sm:inline-block" />

          {/* Vistas secundarias */}
          <button
            type="button"
            onClick={() => onCambiarVistaInterna('tablero')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${
              vistaInternaMesa === 'tablero'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
            title="Vista clásica de 3 columnas (permite armar paquetes multi-escuela)"
          >
            <Layers className="w-3 h-3" />
            <span>3 Columnas</span>
          </button>
          <button
            type="button"
            onClick={() => onCambiarVistaInterna('analisis_no_continuidad')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${
              vistaInternaMesa === 'analisis_no_continuidad'
                ? 'bg-rose-700 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-rose-50 hover:text-rose-800'
            }`}
          >
            <FileSpreadsheet className="w-3 h-3" />
            <span>No Continuidad ({casosNoContinuidadCount})</span>
          </button>
          <button
            type="button"
            onClick={() => onCambiarVistaInterna('registro_movimientos')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${
              vistaInternaMesa === 'registro_movimientos'
                ? 'bg-teal-700 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-teal-50 hover:text-teal-900'
            }`}
          >
            <History className="w-3 h-3" />
            <span>Auditoría</span>
          </button>
          <button
            type="button"
            onClick={() => onCambiarVistaInterna('solicitudes_nomina')}
            className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold transition-all ${
              vistaInternaMesa === 'solicitudes_nomina'
                ? 'bg-purple-800 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-purple-50 hover:text-purple-900'
            }`}
          >
            <Scale className="w-3 h-3" />
            <span>Solicitudes</span>
          </button>
        </div>

        {contradiccionesIntraEscuelaCount > 0 && onAbrirContradicciones && (
          <button
            type="button"
            onClick={onAbrirContradicciones}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl text-[11px] font-black bg-amber-100 hover:bg-amber-200 text-amber-950 border border-amber-400 shadow-xs transition-colors tabular-nums"
            title="Escuelas que declararon una vacante/necesidad y al mismo tiempo dejaron sin continuidad a un funcionario del mismo perfil exacto"
          >
            <AlertTriangle className="w-3.5 h-3.5 text-amber-700 shrink-0" />
            <span>{contradiccionesIntraEscuelaCount} alertas intra-escuela</span>
          </button>
        )}
      </div>
    </div>
  );
};
