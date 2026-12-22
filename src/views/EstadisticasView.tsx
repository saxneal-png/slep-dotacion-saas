import React, { useState, useMemo, useEffect } from 'react';
import {
  BarChart3,
  Building2,
  Clock,
  Coins,
  FileSpreadsheet,
  Layers,
  MapPin,
  PieChart,
  Printer,
  Scale,
  School,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  RefreshCw,
  GraduationCap,
  Briefcase,
  UserCheck,
  HeartHandshake,
  Award,
  Target,
  Repeat
} from 'lucide-react';
import {
  Establecimiento,
  CursoSae,
  Docente,
  AsignacionHoraria,
  AsistenteEducacion,
  ComunaValleDiguillin
} from '../types';
import {
  calcularEstadisticasTerritoriales,
  calcularEstadisticasColegio,
  filtrarCarteraPorTipoYContinuidad,
  extraerDocentesContratoCalculadoExcedido,
  CategoriaTipoEstablecimiento,
  TODAS_LAS_CATEGORIAS_ESTABLECIMIENTO,
  EstadisticasTerritorialesHoras,
  EstadisticasColegioHoras
} from '../services/estadisticasHorasService';
import { FiltroCarteraTerritorialBar } from '../components/FiltroCarteraTerritorialBar';
import { DiagnosticoColegioCompleto } from '../services/dotacionCalculationService';
import { ConsolidadorMasterView } from './ConsolidadorMasterView';
import { BrechasPieParvulariaTerritorialPanel } from '../components/estadisticas/BrechasPieParvulariaTerritorialPanel';
import { ImprocedenciasSepPieTerritorialPanel } from '../components/estadisticas/ImprocedenciasSepPieTerritorialPanel';
import { TableroDecisionesKpiPanel } from '../components/estadisticas/TableroDecisionesKpiPanel';
import { ReemplazosTerritorialPanel } from '../components/estadisticas/ReemplazosTerritorialPanel';
import { SobreasignacionCalculadaPanel } from '../components/estadisticas/SobreasignacionCalculadaPanel';

