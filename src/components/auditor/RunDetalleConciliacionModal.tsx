import React from 'react';
import { X, AlertTriangle, FileSpreadsheet, Database, CheckCircle2 } from 'lucide-react';
import {
  ETIQUETAS_FINANCIAMIENTO,
  type ClasificacionRegistroSaas,
  type FilaContratoExcel
} from '../../types/auditorConciliacionTypes';

interface RunDetalleConciliacionModalProps {
  isOpen: boolean;
  onClose: () => void;
  runNormalizado: string;
  nombre: string;
  filasExcel: FilaContratoExcel[];
  registrosSaasDocentes: ClasificacionRegistroSaas[];
  registrosSaasAsistentes: ClasificacionRegistroSaas[];
}

export const RunDetalleConciliacionModal: React.FC<RunDetalleConciliacionModalProps> = ({
  isOpen,
  onClose,
  runNormalizado,
  nombre,
  filasExcel,
  registrosSaasDocentes,
  registrosSaasAsistentes
}) => {
  if (!isOpen) return null;

  const totalExcelDoc = filasExcel
    .filter(f => f.estamento === 'DOCENTE')
    .reduce((s, f) => s + f.horas, 0);
  const totalExcelAsis = filasExcel
    .filter(f => f.estamento === 'ASISTENTE')
    .reduce((s, f) => s + f.horas, 0);
  const totalSaasDocReal = registrosSaasDocentes
    .filter(r => r.esReal)
    .reduce((s, r) => s + r.horasContrato, 0);
  const totalSaasDocNoReal = registrosSaasDocentes
    .filter(r => !r.esReal)
    .reduce((s, r) => s + r.horasContrato, 0);
  const totalSaasAsisReal = registrosSaasAsistentes
    .filter(r => r.esReal)
    .reduce((s, r) => s + r.horasContrato, 0);

  const deltaDoc = Math.round((totalSaasDocReal - totalExcelDoc) * 100) / 100;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-6xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-start justify-between px-6 py-4 bg-slate-900 text-white">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-sm font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-400/30">
                {runNormalizado}
              </span>
              <h3 className="text-base font-black tracking-tight">{nombre}</h3>
            </div>
            <p className="text-xs text-slate-300 mt-1">
              Comparación lado a lado (solo lectura): Excel RR. HH. vs. Supabase (tablas{' '}
              <code className="text-sky-300">docentes</code> y{' '}
              <code className="text-sky-300">asistentes_educacion</code>).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-white/10 text-slate-300 hover:text-white transition-colors"
            title="Cerrar detalle"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 px-6 py-3 bg-slate-50 border-b border-slate-200 text-xs">
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-500">Excel Docentes</div>
            <div className="text-base font-black tabular-nums text-slate-900">{totalExcelDoc} h</div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-500">SaaS Doc. Reales</div>
            <div className="text-base font-black tabular-nums text-blue-700">{totalSaasDocReal} h</div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-500">Delta Docente</div>
            <div
              className={`text-base font-black tabular-nums ${
                deltaDoc === 0
                  ? 'text-emerald-600'
                  : deltaDoc < 0
                  ? 'text-rose-600'
                  : 'text-amber-600'
              }`}
            >
              {deltaDoc > 0 ? `+${deltaDoc}` : deltaDoc} h
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-500">Excel Asistentes</div>
            <div className="text-base font-black tabular-nums text-slate-700">{totalExcelAsis} h</div>
          </div>
          <div>
            <div className="text-[10px] uppercase font-bold text-slate-500">SaaS Asis. Reales</div>
            <div className="text-base font-black tabular-nums text-slate-700">{totalSaasAsisReal} h</div>
          </div>
        </div>

        {/* Side by side tables */}
        <div className="flex-1 overflow-y-auto p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Excel side */}
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-700">
              <FileSpreadsheet className="w-4 h-4" />
              <span>Filas Crudas Excel RR. HH. ({filasExcel.length})</span>
            </div>
            {filasExcel.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
                Sin registros para este RUN en el archivo Excel cargado.
              </div>
            ) : (
              <div className="space-y-2">
                {filasExcel.map(f => (
                  <div
                    key={f.filaExcel}
                    className={`p-3 rounded-xl border text-xs space-y-1 ${
                      f.venceEn2026
                        ? 'border-amber-300 bg-amber-50/50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-slate-900">
                        Fila #{f.filaExcel} · {f.tipoRegistro || 'Sin tipo'} ({f.tipoContrato})
                      </span>
                      <span className="font-black tabular-nums text-slate-900 px-2 py-0.5 rounded bg-slate-100">
                        {f.horas} h
                      </span>
                    </div>
                    <div className="text-slate-600">
                      {f.centroCosto}{' '}
                      <span className="font-mono text-[10px] text-slate-400">
                        (RBD: {f.rbdResuelto || 'PENDIENTE'})
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {f.estamento}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-semibold">
                        {ETIQUETAS_FINANCIAMIENTO[f.financiamiento]}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                        Inicio: {f.fechaInicio || 'N/D'}
                      </span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                          f.venceEn2026
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        Término: {f.fechaTermino || 'Indefinido'}
                      </span>
                      {f.totalHorasFuncionarioDeclarado !== null && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px]">
                          Tot. decl.: {f.totalHorasFuncionarioDeclarado} h
                        </span>
                      )}
                    </div>
                    {f.cargo && <div className="text-[11px] text-slate-500">Cargo: {f.cargo}</div>}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Supabase side */}
          <div className="space-y-4">
            {/* Docentes */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-blue-700">
                <Database className="w-4 h-4" />
                <span>
                  Tabla <code>docentes</code> ({registrosSaasDocentes.length})
                  {totalSaasDocNoReal > 0 && (
                    <span className="ml-2 text-rose-600 normal-case font-bold">
                      (incluye {totalSaasDocNoReal} h no reales/híbridas)
                    </span>
                  )}
                </span>
              </div>
              {registrosSaasDocentes.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
                  Sin registros en tabla <code>docentes</code>.
                </div>
              ) : (
                <div className="space-y-2">
                  {registrosSaasDocentes.map(r => (
                    <div
                      key={r.id}
                      className={`p-3 rounded-xl border text-xs space-y-1 ${
                        r.esHibridoCritico
                          ? 'border-rose-400 bg-rose-50/70'
                          : !r.esReal
                          ? 'border-amber-300 bg-amber-50/60'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900 flex items-center gap-1.5">
                          {r.esReal ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          ) : (
                            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                          )}
                          RBD {r.rbd} · {r.calidadJuridica || 'DOCENTE'}
                        </span>
                        <span className="font-black tabular-nums text-slate-900 px-2 py-0.5 rounded bg-slate-100">
                          {r.horasContrato} h
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-600">{r.nombreCompleto}</div>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <span className="px-1.5 py-0.5 rounded bg-slate-900 text-white text-[10px] font-bold">
                          {r.categoria}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px]">
                          Gen: {r.financiamientoDesglose.SUBVENCION_GENERAL} h
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-violet-50 text-violet-700 text-[10px]">
                          PIE: {r.financiamientoDesglose.PIE} h
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 text-[10px]">
                          SEP: {r.financiamientoDesglose.SEP} h
                        </span>
                        {r.esVacanteNn && (
                          <span className="px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[10px] font-bold">
                            es_vacante_nn=true
                          </span>
                        )}
                        {r.glosaDetectada && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Glosa: {r.glosaDetectada}
                          </span>
                        )}
                        {r.fechaTerminoContrato && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px]">
                            Término: {r.fechaTerminoContrato}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        ID: {r.id} · RUN: {r.runRaw} ({r.estadoRun})
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Asistentes */}
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-purple-700">
                <Database className="w-4 h-4" />
                <span>
                  Tabla <code>asistentes_educacion</code> ({registrosSaasAsistentes.length})
                </span>
              </div>
              {registrosSaasAsistentes.length === 0 ? (
                <div className="p-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 text-xs text-slate-500">
                  Sin registros en tabla <code>asistentes_educacion</code>.
                </div>
              ) : (
                <div className="space-y-2">
                  {registrosSaasAsistentes.map(r => (
                    <div
                      key={r.id}
                      className="p-3 rounded-xl border border-purple-200 bg-purple-50/40 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-900">
                          RBD {r.rbd} · {r.categoria}
                        </span>
                        <span className="font-black tabular-nums px-2 py-0.5 rounded bg-white border border-purple-200">
                          {r.horasContrato} h
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-700">{r.nombreCompleto}</div>
                      <div className="text-[10px] text-slate-500 font-mono">
                        ID: {r.id} · RUN: {r.runRaw} ({r.estadoRun}) · Activo: {r.activo ? 'SI' : 'NO'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
