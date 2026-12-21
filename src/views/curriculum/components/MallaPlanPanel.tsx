import React, { useState } from 'react';
import { BookOpen, Sparkles, Plus, Edit2, Trash2, Check, X, RotateCcw } from 'lucide-react';
import { PlanEstudioNivel, resolverCodigoYAmbitoAsignatura } from '@slep/mineduc-engine';
import { InfoPlanResuelto, AMBITOS_CURRICULARES_META } from '../../../services/curricularPlanService';

type CaracterAsignatura = 'Obligatoria' | 'Electiva' | 'Opcional';

export interface AsignaturaInputPlan {
  nombre: string;
  horasSemanales: number;
  caracter: CaracterAsignatura;
}

interface MallaPlanPanelProps {
  planActivo: PlanEstudioNivel | null;
  infoPlanActual?: InfoPlanResuelto | null;
  puedeEditarAsignaturas?: boolean;
  onGestionarPlanes?: () => void;
  onPersonalizarPlanColegio?: () => void;
  onAgregarAsignatura?: (asig: AsignaturaInputPlan) => Promise<void>;
  onEditarAsignatura?: (idx: number, nombreAnterior: string, asig: AsignaturaInputPlan) => Promise<void>;
  onEliminarAsignatura?: (idx: number, nombre: string) => Promise<void>;
  onRestaurarPlanOficial?: () => Promise<void>;
}

const normalizarCaracter = (caracter?: string): CaracterAsignatura => {
  if (caracter === 'Electiva' || caracter === 'Opcional') return caracter;
  return 'Obligatoria';
};

