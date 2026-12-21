import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  Play,
  Scale,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  UserCheck,
  Wand2
} from 'lucide-react';
import {
  AsignacionHoraria,
  CursoSae,
  Docente,
  Establecimiento
} from '../../types';
import {
  AjusteContratoContrataSugerido,
  calcularPlanOptimizacionHoras,
  PropuestaReasignacionHoras
} from '../../services/optimizadorHorasService';

interface OptimizadorHorasPanelProps {
  colegio: Establecimiento;
  cursos: CursoSae[];
  docentes: Docente[];
  asignaciones: AsignacionHoraria[];
  todosLosDocentes?: Docente[];
  todosLosColegios?: Establecimiento[];
  todasLasAsignaciones?: AsignacionHoraria[];
  todosLosCursos?: CursoSae[];
  puedeEditar?: boolean;
  onGuardarAsignacion?: (asig: AsignacionHoraria) => Promise<void> | void;
  onGuardarAsignacionesBatch?: (asigs: AsignacionHoraria[]) => Promise<void> | void;
  onGuardarDocente?: (docente: Docente) => Promise<void> | void;
}

function fmtHrs(horas: number): string {
  const signo = horas < 0 ? '-' : '';
  const totalMin = Math.round(Math.abs(Number(horas) || 0) * 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return m === 0 ? `${signo}${h.toLocaleString('es-CL')}h` : `${signo}${h.toLocaleString('es-CL')}h ${m}m`;
}

export const OptimizadorHorasPanel: React.FC<OptimizadorHorasPanelProps> = ({
  colegio,
  cursos,
  docentes,
  asignaciones,
  todosLosDocentes = [],
  todosLosColegios = [],
  todasLasAsignaciones,
  todosLosCursos = [],
  puedeEditar = true,
  onGuardarAsignacion,
  onGuardarAsignacionesBatch,
  onGuardarDocente
}) => {
  const [incluirPostulando, setIncluirPostulando] = useState<boolean>(true);
  const [incluirTalleresJec, setIncluirTalleresJec] = useState<boolean>(false);
  const [soloCoincidenciaAlta, setSoloCoincidenciaAlta] = useState<boolean>(false);
  const [idsSeleccionados, setIdsSeleccionados] = useState<Set<string>>(new Set());
  const [aplicando, setAplicando] = useState<boolean>(false);
  const [ajustandoDocId, setAjustandoDocId] = useState<string | null>(null);
  const [confirmandoAjuste, setConfirmandoAjuste] = useState<AjusteContratoContrataSugerido | null>(null);
  const [mostrarSinCalce, setMostrarSinCalce] = useState<boolean>(false);

  const plan = useMemo(() => {
    return calcularPlanOptimizacionHoras({
      colegio,
      cursos,
      docentes,
      asignaciones,
      todosLosDocentes,
      todosLosColegios,
      todasLasAsignaciones,
      todosLosCursos,
      opciones: {
        incluirPostulandoTitularidad: incluirPostulando,
        incluirTalleresJec,
        soloCoincidenciaAlta
      }
    });
  }, [
    colegio,
    cursos,
    docentes,
    asignaciones,
    todosLosDocentes,
    todosLosColegios,
    todasLasAsignaciones,
    todosLosCursos,
    incluirPostulando,
    incluirTalleresJec,
    soloCoincidenciaAlta
  ]);

  // Seleccionar automáticamente todas las propuestas válidas sin confirmación obligatoria al recalcular el plan
  useEffect(() => {
    setIdsSeleccionados(
      new Set(
        plan.propuestas
          .filter(p => !p.requiereConfirmacionPedagogica)
          .map(p => p.id)
      )
    );
  }, [plan.propuestas]);

  const propuestasSeleccionadas = useMemo(
    () => plan.propuestas.filter(p => idsSeleccionados.has(p.id)),
    [plan.propuestas, idsSeleccionados]
  );

  const impactoSeleccion = useMemo(() => {
    let minAbsorbidos = 0;
    let minLiberados = 0;
    for (const p of propuestasSeleccionadas) {
      minAbsorbidos += Math.round(p.horasAbsorbidasReceptor * 60);
      minLiberados += Math.round(p.horasLiberadasDonante * 60);
    }
    return {
      cantidad: propuestasSeleccionadas.length,
      horasAbsorbidas: Number((minAbsorbidos / 60).toFixed(2)),
      horasLiberadas: Number((minLiberados / 60).toFixed(2))
    };
  }, [propuestasSeleccionadas]);

  const toggleSeleccion = (id: string) => {
    setIdsSeleccionados(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleTodas = () => {
    if (idsSeleccionados.size === plan.propuestas.length) {
      setIdsSeleccionados(new Set());
    } else {
      setIdsSeleccionados(new Set(plan.propuestas.map(p => p.id)));
    }
  };

  const handleAplicarBatch = async (items: PropuestaReasignacionHoras[]) => {
    if (!puedeEditar || items.length === 0 || aplicando) return;
    setAplicando(true);
    try {
      const batch = items.map(p => p.asignacionActualizada);
      if (onGuardarAsignacionesBatch) {
        await onGuardarAsignacionesBatch(batch);
      } else if (onGuardarAsignacion) {
        for (const asig of batch) {
          await onGuardarAsignacion(asig);
        }
      }
    } finally {
      setAplicando(false);
    }
  };

  const handleConfirmarAjusteContrato = async () => {
    if (!confirmandoAjuste || !onGuardarDocente || !puedeEditar) return;
    const aj = confirmandoAjuste;
    setAjustandoDocId(aj.docenteId);
    try {
      const docOriginal = aj.docente;
      const esCeroTotal = aj.nuevoContratoSugerido <= 0;
      const actualizado: Docente = {
        ...docOriginal,
        horasContrato: aj.nuevoContratoSugerido,
        horasSubvencionGeneralContrata: aj.propuestaSubvGenContrata,
        horasSepContrata: aj.propuestaSepContrata,
        horasPieContrata: aj.propuestaPieContrata,
        ...(esCeroTotal ? { propuestaGdp: 'No Continuidad' } : {})
      };
      await onGuardarDocente(actualizado);
      setConfirmandoAjuste(null);
    } finally {
      setAjustandoDocId(null);
    }
  };

  const puedeGuardarAsig = Boolean(puedeEditar && (onGuardarAsignacionesBatch || onGuardarAsignacion));

  return (
    <div className="space-y-5">
      {/* Cabecera del Optimizador y Controles de Simulación */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="p-2.5 rounded-xl bg-amber-100 text-amber-700 shrink-0">
            <Wand2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 flex items-center gap-2 flex-wrap">
              <span>Optimizador Normativo de Horas ({colegio.nombre})</span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                Ley 20.903 • Art. 69 • DTO 306 • SEP/PIE
              </span>
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Simula y propone traslados de asignaciones desde docentes a Contrata/Reemplazo hacia Titulares y Postulantes con holgura disponible, sin generar sobreasignaciones ni improcedencias.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
          <span className="font-bold text-slate-600 flex items-center gap-1">
            <SlidersHorizontal className="w-3.5 h-3.5" /> Reglas:
          </span>

          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={incluirPostulando}
              onChange={e => setIncluirPostulando(e.target.checked)}
              className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>Incluir Postulando a Titularidad</span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={incluirTalleresJec}
              onChange={e => setIncluirTalleresJec(e.target.checked)}
              className="rounded border-slate-300 text-amber-600 focus:ring-amber-500"
            />
            <span>Incluir Talleres JEC</span>
          </label>

          <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={soloCoincidenciaAlta}
              onChange={e => setSoloCoincidenciaAlta(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Solo especialidad exacta/afín (≥75%)</span>
          </label>
        </div>
      </div>

      {/* Banner de Alerta Territorial: Docentes Multi-Escuela Bloqueados (>44h o Sobreasignados en otro colegio) */}
      {plan.resumen.docentesBloqueadosTerritorialCount > 0 && (
        <div className="bg-rose-50 border border-rose-300 rounded-2xl p-4 text-rose-950 space-y-2.5 shadow-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="text-xs font-black uppercase tracking-wide text-rose-900">
                {plan.resumen.docentesBloqueadosTerritorialCount} docente(s) multi-escuela bloqueado(s) como receptor ({fmtHrs(plan.resumen.holguraBloqueadaTerritorial)} locales no asignables)
              </div>
              <p className="text-xs text-rose-800 mt-0.5">
                Aunque muestran holgura local en este establecimiento, se excluyen del optimizador para evitar agravar infracciones al tope legal SLEP de 44h o sobreasignaciones en otra escuela.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pl-7">
            {plan.holgurasNoAbsorbibles
              .filter(h => h.tipoBloqueo === 'EXCESO_44H' || h.tipoBloqueo === 'SOBREASIGNADO_OTRA_ESCUELA')
              .map(h => (
                <div
                  key={h.docenteId}
                  className="bg-white/90 border border-rose-200 rounded-xl px-3 py-1.5 text-[11px] flex flex-wrap items-center gap-2"
                >
                  <span className="font-bold text-rose-950">{h.nombreCompleto}</span>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-black bg-rose-100 text-rose-800">
                    {h.tipoBloqueo === 'EXCESO_44H'
                      ? `Total SLEP: ${h.horasTotalesSlep}h (+${h.excesoHorasSlep}h)`
                      : 'Sobreasignado en otro colegio'}
                  </span>
                  {h.otrasEscuelas?.map(o => (
                    <span
                      key={`${h.docenteId}-${o.nombreColegio}`}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 font-mono text-[10px]"
                    >
                      <Building2 className="w-3 h-3 text-slate-500" />
                      {o.nombreColegio}: {o.horasContrato}h
                      {o.esSobreasignadoLocal ? ' (Sobreasig.)' : ''}
                    </span>
                  ))}
                  <span className="text-[10px] font-mono text-rose-700 font-semibold">
                    +{fmtHrs(h.horasLibresRestantes)} locales bloqueadas
                  </span>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* 4 Tarjetas KPI Antes vs Después */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-4 rounded-2xl border border-blue-200 bg-blue-50/20 shadow-sm">
          <span className="text-[10px] font-bold text-blue-800 uppercase tracking-wider block">
            Holgura Titular / Postulando
          </span>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono">
            <span className="text-xl font-black text-slate-500 line-through">
              {fmtHrs(plan.resumen.holguraReceptoresAntes)}
            </span>
            <ArrowRight className="w-4 h-4 text-blue-600 shrink-0" />
            <span className="text-2xl font-black text-blue-900">
              {fmtHrs(plan.resumen.holguraReceptoresDespues)}
            </span>
          </div>
          <span className="text-[11px] text-blue-800 font-semibold mt-1 block">
            Absorción proyectada: <strong className="font-mono">{fmtHrs(plan.resumen.horasAbsorbidasReceptores)}</strong>
          </span>
          {plan.resumen.holguraBloqueadaTerritorial > 0 && (
            <span className="text-[10px] text-rose-700 font-bold mt-0.5 block font-mono">
              (+{fmtHrs(plan.resumen.holguraBloqueadaTerritorial)} locales bloqueadas por &gt;44h SLEP)
            </span>
          )}
        </div>

        <div className="bg-white p-4 rounded-2xl border-2 border-amber-300 bg-amber-50/30 shadow-sm">
          <span className="text-[10px] font-black text-amber-800 uppercase tracking-wider block">
            Horas Contrata Liberables
          </span>
          <div className="text-2xl font-black font-mono text-amber-950 mt-1.5">
            {fmtHrs(plan.resumen.horasContrataReduciblesTotal)}
          </div>
          <span className="text-[11px] text-amber-900 font-semibold mt-1 block">
            Por reasignación: <strong className="font-mono">{fmtHrs(plan.resumen.horasContrataLiberadasPorReasignacion)}</strong> • {plan.resumen.contratosContrataLiberadosCompletos} contrato(s) completo(s)
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-emerald-200 bg-emerald-50/20 shadow-sm">
          <span className="text-[10px] font-bold text-emerald-800 uppercase tracking-wider block">
            Proyección Regla 80/20
          </span>
          <div className="mt-1.5 flex items-baseline gap-2 font-mono">
            <span className="text-xl font-black text-slate-600">
              {plan.resumen.porcentajeContrataActual}%
            </span>
            <ArrowRight className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className={`text-2xl font-black ${
              plan.resumen.porcentajeContrataProyectado <= 20 ? 'text-emerald-700' : 'text-amber-700'
            }`}>
              {plan.resumen.porcentajeContrataProyectado}%
            </span>
          </div>
          <span className="text-[11px] text-emerald-800 font-semibold mt-1 block">
            Contrata: {fmtHrs(plan.resumen.horasContrataAntes)} → {fmtHrs(plan.resumen.horasContrataProyectado)}
          </span>
        </div>

        <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
          <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
            Selección Actual a Aplicar
          </span>
          <div className="text-2xl font-black font-mono text-slate-900 mt-1.5">
            {impactoSeleccion.cantidad} <span className="text-xs font-sans font-bold text-slate-500">movimientos</span>
          </div>
          <span className="text-[11px] text-slate-600 font-semibold mt-1 block font-mono">
            Absorbe {fmtHrs(impactoSeleccion.horasAbsorbidas)} • Libera {fmtHrs(impactoSeleccion.horasLiberadas)}
          </span>
        </div>
      </div>

      {/* Tabla 1: Propuestas de Reasignación de Asignaciones */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h4 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600" />
              Propuestas de Reasignación Curricular ({plan.propuestas.length})
            </h4>
            <p className="text-xs text-slate-500">
              Cada propuesta está pre-validada mediante simulación completa post-movimiento en receptor y donante.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {plan.propuestas.length > 0 && puedeGuardarAsig && (
              <button
                type="button"
                disabled={impactoSeleccion.cantidad === 0 || aplicando}
                onClick={() => handleAplicarBatch(propuestasSeleccionadas)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>
                  {aplicando
                    ? 'Aplicando cambios...'
                    : `Aplicar seleccionadas (${impactoSeleccion.cantidad})`}
                </span>
              </button>
            )}
          </div>
        </div>

        {plan.propuestas.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-500" />
            <span className="font-bold text-slate-700 text-sm">
              No hay reasignaciones automáticas pendientes con los criterios actuales.
            </span>
            <span className="max-w-lg">
              Esto ocurre cuando los docentes Titulares/Postulantes no tienen holgura disponible, no hay horas a Contrata compatibles por especialidad/nivel o ya se alcanzó el límite normativo (Art. 69 / financiamiento SEP-PIE).
            </span>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[420px]">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[11px] border-b sticky top-0 z-10">
                <tr>
                  <th className="px-3 py-2.5 text-center w-9">
                    <input
                      type="checkbox"
                      checked={idsSeleccionados.size === plan.propuestas.length && plan.propuestas.length > 0}
                      onChange={toggleTodas}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      title="Seleccionar o deseleccionar todas"
                    />
                  </th>
                  <th className="px-2 py-2.5">Asignatura &amp; Curso</th>
                  <th className="px-2 py-2.5 text-center">HA</th>
                  <th className="px-2 py-2.5">Donante (Contrata)</th>
                  <th className="px-2 py-2.5">Receptor (Titular / Post.)</th>
                  <th className="px-2 py-2.5 text-center">Calce</th>
                  <th className="px-2 py-2.5 text-center">Impacto</th>
                  <th className="px-2 py-2.5 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {plan.propuestas.map(p => {
                  const checked = idsSeleccionados.has(p.id);
                  return (
                    <tr
                      key={p.id}
                      className={`transition-colors ${
                        checked ? 'bg-blue-50/30 hover:bg-blue-50/50' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className="px-3 py-2.5 text-center">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSeleccion(p.id)}
                          className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                        />
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                          <span>{p.asignatura}</span>
                          {p.esPie && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-purple-100 text-purple-800">
                              PIE
                            </span>
                          )}
                          {p.esSep && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-sky-100 text-sky-800">
                              SEP
                            </span>
                          )}
                          {p.esTallerJec && (
                            <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-800">
                              JEC
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500">{p.cursoNombre}</div>
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono font-black text-blue-800">
                        {p.horasPedagogicasAula} HA
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="font-semibold text-slate-900 flex items-center gap-1 flex-wrap">
                          <span>{p.donanteNombre}</span>
                          {p.saneaExcesoTerritorialDonante && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200"
                              title={`Libera horas de un contrato que excede 44h en el SLEP (${p.donanteHorasTotalesSlep}h, +${p.donanteExceso44h}h).`}
                            >
                              Sanea &gt;44h SLEP
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {p.donanteCalidad} • {fmtHrs(p.donanteComprometidasAntes)} → {fmtHrs(p.donanteComprometidasDespues)}
                        </div>
                        {p.donanteOtrasEscuelas && p.donanteOtrasEscuelas.length > 0 && (
                          <div className="text-[9px] text-rose-700 font-mono mt-0.5">
                            También en: {p.donanteOtrasEscuelas.map(o => `${o.nombreColegio} (${o.horasContrato}h)`).join(', ')}
                          </div>
                        )}
                      </td>
                      <td className="px-2 py-2.5">
                        <div className="font-semibold text-slate-900 flex items-center gap-1 flex-wrap">
                          <span>{p.receptorNombre}</span>
                          {p.advertenciaTerritorial44h && (
                            <span
                              className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-rose-100 text-rose-800"
                              title="El receptor presenta alerta territorial multi-escuela (>44h o sobreasignación en otro establecimiento)."
                            >
                              <ShieldAlert className="w-2.5 h-2.5" /> &gt;44h SLEP
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-slate-500 font-mono">
                          {p.receptorCalidad === 'POSTULANDO_A_TITULARIDAD' ? 'Post. Titularidad' : 'Titular'} • Libres: {fmtHrs(p.receptorLibresAntes)} → {fmtHrs(p.receptorLibresDespues)}
                        </div>
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        <span
                          title={p.compatibilidadMotivo}
                          className={`px-2 py-0.5 rounded-full text-[10px] font-black cursor-help ${
                            p.compatibilidadPuntaje >= 90
                              ? 'bg-emerald-100 text-emerald-800'
                              : p.compatibilidadPuntaje >= 75
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {p.compatibilidadPuntaje}%
                        </span>
                        {p.requiereConfirmacionPedagogica && (
                          <span className="block text-[9px] text-amber-700 font-semibold mt-0.5">
                            Confirmar taller
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-center font-mono text-[11px]">
                        <div className="font-bold text-amber-800">-{fmtHrs(p.horasLiberadasDonante)} Con</div>
                        <div className="text-[10px] text-blue-700">+{fmtHrs(p.horasAbsorbidasReceptor)} Tit</div>
                        {p.liberaContratoContrataCompleto && (
                          <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800">
                            Libera 100%
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-center">
                        {puedeGuardarAsig ? (
                          <button
                            type="button"
                            disabled={aplicando}
                            onClick={() => handleAplicarBatch([p])}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 hover:bg-blue-600 text-slate-700 hover:text-white transition-colors disabled:opacity-50"
                          >
                            Aplicar
                          </button>
                        ) : (
                          <span className="text-[10px] text-slate-400">Solo lectura</span>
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

      {/* Tabla 2: Ajuste de Contratos Contrata Sugeridos */}
      {plan.ajustesContratoSugeridos.length > 0 && (
        <div className="bg-white rounded-2xl border border-amber-200 shadow-sm overflow-hidden">
          <div className="p-4 border-b border-amber-100 bg-amber-50/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold text-amber-950 flex items-center gap-2">
                <Scale className="w-4 h-4 text-amber-600" />
                Ajuste de Contratos a Contrata Sugeridos ({plan.ajustesContratoSugeridos.length})
              </h4>
              <p className="text-xs text-amber-800">
                Horas a Contrata que quedan sin carga tras las reasignaciones (o ya sin función) y pueden reducirse sin afectar carga ni horas titulares.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[11px] border-b">
                <tr>
                  <th className="px-3 py-2.5">Docente</th>
                  <th className="px-2 py-2.5 text-center">Calidad</th>
                  <th className="px-2 py-2.5 text-center">Contrato Actual</th>
                  <th className="px-2 py-2.5 text-center">Carga Proyectada</th>
                  <th className="px-2 py-2.5 text-center text-emerald-800">Nuevo Contrato Sugerido</th>
                  <th className="px-2 py-2.5 text-center text-amber-800">Ahorro Contrata</th>
                  <th className="px-2 py-2.5 text-center">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {plan.ajustesContratoSugeridos.map(aj => (
                  <tr key={aj.docenteId} className="hover:bg-slate-50">
                    <td className="px-3 py-2.5">
                      <div className="font-bold text-slate-900 flex items-center gap-1.5 flex-wrap">
                        <span>{aj.nombreCompleto}</span>
                        {aj.saneaExceso44h && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
                            Sanea &gt;44h SLEP
                          </span>
                        )}
                        {!aj.saneaExceso44h && aj.excedeLimite44hAntes && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                            Sigue &gt;44h ({aj.horasTotalesSlepProyectado}h)
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">{aj.run}</div>
                      {aj.otrasEscuelas.length > 0 && (
                        <div className="text-[10px] text-slate-600 font-mono mt-0.5 flex items-center gap-1 flex-wrap">
                          <Building2 className="w-3 h-3 text-slate-400" />
                          <span>
                            {aj.otrasEscuelas.map(o => `${o.nombreColegio}: ${o.horasContrato}h`).join(' • ')}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700">
                        {aj.calidadJuridica}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono font-bold text-slate-800">
                      {fmtHrs(aj.horasContratoActual)}
                      {aj.horasTitularPiso > 0 && (
                        <span className="block text-[10px] font-normal text-indigo-700">
                          Piso Titular: {fmtHrs(aj.horasTitularPiso)}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono text-slate-700">
                      {fmtHrs(aj.horasComprometidasDespues)}
                    </td>
                    <td className="px-2 py-2.5 text-center font-mono font-black text-emerald-800">
                      {fmtHrs(aj.nuevoContratoSugerido)}
                      {aj.liberaContratoCompleto && (
                        <span className="block text-[10px] font-bold text-emerald-700">
                          (0h / No Continuidad)
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-mono font-black bg-amber-100 text-amber-900 border border-amber-300">
                        -{fmtHrs(aj.horasContrataReducibles)}
                      </span>
                    </td>
                    <td className="px-2 py-2.5 text-center">
                      {puedeEditar && onGuardarDocente ? (
                        <button
                          type="button"
                          disabled={ajustandoDocId === aj.docenteId}
                          onClick={() => setConfirmandoAjuste(aj)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-600 hover:bg-amber-700 text-white transition-colors disabled:opacity-50"
                        >
                          <UserCheck className="w-3 h-3" />
                          <span>Ajustar contrato</span>
                        </button>
                      ) : (
                        <span className="text-[10px] text-slate-400">Solo lectura</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Sección Colapsable: Holguras Titulares sin Calce Automático */}
      {plan.holgurasNoAbsorbibles.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <button
            type="button"
            onClick={() => setMostrarSinCalce(v => !v)}
            className="w-full px-4 py-3 flex items-center justify-between text-xs font-bold text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Info className="w-4 h-4 text-slate-500" />
              Holguras Titulares/Postulantes sin calce automático ({plan.holgurasNoAbsorbibles.length} docentes)
            </span>
            {mostrarSinCalce ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>

          {mostrarSinCalce && (
            <div className="border-t border-slate-200 divide-y divide-slate-100">
              {plan.holgurasNoAbsorbibles.map(item => {
                const esBloqueoCritico = item.tipoBloqueo === 'EXCESO_44H' || item.tipoBloqueo === 'SOBREASIGNADO_OTRA_ESCUELA';
                const esArt69Terr = item.tipoBloqueo === 'ART_69_TERRITORIAL';
                return (
                  <div
                    key={item.docenteId}
                    className={`px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                      esBloqueoCritico ? 'bg-rose-50/40' : ''
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-slate-900">{item.nombreCompleto}</span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          ({item.calidadJuridica} • {fmtHrs(item.horasContrato)})
                        </span>
                        {item.tipoBloqueo === 'EXCESO_44H' && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-rose-100 text-rose-800 border border-rose-200">
                            Excede 44h SLEP ({item.horasTotalesSlep}h)
                          </span>
                        )}
                        {item.tipoBloqueo === 'SOBREASIGNADO_OTRA_ESCUELA' && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-amber-100 text-amber-900 border border-amber-300">
                            Sobreasignado en otra escuela
                          </span>
                        )}
                        {esArt69Terr && (
                          <span className="px-1.5 py-0.5 rounded-full text-[9px] font-black bg-indigo-100 text-indigo-800 border border-indigo-200">
                            Art. 69 Multi-Escuela
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">{item.motivoPrincipal}</div>
                      {item.otrasEscuelas && item.otrasEscuelas.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {item.otrasEscuelas.map(o => (
                            <span
                              key={`${item.docenteId}-${o.nombreColegio}`}
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono border ${
                                o.esSobreasignadoLocal
                                  ? 'bg-rose-100 text-rose-900 border-rose-300'
                                  : 'bg-white text-slate-700 border-slate-200'
                              }`}
                            >
                              <Building2 className="w-3 h-3" />
                              {o.nombreColegio}: {o.horasContrato}h
                              {o.esSobreasignadoLocal ? ' (Sobreasig.)' : ''}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-mono font-bold shrink-0 ${
                      esBloqueoCritico
                        ? 'bg-rose-100 text-rose-800 border border-rose-200'
                        : 'bg-slate-100 text-slate-800'
                    }`}>
                      {esBloqueoCritico ? `${fmtHrs(item.horasLibresRestantes)} bloqueadas` : `${fmtHrs(item.horasLibresRestantes)} libres`}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal de Confirmación Explícita para Ajuste Contractual */}
      {confirmandoAjuste && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl max-w-md w-full p-5 space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2 rounded-xl bg-amber-100 text-amber-700 shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-sm font-black text-slate-900">
                  Confirmar ajuste de contrato a Contrata
                </h4>
                <p className="text-xs text-slate-600 mt-1">
                  Se actualizará la ficha de <strong>{confirmandoAjuste.nombreCompleto}</strong> ({confirmandoAjuste.run}):
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-3 text-xs space-y-1.5 font-mono">
              <div className="flex justify-between">
                <span className="text-slate-600">Contrato actual:</span>
                <strong>{fmtHrs(confirmandoAjuste.horasContratoActual)}</strong>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Nuevo contrato sugerido:</span>
                <strong className="text-emerald-700">{fmtHrs(confirmandoAjuste.nuevoContratoSugerido)}</strong>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-1.5">
                <span className="text-amber-800">Reducción Contrata:</span>
                <strong className="text-amber-900">-{fmtHrs(confirmandoAjuste.horasContrataReducibles)}</strong>
              </div>
              {confirmandoAjuste.liberaContratoCompleto && (
                <div className="text-[11px] font-sans text-amber-800 pt-1">
                  Al quedar en 0 horas se marcará propuesta GDP como <strong>No Continuidad</strong>.
                </div>
              )}
            </div>

            {plan.propuestas.some(p => p.donanteId === confirmandoAjuste.docenteId) && (
              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                <Clock className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>
                  Aún existen propuestas de reasignación pendientes para este docente. Si ajustas el contrato antes de aplicarlas, solo se recomienda reducir hasta su carga actual ({fmtHrs(confirmandoAjuste.horasComprometidasAntes)}).
                </span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmandoAjuste(null)}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={ajustandoDocId === confirmandoAjuste.docenteId}
                onClick={handleConfirmarAjusteContrato}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-600 hover:bg-amber-700 text-white shadow-xs transition-colors disabled:opacity-50"
              >
                {ajustandoDocId === confirmandoAjuste.docenteId ? 'Guardando...' : 'Confirmar ajuste'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