interface EstadisticasViewProps {
  colegios: Establecimiento[];
  colegioActivo: Establecimiento | null;
  onSelectColegio: (est: Establecimiento) => void;
  todosLosCursos: CursoSae[];
  todosLosDocentes: Docente[];
  todasLasAsignaciones: AsignacionHoraria[];
  todosLosAsistentes?: AsistenteEducacion[];
  asistentesColegioActivo?: AsistenteEducacion[];
  periodoActivo: number;
  onNavegarColegio?: (
    est: Establecimiento,
    opciones?: { tab?: 'balanza' | 'docentes'; modoDocentes?: 'optimizador' }
  ) => void;
  onExportarExcelGlobal?: () => void;
  onRecargarDatos?: () => Promise<void> | void;
  diagnosticos?: DiagnosticoColegioCompleto[];
  onImportarCarteraSlep?: (file: File) => void;
  onGuardarColegio?: (est: Establecimiento) => Promise<void>;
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

export function formatearHorasExactas(horas: number): string {
  const signo = horas < 0 ? '-' : '';
  const totalMin = Math.round(Math.abs(Number(horas) || 0) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `${signo}${h.toLocaleString('es-CL')}h` : `${signo}${h.toLocaleString('es-CL')}h ${m}m`;
}

export function formatearValorHorasExactas(horas: number, sufijoSiEntero: string = 'hrs'): {
  texto: string;
  sufijo: string | null;
} {
  const signo = horas < 0 ? '-' : '';
  const totalMin = Math.round(Math.abs(Number(horas) || 0) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (m === 0) {
    return { texto: `${signo}${h.toLocaleString('es-CL')}`, sufijo: sufijoSiEntero };
  }
  return { texto: `${signo}${h.toLocaleString('es-CL')}h ${m}m`, sufijo: null };
}

export function formatearHaExactas(ha: number, incluirSufijo: boolean = true): string {
  const totalMin = Math.max(0, Math.round((Number(ha) || 0) * 60));
  const ent = Math.floor(totalMin / 60);
  const rem = totalMin % 60;
  if (rem === 0) {
    return incluirSufijo ? `${ent.toLocaleString('es-CL')} HA` : `${ent.toLocaleString('es-CL')}`;
  }
  return incluirSufijo ? `${ent.toLocaleString('es-CL')} HA ${rem}m` : `${ent.toLocaleString('es-CL')}h ${rem}m`;
}

const ESTADISTICAS_VISTA_MODO_KEY = 'slep_estadisticas_vista_modo';
const ESTADISTICAS_INCLUIR_NOCONT_KEY = 'slep_estadisticas_incluir_no_continuidad';
const ESTADISTICAS_INCLUIR_REEMPLAZOS_KEY = 'slep_estadisticas_incluir_reemplazos';
const VISTAS_MODO_VALIDAS = new Set([
  'territorial',
  'tablero_decisiones',
  'intra_escuela',
  'consolidado_nomina',
  'brechas_pie_parvularia',
  'improcedencias_sep_pie',
  'sobreasignacion_calculada',
  'reemplazos'
]);

type VistaModoEstadisticas =
  | 'territorial'
  | 'tablero_decisiones'
  | 'intra_escuela'
  | 'consolidado_nomina'
  | 'brechas_pie_parvularia'
  | 'improcedencias_sep_pie'
  | 'sobreasignacion_calculada'
  | 'reemplazos';

export const EstadisticasView: React.FC<EstadisticasViewProps> = ({
  colegios,
  colegioActivo,
  onSelectColegio,
  todosLosCursos,
  todosLosDocentes,
  todasLasAsignaciones,
  todosLosAsistentes = [],
  asistentesColegioActivo = [],
  periodoActivo,
  onNavegarColegio,
  onExportarExcelGlobal,
  onRecargarDatos,
  diagnosticos = [],
  onImportarCarteraSlep,
  onGuardarColegio
}) => {
  const [vistaModo, setVistaModo] = useState<VistaModoEstadisticas>(() => {
    try {
      const saved = sessionStorage.getItem(ESTADISTICAS_VISTA_MODO_KEY);
      if (saved && VISTAS_MODO_VALIDAS.has(saved)) {
        return saved as VistaModoEstadisticas;
      }
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
    return 'territorial';
  });
  const [enfoqueEstamento, setEnfoqueEstamento] = useState<'consolidado' | 'docentes' | 'asistentes'>('consolidado');
  const [comunaFiltro, setComunaFiltro] = useState<string>('TODAS');
  const [busquedaColegioTabla, setBusquedaColegioTabla] = useState<string>('');
  const [recargandoDatos, setRecargandoDatos] = useState(false);
  const [categoriasSeleccionadas, setCategoriasSeleccionadas] = useState<CategoriaTipoEstablecimiento[]>(
    TODAS_LAS_CATEGORIAS_ESTABLECIMIENTO
  );
  const [incluirNoContinuidad, setIncluirNoContinuidad] = useState<boolean>(() => {
    try {
      const saved = sessionStorage.getItem(ESTADISTICAS_INCLUIR_NOCONT_KEY);
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
    return true;
  });
  const [incluirReemplazos, setIncluirReemplazos] = useState<boolean>(() => {
    try {
      const saved = sessionStorage.getItem(ESTADISTICAS_INCLUIR_REEMPLAZOS_KEY);
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
    return true;
  });

  useEffect(() => {
    try {
      sessionStorage.setItem(ESTADISTICAS_VISTA_MODO_KEY, vistaModo);
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }, [vistaModo]);

  useEffect(() => {
    try {
      sessionStorage.setItem(ESTADISTICAS_INCLUIR_NOCONT_KEY, String(incluirNoContinuidad));
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }, [incluirNoContinuidad]);

  useEffect(() => {
    try {
      sessionStorage.setItem(ESTADISTICAS_INCLUIR_REEMPLAZOS_KEY, String(incluirReemplazos));
    } catch {
      // Ignorar si sessionStorage no está disponible
    }
  }, [incluirReemplazos]);

  const carteraFiltrada = useMemo(() => {
    return filtrarCarteraPorTipoYContinuidad({
      colegios,
      cursos: todosLosCursos,
      docentes: todosLosDocentes,
      asignaciones: todasLasAsignaciones,
      asistentes: todosLosAsistentes,
      categoriasSeleccionadas,
      incluirNoContinuidad,
      incluirReemplazos,
    });
  }, [
    colegios,
    todosLosCursos,
    todosLosDocentes,
    todasLasAsignaciones,
    todosLosAsistentes,
    categoriasSeleccionadas,
    incluirNoContinuidad,
    incluirReemplazos,
  ]);

  // Estadísticas Territoriales Calculadas (según filtro de tipo de establecimiento y No Continuidad)
  const statsTerritoriales = useMemo(() => {
    return calcularEstadisticasTerritoriales(
      carteraFiltrada.colegiosFiltrados,
      carteraFiltrada.cursosFiltrados,
      carteraFiltrada.docentesFiltrados,
      carteraFiltrada.asignacionesFiltradas,
      carteraFiltrada.asistentesFiltrados
    );
  }, [carteraFiltrada]);

  // Docentes cuyo contrato calculado supera 44h y/o supera el contrato real
  const docentesContratoCalculadoExcedido = useMemo(
    () => extraerDocentesContratoCalculadoExcedido(statsTerritoriales),
    [statsTerritoriales]
  );

  // Estadísticas Intra-Escuela del Colegio Activo
  const statsColegioActivo = useMemo(() => {
    if (!colegioActivo) return null;
    const cursosCol = todosLosCursos.filter(c => c.rbd === colegioActivo.rbd);
    const docentesCol = todosLosDocentes.filter(d => d.rbd === colegioActivo.rbd);
    const asigsCol = todasLasAsignaciones.filter(a => a.rbd === colegioActivo.rbd);
    const asistCol = todosLosAsistentes.length > 0
      ? todosLosAsistentes.filter(a => a.rbd === colegioActivo.rbd)
      : asistentesColegioActivo;
    return calcularEstadisticasColegio(colegioActivo, cursosCol, docentesCol, asigsCol, asistCol);
  }, [colegioActivo, todosLosCursos, todosLosDocentes, todasLasAsignaciones, todosLosAsistentes, asistentesColegioActivo]);

  // Lista de colegios territorial filtrada para la tabla comparativa
  const colegiosTablaFiltrados = useMemo(() => {
    return statsTerritoriales.porColegio.filter(st => {
      const matchComuna = comunaFiltro === 'TODAS' || st.comuna === comunaFiltro;
      const q = busquedaColegioTabla.toLowerCase().trim();
      const matchTexto = q === '' || st.nombre.toLowerCase().includes(q) || st.rbd.includes(q);
      return matchComuna && matchTexto;
    });
  }, [statsTerritoriales, comunaFiltro, busquedaColegioTabla]);

  return (
    <div className="space-y-6">
      {/* Encabezado Slim Tema Adaptativo */}
      <div className="card-elevated px-4 py-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-orange-100 dark:bg-orange-950/60 text-orange-700 dark:text-orange-300 text-[10px] font-bold uppercase tracking-wider">
              <BarChart3 className="w-3 h-3" />
              Periodo {periodoActivo}
            </span>
            <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight">
              Panoramas & Auditoría de Personal SLEP
            </h2>
            <span className={`px-2 py-0.5 text-[11px] font-bold rounded-md border ${
              colegios.length < 100
                ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
            }`}>
              {colegios.length < 100 ? `Cartera: ${colegios.length} escuelas` : `Red SLEP: ${colegios.length} escuelas`}
            </span>
            <span
              className="inline-flex items-center justify-center w-5 h-5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[11px] font-bold cursor-help"
              title="Análisis consolidado de docentes (Ley 20.903), asistentes (Ley 21.109), financiamiento por subvención y cobertura curricular."
            >
              ?
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onRecargarDatos && (
              <button
                type="button"
                onClick={async () => {
                  setRecargandoDatos(true);
                  try {
                    await onRecargarDatos();
                  } finally {
                    setRecargandoDatos(false);
                  }
                }}
                disabled={recargandoDatos}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-bold shadow transition-all border border-blue-400 active:scale-95 disabled:opacity-60"
                title={`Sincronizar base de datos del Periodo ${periodoActivo}`}
              >
                <RefreshCw className={`w-4 h-4 ${recargandoDatos ? 'animate-spin' : ''}`} />
                <span>{recargandoDatos ? `Sincronizando ${periodoActivo}...` : `Actualizar Datos ${periodoActivo}`}</span>
              </button>
            )}

            {/* Segmented Control de Nivel: Territorial vs Intra-Escuela */}
            <div className="bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-wrap items-center gap-0.5">
              <button
                type="button"
                onClick={() => setVistaModo('territorial')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  vistaModo === 'territorial'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Panorama Territorial</span>
              </button>
              <button
                type="button"
                onClick={() => setVistaModo('tablero_decisiones')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  vistaModo === 'tablero_decisiones'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                <Target className="w-3.5 h-3.5" />
                <span>KPIs &amp; Decisiones</span>
              </button>
              <button
                type="button"
                onClick={() => setVistaModo('intra_escuela')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  vistaModo === 'intra_escuela'
                    ? 'bg-orange-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                <School className="w-3.5 h-3.5" />
                <span>Intra-Escuela</span>
              </button>
              <button
                type="button"
                onClick={() => setVistaModo('consolidado_nomina')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  vistaModo === 'consolidado_nomina'
                    ? 'bg-indigo-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Consolidado &amp; Nómina (&gt;44h)</span>
              </button>
              <button
                type="button"
                onClick={() => setVistaModo('brechas_pie_parvularia')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  vistaModo === 'brechas_pie_parvularia'
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Brechas PIE &amp; Parvularia</span>
              </button>
              <button
                type="button"
                onClick={() => setVistaModo('improcedencias_sep_pie')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  vistaModo === 'improcedencias_sep_pie'
                    ? 'bg-rose-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                <span>Improcedencias PIE/SEP</span>
              </button>
              <button
                type="button"
                onClick={() => setVistaModo('sobreasignacion_calculada')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  vistaModo === 'sobreasignacion_calculada'
                    ? 'bg-red-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
                title="Docentes cuyo contrato calculado supera las 44h legales y/o su contrato real"
              >
                <Scale className="w-3.5 h-3.5" />
                <span>Calc. &gt;44h / &gt;Real</span>
                <span
                  className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                    vistaModo === 'sobreasignacion_calculada'
                      ? 'bg-white/20 text-white'
                      : 'bg-rose-100 text-rose-800 dark:bg-rose-900/50 dark:text-rose-200'
                  }`}
                >
                  {docentesContratoCalculadoExcedido.length}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setVistaModo('reemplazos')}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  vistaModo === 'reemplazos'
                    ? 'bg-amber-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-white/60 dark:hover:bg-slate-700'
                }`}
              >
                <Repeat className="w-3.5 h-3.5" />
                <span>Reemplazos</span>
                <span
                  className={`ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono ${
                    vistaModo === 'reemplazos'
                      ? 'bg-white/20 text-white'
                      : 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                  }`}
                >
                  {carteraFiltrada.conteoReemplazosDocentes + carteraFiltrada.conteoReemplazosAsistentes}
                </span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl text-xs font-bold border border-slate-600 transition-colors"
              title="Imprimir reporte estadístico"
            >
              <Printer className="w-4 h-4" />
              <span className="hidden sm:inline">Imprimir</span>
            </button>

            {onExportarExcelGlobal && (
              <button
                type="button"
                onClick={onExportarExcelGlobal}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold shadow transition-colors"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Exportar Excel</span>
              </button>
            )}
          </div>
        </div>

        {/* Barra de Filtro de Estamento / Enfoque */}
        <div className="mt-5 pt-4 border-t border-slate-700/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs text-slate-300">
            <span className="font-semibold text-slate-400">Enfoque de Análisis:</span>
            <div className="inline-flex p-0.5 rounded-lg bg-slate-800/90 border border-slate-700">
              <button
                type="button"
                onClick={() => setEnfoqueEstamento('consolidado')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-bold text-xs transition-all ${
                  enfoqueEstamento === 'consolidado'
                    ? 'bg-slate-200 text-slate-900 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Consolidado SLEP (Docentes + Asistentes)</span>
              </button>
              <button
                type="button"
                onClick={() => setEnfoqueEstamento('docentes')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-bold text-xs transition-all ${
                  enfoqueEstamento === 'docentes'
                    ? 'bg-blue-500 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>Dotación Docente (Ley 20.903)</span>
              </button>
              <button
                type="button"
                onClick={() => setEnfoqueEstamento('asistentes')}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-bold text-xs transition-all ${
                  enfoqueEstamento === 'asistentes'
                    ? 'bg-emerald-500 text-white shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Briefcase className="w-3.5 h-3.5" />
                <span>Asistentes de la Educación (Ley 21.109)</span>
              </button>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 font-mono">
            {vistaModo === 'territorial' ||
            vistaModo === 'tablero_decisiones' ||
            vistaModo === 'sobreasignacion_calculada'
              ? carteraFiltrada.colegiosFiltrados.length
              : colegios.length} establecimientos • {statsTerritoriales.totalDocentesPlanta} docentes • {statsTerritoriales.asistentesTerritorio.totalAsistentes} asistentes
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* MODO 7: DOCENTES CON CONTRATO CALCULADO > 44H Y/O > CONTRATO REAL         */}
      {/* ========================================================================= */}
      {vistaModo === 'sobreasignacion_calculada' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <FiltroCarteraTerritorialBar
            categoriasSeleccionadas={categoriasSeleccionadas}
            onChangeCategorias={setCategoriasSeleccionadas}
            incluirNoContinuidad={incluirNoContinuidad}
            onChangeIncluirNoContinuidad={setIncluirNoContinuidad}
            conteosPorCategoria={carteraFiltrada.conteosPorCategoria}
            conteoNoContinuidadDocentes={carteraFiltrada.conteoNoContinuidadDocentes}
            horasNoContinuidadDocentes={carteraFiltrada.horasNoContinuidadDocentes}
            conteoNoContinuidadAsistentes={carteraFiltrada.conteoNoContinuidadAsistentes}
            horasNoContinuidadAsistentes={carteraFiltrada.horasNoContinuidadAsistentes}
            incluirReemplazos={incluirReemplazos}
            onChangeIncluirReemplazos={setIncluirReemplazos}
            conteoReemplazosDocentes={carteraFiltrada.conteoReemplazosDocentes}
            horasReemplazosDocentes={carteraFiltrada.horasReemplazosDocentes}
            conteoReemplazosAsistentes={carteraFiltrada.conteoReemplazosAsistentes}
            horasReemplazosAsistentes={carteraFiltrada.horasReemplazosAsistentes}
          />
          <SobreasignacionCalculadaPanel
            docentesExcedidos={docentesContratoCalculadoExcedido}
            colegios={carteraFiltrada.colegiosFiltrados}
            periodoActivo={periodoActivo}
            comunaFiltroInicial={comunaFiltro}
            onAbrirColegio={est => {
              onSelectColegio(est);
              onNavegarColegio?.(est, { tab: 'docentes' });
            }}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODO 6: DETALLE DE FUNCIONARIOS EN REEMPLAZO                              */}
      {/* ========================================================================= */}
      {vistaModo === 'reemplazos' && (
        <div className="animate-in fade-in duration-200">
          <ReemplazosTerritorialPanel
            colegios={carteraFiltrada.colegiosFiltrados}
            docentes={carteraFiltrada.docentesFiltrados}
            asistentes={carteraFiltrada.asistentesFiltrados}
            periodoActivo={periodoActivo}
            comunaFiltroInicial={comunaFiltro}
            onAbrirColegio={est => {
              onSelectColegio(est);
              onNavegarColegio?.(est);
            }}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODO 5: IMPROCEDENCIAS FINANCIERAS PIE / SEP EN EL TERRITORIO            */}
      {/* ========================================================================= */}
      {vistaModo === 'improcedencias_sep_pie' && (
        <div className="animate-in fade-in duration-200">
          <ImprocedenciasSepPieTerritorialPanel
            colegios={carteraFiltrada.colegiosFiltrados}
            cursos={carteraFiltrada.cursosFiltrados}
            docentes={carteraFiltrada.docentesFiltrados}
            asignaciones={carteraFiltrada.asignacionesFiltradas}
            periodoActivo={periodoActivo}
            comunaFiltroInicial={comunaFiltro}
            onAbrirColegio={est => {
              onSelectColegio(est);
              onNavegarColegio?.(est);
            }}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODO 4: BRECHAS TERRITORIALES PIE (DOCENTES / PAE) Y PARVULARIA          */}
      {/* ========================================================================= */}
      {vistaModo === 'brechas_pie_parvularia' && (
        <div className="animate-in fade-in duration-200">
          <BrechasPieParvulariaTerritorialPanel
            colegios={carteraFiltrada.colegiosFiltrados}
            cursos={carteraFiltrada.cursosFiltrados}
            docentes={carteraFiltrada.docentesFiltrados}
            asistentes={carteraFiltrada.asistentesFiltrados}
            asignaciones={carteraFiltrada.asignacionesFiltradas}
            periodoActivo={periodoActivo}
            comunaFiltroInicial={comunaFiltro}
            onAbrirColegio={est => {
              onSelectColegio(est);
              onNavegarColegio?.(est);
            }}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODO 3: CONSOLIDADO TERRITORIAL, INCONSISTENCIAS (>44H) Y NÓMINAS        */}
      {/* ========================================================================= */}
      {vistaModo === 'consolidado_nomina' && (
        <div className="animate-in fade-in duration-200">
          <ConsolidadorMasterView
            establecimientos={carteraFiltrada.colegiosFiltrados}
            docentes={carteraFiltrada.docentesFiltrados}
            asistentes={carteraFiltrada.asistentesFiltrados}
            cursos={carteraFiltrada.cursosFiltrados}
            diagnosticos={diagnosticos.filter(d => carteraFiltrada.rbdsPermitidos.has(d.establecimiento.rbd))}
            asignaciones={carteraFiltrada.asignacionesFiltradas}
            onImportarCarteraSlep={onImportarCarteraSlep || (() => {})}
            onExportarExcel={onExportarExcelGlobal || (() => {})}
            onRecargarDatos={onRecargarDatos}
            onGuardarColegio={onGuardarColegio}
            modoVista="analitica"
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODO 1B: TABLERO EJECUTIVO DE KPIs & TOMA DE DECISIONES                   */}
      {/* ========================================================================= */}
      {vistaModo === 'tablero_decisiones' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <FiltroCarteraTerritorialBar
            categoriasSeleccionadas={categoriasSeleccionadas}
            onChangeCategorias={setCategoriasSeleccionadas}
            incluirNoContinuidad={incluirNoContinuidad}
            onChangeIncluirNoContinuidad={setIncluirNoContinuidad}
            conteosPorCategoria={carteraFiltrada.conteosPorCategoria}
            conteoNoContinuidadDocentes={carteraFiltrada.conteoNoContinuidadDocentes}
            horasNoContinuidadDocentes={carteraFiltrada.horasNoContinuidadDocentes}
            conteoNoContinuidadAsistentes={carteraFiltrada.conteoNoContinuidadAsistentes}
            horasNoContinuidadAsistentes={carteraFiltrada.horasNoContinuidadAsistentes}
            incluirReemplazos={incluirReemplazos}
            onChangeIncluirReemplazos={setIncluirReemplazos}
            conteoReemplazosDocentes={carteraFiltrada.conteoReemplazosDocentes}
            horasReemplazosDocentes={carteraFiltrada.horasReemplazosDocentes}
            conteoReemplazosAsistentes={carteraFiltrada.conteoReemplazosAsistentes}
            horasReemplazosAsistentes={carteraFiltrada.horasReemplazosAsistentes}
          />
          <TableroDecisionesKpiPanel
            statsTerritoriales={statsTerritoriales}
            colegios={carteraFiltrada.colegiosFiltrados}
            periodoActivo={periodoActivo}
            comunaFiltroInicial={comunaFiltro}
            onAbrirColegio={est => {
              onSelectColegio(est);
              setVistaModo('intra_escuela');
            }}
            onOptimizarColegio={
              onNavegarColegio
                ? est => onNavegarColegio(est, { tab: 'docentes', modoDocentes: 'optimizador' })
                : undefined
            }
            onIrAImprocedencias={() => setVistaModo('improcedencias_sep_pie')}
          />
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODO 1: PANORAMA TERRITORIAL (SLEP VALLE DIGUILLÍN)                        */}
      {/* ========================================================================= */}
      {vistaModo === 'territorial' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <FiltroCarteraTerritorialBar
            categoriasSeleccionadas={categoriasSeleccionadas}
            onChangeCategorias={setCategoriasSeleccionadas}
            incluirNoContinuidad={incluirNoContinuidad}
            onChangeIncluirNoContinuidad={setIncluirNoContinuidad}
            conteosPorCategoria={carteraFiltrada.conteosPorCategoria}
            conteoNoContinuidadDocentes={carteraFiltrada.conteoNoContinuidadDocentes}
            horasNoContinuidadDocentes={carteraFiltrada.horasNoContinuidadDocentes}
            conteoNoContinuidadAsistentes={carteraFiltrada.conteoNoContinuidadAsistentes}
            horasNoContinuidadAsistentes={carteraFiltrada.horasNoContinuidadAsistentes}
            incluirReemplazos={incluirReemplazos}
            onChangeIncluirReemplazos={setIncluirReemplazos}
            conteoReemplazosDocentes={carteraFiltrada.conteoReemplazosDocentes}
            horasReemplazosDocentes={carteraFiltrada.horasReemplazosDocentes}
            conteoReemplazosAsistentes={carteraFiltrada.conteoReemplazosAsistentes}
            horasReemplazosAsistentes={carteraFiltrada.horasReemplazosAsistentes}
          />
          {/* ENFOQUE 1: CONSOLIDADO PERSONAL SLEP */}
          {enfoqueEstamento === 'consolidado' && (
            <div className="space-y-6">
              {/* Tarjetas Maestras de Dotación de Todo el Servicio Local */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {/* 1. Dotación Total Personal */}
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm relative overflow-hidden">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Fuerza Laboral Total SLEP</span>
                    <span className="p-2 bg-blue-50 text-blue-700 rounded-xl">
                      <Users className="w-5 h-5" />
                    </span>
                  </div>
                  <div className="text-3xl font-black text-slate-900 mt-2">
                    {statsTerritoriales.totalPersonalSlep.toLocaleString()} <span className="text-xs font-bold text-slate-500">funcionarios</span>
                  </div>
                  <div className="text-xs text-slate-600 mt-1 font-semibold">
                    {statsTerritoriales.totalHorasPersonalSlep.toLocaleString()} horas contratadas totales
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                    <span>Docentes: <strong>{statsTerritoriales.totalDocentesPlanta}</strong></span>
                    <span>Asistentes: <strong>{statsTerritoriales.asistentesTerritorio.totalAsistentes}</strong></span>
                  </div>
                </div>

                {/* 2. Planta Docente & Semáforo 80/20 */}
                <div className="bg-white p-5 rounded-2xl border border-blue-200 bg-blue-50/20 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-blue-700 uppercase tracking-wider">Dotación Docente</span>
                    <span className="p-2 bg-blue-100 text-blue-700 rounded-xl">
                      <GraduationCap className="w-5 h-5" />
                    </span>
                  </div>
                  <div className="text-3xl font-black text-blue-900 mt-2">
                    {statsTerritoriales.horasContratoTotal.toLocaleString()} <span className="text-xs font-bold text-blue-500">hrs</span>
                  </div>
                  <div className="text-xs text-blue-800 mt-1 font-semibold">
                    {statsTerritoriales.totalDocentesPlanta} docentes ({statsTerritoriales.docentesUnicosRun} RUNs)
                  </div>
                  <div className="mt-3 pt-3 border-t border-blue-100 flex items-center justify-between text-[11px]">
                    <span className="text-blue-900 font-medium">Contrata vs Titular:</span>
                    <span className={`px-2 py-0.5 rounded-md font-black text-[10px] ${
                      statsTerritoriales.calidadJuridicaDocente.cumpleNorma8020
                        ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                        : 'bg-amber-100 text-amber-800 border border-amber-300'
                    }`}>
                      {statsTerritoriales.calidadJuridicaDocente.porcentajeContrata}% Contrata (Límite 20%)
                    </span>
                  </div>
                </div>

                {/* 3. Asistentes de la Educación */}
                <div className="bg-white p-5 rounded-2xl border border-emerald-200 bg-emerald-50/20 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">Asistentes Educación</span>
                    <span className="p-2 bg-emerald-100 text-emerald-700 rounded-xl">
                      <Briefcase className="w-5 h-5" />
                    </span>
                  </div>
                  <div className="text-3xl font-black text-emerald-900 mt-2">
                    {statsTerritoriales.asistentesTerritorio.totalHoras.toLocaleString()} <span className="text-xs font-bold text-emerald-500">hrs</span>
                  </div>
                  <div className="text-xs text-emerald-800 mt-1 font-semibold">
                    {statsTerritoriales.asistentesTerritorio.totalAsistentes} funcionarios ({statsTerritoriales.asistentesTerritorio.asistentesUnicosRun} RUNs)
                  </div>
                  <div className="mt-3 pt-3 border-t border-emerald-100 flex items-center justify-between text-[11px] text-emerald-800">
                    <span>Indefinidos: <strong>{statsTerritoriales.asistentesTerritorio.porcentajeIndefinidos}%</strong></span>
                    <span>Plazo Fijo: <strong>{statsTerritoriales.asistentesTerritorio.porcentajePlazoFijo}%</strong></span>
                  </div>
                </div>

                {/* 4. Subvención & Financiamiento Consolidado */}
                <div className="bg-white p-5 rounded-2xl border border-purple-200 bg-purple-50/20 shadow-sm">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-purple-700 uppercase tracking-wider">Financiamiento SLEP</span>
                    <span className="p-2 bg-purple-100 text-purple-700 rounded-xl">
                      <Coins className="w-5 h-5" />
                    </span>
                  </div>
                  <div className="text-3xl font-black text-purple-900 mt-2">
                    {statsTerritoriales.totalHorasPersonalSlep.toLocaleString()} <span className="text-xs font-bold text-purple-500">hrs totales</span>
                  </div>
                  <div className="text-xs text-purple-800 mt-1 font-semibold">
                    Subv. General: {statsTerritoriales.totalHorasSubvencionGeneralPersonal.toLocaleString()}h
                  </div>
                  <div className="mt-3 pt-3 border-t border-purple-100 flex items-center justify-between text-[11px] text-purple-800 gap-1 flex-wrap">
                    <span>SEP: <strong>{statsTerritoriales.totalHorasSepPersonal.toLocaleString()}h</strong></span>
                    <span>PIE: <strong>{statsTerritoriales.totalHorasPiePersonal.toLocaleString()}h</strong></span>
                    {statsTerritoriales.asistentesTerritorio.horasHonorarios > 0 && (
                      <span>Hon: <strong>{statsTerritoriales.asistentesTerritorio.horasHonorarios.toLocaleString()}h</strong></span>
                    )}
                  </div>
                </div>
              </div>

              {/* Comparativa Territorial por Comuna (Bulnes, Chillán, Chillán Viejo, El Carmen, Pemuco, San Ignacio, Yungay) */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-orange-600" />
                      Distribución Territorial de Dotación por Comuna
                    </h3>
                    <p className="text-xs text-slate-500">
                      Consolidado de colegios, matrícula proyectada, dotación docente y asistentes en las 7 comunas del SLEP.
                    </p>
                  </div>
                  <span className="text-xs font-bold text-slate-500">
                    Total Matrícula: {statsTerritoriales.totalMatricula.toLocaleString()} alumnos
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[11px] border-b">
                      <tr>
                        <th className="px-3 py-2.5">Comuna</th>
                        <th className="px-2 py-2.5 text-center">Colegios</th>
                        <th className="px-2 py-2.5 text-center">Matrícula</th>
                        <th className="px-2 py-2.5 text-center text-blue-700">Docentes</th>
                        <th className="px-2 py-2.5 text-center text-blue-700">Hrs Docentes</th>
                        <th className="px-2 py-2.5 text-center text-emerald-700">Asistentes</th>
                        <th className="px-2 py-2.5 text-center text-emerald-700">Hrs Asistentes</th>
                        <th className="px-2 py-2.5 text-center">Subv. General</th>
                        <th className="px-2 py-2.5 text-center text-purple-700">SEP</th>
                        <th className="px-2 py-2.5 text-center text-blue-700">PIE</th>
                        <th className="px-2 py-2.5 text-center font-black">Regla 80/20 (% Contrata)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {COMUNAS.map(com => {
                        const data = statsTerritoriales.porComuna[com] || {
                          colegiosCount: 0,
                          matriculaTotal: 0,
                          docentesCount: 0,
                          docentesHoras: 0,
                          asistentesCount: 0,
                          asistentesHoras: 0,
                          subvGeneralTotal: 0,
                          sepTotal: 0,
                          pieTotal: 0,
                          pctContrata: 0
                        };
                        const cumple20 = data.pctContrata <= 20.0;
                        return (
                          <tr key={com} className="hover:bg-slate-50 transition-colors">
                            <td className="px-3 py-2.5 font-bold text-slate-900">{com}</td>
                            <td className="px-2 py-2.5 text-center">{data.colegiosCount}</td>
                            <td className="px-2 py-2.5 text-center font-semibold">{data.matriculaTotal.toLocaleString()}</td>
                            <td className="px-2 py-2.5 text-center font-bold text-blue-800">{data.docentesCount}</td>
                            <td className="px-2 py-2.5 text-center font-mono text-blue-900">{formatearHorasExactas(data.docentesHoras)}</td>
                            <td className="px-2 py-2.5 text-center font-bold text-emerald-800">{data.asistentesCount}</td>
                            <td className="px-2 py-2.5 text-center font-mono text-emerald-900">{formatearHorasExactas(data.asistentesHoras)}</td>
                            <td className="px-2 py-2.5 text-center font-mono">{formatearHorasExactas(data.subvGeneralTotal)}</td>
                            <td className="px-2 py-2.5 text-center font-mono text-purple-700">{formatearHorasExactas(data.sepTotal)}</td>
                            <td className="px-2 py-2.5 text-center font-mono text-blue-700">{formatearHorasExactas(data.pieTotal)}</td>
                            <td className="px-2 py-2.5 text-center">
                              <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                                cumple20 ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                              }`}>
                                {data.pctContrata}% {cumple20 ? '✓' : '⚠'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ENFOQUE 2: DOTACIÓN DOCENTE (LEY 20.903 & ESTATUTO DOCENTE) */}
          {enfoqueEstamento === 'docentes' && (
            <div className="space-y-6">
              {/* Tarjetas KPI de Dotación Docente */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                {/* 1. Total Contratado */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Total Contratado</span>
                  <div className="text-xl font-black text-slate-900 mt-1">
                    {statsTerritoriales.horasContratoTotal.toLocaleString()} <span className="text-xs font-bold text-slate-400">hrs</span>
                  </div>
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    {statsTerritoriales.totalDocentesPlanta} docentes ({statsTerritoriales.docentesUnicosRun} RUNs)
                  </span>
                  <span className="text-[10px] text-blue-700 font-semibold font-mono mt-0.5 block" title="Horas efectivamente comprometidas/asignadas en aula, proporción y funciones">
                    Comprometidas: {formatearHorasExactas(statsTerritoriales.horasComprometidasTotal)}
                  </span>
                </div>

                {/* 2. Titulares vs Contrata (Regla 80/20) */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Calidad Jurídica</span>
                  <div className="text-lg font-black text-slate-900 mt-1 flex items-baseline gap-1">
                    <span>{statsTerritoriales.calidadJuridicaDocente.titularesHoras}h</span>
                    <span className="text-xs font-normal text-slate-400">Tit /</span>
                    <span className="text-blue-700">{statsTerritoriales.calidadJuridicaDocente.contrataHoras}h</span>
                    <span className="text-xs font-normal text-slate-400">Con</span>
                  </div>
                  <div className="text-[11px] mt-0.5">
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                      statsTerritoriales.calidadJuridicaDocente.cumpleNorma8020
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}>
                      {statsTerritoriales.calidadJuridicaDocente.porcentajeContrata}% a Contrata (Máx 20%)
                    </span>
                  </div>
                </div>

                {/* 3. Horas de Aula Asignadas */}
                <div className="bg-white p-4 rounded-xl border border-blue-200 bg-blue-50/20 shadow-sm">
                  <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block">Aula Asignada</span>
                  <div className="text-xl font-black text-blue-900 mt-1">
                    {(() => {
                      const totalMin = Math.max(0, Math.round((Number(statsTerritoriales.horasAulaPedagogicasTotal) || 0) * 60));
                      const ent = Math.floor(totalMin / 60);
                      const rem = totalMin % 60;
                      return rem === 0 ? (
                        <>{ent.toLocaleString('es-CL')} <span className="text-xs font-bold text-blue-400">HA</span></>
                      ) : (
                        <>{formatearHaExactas(statsTerritoriales.horasAulaPedagogicasTotal)}</>
                      );
                    })()}
                  </div>
                  <span className="text-[11px] text-blue-700 mt-0.5 block font-semibold">
                    {formatearHorasExactas(statsTerritoriales.horasAulaCronologicasTotal)} cron. ({statsTerritoriales.porcentajeAulaGlobal}%)
                  </span>
                </div>

                {/* 4. Proporciones y Recreos Ley 20.903 */}
                <div className="bg-white p-4 rounded-xl border border-purple-200 bg-purple-50/20 shadow-sm">
                  <span className="text-[10px] font-bold text-purple-700 uppercase tracking-wider block">No Lectivas + Recreos</span>
                  <div className="text-xl font-black text-purple-900 mt-1">
                    {(() => {
                      const v = formatearValorHorasExactas(statsTerritoriales.horasNoLectivasTotal + statsTerritoriales.horasRecreosTotal);
                      return v.sufijo ? (
                        <>{v.texto} <span className="text-xs font-bold text-purple-400">{v.sufijo}</span></>
                      ) : v.texto;
                    })()}
                  </div>
                  <span className="text-[11px] text-purple-700 mt-0.5 block font-semibold">
                    HNL: {formatearHorasExactas(statsTerritoriales.horasNoLectivasTotal)} • Rec: {formatearHorasExactas(statsTerritoriales.horasRecreosTotal)}
                  </span>
                </div>

                {/* 5. Gestión Institucional Exenta */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Gestión Institucional</span>
                  <div className="text-xl font-black text-slate-800 mt-1">
                    {(() => {
                      const v = formatearValorHorasExactas(statsTerritoriales.horasInstitucionalesTotal);
                      return v.sufijo ? (
                        <>{v.texto} <span className="text-xs font-bold text-slate-400">{v.sufijo}</span></>
                      ) : v.texto;
                    })()}
                  </div>
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    Dir: {formatearHorasExactas(statsTerritoriales.horasDirectivasTotal)} • UTP: {formatearHorasExactas(statsTerritoriales.horasTecnicoPedagogicasTotal)}
                  </span>
                </div>

                {/* 6. Horas Vacantes / Libres */}
                <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/20 shadow-sm" title="Horas de contrato formal pagadas a las que no se les ha asignado ninguna función en específico (ni aula, ni directivas, ni UTP, ni talleres).">
                  <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">Horas Holgura (Sin Función)</span>
                  <div className="text-xl font-black text-amber-900 mt-1">
                    {(() => {
                      const v = formatearValorHorasExactas(statsTerritoriales.horasVacantesLibresTotal);
                      return v.sufijo ? (
                        <>{v.texto} <span className="text-xs font-bold text-amber-400">{v.sufijo}</span></>
                      ) : v.texto;
                    })()}
                  </div>
                  <span className="text-[11px] text-amber-700 mt-0.5 block font-semibold">
                    {statsTerritoriales.porcentajeVacantesGlobal}% contrato sin función asignada
                  </span>
                  <span className="text-[10px] text-amber-800/90 mt-1 block font-mono">
                    Contrata: {formatearHorasExactas(statsTerritoriales.indicadoresDecision.horasLibresContrataTotal)} • Titular: {formatearHorasExactas(statsTerritoriales.indicadoresDecision.horasLibresTitularTotal)}
                  </span>
                </div>
              </div>

              {/* Barra de Cuadre Completo de Jornada Docente (Suma 100%) */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-3">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      <Scale className="w-4 h-4 text-orange-600" />
                      Estructura y Cuadre de la Jornada Docente Territorial ({statsTerritoriales.horasContratoTotal} hrs contratadas)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Composición exacta de las horas pagadas: Horas de Aula Asignadas + Proporción No Lectiva + Recreos Normativos + Institucionales Exentas + Horas Libres.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-blue-600"></span> Aula ({statsTerritoriales.porcentajeAulaGlobal}%)</span>
                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-purple-600"></span> Proporción ({statsTerritoriales.porcentajeNoLectivoGlobal}%)</span>
                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-amber-500"></span> Recreos ({statsTerritoriales.porcentajeRecreoGlobal}%)</span>
                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-slate-400"></span> Institucional ({statsTerritoriales.porcentajeInstitucionalGlobal}%)</span>
                    <span className="flex items-center gap-1.5"><span className="w-3 h-3 rounded-full bg-emerald-500"></span> Libres ({statsTerritoriales.porcentajeVacantesGlobal}%)</span>
                  </div>
                </div>

                {/* Barra Multi-Segmento */}
                <div className="w-full h-7 rounded-xl overflow-hidden flex shadow-inner bg-slate-100 p-0.5">
                  <div
                    style={{ width: `${Math.max(5, statsTerritoriales.porcentajeAulaGlobal)}%` }}
                    className="bg-blue-600 h-full flex items-center justify-center text-[11px] font-black text-white px-2 transition-all first:rounded-l-lg"
                    title={`Aula: ${formatearHorasExactas(statsTerritoriales.horasAulaCronologicasTotal)} (${statsTerritoriales.porcentajeAulaGlobal}%)`}
                  >
                    Aula {statsTerritoriales.porcentajeAulaGlobal}%
                  </div>
                  <div
                    style={{ width: `${Math.max(5, statsTerritoriales.porcentajeNoLectivoGlobal)}%` }}
                    className="bg-purple-600 h-full flex items-center justify-center text-[11px] font-black text-white px-2 transition-all"
                    title={`No Lectivo: ${formatearHorasExactas(statsTerritoriales.horasNoLectivasTotal)} (${statsTerritoriales.porcentajeNoLectivoGlobal}%)`}
                  >
                    No Lect. {statsTerritoriales.porcentajeNoLectivoGlobal}%
                  </div>
                  <div
                    style={{ width: `${Math.max(4, statsTerritoriales.porcentajeRecreoGlobal)}%` }}
                    className="bg-amber-500 h-full flex items-center justify-center text-[11px] font-black text-white px-2 transition-all"
                    title={`Recreos: ${formatearHorasExactas(statsTerritoriales.horasRecreosTotal)} (${statsTerritoriales.porcentajeRecreoGlobal}%)`}
                  >
                    Rec. {statsTerritoriales.porcentajeRecreoGlobal}%
                  </div>
                  <div
                    style={{ width: `${Math.max(3, statsTerritoriales.porcentajeInstitucionalGlobal)}%` }}
                    className="bg-slate-400 h-full flex items-center justify-center text-[11px] font-black text-white px-2 transition-all"
                    title={`Institucional: ${formatearHorasExactas(statsTerritoriales.horasInstitucionalesTotal)} (${statsTerritoriales.porcentajeInstitucionalGlobal}%)`}
                  >
                    Inst. {statsTerritoriales.porcentajeInstitucionalGlobal}%
                  </div>
                  <div
                    style={{ width: `${Math.max(4, statsTerritoriales.porcentajeVacantesGlobal)}%` }}
                    className="bg-emerald-500 h-full flex items-center justify-center text-[11px] font-black text-white px-2 transition-all last:rounded-r-lg"
                    title={`Horas Libres: ${formatearHorasExactas(statsTerritoriales.horasVacantesLibresTotal)} (${statsTerritoriales.porcentajeVacantesGlobal}%)`}
                  >
                    Libres {statsTerritoriales.porcentajeVacantesGlobal}%
                  </div>
                </div>

                {/* Cobertura Curricular y Bolsas de Financiamiento */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                    <span className="font-bold text-slate-700 block">Subvención General</span>
                    <div className="text-base font-black text-slate-900 mt-0.5">
                      {statsTerritoriales.financiamiento.subvencionGeneralTotal.toLocaleString()} <span className="text-[11px] font-normal text-slate-500">hrs</span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1 font-mono">
                      Titular: {statsTerritoriales.financiamiento.subvencionGeneralTitular}h • Contrata: {statsTerritoriales.financiamiento.subvencionGeneralContrata}h
                    </div>
                  </div>

                  <div className="bg-purple-50/50 p-3 rounded-xl border border-purple-200 text-xs">
                    <span className="font-bold text-purple-900 block">SEP (Ley 20.248)</span>
                    <div className="text-base font-black text-purple-900 mt-0.5">
                      {statsTerritoriales.financiamiento.sepTotal.toLocaleString()} <span className="text-[11px] font-normal text-purple-600">hrs</span>
                    </div>
                    <div className="text-[11px] text-purple-700 mt-1 font-mono">
                      Titular: {statsTerritoriales.financiamiento.sepTitular}h • Contrata: {statsTerritoriales.financiamiento.sepContrata}h
                    </div>
                  </div>

                  <div className="bg-blue-50/50 p-3 rounded-xl border border-blue-200 text-xs">
                    <span className="font-bold text-blue-900 block">PIE (Decreto 170)</span>
                    <div className="text-base font-black text-blue-900 mt-0.5">
                      {statsTerritoriales.financiamiento.pieTotal.toLocaleString()} <span className="text-[11px] font-normal text-blue-600">hrs</span>
                    </div>
                    <div className="text-[11px] text-blue-700 mt-1 font-mono">
                      Titular: {statsTerritoriales.financiamiento.pieTitular}h • Contrata: {statsTerritoriales.financiamiento.pieContrata}h
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ENFOQUE 3: ASISTENTES DE LA EDUCACIÓN (LEY 21.109) */}
          {enfoqueEstamento === 'asistentes' && (
            <div className="space-y-6">
              {/* Tarjetas KPI de Asistentes de la Educación */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                  <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">Dotación Asistentes</span>
                  <div className="text-3xl font-black text-slate-900 mt-2">
                    {statsTerritoriales.asistentesTerritorio.totalAsistentes} <span className="text-xs font-bold text-slate-400">personas</span>
                  </div>
                  <span className="text-xs text-slate-500 mt-1 block">
                    {statsTerritoriales.asistentesTerritorio.totalHoras.toLocaleString()} horas semanales contratadas
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-emerald-200 bg-emerald-50/20 shadow-sm">
                  <span className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider block">Calidad Contractual</span>
                  <div className="text-xl font-black text-emerald-900 mt-2">
                    {statsTerritoriales.asistentesTerritorio.horasIndefinidas}h <span className="text-xs font-normal text-emerald-600">Indefinido</span>
                  </div>
                  <span className="text-xs text-emerald-700 mt-1 block">
                    Plazo Fijo: {statsTerritoriales.asistentesTerritorio.horasPlazoFijo}h • Honorarios: {statsTerritoriales.asistentesTerritorio.horasHonorarios}h
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-blue-200 bg-blue-50/20 shadow-sm">
                  <span className="text-[10px] font-bold text-blue-700 uppercase tracking-wider block">Duplas & Equipo PIE</span>
                  <div className="text-xl font-black text-blue-900 mt-2">
                    {statsTerritoriales.asistentesTerritorio.totalDuplasPsicosociales} <span className="text-xs font-normal text-blue-600">Duplas Psicosociales</span>
                  </div>
                  <span className="text-xs text-blue-700 mt-1 block">
                    {statsTerritoriales.asistentesTerritorio.totalEquipoPie} profesionales equipo multidisciplinario PIE
                  </span>
                </div>

                <div className="bg-white p-5 rounded-2xl border border-amber-200 bg-amber-50/20 shadow-sm">
                  <span className="text-[10px] font-bold text-amber-700 uppercase tracking-wider block">Ratio Auxiliares Aseo</span>
                  <div className="text-xl font-black text-amber-900 mt-2">
                    1 : {statsTerritoriales.asistentesTerritorio.ratioAlumnosPorAuxiliar} <span className="text-xs font-normal text-amber-700">alumnos</span>
                  </div>
                  <span className="text-xs text-amber-700 mt-1 block">
                    {statsTerritoriales.asistentesTerritorio.auxiliares.count} auxiliares ({statsTerritoriales.asistentesTerritorio.auxiliares.horas}h)
                  </span>
                </div>
              </div>

              {/* Desglose por Estamentos Ley 21.109 */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm">
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2 border-b pb-3">
                  <Briefcase className="w-4 h-4 text-emerald-600" />
                  Distribución por Estamentos Ley 21.109
                </h3>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3">
                  <div className="p-3 bg-blue-50/60 rounded-xl border border-blue-200">
                    <span className="text-[10px] font-bold text-blue-700 uppercase block">Profesionales</span>
                    <div className="text-lg font-black text-blue-900 mt-1">{statsTerritoriales.asistentesTerritorio.profesionales.count} pers</div>
                    <span className="text-[11px] text-blue-700 font-mono">{statsTerritoriales.asistentesTerritorio.profesionales.horas} hrs</span>
                  </div>

                  <div className="p-3 bg-purple-50/60 rounded-xl border border-purple-200">
                    <span className="text-[10px] font-bold text-purple-700 uppercase block">Técnicos</span>
                    <div className="text-lg font-black text-purple-900 mt-1">{statsTerritoriales.asistentesTerritorio.tecnicos.count} pers</div>
                    <span className="text-[11px] text-purple-700 font-mono">{statsTerritoriales.asistentesTerritorio.tecnicos.horas} hrs</span>
                  </div>

                  <div className="p-3 bg-slate-100 rounded-xl border border-slate-300">
                    <span className="text-[10px] font-bold text-slate-700 uppercase block">Administrativos</span>
                    <div className="text-lg font-black text-slate-900 mt-1">{statsTerritoriales.asistentesTerritorio.administrativos.count} pers</div>
                    <span className="text-[11px] text-slate-700 font-mono">{statsTerritoriales.asistentesTerritorio.administrativos.horas} hrs</span>
                  </div>

                  <div className="p-3 bg-amber-50/60 rounded-xl border border-amber-200">
                    <span className="text-[10px] font-bold text-amber-700 uppercase block">Auxiliares de Servicio</span>
                    <div className="text-lg font-black text-amber-900 mt-1">{statsTerritoriales.asistentesTerritorio.auxiliares.count} pers</div>
                    <span className="text-[11px] text-amber-700 font-mono">{statsTerritoriales.asistentesTerritorio.auxiliares.horas} hrs</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tabla Comparativa de Establecimientos del Territorio */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden space-y-3 p-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 border-b pb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-slate-600" />
                  Matriz Territorial de Establecimientos ({colegiosTablaFiltrados.length} de {carteraFiltrada.colegiosFiltrados.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Desglose oficial de dotación docente, calidad jurídica, asistentes y horas disponibles escuela por escuela.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {/* Selector de Comuna */}
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-500">Comuna:</span>
                  <select
                    value={comunaFiltro}
                    onChange={(e) => setComunaFiltro(e.target.value)}
                    className="text-xs font-semibold bg-slate-50 border border-slate-300 rounded-lg px-2.5 py-1.5 text-slate-700 focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="TODAS">Todas las Comunas</option>
                    {COMUNAS.map(c => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                {/* Buscador de Colegio */}
                <div className="relative w-64">
                  <input
                    type="text"
                    value={busquedaColegioTabla}
                    onChange={(e) => setBusquedaColegioTabla(e.target.value)}
                    placeholder="Filtrar por nombre o RBD..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:bg-white"
                  >
                  </input>
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[11px] border-b">
                  <tr>
                    <th className="px-3 py-2.5">Establecimiento</th>
                    <th className="px-2 py-2.5 text-center">Régimen</th>
                    <th className="px-2 py-2.5 text-center text-blue-700">Docentes</th>
                    <th className="px-2 py-2.5 text-center text-blue-800">Hrs Docente</th>
                    <th className="px-2 py-2.5 text-center">Regla 80/20</th>
                    <th className="px-2 py-2.5 text-center text-emerald-700">Asistentes</th>
                    <th className="px-2 py-2.5 text-center text-emerald-800">Hrs Asist.</th>
                    <th className="px-2 py-2.5 text-center text-purple-700">Aula (HA)</th>
                    <th className="px-2 py-2.5 text-center">SEP</th>
                    <th className="px-2 py-2.5 text-center">PIE</th>
                    <th className="px-2 py-2.5 text-center text-amber-700" title="Horas de contrato formal pagadas a las que no se les ha asignado ninguna función en específico (ni aula, ni directivas, ni UTP, ni talleres). Disponibles para el establecimiento.">Horas Holgura (Sin Función)</th>
                    <th className="px-2 py-2.5 text-center">Cobertura Plan</th>
                    <th className="px-2 py-2.5 text-center">Acción</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {colegiosTablaFiltrados.map(st => {
                    const estReal = colegios.find(c => c.rbd === st.rbd);
                    const cumple8020 = st.calidadJuridica.cumpleNorma8020;

                    return (
                      <tr key={st.rbd} className="hover:bg-slate-50 transition-colors">
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-slate-900">{st.nombre}</div>
                          <div className="text-[10px] text-slate-500 font-mono">
                            RBD {st.rbd} • {st.comuna}
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            st.regimenProporcion === '60/40' ? 'bg-amber-100 text-amber-800' : 'bg-slate-100 text-slate-700'
                          }`}>
                            {st.regimenProporcion}
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-blue-800">
                          {st.totalDocentes}
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-slate-800">
                          {formatearHorasExactas(st.horasContratoTotal)}
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <span className={`px-1.5 py-0.5 rounded text-[10px] font-black ${
                            cumple8020 ? 'bg-emerald-50 text-emerald-800 border border-emerald-200' : 'bg-amber-50 text-amber-800 border border-amber-200'
                          }`}>
                            {st.calidadJuridica.porcentajeContrata}%
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-emerald-800">
                          {st.asistentes.totalAsistentes}
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-emerald-900">
                          {st.asistentes.totalHorasContrato}h
                        </td>
                        <td className="px-2 py-2.5 text-center font-bold text-purple-700">
                          {formatearHaExactas(st.horasAulaPedagogicasAsignadas)}
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono">
                          {formatearHorasExactas(st.financiamiento.sepTotal + st.asistentes.sepHoras)}
                        </td>
                        <td className="px-2 py-2.5 text-center font-mono">
                          {formatearHorasExactas(st.financiamiento.pieTotal + st.asistentes.pieHoras)}
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          {st.horasVacantesLibresTotal > 0 ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                              {formatearHorasExactas(st.horasVacantesLibresTotal)}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-[10px]">0h</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <span className={`px-2 py-0.5 rounded text-[11px] font-bold ${
                            st.coberturaCurricularPorcentaje >= 100
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-red-100 text-red-800'
                          }`}>
                            {st.coberturaCurricularPorcentaje}%
                          </span>
                        </td>
                        <td className="px-2 py-2.5 text-center">
                          <button
                            onClick={() => {
                              if (estReal) {
                                onSelectColegio(estReal);
                                setVistaModo('intra_escuela');
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[10px] font-bold transition-colors"
                            title="Ver desglose intra-escuela"
                          >
                            <span>Detalle</span>
                            <ArrowUpRight className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODO 2: PANORAMA INTRA-ESCUELA (FICHA ESCOLAR DETALLADA)                   */}
      {/* ========================================================================= */}
      {vistaModo === 'intra_escuela' && (
        <div className="space-y-6 animate-in fade-in duration-200">
          {/* Barra de Selección de Colegio Intra-Escuela */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-orange-700 flex items-center justify-center font-black text-base">
                🏫
              </div>
              <div>
                <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">Establecimiento Seleccionado</span>
                <div className="flex items-center gap-2">
                  <select
                    value={colegioActivo?.id || ''}
                    onChange={(e) => {
                      const est = colegios.find(c => c.id === e.target.value);
                      if (est) onSelectColegio(est);
                    }}
                    className="text-base font-bold text-slate-900 bg-transparent border-b border-slate-300 focus:outline-none focus:border-orange-500 pr-4"
                  >
                    {colegios.map(c => (
                      <option key={c.id} value={c.id}>
                        {c.nombre} (RBD {c.rbd} - {c.comuna})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {colegioActivo && (
              <div className="flex items-center gap-2 text-xs">
                <span className={`px-2.5 py-1 rounded-lg font-bold ${
                  colegioActivo.porcentajePrioritarios >= 80 ? 'bg-amber-100 text-amber-900 border border-amber-200' : 'bg-blue-100 text-blue-900 border border-blue-200'
                }`}>
                  Régimen {colegioActivo.porcentajePrioritarios >= 80 ? '60/40' : '65/35'} ({colegioActivo.porcentajePrioritarios}% Prioritarios SEP)
                </span>
                {onNavegarColegio && (
                  <button
                    onClick={() => onNavegarColegio(colegioActivo)}
                    className="px-3 py-1 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-xs font-bold shadow-xs transition-colors"
                  >
                    Ir al Espacio Escolar →
                  </button>
                )}
              </div>
            )}
          </div>

          {statsColegioActivo ? (
            <>
              {/* KPIs de la Escuela Activa */}
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Horas Contrato</span>
                  <div className="text-xl font-black text-slate-900 mt-1">
                    {statsColegioActivo.horasContratoTotal} <span className="text-xs font-bold text-slate-400">hrs</span>
                  </div>
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    {statsColegioActivo.totalDocentes} docentes planta
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                  <span className="text-[10px] font-bold text-slate-500 uppercase block">Regla 80/20</span>
                  <div className="text-lg font-black text-slate-900 mt-1">
                    {statsColegioActivo.calidadJuridica.porcentajeContrata}% <span className="text-xs font-normal text-slate-400">Contrata</span>
                  </div>
                  <span className="text-[11px] text-slate-500 mt-0.5 block">
                    Tit: {statsColegioActivo.calidadJuridica.titularesHoras}h • Con: {statsColegioActivo.calidadJuridica.contrataHoras}h
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-blue-200 bg-blue-50/20 shadow-sm">
                  <span className="text-[10px] font-bold text-blue-700 uppercase block">Aula Asignada</span>
                  <div className="text-xl font-black text-blue-900 mt-1">
                    {(() => {
                      const totalMin = Math.max(0, Math.round((Number(statsColegioActivo.horasAulaPedagogicasAsignadas) || 0) * 60));
                      const ent = Math.floor(totalMin / 60);
                      const rem = totalMin % 60;
                      return rem === 0 ? (
                        <>{ent.toLocaleString('es-CL')} <span className="text-xs font-bold text-blue-400">HA</span></>
                      ) : (
                        <>{formatearHaExactas(statsColegioActivo.horasAulaPedagogicasAsignadas)}</>
                      );
                    })()}
                  </div>
                  <span className="text-[11px] text-blue-700 mt-0.5 block font-semibold">
                    {formatearHorasExactas(statsColegioActivo.horasAulaCronologicasAsignadas)} cron. ({statsColegioActivo.porcentajeAula}%)
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-purple-200 bg-purple-50/20 shadow-sm">
                  <span className="text-[10px] font-bold text-purple-700 uppercase block">No Lectivo + Recreos</span>
                  <div className="text-xl font-black text-purple-900 mt-1">
                    {(() => {
                      const v = formatearValorHorasExactas(statsColegioActivo.horasNoLectivasCalculadas + statsColegioActivo.horasRecreoCalculadas);
                      return v.sufijo ? (
                        <>{v.texto} <span className="text-xs font-bold text-purple-400">{v.sufijo}</span></>
                      ) : v.texto;
                    })()}
                  </div>
                  <span className="text-[11px] text-purple-700 mt-0.5 block font-semibold">
                    HNL: {formatearHorasExactas(statsColegioActivo.horasNoLectivasCalculadas)} • Rec: {formatearHorasExactas(statsColegioActivo.horasRecreoCalculadas)}
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-emerald-200 bg-emerald-50/20 shadow-sm">
                  <span className="text-[10px] font-bold text-emerald-700 uppercase block">Asistentes Educación</span>
                  <div className="text-xl font-black text-emerald-900 mt-1">
                    {statsColegioActivo.asistentes.totalAsistentes} <span className="text-xs font-bold text-emerald-400">pers</span>
                  </div>
                  <span className="text-[11px] text-emerald-700 mt-0.5 block font-semibold">
                    {formatearHorasExactas(statsColegioActivo.asistentes.totalHorasContrato)} contratadas
                  </span>
                </div>

                <div className="bg-white p-4 rounded-xl border border-amber-200 bg-amber-50/20 shadow-sm" title="Horas de contrato formal pagadas a las que no se les ha asignado ninguna función en específico (ni aula, ni directivas, ni UTP, ni talleres).">
                  <span className="text-[10px] font-bold text-amber-700 uppercase block">Horas Holgura (Sin Función)</span>
                  <div className="text-xl font-black text-amber-900 mt-1">
                    {(() => {
                      const v = formatearValorHorasExactas(statsColegioActivo.horasVacantesLibresTotal);
                      return v.sufijo ? (
                        <>{v.texto} <span className="text-xs font-bold text-amber-400">{v.sufijo}</span></>
                      ) : v.texto;
                    })()}
                  </div>
                  <span className="text-[11px] text-amber-700 mt-0.5 block font-semibold">
                    {statsColegioActivo.porcentajeVacantes}% sin función asignada
                  </span>
                  <span className="text-[10px] text-amber-800/90 mt-1 block font-mono">
                    Contrata: {formatearHorasExactas(statsColegioActivo.indicadoresDecision.horasLibresContrata)} • Titular: {formatearHorasExactas(statsColegioActivo.indicadoresDecision.horasLibresTitular)}
                  </span>
                </div>
              </div>

              {(statsColegioActivo.indicadoresDecision.horasLibresContrata > 0 ||
                statsColegioActivo.indicadoresDecision.docentesSobreasignadosCount > 0 ||
                statsColegioActivo.indicadoresDecision.tieneDesajusteInterno) && (
                <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
                  <div className="flex items-center gap-2 font-semibold flex-wrap">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Alertas de decisión escolar:</span>
                    {statsColegioActivo.indicadoresDecision.horasLibresContrata > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 font-mono text-[11px]">
                        Contrata sin función: {formatearHorasExactas(statsColegioActivo.indicadoresDecision.horasLibresContrata)} ({statsColegioActivo.indicadoresDecision.docentesConLibresContrata} doc.)
                      </span>
                    )}
                    {statsColegioActivo.indicadoresDecision.tieneDesajusteInterno && (
                      <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-900 border border-sky-300 font-mono text-[11px]">
                        Desajuste interno: déficit {statsColegioActivo.deficitAulaCurricular} HA con holgura disponible
                      </span>
                    )}
                    {statsColegioActivo.indicadoresDecision.docentesSobreasignadosCount > 0 && (
                      <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-900 border border-rose-300 font-mono text-[11px]">
                        Sobreasignados: {statsColegioActivo.indicadoresDecision.docentesSobreasignadosCount} doc.
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* Medidor de Cuadre de Jornada Escolar Intra-Escuela */}
              <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b pb-2">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-2">
                    <Scale className="w-4 h-4 text-orange-600" />
                    Composición y Cuadre de la Jornada Docente ({statsColegioActivo.nombre})
                  </h3>
                  <span className="text-xs font-bold text-slate-500">
                    Minutos Contratados: {statsColegioActivo.minutosContratoTotal} min ({statsColegioActivo.horasContratoTotal} hrs)
                  </span>
                </div>

                <div className="w-full h-7 rounded-xl overflow-hidden flex shadow-inner bg-slate-100 p-0.5">
                  <div
                    style={{ width: `${Math.max(5, statsColegioActivo.porcentajeAula)}%` }}
                    className="bg-blue-600 h-full flex items-center justify-center text-[11px] font-black text-white px-2 transition-all first:rounded-l-lg"
                  >
                    Aula {statsColegioActivo.porcentajeAula}%
                  </div>
                  <div
                    style={{ width: `${Math.max(5, statsColegioActivo.porcentajeNoLectivo)}%` }}
                    className="bg-purple-600 h-full flex items-center justify-center text-[11px] font-black text-white px-2 transition-all"
                  >
                    No Lect. {statsColegioActivo.porcentajeNoLectivo}%
                  </div>
                  <div
                    style={{ width: `${Math.max(4, statsColegioActivo.porcentajeRecreo)}%` }}
                    className="bg-amber-500 h-full flex items-center justify-center text-[11px] font-black text-white px-2 transition-all"
                  >
                    Recreos {statsColegioActivo.porcentajeRecreo}%
                  </div>
                  <div
                    style={{ width: `${Math.max(3, statsColegioActivo.porcentajeInstitucional)}%` }}
                    className="bg-slate-400 h-full flex items-center justify-center text-[11px] font-black text-white px-2 transition-all"
                  >
                    Inst. {statsColegioActivo.porcentajeInstitucional}%
                  </div>
                  <div
                    style={{ width: `${Math.max(4, statsColegioActivo.porcentajeVacantes)}%` }}
                    className="bg-emerald-500 h-full flex items-center justify-center text-[11px] font-black text-white px-2 transition-all last:rounded-r-lg"
                  >
                    Libres {statsColegioActivo.porcentajeVacantes}%
                  </div>
                </div>

                {/* Desglose de Financiamiento Escolar */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                  <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs">
                    <span className="font-bold text-slate-700 block">Subvención General</span>
                    <div className="text-sm font-black text-slate-900 mt-0.5">
                      {statsColegioActivo.financiamiento.subvencionGeneralTotal + statsColegioActivo.asistentes.subvencionGeneralHoras} hrs
                    </div>
                    <span className="text-[10px] text-slate-500 font-mono">
                      Docentes: {statsColegioActivo.financiamiento.subvencionGeneralTotal}h • Asistentes: {statsColegioActivo.asistentes.subvencionGeneralHoras}h
                    </span>
                  </div>

                  <div className="bg-purple-50/50 p-3 rounded-xl border border-purple-200 text-xs">
                    <span className="font-bold text-purple-900 block">SEP</span>
                    <div className="text-sm font-black text-purple-900 mt-0.5">
                      {statsColegioActivo.financiamiento.sepTotal + statsColegioActivo.asistentes.sepHoras} hrs
                    </div>
                    <span className="text-[10px] text-purple-700 font-mono">
                      Docentes: {statsColegioActivo.financiamiento.sepTotal}h • Asistentes: {statsColegioActivo.asistentes.sepHoras}h
                    </span>
                  </div>

                  <div className="bg-blue-50/50 p-3 rounded-xl border border-blue-200 text-xs">
                    <span className="font-bold text-blue-900 block">PIE</span>
                    <div className="text-sm font-black text-blue-900 mt-0.5">
                      {statsColegioActivo.financiamiento.pieTotal + statsColegioActivo.asistentes.pieHoras} hrs
                    </div>
                    <span className="text-[10px] text-blue-700 font-mono">
                      Docentes: {statsColegioActivo.financiamiento.pieTotal}h • Asistentes: {statsColegioActivo.asistentes.pieHoras}h
                    </span>
                  </div>
                </div>
              </div>

              {/* Nómina Detallada Docente */}
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-4 space-y-3">
                <div className="border-b pb-2 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                      <GraduationCap className="w-4 h-4 text-blue-600" />
                      Nómina de Planta Docente ({statsColegioActivo.desgloseDocentes.length} funcionarios)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Desglose individual de calidad jurídica, horas de aula, no lectivo, recreos y holgura horaria.
                    </p>
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs text-slate-600">
                    <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[11px] border-b">
                      <tr>
                        <th className="px-3 py-2.5">Funcionario</th>
                        <th className="px-2 py-2.5">Calidad Jurídica</th>
                        <th className="px-2 py-2.5 text-center">Horas Contrato</th>
                        <th className="px-2 py-2.5 text-center text-blue-700">Aula (HA)</th>
                        <th className="px-2 py-2.5 text-center text-purple-700">No Lectivo</th>
                        <th className="px-2 py-2.5 text-center text-amber-700">Recreos</th>
                        <th className="px-2 py-2.5 text-center text-emerald-700">Colab.</th>
                        <th className="px-2 py-2.5 text-center">SEP</th>
                        <th className="px-2 py-2.5 text-center">PIE</th>
                        <th className="px-2 py-2.5 text-center">Subv. Gral</th>
                        <th className="px-2 py-2.5 text-center text-amber-700" title="Horas de contrato pagadas a las que no se les ha asignado ninguna función (ni aula, ni directivas, ni UTP, ni talleres). Disponibles para asignación.">Horas Holgura</th>
                        <th className="px-2 py-2.5 text-center">Estado</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {statsColegioActivo.desgloseDocentes.map(d => (
                        <tr key={d.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-3 py-2.5 font-bold text-slate-900">
                            {d.nombreCompleto}
                            <span className="block text-[10px] text-slate-400 font-mono font-normal">{d.run}</span>
                          </td>
                          <td className="px-2 py-2.5">
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                              d.calidadJuridica === 'TITULAR'
                                ? 'bg-blue-100 text-blue-800'
                                : d.calidadJuridica === 'POSTULANDO_A_TITULARIDAD'
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}>
                              {d.calidadJuridica}
                            </span>
                          </td>
                          <td className="px-2 py-2.5 text-center font-bold text-slate-800">{formatearHorasExactas(d.horasContrato)}</td>
                          <td className="px-2 py-2.5 text-center font-bold text-blue-700">{formatearHaExactas(d.horasAulaPedagogicas)}</td>
                          <td className="px-2 py-2.5 text-center font-semibold text-purple-700">{formatearHorasExactas(d.horasNoLectivas)}</td>
                          <td className="px-2 py-2.5 text-center font-semibold text-amber-700">{formatearHorasExactas(d.horasRecreo)}</td>
                          <td className="px-2 py-2.5 text-center font-semibold text-emerald-700">{formatearHorasExactas(d.horasColaborativo)}</td>
                          <td className="px-2 py-2.5 text-center font-mono">{formatearHorasExactas(d.horasSep)}</td>
                          <td className="px-2 py-2.5 text-center font-mono">{formatearHorasExactas(d.horasPie)}</td>
                          <td className="px-2 py-2.5 text-center font-mono">{formatearHorasExactas(d.horasSubvGeneral)}</td>
                          <td className="px-2 py-2.5 text-center">
                            {d.horasLibresDocente > 0 ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-black bg-amber-50 text-amber-800 border border-amber-200" title={`Docente tiene ${formatearHorasExactas(d.horasLibresDocente)} libres sin función asignada`}>
                                +{formatearHorasExactas(d.horasLibresDocente)} libres
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px]">0h (Completo)</span>
                            )}
                          </td>
                          <td className="px-2 py-2.5 text-center">
                            {d.estaSobreasignado ? (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-red-100 text-red-800">
                                Sobreasignado
                              </span>
                            ) : (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-100 text-emerald-800">
                                Conforme
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Nómina Detallada de Asistentes de la Educación */}
              {statsColegioActivo.asistentes.totalAsistentes > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden p-4 space-y-3">
                  <div className="border-b pb-2 flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold text-slate-800 flex items-center gap-2">
                        <Briefcase className="w-4 h-4 text-emerald-600" />
                        Nómina de Asistentes de la Educación ({statsColegioActivo.asistentes.totalAsistentes} funcionarios)
                      </h3>
                      <p className="text-xs text-slate-500">
                        Personal regido por Ley 21.109: Profesionales, Técnicos, Administrativos y Auxiliares de Servicio.
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs text-slate-600">
                      <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[11px] border-b">
                        <tr>
                          <th className="px-3 py-2.5">Funcionario</th>
                          <th className="px-2 py-2.5">Cargo / Función</th>
                          <th className="px-2 py-2.5 text-center">Estamento</th>
                          <th className="px-2 py-2.5 text-center">Horas Contrato</th>
                          <th className="px-2 py-2.5 text-center">Subv. General</th>
                          <th className="px-2 py-2.5 text-center">SEP</th>
                          <th className="px-2 py-2.5 text-center">PIE</th>
                          <th className="px-2 py-2.5 text-center">Clasificación Operativa</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {statsColegioActivo.asistentes.desglose.map(a => (
                          <tr key={a.id} className="hover:bg-slate-50 transition-colors">
                            <td className="px-3 py-2.5 font-bold text-slate-900">
                              {a.nombres} {a.apellidos}
                              <span className="block text-[10px] text-slate-400 font-mono font-normal">{a.run}</span>
                            </td>
                            <td className="px-2 py-2.5 font-semibold text-slate-800">{a.cargoFuncion}</td>
                            <td className="px-2 py-2.5 text-center">
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-800">
                                {a.estamento}
                              </span>
                            </td>
                            <td className="px-2 py-2.5 text-center font-bold text-slate-900">{a.horasContrato}h</td>
                            <td className="px-2 py-2.5 text-center font-mono">
                              {(Number(a.horasSubvencionGeneralIndefinido) || 0) + (Number(a.horasSubvencionGeneralPlazoFijo) || 0)}h
                            </td>
                            <td className="px-2 py-2.5 text-center font-mono">
                              {(Number(a.horasSepIndefinido) || 0) + (Number(a.horasSepPlazoFijo) || 0)}h
                            </td>
                            <td className="px-2 py-2.5 text-center font-mono">
                              {(Number(a.horasPieIndefinido) || 0) + (Number(a.horasPiePlazoFijo) || 0)}h
                            </td>
                            <td className="px-2 py-2.5 text-center">
                              {a.esDuplaPsicosocial && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-purple-100 text-purple-800 mr-1">
                                  Dupla
                                </span>
                              )}
                              {a.esEquipoPie && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-800 mr-1">
                                  PIE
                                </span>
                              )}
                              {a.esAuxiliarServicio && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                                  Aseo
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
            </>
          ) : (
            <div className="p-8 text-center bg-white rounded-2xl border border-slate-200 text-slate-500">
              Selecciona un establecimiento escolar para ver su ficha y auditoría intra-escuela.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