export const MallaPlanPanel: React.FC<MallaPlanPanelProps> = ({
  planActivo,
  infoPlanActual,
  puedeEditarAsignaturas = false,
  onPersonalizarPlanColegio,
  onAgregarAsignatura,
  onEditarAsignatura,
  onEliminarAsignatura,
  onRestaurarPlanOficial
}) => {
  const [agregando, setAgregando] = useState(false);
  const [nuevaNombre, setNuevaNombre] = useState('');
  const [nuevaHoras, setNuevaHoras] = useState<number>(2);
  const [nuevoCaracter, setNuevoCaracter] = useState<CaracterAsignatura>('Obligatoria');

  const [editandoIdx, setEditandoIdx] = useState<number | null>(null);
  const [editNombre, setEditNombre] = useState('');
  const [editHoras, setEditHoras] = useState<number>(2);
  const [editCaracter, setEditCaracter] = useState<CaracterAsignatura>('Obligatoria');

  const [guardando, setGuardando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const asignaturasAMostrar: { nombre: string; horasSugeridas: number; caracter: CaracterAsignatura }[] =
    infoPlanActual?.asignaturas?.length
      ? infoPlanActual.asignaturas.map(a => ({
          nombre: a.nombre,
          horasSugeridas: a.horas,
          caracter: normalizarCaracter(a.caracter)
        }))
      : (planActivo?.asignaturasBase || []).map(a => ({
          nombre: a.nombre,
          horasSugeridas: a.horasSugeridas,
          caracter: 'Obligatoria' as CaracterAsignatura
        }));

  const horasLibre = infoPlanActual ? infoPlanActual.horasLibreDisposicion : (planActivo?.horasLibreDisposicion || 0);
  const totalHoras =
    infoPlanActual?.totalHorasPlan ||
    planActivo?.totalHorasPlan ||
    asignaturasAMostrar.reduce((s, a) => s + a.horasSugeridas, 0) + horasLibre;
  const esPersonalizado = Boolean(infoPlanActual?.esPersonalizadoBd);

  const resetNuevo = () => {
    setAgregando(false);
    setNuevaNombre('');
    setNuevaHoras(2);
    setNuevoCaracter('Obligatoria');
    setErrorMsg(null);
  };

  const iniciarEdicion = (idx: number, asig: { nombre: string; horasSugeridas: number; caracter: CaracterAsignatura }) => {
    setAgregando(false);
    setErrorMsg(null);
    setEditandoIdx(idx);
    setEditNombre(asig.nombre);
    setEditHoras(asig.horasSugeridas);
    setEditCaracter(asig.caracter);
  };

  const cancelarEdicion = () => {
    setEditandoIdx(null);
    setErrorMsg(null);
  };

  const handleConfirmarAgregar = async () => {
    if (!onAgregarAsignatura) return;
    const nombreLimpio = nuevaNombre.trim();
    if (!nombreLimpio) {
      setErrorMsg('Ingresa el nombre de la asignatura.');
      return;
    }
    if (asignaturasAMostrar.some(a => a.nombre.trim().toLowerCase() === nombreLimpio.toLowerCase())) {
      setErrorMsg('Ya existe una asignatura con ese nombre en este plan.');
      return;
    }
    const hrs = Number(nuevaHoras);
    if (!Number.isFinite(hrs) || hrs < 0.5 || hrs > 44) {
      setErrorMsg('Las horas semanales deben estar entre 0.5 y 44 HA.');
      return;
    }
    setGuardando(true);
    setErrorMsg(null);
    try {
      await onAgregarAsignatura({
        nombre: nombreLimpio,
        horasSemanales: hrs,
        caracter: nuevoCaracter
      });
      resetNuevo();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Error al agregar la asignatura.');
    } finally {
      setGuardando(false);
    }
  };

  const handleConfirmarEdicion = async (idx: number, nombreAnterior: string) => {
    if (!onEditarAsignatura) return;
    const nombreLimpio = editNombre.trim();
    if (!nombreLimpio) {
      setErrorMsg('El nombre de la asignatura no puede estar vacío.');
      return;
    }
    if (
      asignaturasAMostrar.some(
        (a, i) => i !== idx && a.nombre.trim().toLowerCase() === nombreLimpio.toLowerCase()
      )
    ) {
      setErrorMsg('Ya existe otra asignatura con ese nombre en este plan.');
      return;
    }
    const hrs = Number(editHoras);
    if (!Number.isFinite(hrs) || hrs < 0.5 || hrs > 44) {
      setErrorMsg('Las horas semanales deben estar entre 0.5 y 44 HA.');
      return;
    }
    setGuardando(true);
    setErrorMsg(null);
    try {
      await onEditarAsignatura(idx, nombreAnterior, {
        nombre: nombreLimpio,
        horasSemanales: hrs,
        caracter: editCaracter
      });
      setEditandoIdx(null);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Error al editar la asignatura.');
    } finally {
      setGuardando(false);
    }
  };

  const handleConfirmarEliminar = async (idx: number, nombre: string) => {
    if (!onEliminarAsignatura || asignaturasAMostrar.length <= 1) return;
    const ok = window.confirm(`¿Eliminar "${nombre}" del plan de estudio de este curso (solo para este establecimiento)?`);
    if (!ok) return;
    setGuardando(true);
    setErrorMsg(null);
    try {
      await onEliminarAsignatura(idx, nombre);
      if (editandoIdx === idx) setEditandoIdx(null);
    } catch (e: any) {
      setErrorMsg(e?.message || 'Error al eliminar la asignatura.');
    } finally {
      setGuardando(false);
    }
  };

  const handleConfirmarRestaurar = async () => {
    if (!onRestaurarPlanOficial) return;
    const ok = window.confirm('¿Restaurar el plan oficial MINEDUC para este nivel? Se eliminarán las personalizaciones del establecimiento.');
    if (!ok) return;
    setGuardando(true);
    setErrorMsg(null);
    try {
      await onRestaurarPlanOficial();
      setEditandoIdx(null);
      resetNuevo();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Error al restaurar el plan oficial.');
    } finally {
      setGuardando(false);
    }
  };

  const badgeCaracter = (caracter: CaracterAsignatura) => {
    if (caracter === 'Electiva') return 'bg-indigo-50 text-indigo-700 border-indigo-200';
    if (caracter === 'Opcional') return 'bg-amber-50 text-amber-800 border-amber-200';
    return 'bg-slate-100 text-slate-600 border-slate-200';
  };

  const renderFormAgregar = () => (
    <div className="p-3.5 rounded-xl bg-orange-50/70 border border-orange-200 space-y-2.5 text-left">
      <div className="text-xs font-bold text-orange-950 flex items-center gap-1.5">
        <Plus className="w-3.5 h-3.5 text-orange-600" />
        <span>Agregar Nueva Asignatura al Plan de este Curso</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
        <input
          type="text"
          value={nuevaNombre}
          onChange={e => {
            setNuevaNombre(e.target.value);
            setErrorMsg(null);
          }}
          onKeyDown={e => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleConfirmarAgregar();
            }
          }}
          disabled={guardando}
          placeholder="Ej: Taller de Robótica, Lengua Mapudungun..."
          className="sm:col-span-5 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
        <select
          value={nuevoCaracter}
          onChange={e => setNuevoCaracter(e.target.value as CaracterAsignatura)}
          disabled={guardando}
          className="sm:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
        >
          <option value="Obligatoria">Obligatoria</option>
          <option value="Electiva">Electiva</option>
          <option value="Opcional">Opcional</option>
        </select>
        <input
          type="number"
          min={0.5}
          max={44}
          step={0.5}
          value={nuevaHoras}
          onChange={e => setNuevaHoras(Number(e.target.value))}
          disabled={guardando}
          className="sm:col-span-2 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-center font-bold focus:outline-none focus:ring-2 focus:ring-orange-500"
          title="Horas pedagógicas semanales (HA)"
        />
        <div className="sm:col-span-2 flex items-center gap-1.5">
          <button
            type="button"
            disabled={guardando}
            onClick={handleConfirmarAgregar}
            className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-lg transition-colors disabled:opacity-50"
          >
            <Check className="w-3.5 h-3.5" />
            <span>{guardando ? '...' : 'Guardar'}</span>
          </button>
          <button
            type="button"
            disabled={guardando}
            onClick={resetNuevo}
            className="p-1.5 text-slate-500 hover:text-slate-800 bg-white border border-slate-300 rounded-lg transition-colors"
            title="Cancelar"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  if (!planActivo && asignaturasAMostrar.length === 0) {
    return (
      <div className="p-8 text-center text-slate-400 text-xs space-y-3">
        <p>No se encontró un plan de estudio oficial para este nivel.</p>
        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-semibold text-left">
            {errorMsg}
          </div>
        )}
        {puedeEditarAsignaturas && agregando && renderFormAgregar()}
        {puedeEditarAsignaturas && (
          <div className="flex flex-wrap items-center justify-center gap-2">
            {onAgregarAsignatura && !agregando && (
              <button
                type="button"
                onClick={() => {
                  setEditandoIdx(null);
                  setErrorMsg(null);
                  setAgregando(true);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-600 text-white rounded-lg text-xs font-bold hover:bg-orange-700 shadow-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar Asignatura</span>
              </button>
            )}
            {onPersonalizarPlanColegio && (
              <button
                type="button"
                onClick={onPersonalizarPlanColegio}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-300 rounded-lg text-xs font-bold shadow-xs"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Personalizar Plan del Establecimiento</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 pt-2">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-xs font-bold text-slate-700">
            {esPersonalizado ? 'Plan Personalizado Escuela:' : 'Plan Oficial:'}{' '}
            <strong className="text-slate-900">{infoPlanActual?.nombrePlan || planActivo?.nivel}</strong>
          </span>
          <span className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono">
            {infoPlanActual?.esJec ? 'JEC' : (planActivo?.regimen || 'No JEC')} • Total: {totalHoras} HA
          </span>
          {esPersonalizado && (
            <span className="text-[10px] bg-orange-100 text-orange-800 border border-orange-200 px-2 py-0.5 rounded font-bold">
              Exclusivo Establecimiento
            </span>
          )}
        </div>

        {puedeEditarAsignaturas && (
          <div className="flex flex-wrap items-center gap-2">
            {onAgregarAsignatura && (
              <button
                type="button"
                disabled={guardando}
                onClick={() => {
                  setEditandoIdx(null);
                  setErrorMsg(null);
                  setAgregando(prev => !prev);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-orange-600 hover:bg-orange-700 text-white rounded-md text-xs font-bold transition-colors shadow-xs disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar Asignatura</span>
              </button>
            )}

            {onPersonalizarPlanColegio && (
              <button
                type="button"
                disabled={guardando}
                onClick={onPersonalizarPlanColegio}
                className="inline-flex items-center gap-1.5 px-3 py-1 bg-orange-50 hover:bg-orange-100 text-orange-800 border border-orange-300 rounded-md text-xs font-bold transition-colors shadow-xs disabled:opacity-50"
                title="Crear asignaturas o ajustar horas exclusivamente para este establecimiento sin afectar la base general MINEDUC"
              >
                <Sparkles className="w-3.5 h-3.5 text-orange-600" />
                <span>Editar Plan Completo</span>
              </button>
            )}

            {esPersonalizado && onRestaurarPlanOficial && (
              <button
                type="button"
                disabled={guardando}
                onClick={handleConfirmarRestaurar}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 rounded-md text-xs font-bold transition-colors disabled:opacity-50"
                title="Restaurar plan oficial MINEDUC"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar Plan Oficial</span>
              </button>
            )}
          </div>
        )}
      </div>

      {errorMsg && (
        <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
          {errorMsg}
        </div>
      )}

      {puedeEditarAsignaturas && agregando && renderFormAgregar()}

      <div className="overflow-x-auto border border-slate-200 rounded-xl">
        <table className="w-full text-left text-xs text-slate-600">
          <thead className="bg-slate-50 text-slate-700 uppercase font-semibold text-[10px] border-b">
            <tr>
              <th className="px-4 py-2.5">Subsector / Asignatura</th>
              <th className="px-3 py-2.5 text-center">Carácter</th>
              <th className="px-4 py-2.5 text-center">Horas Semanales (HA)</th>
              <th className="px-4 py-2.5 text-center">Minutos Cronológicos</th>
              <th className="px-4 py-2.5 text-right">% del Plan</th>
              {puedeEditarAsignaturas && (
                <th className="px-3 py-2.5 text-right">Acciones</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {asignaturasAMostrar.map((asig, idx) => {
              const editandoEsta = puedeEditarAsignaturas && editandoIdx === idx;
              const horasParaCalculo = editandoEsta ? (Number(editHoras) || 0) : asig.horasSugeridas;
              const mins = horasParaCalculo * 45;
              const pct = totalHoras > 0 ? Math.round((horasParaCalculo / totalHoras) * 100) : 0;
              const deshabilitarEliminar = guardando || asignaturasAMostrar.length <= 1;

              return (
                <tr key={`${asig.nombre}-${idx}`} className={editandoEsta ? 'bg-orange-50/40' : 'hover:bg-slate-50/80'}>
                  <td className="px-4 py-2.5 font-medium text-slate-800">
                    {editandoEsta ? (
                      <input
                        type="text"
                        value={editNombre}
                        onChange={e => {
                          setEditNombre(e.target.value);
                          setErrorMsg(null);
                        }}
                        onKeyDown={e => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleConfirmarEdicion(idx, asig.nombre);
                          } else if (e.key === 'Escape') {
                            cancelarEdicion();
                          }
                        }}
                        disabled={guardando}
                        className="w-full min-w-[180px] px-2.5 py-1 text-xs bg-white border border-orange-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    ) : (
                      <div className="flex flex-wrap items-center gap-2">
                        <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <span>{asig.nombre}</span>
                        {(() => {
                          const resAmbito = resolverCodigoYAmbitoAsignatura(asig.nombre, {
                            nivelCurso: infoPlanActual?.nombrePlan || planActivo?.nivel
                          });
                          const meta = AMBITOS_CURRICULARES_META[resAmbito.ambito];
                          return (
                            <span
                              className={`inline-block px-1.5 py-0.5 rounded border text-[9px] font-semibold ${meta.badgeClass}`}
                              title={meta.label}
                            >
                              {meta.shortLabel}
                            </span>
                          );
                        })()}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-center">
                    {editandoEsta ? (
                      <select
                        value={editCaracter}
                        onChange={e => setEditCaracter(e.target.value as CaracterAsignatura)}
                        disabled={guardando}
                        className="px-2 py-1 text-[11px] bg-white border border-orange-300 rounded-md focus:outline-none focus:ring-2 focus:ring-orange-500"
                      >
                        <option value="Obligatoria">Obligatoria</option>
                        <option value="Electiva">Electiva</option>
                        <option value="Opcional">Opcional</option>
                      </select>
                    ) : (
                      <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-semibold ${badgeCaracter(asig.caracter)}`}>
                        {asig.caracter}
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-center font-bold text-slate-700">
                    {editandoEsta ? (
                      <input
                        type="number"
                        min={0.5}
                        max={44}
                        step={0.5}
                        value={editHoras}
                        onChange={e => setEditHoras(Number(e.target.value))}
                        disabled={guardando}
                        className="w-16 px-2 py-1 text-xs bg-white border border-orange-300 rounded-md text-center font-bold focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    ) : (
                      `${asig.horasSugeridas} HA`
                    )}
                  </td>
                  <td className="px-4 py-2.5 text-center text-slate-500">
                    {Math.floor(mins / 60)}h {Math.round(mins % 60)}m
                  </td>
                  <td className="px-4 py-2.5 text-right font-semibold text-slate-600">
                    {pct}%
                  </td>
                  {puedeEditarAsignaturas && (
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {editandoEsta ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={guardando}
                            onClick={() => handleConfirmarEdicion(idx, asig.nombre)}
                            className="p-1 text-emerald-700 hover:bg-emerald-50 rounded transition-colors disabled:opacity-50"
                            title="Guardar cambios"
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={guardando}
                            onClick={cancelarEdicion}
                            className="p-1 text-slate-500 hover:bg-slate-100 rounded transition-colors"
                            title="Cancelar edición"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          {onEditarAsignatura && (
                            <button
                              type="button"
                              disabled={guardando}
                              onClick={() => iniciarEdicion(idx, asig)}
                              className="p-1 text-slate-500 hover:text-orange-700 hover:bg-orange-50 rounded transition-colors disabled:opacity-50"
                              title="Editar asignatura"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onEliminarAsignatura && (
                            <button
                              type="button"
                              disabled={deshabilitarEliminar}
                              onClick={() => handleConfirmarEliminar(idx, asig.nombre)}
                              className="p-1 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                              title={
                                asignaturasAMostrar.length <= 1
                                  ? 'El plan debe mantener al menos una asignatura'
                                  : 'Eliminar asignatura de este plan escolar'
                              }
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}

            {horasLibre > 0 && (
              <tr className="bg-amber-50/60 font-semibold text-amber-900">
                <td className="px-4 py-2.5" colSpan={2}>
                  Horas de Libre Disposición (Proyecto Educativo Institucional)
                </td>
                <td className="px-4 py-2.5 text-center font-bold">{horasLibre} HA</td>
                <td className="px-4 py-2.5 text-center">
                  {Math.floor((horasLibre * 45) / 60)}h {Math.round((horasLibre * 45) % 60)}m
                </td>
                <td className="px-4 py-2.5 text-right">
                  {totalHoras > 0 ? Math.round((horasLibre / totalHoras) * 100) : 0}%
                </td>
                {puedeEditarAsignaturas && <td className="px-3 py-2.5" />}
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
