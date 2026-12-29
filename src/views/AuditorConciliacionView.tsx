import React, { useMemo, useRef, useState } from 'react';
import {
  ShieldCheck,
  UploadCloud,
  FileSpreadsheet,
  Download,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  Search,
  Building2,
  Users,
  AlertOctagon,
  Save,
  FolderOpen,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import type { AsistenteEducacion, Docente, Establecimiento } from '../types';
import {
  ETIQUETAS_CAUSA_RAIZ,
  ETIQUETAS_ESTADO_REVISION,
  ETIQUETAS_FINANCIAMIENTO,
  type CausaRaizBrecha,
  type DependenciaExcel,
  type EstadoRevisionBrecha,
  type EstadoSemaforoColegio,
  type ExcelContratosParseResult,
  type FinanciamientoCanonico,
  type NotaRevisionBrecha,
  type ResultadoConciliacionCompleto
} from '../types/auditorConciliacionTypes';
import { parseExcelContratosBuffer } from '../services/auditorConciliacion/excelContratosParser';
import { ejecutarConciliacionDotacion } from '../services/auditorConciliacion/conciliacionEngine';
import {
  exportarAuditoriaXlsx,
  exportarNominaCsvLatam,
  exportarRevisionesJson,
  parsearRevisionesJson
} from '../services/auditorConciliacion/auditorExcelExporter';
import { cargarDatosAuditoriaDesdeSupabaseSoloLectura } from '../services/auditorConciliacion/supabaseReadOnlyLoader';
import { RunDetalleConciliacionModal } from '../components/auditor/RunDetalleConciliacionModal';

interface AuditorConciliacionViewProps {
  colegios: Establecimiento[];
  docentes: Docente[];
  asistentes: AsistenteEducacion[];
  periodoActivo: number;
  usuarioNombre?: string;
}

type PestanaActiva = 'colegios' | 'nomina' | 'anomalias';
const PAGE_SIZE = 50;

export const AuditorConciliacionView: React.FC<AuditorConciliacionViewProps> = ({
  colegios,
  docentes,
  asistentes,
  periodoActivo,
  usuarioNombre
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);

  const [archivoNombre, setArchivoNombre] = useState<string>('');
  const [excelBuffer, setExcelBuffer] = useState<ArrayBuffer | null>(null);
  const [manualOverrides, setManualOverrides] = useState<Record<string, string>>({});
  const [dependenciasIncluidas, setDependenciasIncluidas] = useState<DependenciaExcel[]>(['EDUCACION']);
  const [solo89Colegios, setSolo89Colegios] = useState<boolean>(true);
  const [errorCarga, setErrorCarga] = useState<string | null>(null);
  const [cargando, setCargando] = useState<boolean>(false);
  const [exportando, setExportando] = useState<boolean>(false);

  // Fuente SaaS (por defecto props en memoria; opcional refresco solo lectura desde Supabase)
  const [overrideSaasData, setOverrideSaasData] = useState<{
    establecimientos: Establecimiento[];
    docentes: Docente[];
    asistentes: AsistenteEducacion[];
    refrescadoEn: string;
  } | null>(null);

  const [pestana, setPestana] = useState<PestanaActiva>('colegios');
  const [revisiones, setRevisiones] = useState<Record<string, NotaRevisionBrecha>>({});

  // Filtros Pestaña 1 (Colegios)
  const [filtroComunaCol, setFiltroComunaCol] = useState<string>('TODAS');
  const [filtroTipoCol, setFiltroTipoCol] = useState<string>('TODOS');
  const [filtroEstadoCol, setFiltroEstadoCol] = useState<EstadoSemaforoColegio | 'TODOS'>('TODOS');
  const [ordenAscCol, setOrdenAscCol] = useState<boolean>(false);

  // Filtros Pestaña 2 (Nómina)
  const [filtroTexto, setFiltroTexto] = useState<string>('');
  const [filtroCausa, setFiltroCausa] = useState<CausaRaizBrecha | 'TODAS_BRECHAS' | 'TODAS'>('TODAS_BRECHAS');
  const [filtroComunaNom, setFiltroComunaNom] = useState<string>('TODAS');
  const [filtroRbdNom, setFiltroRbdNom] = useState<string>('TODOS');
  const [filtroFinNom, setFiltroFinNom] = useState<FinanciamientoCanonico | 'TODOS'>('TODOS');
  const [soloVence2026, setSoloVence2026] = useState<boolean>(false);
  const [soloMayor44h, setSoloMayor44h] = useState<boolean>(false);
  const [paginaNomina, setPaginaNomina] = useState<number>(1);

  // Modal de detalle por RUN
  const [runModalActivo, setRunModalActivo] = useState<string | null>(null);

  const datosEstablecimientos = overrideSaasData?.establecimientos || colegios;
  const datosDocentes = overrideSaasData?.docentes || docentes;
  const datosAsistentes = overrideSaasData?.asistentes || asistentes;

  const excelParsed: ExcelContratosParseResult | null = useMemo(() => {
    if (!excelBuffer) return null;
    try {
      return parseExcelContratosBuffer(excelBuffer, datosEstablecimientos, manualOverrides);
    } catch (err: any) {
      console.error('Error parseando Excel contratos:', err);
      return null;
    }
  }, [excelBuffer, datosEstablecimientos, manualOverrides]);

  const incluirSlepAdminCentral = dependenciasIncluidas.includes('SLEP_ADMIN_CENTRAL');

  const resultado: ResultadoConciliacionCompleto | null = useMemo(() => {
    if (!excelParsed) return null;
    return ejecutarConciliacionDotacion({
      excelParsed,
      establecimientos: datosEstablecimientos,
      docentes: datosDocentes,
      asistentes: datosAsistentes,
      opciones: {
        dependenciasIncluidas,
        soloColegiosEscolares89: solo89Colegios,
        incluirSlepAdminCentral,
        fechaCorteVencimiento: '2026-12-31'
      }
    });
  }, [excelParsed, datosEstablecimientos, datosDocentes, datosAsistentes, dependenciasIncluidas, solo89Colegios, incluirSlepAdminCentral]);

  const handleArchivoSeleccionado = async (file: File | undefined) => {
    if (!file) return;
    setErrorCarga(null);
    setCargando(true);
    try {
      const buf = await file.arrayBuffer();
      // Validar que parsea antes de confirmar estado
      parseExcelContratosBuffer(buf, datosEstablecimientos, manualOverrides);
      setExcelBuffer(buf);
      setArchivoNombre(file.name);
      setPaginaNomina(1);
    } catch (err: any) {
      setErrorCarga(err?.message || 'No se pudo leer el archivo Excel.');
      setExcelBuffer(null);
      setArchivoNombre('');
    } finally {
      setCargando(false);
    }
  };

  const handleRefrescarSupabaseSoloLectura = async () => {
    setErrorCarga(null);
    setCargando(true);
    try {
      const fresh = await cargarDatosAuditoriaDesdeSupabaseSoloLectura(periodoActivo);
      setOverrideSaasData({
        ...fresh,
        refrescadoEn: new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })
      });
    } catch (err: any) {
      setErrorCarga(err?.message || 'Error consultando Supabase en modo solo lectura.');
    } finally {
      setCargando(false);
    }
  };

  const toggleDependencia = (dep: DependenciaExcel) => {
    setDependenciasIncluidas(prev => {
      if (prev.includes(dep)) {
        return prev.length === 1 ? prev : prev.filter(d => d !== dep);
      }
      return [...prev, dep];
    });
  };

  const actualizarRevision = (clave: string, partial: Partial<Pick<NotaRevisionBrecha, 'estado' | 'nota'>>) => {
    setRevisiones(prev => {
      const actual = prev[clave] || {
        clave,
        estado: 'PENDIENTE' as EstadoRevisionBrecha,
        nota: '',
        actualizadoEn: new Date().toISOString()
      };
      return {
        ...prev,
        [clave]: {
          ...actual,
          ...partial,
          actualizadoEn: new Date().toISOString(),
          actualizadoPor: usuarioNombre
        }
      };
    });
  };

  const comunasDisponibles = useMemo(() => {
    if (!resultado) return [];
    return [...new Set(resultado.porColegio.map(c => c.comuna).filter(Boolean))].sort();
  }, [resultado]);

  const colegiosFiltrados = useMemo(() => {
    if (!resultado) return [];
    return resultado.porColegio
      .filter(c => {
        if (filtroComunaCol !== 'TODAS' && c.comuna !== filtroComunaCol) return false;
        if (filtroTipoCol !== 'TODOS' && c.tipo !== filtroTipoCol) return false;
        if (filtroEstadoCol !== 'TODOS' && c.estadoSemaforo !== filtroEstadoCol) return false;
        return true;
      })
      .sort((a, b) =>
        ordenAscCol
          ? a.variacionBrutaDocentes - b.variacionBrutaDocentes
          : b.variacionBrutaDocentes - a.variacionBrutaDocentes
      );
  }, [resultado, filtroComunaCol, filtroTipoCol, filtroEstadoCol, ordenAscCol]);

  const nominaFiltrada = useMemo(() => {
    if (!resultado) return [];
    const q = filtroTexto.trim().toLowerCase();
    return resultado.nominaBrechasDocentes.filter(it => {
      if (filtroCausa === 'TODAS_BRECHAS' && it.causaRaiz === 'CUADRADO') return false;
      if (filtroCausa !== 'TODAS_BRECHAS' && filtroCausa !== 'TODAS' && it.causaRaiz !== filtroCausa) {
        return false;
      }
      if (filtroComunaNom !== 'TODAS' && it.comuna !== filtroComunaNom) return false;
      if (filtroRbdNom !== 'TODOS' && it.rbd !== filtroRbdNom) return false;
      if (filtroFinNom !== 'TODOS' && it.financiamiento !== filtroFinNom) return false;
      if (soloVence2026 && !it.venceEn2026) return false;
      if (soloMayor44h && !(it.supera44hExcel || it.supera44hSaas)) return false;
      if (q) {
        const hay = `${it.runNormalizado} ${it.nombre} ${it.colegioNombre} ${it.rbd}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    resultado,
    filtroTexto,
    filtroCausa,
    filtroComunaNom,
    filtroRbdNom,
    filtroFinNom,
    soloVence2026,
    soloMayor44h
  ]);

  const totalPaginas = Math.max(1, Math.ceil(nominaFiltrada.length / PAGE_SIZE));
  const paginaSegura = Math.min(paginaNomina, totalPaginas);
  const nominaPagina = nominaFiltrada.slice((paginaSegura - 1) * PAGE_SIZE, paginaSegura * PAGE_SIZE);

  const abrirColegioEnNomina = (rbd: string) => {
    setFiltroRbdNom(rbd);
    setFiltroCausa('TODAS_BRECHAS');
    setPaginaNomina(1);
    setPestana('nomina');
  };

  const handleExportXlsx = async () => {
    if (!resultado) return;
    setExportando(true);
    try {
      await exportarAuditoriaXlsx(resultado, revisiones);
    } finally {
      setExportando(false);
    }
  };

  const handleImportJson = async (file: File | undefined) => {
    if (!file) return;
    try {
      const txt = await file.text();
      const loaded = parsearRevisionesJson(txt);
      setRevisiones(prev => ({ ...prev, ...loaded }));
    } catch (err: any) {
      setErrorCarga(err?.message || 'Error importando archivo JSON de notas.');
    }
  };

  const detalleRunActivo =
    runModalActivo && resultado ? resultado.detallePorRun[runModalActivo] || null : null;

  return (
    <div className="space-y-5 pb-10">
      {/* Banner Solo Lectura */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 border border-slate-700 shadow-lg flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
              <ShieldCheck className="w-3.5 h-3.5" />
              Estrictamente Solo Lectura
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              Cero escrituras sobre tablas productivas · Notas en memoria
            </span>
          </div>
          <h1 className="text-xl font-black tracking-tight">
            Auditor y Conciliador de Dotación (Excel RR. HH. vs. SaaS {periodoActivo})
          </h1>
          <p className="text-xs text-slate-300 max-w-3xl">
            Identifica, clasifica, explica y prioriza cada funcionario, RBD, línea de financiamiento y anomalía de
            origen entre el corte mensual de contratos y la proyección {periodoActivo}, sin alterar ni forzar datos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls"
            className="hidden"
            onChange={e => {
              handleArchivoSeleccionado(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={cargando}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs shadow-sm transition-colors disabled:opacity-60"
          >
            <UploadCloud className="w-4 h-4" />
            <span>{archivoNombre ? 'Cambiar Excel RR. HH.' : 'Subir Excel Contratos'}</span>
          </button>

          <button
            type="button"
            onClick={handleRefrescarSupabaseSoloLectura}
            disabled={cargando}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs border border-white/15 transition-colors disabled:opacity-60"
            title="Re-leer establecimientos, docentes y asistentes desde Supabase (solo .select)"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${cargando ? 'animate-spin' : ''}`} />
            <span>
              {overrideSaasData
                ? `Supabase (${overrideSaasData.refrescadoEn})`
                : 'Leer Supabase vivo'}
            </span>
          </button>
        </div>
      </div>

      {errorCarga && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2">
          <AlertOctagon className="w-4 h-4 shrink-0" />
          <span>{errorCarga}</span>
        </div>
      )}

      {/* Estado vacío antes de subir Excel */}
      {!resultado && (
        <div
          onDragOver={e => e.preventDefault()}
          onDrop={e => {
            e.preventDefault();
            handleArchivoSeleccionado(e.dataTransfer.files?.[0]);
          }}
          className="border-2 border-dashed border-slate-300 bg-white rounded-2xl p-12 text-center hover:border-amber-400 transition-colors cursor-pointer"
          onClick={() => fileInputRef.current?.click()}
        >
          <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center mx-auto mb-4">
            <FileSpreadsheet className="w-7 h-7 text-amber-600" />
          </div>
          <h2 className="text-base font-black text-slate-900">
            Sube un corte mensual de <code className="text-amber-700">DetalleGeneralContratosFuncionario.xlsx</code>
          </h2>
          <p className="text-xs text-slate-500 mt-1.5 max-w-lg mx-auto">
            El análisis corre 100% en tu navegador y contrasta contra {datosEstablecimientos.length} establecimientos,{' '}
            {datosDocentes.length} registros docentes y {datosAsistentes.length} asistentes actualmente en memoria.
          </p>
        </div>
      )}

      {resultado && (
        <>
          {/* Barra de control de dependencias y exportaciones */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-bold text-slate-700 mr-1">Archivo:</span>
              <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-mono text-[11px] text-slate-800">
                {archivoNombre} ({resultado.cabeceraExcel.periodoDeclarado || 'Sin período'})
              </span>
              <span className="text-slate-300">|</span>
              <span className="font-bold text-slate-600">Dependencias:</span>
              {(['EDUCACION', 'JUNJI', 'SLEP_ADMIN_CENTRAL', 'SIN_ASIGNAR'] as DependenciaExcel[]).map(dep => (
                <button
                  key={dep}
                  type="button"
                  onClick={() => toggleDependencia(dep)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                    dependenciasIncluidas.includes(dep)
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {dep === 'EDUCACION'
                    ? 'Educación'
                    : dep === 'JUNJI'
                    ? 'Junji/VTF'
                    : dep === 'SLEP_ADMIN_CENTRAL'
                    ? 'SLEP Admin'
                    : 'Sin Asignar'}{' '}
                  ({resultado.cabeceraExcel.conteoPorDependencia[dep].filas})
                </button>
              ))}
              <label className="inline-flex items-center gap-1.5 ml-2 text-[11px] font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={solo89Colegios}
                  onChange={e => setSolo89Colegios(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Solo colegios escolares (sin VTF)
              </label>
              <label
                className={`inline-flex items-center gap-1.5 ml-2 px-2 py-0.5 rounded-lg border text-[11px] font-bold cursor-pointer transition-colors ${
                  incluirSlepAdminCentral
                    ? 'bg-indigo-50 text-indigo-800 border-indigo-300'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
                title="Incluir o excluir a los docentes de Administración Central SLEP (centro de costo SLEP 39T) en todas las sumas y totales"
              >
                <input
                  type="checkbox"
                  checked={incluirSlepAdminCentral}
                  onChange={() => toggleDependencia('SLEP_ADMIN_CENTRAL')}
                  className="rounded border-slate-300"
                />
                Incluir Admin. Central SLEP (T39)
                <span className="font-mono text-[10px] opacity-80">
                  ({resultado.cabeceraExcel.conteoPorDependencia.SLEP_ADMIN_CENTRAL.filas} ·{' '}
                  {resultado.cabeceraExcel.conteoPorDependencia.SLEP_ADMIN_CENTRAL.horas} h)
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportXlsx}
                disabled={exportando}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-sm disabled:opacity-60"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Exportar .xlsx (8 hojas)</span>
              </button>
              <button
                type="button"
                onClick={() => exportarNominaCsvLatam(resultado, revisiones)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-300"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>CSV Latam (;)</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportarRevisionesJson(revisiones, resultado.cabeceraExcel.periodoDeclarado)
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs border border-slate-200"
                title="Guardar notas de revisión actuales en JSON"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Notas JSON ({Object.keys(revisiones).length})</span>
              </button>
              <input
                ref={jsonInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={e => {
                  handleImportJson(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => jsonInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs border border-slate-200"
                title="Cargar notas de revisión desde JSON"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Cargar Notas</span>
              </button>
            </div>
          </div>

          {/* Alerta cabecera Excel */}
          {resultado.cabeceraExcel.alertaDiferenciaCabecera && (
            <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex flex-wrap items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                <strong>Discrepancia en cabecera del Excel:</strong> declara{' '}
                <strong className="tabular-nums">
                  {resultado.cabeceraExcel.registrosDeclarados?.toLocaleString('es-CL')}
                </strong>{' '}
                registros vs.{' '}
                <strong className="tabular-nums">
                  {resultado.cabeceraExcel.filasReales.toLocaleString('es-CL')}
                </strong>{' '}
                filas reales ({resultado.cabeceraExcel.funcionariosDeclarados?.toLocaleString('es-CL')} funcionarios
                declarados vs. {resultado.cabeceraExcel.runsUnicosReales.toLocaleString('es-CL')} RUN únicos).
              </span>
            </div>
          )}

          {/* Cabecera Puente / Waterfall de Conciliación */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-black uppercase tracking-wider text-slate-800">
                  Puente de Conciliación Docente ({resultado.totalColegiosEvaluados} establecimientos)
                  {incluirSlepAdminCentral && (
                    <span className="ml-2 px-2 py-0.5 rounded-full text-[10px] font-black bg-indigo-100 text-indigo-800 border border-indigo-300 normal-case tracking-normal">
                      Incluye SLEP Admin. Central T39 (+
                      {resultado.cabeceraExcel.conteoPorDependencia.SLEP_ADMIN_CENTRAL.horas} h)
                    </span>
                  )}
                </h2>
                <p className="text-xs text-slate-500">
                  Excel Real → Taxonomía mutuamente excluyente → SaaS Real · Separado del bloque de Vacantes NN / Por
                  Proveer.
                </p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black tabular-nums border ${
                  Math.abs(resultado.residuoNoExplicadoGlobal) < 0.01
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-300'
                    : 'bg-rose-50 text-rose-700 border-rose-300'
                }`}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Residuo no explicado: {resultado.residuoNoExplicadoGlobal} h
              </span>
            </div>

            {/* KPIs principales + Bloque separado Estadísticas */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl p-3.5 border border-slate-200 bg-slate-50">
                  <div className="text-[10px] font-bold uppercase text-slate-500">Excel Real Docentes</div>
                  <div className="text-2xl font-black tabular-nums text-slate-900 mt-0.5">
                    {resultado.docentesExcelHoras.toLocaleString('es-CL')} h
                  </div>
                  <div className="text-[11px] text-slate-500 tabular-nums">
                    {resultado.docentesExcelRuns.toLocaleString('es-CL')} RUN ·{' '}
                    {resultado.docentesExcelFilas.toLocaleString('es-CL')} filas
                  </div>
                </div>
                <div className="rounded-xl p-3.5 border border-blue-200 bg-blue-50/60">
                  <div className="text-[10px] font-bold uppercase text-blue-700">SaaS Real Docentes</div>
                  <div className="text-2xl font-black tabular-nums text-blue-900 mt-0.5">
                    {resultado.docentesSaasRealHoras.toLocaleString('es-CL')} h
                  </div>
                  <div className="text-[11px] text-blue-700 tabular-nums">
                    {resultado.docentesSaasRealRuns.toLocaleString('es-CL')} RUN ·{' '}
                    {resultado.docentesSaasRealFilas.toLocaleString('es-CL')} reg.
                  </div>
                </div>
                <div className="rounded-xl p-3.5 border border-rose-200 bg-rose-50/60">
                  <div className="text-[10px] font-bold uppercase text-rose-700">Dif. Neta / Bruta Σ|dif|</div>
                  <div className="text-2xl font-black tabular-nums text-rose-800 mt-0.5">
                    {resultado.difNetaDocentes > 0 ? '+' : ''}
                    {resultado.difNetaDocentes.toLocaleString('es-CL')} h
                  </div>
                  <div className="text-[11px] text-rose-700 tabular-nums">
                    Bruta: <strong>{resultado.variacionBrutaDocentes.toLocaleString('es-CL')} h</strong> ({resultado.difPorcentajeDocentes}%)
                  </div>
                </div>
                <div className="rounded-xl p-3.5 border border-emerald-200 bg-emerald-50/60">
                  <div className="text-[10px] font-bold uppercase text-emerald-700">Colegios a 0 h</div>
                  <div className="text-2xl font-black tabular-nums text-emerald-800 mt-0.5">
                    {resultado.colegiosCuadradosExactos} / {resultado.totalColegiosEvaluados}
                  </div>
                  <div className="text-[11px] text-emerald-700 tabular-nums">
                    Gen {resultado.financiamientoDocentes.SUBVENCION_GENERAL.delta >= 0 ? '+' : ''}
                    {resultado.financiamientoDocentes.SUBVENCION_GENERAL.delta} · PIE{' '}
                    {resultado.financiamientoDocentes.PIE.delta >= 0 ? '+' : ''}
                    {resultado.financiamientoDocentes.PIE.delta} · SEP{' '}
                    {resultado.financiamientoDocentes.SEP.delta >= 0 ? '+' : ''}
                    {resultado.financiamientoDocentes.SEP.delta}
                  </div>
                </div>
              </div>

              {/* Bloque separado: Puente hacia Tablero Estadísticas */}
              <div className="lg:col-span-4 rounded-xl p-3.5 border-2 border-dashed border-amber-400 bg-amber-50/60 space-y-1.5">
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-800">
                  Bloque separado → Tablero Estadísticas actual
                </div>
                <div className="text-xs text-slate-700 space-y-0.5 tabular-nums">
                  <div className="flex justify-between">
                    <span>SaaS Reales (activos):</span>
                    <span className="font-bold">
                      {resultado.puenteEstadisticas.saasRealesActivosHoras.toLocaleString('es-CL')} h
                    </span>
                  </div>
                  <div className="flex justify-between text-amber-900">
                    <span>+ Vacantes NN (`es_vacante_nn`):</span>
                    <span className="font-bold">
                      +{resultado.puenteEstadisticas.vacantesConFlagHoras.toLocaleString('es-CL')} h (
                      {resultado.puenteEstadisticas.vacantesConFlagRegistros})
                    </span>
                  </div>
                  <div className="flex justify-between text-rose-800">
                    <span>+ Glosas Por Proveer sin flag:</span>
                    <span className="font-bold">
                      +{resultado.puenteEstadisticas.glosasPorProveerSinFlagHoras.toLocaleString('es-CL')} h (
                      {resultado.puenteEstadisticas.glosasPorProveerSinFlagRegistros})
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-amber-300 pt-1 text-slate-900 font-black">
                    <span>= Total Tablero Actual:</span>
                    <span>
                      {resultado.puenteEstadisticas.totalEstadisticasActualHoras.toLocaleString('es-CL')} h
                    </span>
                  </div>
                  <div className="text-[10px] text-amber-800 pt-0.5">
                    Incluye {resultado.puenteEstadisticas.hibridosRunValidoRegistros} híbridos con RUN válido (
                    {resultado.puenteEstadisticas.hibridosRunValidoHoras} h).
                  </div>
                </div>
              </div>
            </div>

            {/* Waterfall por causa raíz */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 pt-1">
              {resultado.resumenCausas
                .filter(c => c.causa !== 'CUADRADO' && (c.items > 0 || c.horasNetas !== 0))
                .map(c => (
                  <button
                    key={c.causa}
                    type="button"
                    onClick={() => {
                      setFiltroCausa(c.causa);
                      setPaginaNomina(1);
                      setPestana('nomina');
                    }}
                    className="text-left p-2.5 rounded-xl border border-slate-200 hover:border-slate-400 hover:bg-slate-50 transition-all"
                  >
                    <div className="text-[10px] font-bold text-slate-500 truncate">{c.etiqueta}</div>
                    <div
                      className={`text-sm font-black tabular-nums mt-0.5 ${
                        c.horasNetas < 0 ? 'text-rose-600' : c.horasNetas > 0 ? 'text-amber-600' : 'text-slate-700'
                      }`}
                    >
                      {c.horasNetas > 0 ? '+' : ''}
                      {c.horasNetas.toLocaleString('es-CL')} h
                    </div>
                    <div className="text-[10px] text-slate-400 tabular-nums">
                      {c.items} ítems · Σ|dif| {c.horasBrutas} h
                    </div>
                  </button>
                ))}
            </div>
          </div>

          {/* Pestañas */}
          <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-2">
            <button
              type="button"
              onClick={() => setPestana('colegios')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${
                pestana === 'colegios'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Building2 className="w-4 h-4" />
              <span>Semáforo Colegios ({resultado.porColegio.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setPestana('nomina')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${
                pestana === 'nomina'
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>
                Bandeja Nominal Docentes (
                {resultado.nominaBrechasDocentes.filter(i => i.causaRaiz !== 'CUADRADO').length} brechas)
              </span>
            </button>
            <button
              type="button"
              onClick={() => setPestana('anomalias')}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-black transition-all ${
                pestana === 'anomalias'
                  ? 'bg-rose-700 text-white shadow-sm'
                  : 'bg-white text-rose-700 border border-rose-200 hover:bg-rose-50'
              }`}
            >
              <AlertTriangle className="w-4 h-4" />
              <span>
                Anomalías y Calidad (
                {resultado.autoAuditoriaExcel.duplicadosExactos.length +
                  resultado.autoAuditoriaExcel.inconsistenciasTotalHoras.length +
                  resultado.crucesEntreTablas.length +
                  resultado.puenteEstadisticas.hibridosRunValidoRegistros +
                  resultado.runsSinDvODvInvalido.length}
                )
              </span>
            </button>
          </div>

          {/* PESTAÑA 1: SEMÁFORO DE COLEGIOS */}
          {pestana === 'colegios' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={filtroComunaCol}
                  onChange={e => setFiltroComunaCol(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="TODAS">Todas las comunas</option>
                  {comunasDisponibles.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={filtroTipoCol}
                  onChange={e => setFiltroTipoCol(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="TODOS">Todos los tipos</option>
                  <option value="ESCUELA">Escuela</option>
                  <option value="LICEO">Liceo</option>
                  <option value="COLEGIO">Colegio</option>
                </select>
                <select
                  value={filtroEstadoCol}
                  onChange={e => setFiltroEstadoCol(e.target.value as any)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="TODOS">Todos los estados</option>
                  <option value="CUADRADO">Cuadrado (0 h)</option>
                  <option value="DIFERENCIA_MENOR">Diferencia menor</option>
                  <option value="BRECHA_CRITICA">Brecha crítica</option>
                </select>
                <button
                  type="button"
                  onClick={() => setOrdenAscCol(prev => !prev)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 font-semibold"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>Orden |Variación Bruta| ({ordenAscCol ? 'Asc' : 'Desc'})</span>
                </button>
                <span className="ml-auto text-slate-500 font-semibold">
                  Mostrando {colegiosFiltrados.length} colegios
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-900 text-white uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-3 py-2.5">RBD</th>
                      <th className="px-3 py-2.5">Colegio</th>
                      <th className="px-3 py-2.5">Comuna</th>
                      <th className="px-3 py-2.5 text-center">Estado</th>
                      <th className="px-3 py-2.5 text-right">Excel Doc.</th>
                      <th className="px-3 py-2.5 text-right">SaaS Real</th>
                      <th className="px-3 py-2.5 text-right">Dif. Neta</th>
                      <th className="px-3 py-2.5 text-right">Var. Bruta</th>
                      <th className="px-3 py-2.5 text-right">Δ Gen</th>
                      <th className="px-3 py-2.5 text-right">Δ PIE</th>
                      <th className="px-3 py-2.5 text-right">Δ SEP</th>
                      <th className="px-3 py-2.5 text-center">Cruces</th>
                      <th className="px-3 py-2.5 text-center">Alertas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {colegiosFiltrados.map(c => (
                      <tr
                        key={c.rbd}
                        onClick={() => abrirColegioEnNomina(c.rbd)}
                        className="hover:bg-blue-50/60 cursor-pointer transition-colors"
                      >
                        <td className="px-3 py-2 font-mono font-bold text-slate-700">{c.rbd}</td>
                        <td className="px-3 py-2 font-semibold text-slate-900">{c.nombre}</td>
                        <td className="px-3 py-2 text-slate-600">{c.comuna}</td>
                        <td className="px-3 py-2 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              c.estadoSemaforo === 'CUADRADO'
                                ? 'bg-emerald-100 text-emerald-800'
                                : c.estadoSemaforo === 'DIFERENCIA_MENOR'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-rose-100 text-rose-800'
                            }`}
                          >
                            {c.estadoSemaforo === 'CUADRADO'
                              ? 'Cuadrado'
                              : c.estadoSemaforo === 'DIFERENCIA_MENOR'
                              ? 'Menor'
                              : 'Crítica'}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold">
                          {c.horasExcelDocentes}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-semibold text-blue-700">
                          {c.horasSaasRealDocentes}
                        </td>
                        <td
                          className={`px-3 py-2 text-right tabular-nums font-black ${
                            c.difNetaDocentes === 0
                              ? 'text-emerald-600'
                              : c.difNetaDocentes < 0
                              ? 'text-rose-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {c.difNetaDocentes > 0 ? '+' : ''}
                          {c.difNetaDocentes}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums font-bold text-slate-800">
                          {c.variacionBrutaDocentes}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                          {c.deltaGeneral > 0 ? '+' : ''}
                          {c.deltaGeneral}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                          {c.deltaPie > 0 ? '+' : ''}
                          {c.deltaPie}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                          {c.deltaSep > 0 ? '+' : ''}
                          {c.deltaSep}
                        </td>
                        <td className="px-3 py-2 text-center tabular-nums">
                          {c.crucesTablaCount > 0 ? (
                            <span className="px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 font-bold text-[10px]">
                              {c.crucesTablaCount}
                            </span>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td className="px-3 py-2 text-center space-x-1 whitespace-nowrap">
                          {(c.alertas44hExcel > 0 || c.alertas44hSaas > 0) && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                              &gt;44h:{c.alertas44hExcel + c.alertas44hSaas}
                            </span>
                          )}
                          {c.alertasSinDv > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-orange-100 text-orange-800 text-[10px] font-bold">
                              SinDV:{c.alertasSinDv}
                            </span>
                          )}
                          {c.alertasHibridos > 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                              Híb:{c.alertasHibridos}
                            </span>
                          )}
                          {c.residuoNoExplicado !== 0 && (
                            <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold">
                              Res:{c.residuoNoExplicado}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* PESTAÑA 2: BANDEJA NOMINAL DOCENTES */}
          {pestana === 'nomina' && (
            <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="p-4 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  <input
                    type="text"
                    placeholder="Buscar RUN, nombre o colegio..."
                    value={filtroTexto}
                    onChange={e => {
                      setFiltroTexto(e.target.value);
                      setPaginaNomina(1);
                    }}
                    className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-300 w-56"
                  />
                </div>
                <select
                  value={filtroCausa}
                  onChange={e => {
                    setFiltroCausa(e.target.value as any);
                    setPaginaNomina(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                >
                  <option value="TODAS_BRECHAS">Todas las brechas (sin cuadrados)</option>
                  <option value="TODAS">Incluir cuadrados</option>
                  {resultado.resumenCausas.map(c => (
                    <option key={c.causa} value={c.causa}>
                      {c.etiqueta} ({c.items})
                    </option>
                  ))}
                </select>
                <select
                  value={filtroComunaNom}
                  onChange={e => {
                    setFiltroComunaNom(e.target.value);
                    setPaginaNomina(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="TODAS">Comuna: Todas</option>
                  {comunasDisponibles.map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={filtroRbdNom}
                  onChange={e => {
                    setFiltroRbdNom(e.target.value);
                    setPaginaNomina(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white max-w-[200px]"
                >
                  <option value="TODOS">RBD: Todos</option>
                  {resultado.porColegio.map(c => (
                    <option key={c.rbd} value={c.rbd}>
                      {c.rbd} — {c.nombre}
                    </option>
                  ))}
                </select>
                <select
                  value={filtroFinNom}
                  onChange={e => {
                    setFiltroFinNom(e.target.value as any);
                    setPaginaNomina(1);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  <option value="TODOS">Financiamiento: Todos</option>
                  <option value="SUBVENCION_GENERAL">Subvención General</option>
                  <option value="PIE">PIE</option>
                  <option value="SEP">SEP</option>
                  <option value="SIN_MAPEAR">Sin Mapear</option>
                </select>
                <label className="inline-flex items-center gap-1 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={soloVence2026}
                    onChange={e => {
                      setSoloVence2026(e.target.checked);
                      setPaginaNomina(1);
                    }}
                  />
                  Vence ≤ 2026
                </label>
                <label className="inline-flex items-center gap-1 font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={soloMayor44h}
                    onChange={e => {
                      setSoloMayor44h(e.target.checked);
                      setPaginaNomina(1);
                    }}
                  />
                  &gt; 44 h
                </label>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-900 text-white uppercase text-[10px] tracking-wider">
                    <tr>
                      <th className="px-3 py-2.5">RUN</th>
                      <th className="px-3 py-2.5">Nombre</th>
                      <th className="px-3 py-2.5">RBD / Colegio</th>
                      <th className="px-3 py-2.5">Financiamiento</th>
                      <th className="px-3 py-2.5">Calidad Excel</th>
                      <th className="px-3 py-2.5">Calidad SaaS</th>
                      <th className="px-3 py-2.5 text-right">Excel</th>
                      <th className="px-3 py-2.5 text-right">SaaS</th>
                      <th className="px-3 py-2.5 text-right">Delta</th>
                      <th className="px-3 py-2.5">Causa Raíz</th>
                      <th className="px-3 py-2.5">Estado Revisión</th>
                      <th className="px-3 py-2.5">Nota (memoria)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {nominaPagina.map(it => {
                      const rev = revisiones[it.id] || {
                        clave: it.id,
                        estado: 'PENDIENTE' as EstadoRevisionBrecha,
                        nota: '',
                        actualizadoEn: ''
                      };
                      return (
                        <tr key={it.id} className="hover:bg-slate-50">
                          <td className="px-3 py-2 whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setRunModalActivo(it.runNormalizado)}
                              className="font-mono font-bold text-blue-700 hover:underline"
                            >
                              {it.runNormalizado}
                            </button>
                          </td>
                          <td className="px-3 py-2 font-semibold text-slate-900">{it.nombre}</td>
                          <td className="px-3 py-2 text-slate-600">
                            <span className="font-mono text-[10px] text-slate-400 mr-1">{it.rbd}</span>
                            {it.colegioNombre}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                              {ETIQUETAS_FINANCIAMIENTO[it.financiamiento]}
                            </span>
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {it.calidadContractualExcel ? (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  /titular|indefinido/i.test(it.calidadContractualExcel)
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : /contrata|plazo/i.test(it.calidadContractualExcel)
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {it.calidadContractualExcel}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 whitespace-nowrap">
                            {it.calidadContractualSaas ? (
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                  /titular/i.test(it.calidadContractualSaas)
                                    ? 'bg-blue-50 text-blue-700'
                                    : /contrata/i.test(it.calidadContractualSaas)
                                    ? 'bg-amber-50 text-amber-800'
                                    : 'bg-purple-50 text-purple-700'
                                }`}
                              >
                                {it.calidadContractualSaas}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{it.horasExcel}</td>
                          <td className="px-3 py-2 text-right tabular-nums font-semibold text-blue-700">
                            {it.horasSaasReal}
                          </td>
                          <td
                            className={`px-3 py-2 text-right tabular-nums font-black ${
                              it.delta === 0
                                ? 'text-emerald-600'
                                : it.delta < 0
                                ? 'text-rose-600'
                                : 'text-amber-600'
                            }`}
                          >
                            {it.delta > 0 ? '+' : ''}
                            {it.delta}
                          </td>
                          <td className="px-3 py-2">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-800 whitespace-nowrap">
                              {ETIQUETAS_CAUSA_RAIZ[it.causaRaiz].etiqueta}
                            </span>
                            {it.venceEn2026 && (
                              <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold">
                                V:{it.fechaTerminoMinExcel}
                              </span>
                            )}
                          </td>
                          <td className="px-3 py-2">
                            <select
                              value={rev.estado}
                              onChange={e =>
                                actualizarRevision(it.id, {
                                  estado: e.target.value as EstadoRevisionBrecha
                                })
                              }
                              className="text-[11px] px-2 py-1 rounded border border-slate-300 bg-white font-semibold"
                            >
                              {(Object.keys(ETIQUETAS_ESTADO_REVISION) as EstadoRevisionBrecha[]).map(
                                est => (
                                  <option key={est} value={est}>
                                    {ETIQUETAS_ESTADO_REVISION[est]}
                                  </option>
                                )
                              )}
                            </select>
                          </td>
                          <td className="px-3 py-2">
                            <input
                              type="text"
                              value={rev.nota}
                              placeholder="Añadir nota..."
                              onChange={e => actualizarRevision(it.id, { nota: e.target.value })}
                              className="text-[11px] px-2 py-1 rounded border border-slate-200 w-44 focus:border-blue-400 outline-none"
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Paginación */}
              <div className="px-4 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-600">
                <span>
                  Mostrando {(paginaSegura - 1) * PAGE_SIZE + 1}–
                  {Math.min(paginaSegura * PAGE_SIZE, nominaFiltrada.length)} de {nominaFiltrada.length} ítems
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={paginaSegura <= 1}
                    onClick={() => setPaginaNomina(p => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-slate-50"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-bold tabular-nums">
                    Página {paginaSegura} / {totalPaginas}
                  </span>
                  <button
                    type="button"
                    disabled={paginaSegura >= totalPaginas}
                    onClick={() => setPaginaNomina(p => Math.min(totalPaginas, p + 1))}
                    className="p-1.5 rounded-lg border border-slate-300 disabled:opacity-40 hover:bg-slate-50"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* PESTAÑA 3: ANOMALÍAS CRÍTICAS Y CALIDAD */}
          {pestana === 'anomalias' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* (a) Duplicados y >44h Excel */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                  (a) Duplicados, &gt;44 h e Inconsistencias en Excel
                </h3>
                <div className="grid grid-cols-3 gap-2 text-center text-xs">
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="font-black tabular-nums text-base">
                      {resultado.autoAuditoriaExcel.duplicadosExactos.length}
                    </div>
                    <div className="text-[10px] text-slate-500">Dup. exactos</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="font-black tabular-nums text-base">
                      {resultado.autoAuditoriaExcel.duplicadosSalvoTipoRegistro.length}
                    </div>
                    <div className="text-[10px] text-slate-500">Dup. salvo tipo reg.</div>
                  </div>
                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200">
                    <div className="font-black tabular-nums text-base">
                      {resultado.autoAuditoriaExcel.inconsistenciasTotalHoras.length}
                    </div>
                    <div className="text-[10px] text-slate-500">Inconsist. Tot. Hrs</div>
                  </div>
                </div>
                <div className="text-[11px] text-slate-600 tabular-nums">
                  Suma cruda: <strong>{resultado.cabeceraExcel.sumaCrudaHorasTotal} h</strong> · Deduplicada exacta:{' '}
                  <strong>{resultado.cabeceraExcel.sumaDeduplicadaExactaHoras} h</strong> (dif:{' '}
                  {resultado.cabeceraExcel.diferenciaDuplicadosExactosHoras} h) · Sin contrato principal:{' '}
                  <strong>{resultado.autoAuditoriaExcel.runsSinContratoPrincipal.length}</strong>
                </div>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {[
                    ...resultado.autoAuditoriaExcel.duplicadosExactos.map(d => ({
                      key: `ex-${d.clave}`,
                      badge: 'DUP EXACTO',
                      run: d.runNormalizado,
                      desc: `${d.nombre} · ${d.cantidadFilas}×${d.horasPorFila}h (${d.centroCosto})`
                    })),
                    ...resultado.autoAuditoriaExcel.duplicadosSalvoTipoRegistro.map(d => ({
                      key: `st-${d.clave}`,
                      badge: 'DUP TIPO REG',
                      run: d.runNormalizado,
                      desc: `${d.nombre} · ${d.tiposRegistro.join(' vs ')} (${d.horasPorFila}h)`
                    })),
                    ...resultado.autoAuditoriaExcel.inconsistenciasTotalHoras.map(i => ({
                      key: `inc-${i.runNormalizado}`,
                      badge: 'TOT HRS',
                      run: i.runNormalizado,
                      desc: `${i.nombre} · Suma ${i.sumaFilasExcel}h vs Decl ${i.totalHorasDeclarado}h`
                    }))
                  ].map(row => (
                    <div key={row.key} className="py-1.5 flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold shrink-0">
                        {row.badge}
                      </span>
                      <button
                        type="button"
                        onClick={() => setRunModalActivo(row.run)}
                        className="font-mono font-bold text-blue-700 hover:underline shrink-0"
                      >
                        {row.run}
                      </button>
                      <span className="text-slate-600 truncate">{row.desc}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* (b) Sobreasignaciones >44h en SaaS */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                  (b) Sobreasignaciones &gt; 44 h en SaaS (Doc: {resultado.sobreasignaciones44hSaasDocentes.length} ·
                  Asis: {resultado.sobreasignaciones44hSaasAsistentes.length})
                </h3>
                <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {[
                    ...resultado.sobreasignaciones44hSaasDocentes,
                    ...resultado.sobreasignaciones44hSaasAsistentes
                  ].map(s => (
                    <div key={`${s.tabla}-${s.runNormalizado}`} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[9px] font-bold">
                            {s.tabla}
                          </span>
                          <button
                            type="button"
                            onClick={() => setRunModalActivo(s.runNormalizado)}
                            className="font-mono font-bold text-blue-700 hover:underline"
                          >
                            {s.runNormalizado}
                          </button>
                          <span className="font-semibold text-slate-800 truncate">{s.nombre}</span>
                        </div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {s.colegios.join(' + ')}
                        </div>
                      </div>
                      <span className="font-black tabular-nums text-rose-700 shrink-0">
                        {s.horasTotales} h (+{s.excesoSobre44})
                      </span>
                    </div>
                  ))}
                  {resultado.sobreasignaciones44hSaasDocentes.length === 0 &&
                    resultado.sobreasignaciones44hSaasAsistentes.length === 0 && (
                      <div className="text-slate-500 py-4 text-center">Sin casos &gt; 44 h en SaaS.</div>
                    )}
                </div>
              </div>

              {/* (c) Híbridos Por Proveer con RUN válido */}
              <div className="bg-white rounded-2xl border border-rose-200 p-4 space-y-3 shadow-sm">
                <h3 className="text-xs font-black uppercase tracking-wider text-rose-800">
                  (c) Híbridos Críticos (&quot;Por Proveer&quot; / es_vacante_nn con RUN válido:{' '}
                  {resultado.puenteEstadisticas.hibridosRunValidoRegistros})
                </h3>
                <div className="max-h-56 overflow-y-auto divide-y divide-rose-100 text-xs">
                  {resultado.puenteEstadisticas.detalleHibridos.map(h => (
                    <div key={h.id} className="py-2 flex items-center justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => setRunModalActivo(h.runNormalizado)}
                          className="font-mono font-bold text-rose-700 hover:underline"
                        >
                          {h.runNormalizado}
                        </button>
                        <span className="ml-2 font-semibold text-slate-800">{h.nombreCompleto}</span>
                        <div className="text-[10px] text-slate-500">
                          RBD {h.rbd} · {h.motivo}
                        </div>
                      </div>
                      <span className="font-black tabular-nums text-rose-800 shrink-0">
                        {h.horasContrato} h
                      </span>
                    </div>
                  ))}
                  {resultado.puenteEstadisticas.detalleHibridos.length === 0 && (
                    <div className="text-slate-500 py-4 text-center">Sin casos híbridos detectados.</div>
                  )}
                </div>
              </div>

              {/* (d) Cruces entre tablas */}
              <div className="bg-white rounded-2xl border border-purple-200 p-4 space-y-3 shadow-sm">
                <h3 className="text-xs font-black uppercase tracking-wider text-purple-800">
                  (d) Cruces entre tablas docentes / asistentes_educacion ({resultado.crucesEntreTablas.length})
                </h3>
                <div className="max-h-56 overflow-y-auto divide-y divide-purple-100 text-xs">
                  {resultado.crucesEntreTablas.map(c => (
                    <div key={c.runNormalizado} className="py-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setRunModalActivo(c.runNormalizado)}
                          className="font-mono font-bold text-purple-700 hover:underline"
                        >
                          {c.runNormalizado}
                        </button>
                        <span className="font-semibold text-slate-800 truncate">{c.nombre}</span>
                      </div>
                      <div className="text-[10px] text-slate-600 mt-0.5">{c.detalle}</div>
                    </div>
                  ))}
                  {resultado.crucesEntreTablas.length === 0 && (
                    <div className="text-slate-500 py-4 text-center">Sin cruces entre tablas.</div>
                  )}
                </div>
              </div>

              {/* (e) RUN SIN_DV */}
              <div className="bg-white rounded-2xl border border-orange-200 p-4 space-y-3 shadow-sm">
                <h3 className="text-xs font-black uppercase tracking-wider text-orange-800">
                  (e) RUN sin DV o DV inválido ({resultado.runsSinDvODvInvalido.length} — no clasificados como vacantes)
                </h3>
                <div className="max-h-56 overflow-y-auto divide-y divide-orange-100 text-xs">
                  {resultado.runsSinDvODvInvalido.map(s => (
                    <div key={s.id} className="py-1.5 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="font-mono font-bold text-orange-700">{s.runRaw}</span>
                        <span className="ml-2 text-slate-800 font-semibold truncate">{s.nombreCompleto}</span>
                        <div className="text-[10px] text-slate-500">
                          {s.tabla} · RBD {s.rbd} ({s.colegioNombre}) · {s.estadoRun}
                        </div>
                      </div>
                      <span className="tabular-nums font-bold shrink-0">{s.horasContrato} h</span>
                    </div>
                  ))}
                  {resultado.runsSinDvODvInvalido.length === 0 && (
                    <div className="text-slate-500 py-4 text-center">Todos los RUN tienen DV válido.</div>
                  )}
                </div>
              </div>

              {/* (f) Mapeo manual pendiente */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
                <h3 className="text-xs font-black uppercase tracking-wider text-slate-900">
                  (f) Mapeo Manual Pendiente de Colegios / Sin Asignar ({resultado.pendientesMapeoManual.length})
                </h3>
                <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 text-xs">
                  {resultado.pendientesMapeoManual.map(p => (
                    <div key={p.centroCostoExcel} className="py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 truncate">{p.centroCostoExcel}</div>
                        <div className="text-[10px] text-slate-500">
                          {p.dependencia} · {p.filasCount} filas · Doc {p.horasDocentes} h
                        </div>
                      </div>
                      <select
                        value={manualOverrides[p.centroCostoExcel] || ''}
                        onChange={e => {
                          const val = e.target.value;
                          setManualOverrides(prev => {
                            const next = { ...prev };
                            if (val) next[p.centroCostoExcel] = val;
                            else delete next[p.centroCostoExcel];
                            return next;
                          });
                        }}
                        className="px-2 py-1 rounded border border-slate-300 text-[11px] max-w-[180px]"
                      >
                        <option value="">Asignar RBD...</option>
                        {datosEstablecimientos.map(est => (
                          <option key={est.rbd} value={est.rbd}>
                            {est.rbd} — {est.nombre}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                  {resultado.pendientesMapeoManual.length === 0 && (
                    <div className="text-emerald-700 py-4 text-center font-semibold">
                      Todos los centros de costo del recorte están mapeados a un RBD válido.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modal lado a lado por RUN */}
      {detalleRunActivo && (
        <RunDetalleConciliacionModal
          isOpen={Boolean(detalleRunActivo)}
          onClose={() => setRunModalActivo(null)}
          runNormalizado={detalleRunActivo.runNormalizado}
          nombre={detalleRunActivo.nombre}
          filasExcel={detalleRunActivo.filasExcel}
          registrosSaasDocentes={detalleRunActivo.registrosSaasDocentes}
          registrosSaasAsistentes={detalleRunActivo.registrosSaasAsistentes}
        />
      )}
    </div>
  );
};
