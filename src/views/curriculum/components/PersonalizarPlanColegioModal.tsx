import React, { useState, useEffect } from 'react';
import { X, Plus, Trash2, BookOpen, Sparkles, RotateCcw, Save } from 'lucide-react';
import { AsignaturaPlanEstudio, CursoSae, Establecimiento, PlanEstudioCurricular } from '../../../types';
import { InfoPlanResuelto } from '../../../services/curricularPlanService';

interface PersonalizarPlanColegioModalProps {
  isOpen: boolean;
  onClose: () => void;
  colegio: Establecimiento;
  curso: CursoSae;
  infoPlanActual: InfoPlanResuelto;
  planColegioExistente: PlanEstudioCurricular | null;
  onGuardarPlanColegio: (
    plan: PlanEstudioCurricular,
    renombres?: { anterior: string; nuevo: string }[]
  ) => Promise<void>;
  onRestaurarPlanOficial?: (planId: string) => Promise<void>;
}

export const PersonalizarPlanColegioModal: React.FC<PersonalizarPlanColegioModalProps> = ({
  isOpen,
  onClose,
  colegio,
  curso,
  infoPlanActual,
  planColegioExistente,
  onGuardarPlanColegio,
  onRestaurarPlanOficial
}) => {
  const [asignaturas, setAsignaturas] = useState<AsignaturaPlanEstudio[]>([]);
  const [nombresIniciales, setNombresIniciales] = useState<Record<string, string>>({});
  const [horasLibre, setHorasLibre] = useState<number>(0);
  const [nuevaNombre, setNuevaNombre] = useState('');
  const [nuevaHoras, setNuevaHoras] = useState<number>(2);
  const [nuevoCaracter, setNuevoCaracter] = useState<'Obligatoria' | 'Electiva' | 'Opcional'>('Obligatoria');
  const [guardando, setGuardando] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setNuevaNombre('');
    setNuevaHoras(2);
    setNuevoCaracter('Obligatoria');

    const listaInicial: AsignaturaPlanEstudio[] =
      planColegioExistente && planColegioExistente.asignaturas.length > 0
        ? planColegioExistente.asignaturas.map((a, idx) => ({
            ...a,
            id: a.id || `asig-base-${idx}`
          }))
        : infoPlanActual.asignaturas.map((a, idx) => ({
            id: `asig-base-${idx}`,
            nombre: a.nombre,
            horasSemanales: a.horas,
            caracter: (a.caracter as any) || 'Obligatoria'
          }));

    setAsignaturas(listaInicial);
    const mapaNombres: Record<string, string> = {};
    for (const a of listaInicial) {
      if (a.id) mapaNombres[a.id] = a.nombre;
    }
    setNombresIniciales(mapaNombres);
    setHorasLibre(
      planColegioExistente?.horasLibreDisposicion ?? infoPlanActual.horasLibreDisposicion ?? 0
    );
  }, [isOpen, planColegioExistente, infoPlanActual]);

  if (!isOpen) return null;

  const totalHorasAsignaturas = asignaturas.reduce((s, a) => s + (Number(a.horasSemanales) || 0), 0);
  const esEpja = infoPlanActual.categoria === 'EPJA';
  const horasLibreEfectivas = esEpja ? 0 : Math.max(0, Number(horasLibre) || 0);

  const handleAgregarAsignatura = () => {
    const nombreLimpio = nuevaNombre.trim();
    if (!nombreLimpio) {
      setErrorMsg('Ingresa el nombre de la asignatura.');
      return;
    }
    if (asignaturas.some(a => a.nombre.trim().toLowerCase() === nombreLimpio.toLowerCase())) {
      setErrorMsg('Ya existe una asignatura con ese nombre en este plan.');
      return;
    }
    const rawHrs = Number(nuevaHoras);
    const hrs = Number.isFinite(rawHrs) ? Math.max(0.5, Math.min(44, rawHrs)) : 1;
    setErrorMsg(null);
    setAsignaturas(prev => [
      ...prev,
      {
        id: `asig-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        nombre: nombreLimpio,
        horasSemanales: hrs,
        caracter: nuevoCaracter
      }
    ]);
    setNuevaNombre('');
    setNuevaHoras(2);
  };

  const handleActualizarNombre = (idx: number, nombre: string) => {
    setErrorMsg(null);
    setAsignaturas(prev => prev.map((a, i) => (i === idx ? { ...a, nombre } : a)));
  };

  const handleActualizarCaracter = (idx: number, caracter: 'Obligatoria' | 'Electiva' | 'Opcional') => {
    setAsignaturas(prev => prev.map((a, i) => (i === idx ? { ...a, caracter } : a)));
  };

  const handleActualizarHoras = (idx: number, horas: number) => {
    setErrorMsg(null);
    const val = Number.isFinite(horas) ? Math.max(0.5, Math.min(44, horas)) : 0.5;
    setAsignaturas(prev => prev.map((a, i) => (i === idx ? { ...a, horasSemanales: val } : a)));
  };

  const handleEliminarAsignatura = (idx: number) => {
    if (asignaturas.length <= 1) return;
    setErrorMsg(null);
    setAsignaturas(prev => prev.filter((_, i) => i !== idx));
  };

  const handleGuardar = async () => {
    if (asignaturas.length === 0) {
      setErrorMsg('El plan debe tener al menos una asignatura.');
      return;
    }

    const nombresVistos = new Set<string>();
    const asignaturasNormalizadas: AsignaturaPlanEstudio[] = [];
    for (const a of asignaturas) {
      const nombreLimpio = a.nombre.trim();
      if (!nombreLimpio) {
        setErrorMsg('Todas las asignaturas deben tener un nombre válido.');
        return;
      }
      const key = nombreLimpio.toLowerCase();
      if (nombresVistos.has(key)) {
        setErrorMsg(`La asignatura "${nombreLimpio}" está duplicada en este plan.`);
        return;
      }
      const hrs = Number(a.horasSemanales);
      if (!Number.isFinite(hrs) || hrs < 0.5 || hrs > 44) {
        setErrorMsg(`Las horas de "${nombreLimpio}" deben estar entre 0.5 y 44 HA.`);
        return;
      }
      nombresVistos.add(key);
      asignaturasNormalizadas.push({
        ...a,
        nombre: nombreLimpio,
        horasSemanales: hrs,
        caracter: a.caracter || 'Obligatoria'
      });
    }

    const renombres: { anterior: string; nuevo: string }[] = [];
    for (const a of asignaturasNormalizadas) {
      const anterior = a.id ? nombresIniciales[a.id] : undefined;
      if (anterior && anterior.trim().toLowerCase() !== a.nombre.toLowerCase()) {
        renombres.push({ anterior: anterior.trim(), nuevo: a.nombre });
      }
    }

    const sumaHoras = asignaturasNormalizadas.reduce((s, a) => s + a.horasSemanales, 0);

    setGuardando(true);
    setErrorMsg(null);
    try {
      const planAGuardar: PlanEstudioCurricular = {
        id: planColegioExistente?.id || '',
        rbd: colegio.rbd,
        nivel: curso.nivel,
        regimen: curso.regimen === 'JEC' ? 'JEC' : 'No JEC',
        categoria: (infoPlanActual.categoria as any) || 'OTRO',
        documento: `Plan Personalizado ${colegio.nombre}`,
        decretoSupremo: `Personalizado RBD ${colegio.rbd}`,
        totalHorasSemanalesObligatorias: sumaHoras,
        horasLibreDisposicion: horasLibreEfectivas,
        totalHorasPlan: sumaHoras + horasLibreEfectivas,
        asignaturas: asignaturasNormalizadas,
        esPersonalizado: true
      };
      await onGuardarPlanColegio(planAGuardar, renombres.length > 0 ? renombres : undefined);
      onClose();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Error al guardar la personalización del plan.');
    } finally {
      setGuardando(false);
    }
  };

  const handleRestaurar = async () => {
    if (!planColegioExistente || !onRestaurarPlanOficial) return;
    setGuardando(true);
    try {
      await onRestaurarPlanOficial(planColegioExistente.id);
      onClose();
    } catch (e: any) {
      setErrorMsg(e?.message || 'Error al restaurar el plan oficial.');
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 w-full max-w-2xl max-h-[90vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
          <div>
            <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-orange-600" />
              <span>Personalizar Plan de Estudio del Establecimiento</span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              {colegio.nombre} (RBD {colegio.rbd}) • Nivel: <strong>{curso.nivel}</strong> ({curso.regimen})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            title="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900">
            Esta personalización se almacena <strong>exclusivamente para {colegio.nombre}</strong> y no modifica el catálogo general de Planes de Estudio MINEDUC ni afecta a otros establecimientos.
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-semibold">
              {errorMsg}
            </div>
          )}

          {/* Formulario para crear nueva asignatura en este plan */}
          <div className="p-3.5 rounded-xl bg-orange-50/70 border border-orange-200 space-y-2.5">
            <div className="text-xs font-bold text-orange-950 flex items-center gap-1.5">
              <Plus className="w-3.5 h-3.5 text-orange-600" />
              <span>Agregar Nueva Asignatura al Plan de esta Escuela</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
              <input
                type="text"
                value={nuevaNombre}
                onChange={e => setNuevaNombre(e.target.value)}
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAgregarAsignatura();
                  }
                }}
                placeholder="Ej: Taller de Robótica, Lengua Mapudungun..."
                className="sm:col-span-6 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
              <select
                value={nuevoCaracter}
                onChange={e => setNuevoCaracter(e.target.value as any)}
                className="sm:col-span-3 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="Obligatoria">Obligatoria</option>
                <option value="Electiva">Electiva</option>
                <option value="Opcional">Opcional</option>
              </select>
              <div className="sm:col-span-3 flex items-center gap-1.5">
                <input
                  type="number"
                  min={0.5}
                  max={44}
                  step={0.5}
                  value={nuevaHoras}
                  onChange={e => setNuevaHoras(Number(e.target.value))}
                  className="w-16 px-2 py-1.5 text-xs bg-white border border-slate-300 rounded-lg text-center font-bold focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
                <button
                  type="button"
                  onClick={handleAgregarAsignatura}
                  className="flex-1 px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-lg transition-colors"
                >
                  Agregar
                </button>
              </div>
            </div>
          </div>

          {/* Listado de asignaturas del plan escolar */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-xs text-slate-700">
              <thead className="bg-slate-50 text-slate-600 uppercase font-semibold text-[10px] border-b">
                <tr>
                  <th className="px-3.5 py-2">Asignatura</th>
                  <th className="px-3.5 py-2">Carácter</th>
                  <th className="px-3.5 py-2 text-center">Horas Sem. (HA)</th>
                  <th className="px-3.5 py-2 text-right">Quitar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {asignaturas.map((asig, idx) => {
                  const deshabilitarEliminar = asignaturas.length <= 1;
                  return (
                    <tr key={asig.id || idx} className="hover:bg-slate-50/70">
                      <td className="px-3.5 py-2">
                        <div className="flex items-center gap-2">
                          <BookOpen className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <input
                            type="text"
                            value={asig.nombre}
                            onChange={e => handleActualizarNombre(idx, e.target.value)}
                            className="w-full min-w-[160px] px-2 py-1 text-xs font-medium text-slate-800 bg-white border border-slate-200 hover:border-slate-300 focus:border-orange-500 rounded focus:outline-none focus:ring-1 focus:ring-orange-500"
                          />
                        </div>
                      </td>
                      <td className="px-3.5 py-2">
                        <select
                          value={asig.caracter || 'Obligatoria'}
                          onChange={e =>
                            handleActualizarCaracter(
                              idx,
                              e.target.value as 'Obligatoria' | 'Electiva' | 'Opcional'
                            )
                          }
                          className="px-2 py-1 rounded bg-white border border-slate-200 hover:border-slate-300 text-slate-700 text-[11px] font-semibold focus:outline-none focus:ring-1 focus:ring-orange-500"
                        >
                          <option value="Obligatoria">Obligatoria</option>
                          <option value="Electiva">Electiva</option>
                          <option value="Opcional">Opcional</option>
                        </select>
                      </td>
                      <td className="px-3.5 py-2 text-center">
                        <input
                          type="number"
                          min={0.5}
                          max={44}
                          step={0.5}
                          value={asig.horasSemanales}
                          onChange={e => handleActualizarHoras(idx, Number(e.target.value))}
                          className="w-16 px-2 py-1 text-xs border border-slate-300 rounded text-center font-bold focus:outline-none focus:ring-1 focus:ring-orange-500"
                        />
                      </td>
                      <td className="px-3.5 py-2 text-right">
                        <button
                          type="button"
                          disabled={deshabilitarEliminar}
                          onClick={() => handleEliminarAsignatura(idx)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                          title={
                            deshabilitarEliminar
                              ? 'El plan debe mantener al menos una asignatura'
                              : 'Eliminar asignatura de este plan escolar'
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs bg-slate-50 px-3.5 py-2.5 rounded-xl border border-slate-200">
            <div className="flex flex-wrap items-center gap-3 text-slate-600">
              <span>
                Total asignaturas: <strong>{asignaturas.length}</strong> ({totalHorasAsignaturas} HA)
              </span>
              {!esEpja && (
                <label className="inline-flex items-center gap-1.5">
                  <span>Libre Disposición:</span>
                  <input
                    type="number"
                    min={0}
                    max={20}
                    step={0.5}
                    value={horasLibre}
                    onChange={e => {
                      const v = Number(e.target.value);
                      setHorasLibre(Number.isFinite(v) ? Math.max(0, Math.min(20, v)) : 0);
                    }}
                    className="w-16 px-2 py-0.5 text-xs bg-white border border-slate-300 rounded text-center font-bold focus:outline-none focus:ring-1 focus:ring-orange-500"
                  />
                  <span>HA</span>
                </label>
              )}
            </div>
            <span className="font-black text-slate-800">
              Total Plan: {totalHorasAsignaturas + horasLibreEfectivas} HA
            </span>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <div>
            {planColegioExistente && onRestaurarPlanOficial && (
              <button
                type="button"
                disabled={guardando}
                onClick={handleRestaurar}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restaurar Plan Oficial</span>
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-1.5 text-xs font-bold text-slate-600 hover:text-slate-800"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={guardando}
              onClick={handleGuardar}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-lg shadow-xs transition-colors disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{guardando ? 'Guardando...' : 'Guardar Plan del Establecimiento'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
