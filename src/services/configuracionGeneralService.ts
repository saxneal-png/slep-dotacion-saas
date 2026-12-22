import {
  ConfiguracionGeneral,
  PerfilAsesor,
  ParametrosMineducConfig,
  GeminiConfig,
  PreferenciasUiConfig,
  Establecimiento,
  ModoAsignacionDocente,
  FeatureFlagsMovilidad
} from '../types';
import { actualizarAsesorUatpBatch, guardarEstablecimiento, listarEstablecimientos } from '../database/db';
import { supabase, isSupabaseEnabled } from './supabaseClient';
import { SupabaseDotacionService } from './supabaseDotacionService';
import { esRolNivelCentral, normalizarRol } from '../security/rolesDefinitions';
import { AuthService } from './authService';
import { guardarUsuariosBatchDb } from '../database/repositories/usuariosRepo';

const STORAGE_KEY_CONFIG = 'slep_configuracion_general_v1';

export const ASESORES_INICIALES_PREDETERMINADOS: PerfilAsesor[] = [];

export const PARAMETROS_MINEDUC_DEFAULT: ParametrosMineducConfig = {
  umbralPrioritarios60_40: 80,
  duracionHoraPedagogicaMin: 45,
  minutosRecreoPorHora: 10,
  topeHorasDocenteSlep: 44,
  horasPieDocenteBasePorCurso: 3,
  horasPaeBasePorCurso: 7,
  validacionesEstrictas: true,
  restringirFinanciamientoSepPieEnPlanComun: true
};

export const GEMINI_CONFIG_DEFAULT: GeminiConfig = {
  apiKey: '',
  model: 'gemini-2.5-flash',
  analizarTodosAlExportar: false,
  modoEstrictoCopilot: true,
  temperatura: 0.2
};

export const UI_CONFIG_DEFAULT: PreferenciasUiConfig = {
  periodoPredeterminado: 2027,
  vistaInicial: 'colegios_asesorados',
  densidadTablas: 'comoda',
  mostrarAlertasFlotantes: true,
  animacionesHabilitadas: true,
  modoAsignacionDocente: 'drawer'
};

export const FEATURE_FLAGS_MOVILIDAD_DEFAULT: FeatureFlagsMovilidad = {
  modulo_movilidad_activo: true,
  flag_saneamiento_nn_escuelas: true,
  flag_egresos_contingencia: true,
  flag_traslados_voluntarios: true,
  flag_no_continuidad_titulares: true,
  flag_simulador_calce_automatico: true
};

/**
 * Evalúa si un usuario específico tiene autorización para ver y acceder a la Mesa de Movilidad.
 * - Bloquea estrictamente a cualquier rol de establecimiento (`director_establecimiento`, `jefe_utp_establecimiento`).
 * - El `super_usuario` siempre tiene acceso.
 * - Si el Super Usuario definió `usuarios_autorizados_movilidad`, solo los IDs incluidos pueden acceder.
 */
export function puedeUsuarioAccederMesaMovilidad(
  usuario: { id: string; role: unknown } | null | undefined,
  flags?: FeatureFlagsMovilidad
): boolean {
  if (!usuario) return false;
  if (!esRolNivelCentral(usuario.role)) return false;
  if (normalizarRol(usuario.role) === 'super_usuario') return true;
  const f = flags || obtenerFeatureFlagsMovilidad();
  if (Array.isArray(f.usuarios_autorizados_movilidad)) {
    return f.usuarios_autorizados_movilidad.includes(usuario.id);
  }
  return true;
}

/**
 * Actualiza la lista de usuarios de nivel central autorizados para acceder a la Mesa de Movilidad.
 * Pasar `undefined` restablece el acceso por defecto según rol.
 */
export function actualizarUsuariosAutorizadosMesaMovilidad(
  userIds: string[] | undefined
): ConfiguracionGeneral {
  const config = cargarConfiguracionGeneral();
  const baseFlags = {
    ...FEATURE_FLAGS_MOVILIDAD_DEFAULT,
    ...(config.featureFlags || {})
  };
  if (userIds === undefined) {
    delete baseFlags.usuarios_autorizados_movilidad;
  } else {
    baseFlags.usuarios_autorizados_movilidad = Array.from(new Set(userIds));
  }
  config.featureFlags = baseFlags;
  guardarConfiguracionGeneral(config);
  return config;
}

const PREFIX_MODO_ASIGNACION_KEY = 'slep_pref_modo_asignacion_v1';

export function obtenerPreferenciaModoAsignacion(userId?: string, rbd?: string): ModoAsignacionDocente {
  const key = `${PREFIX_MODO_ASIGNACION_KEY}_${userId || 'anon'}_${rbd || 'global'}`;
  const raw = safeGetItem(key);
  if (raw === 'drawer' || raw === 'split' || raw === 'sabana') {
    return raw;
  }
  try {
    const cfg = cargarConfiguracionGeneral();
    const modoUi = cfg.ui?.modoAsignacionDocente;
    if (modoUi === 'drawer' || modoUi === 'split' || modoUi === 'sabana') {
      return modoUi;
    }
  } catch {}
  return 'drawer';
}

export function guardarPreferenciaModoAsignacion(
  modo: ModoAsignacionDocente,
  userId?: string,
  rbd?: string
): void {
  const key = `${PREFIX_MODO_ASIGNACION_KEY}_${userId || 'anon'}_${rbd || 'global'}`;
  safeSetItem(key, modo);
}

export const CONFIGURACION_DEFAULT: ConfiguracionGeneral = {
  asesorActivoId: '',
  asesorActivoNombre: '',
  asesorActivoEmail: '',
  asesorActivoTelefono: undefined,
  asesorActivoCargo: '',
  asesoresRegistrados: [],
  parametrosMineduc: PARAMETROS_MINEDUC_DEFAULT,
  gemini: GEMINI_CONFIG_DEFAULT,
  ui: UI_CONFIG_DEFAULT,
  featureFlags: FEATURE_FLAGS_MOVILIDAD_DEFAULT,
  ultimaModificacion: new Date().toISOString()
};

const inMemoryStorage = new Map<string, string>();

function safeGetItem(key: string): string | null {
  try {
    if (typeof localStorage !== 'undefined') {
      return localStorage.getItem(key);
    }
  } catch (_) {}
  return inMemoryStorage.get(key) || null;
}

function safeSetItem(key: string, value: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, value);
    }
  } catch (_) {}
  inMemoryStorage.set(key, value);
}

function safeRemoveItem(key: string): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(key);
    }
  } catch (_) {}
  inMemoryStorage.delete(key);
}

/**
 * Carga la configuración general desde localStorage con sincronización retrocompatible.
 */
export function cargarConfiguracionGeneral(): ConfiguracionGeneral {
  try {
    const data = safeGetItem(STORAGE_KEY_CONFIG);
    let config: ConfiguracionGeneral;

    if (data) {
      config = JSON.parse(data);
    } else {
      config = { ...CONFIGURACION_DEFAULT };
    }

    // Sincronizar llaves sueltas de Gemini existentes
    const legacyApiKey = safeGetItem('gemini_api_key');
    const legacyModel = safeGetItem('gemini_model');
    const legacyAnalizarTodos = safeGetItem('gemini_export_analizar_todos');

    if (legacyApiKey && !config.gemini.apiKey) {
      config.gemini.apiKey = legacyApiKey;
      // Migrar y limpiar de localStorage para no dejar credenciales en texto plano
      if (typeof window !== 'undefined' && window.electronAPI?.setGeminiKey) {
        window.electronAPI.setGeminiKey(legacyApiKey).catch(() => {});
        safeRemoveItem('gemini_api_key');
      }
    }
    if (legacyModel && (!config.gemini.model || config.gemini.model === 'gemini-2.5-flash')) {
      config.gemini.model = legacyModel;
    }
    if (legacyAnalizarTodos !== null) {
      config.gemini.analizarTodosAlExportar = legacyAnalizarTodos === 'true';
    }

    // Asegurar estructura completa y campos por defecto si faltan
    if (!config.asesoresRegistrados) {
      config.asesoresRegistrados = [];
    }

    // Purgar perfiles de prueba obsoletos si existían en localStorage
    const nombresPrueba = new Set([
      'rodrigo fuentes uribe',
      'marcela navarrete díaz',
      'marcela navarrete diaz',
      'claudia morales san martín',
      'claudia morales san martin',
      'gonzalo sepúlveda alarcón',
      'gonzalo sepulveda alarcon',
      'uatp valle diguillín',
      'uatp valle diguillin'
    ]);
    if (config.asesoresRegistrados.some(a => nombresPrueba.has(a.nombre.toLowerCase().trim()))) {
      config.asesoresRegistrados = config.asesoresRegistrados.filter(a => !nombresPrueba.has(a.nombre.toLowerCase().trim()));
      safeSetItem(STORAGE_KEY_CONFIG, JSON.stringify(config));
    }
    if (config.asesorActivoNombre && nombresPrueba.has(config.asesorActivoNombre.toLowerCase().trim())) {
      config.asesorActivoId = '';
      config.asesorActivoNombre = '';
      config.asesorActivoEmail = '';
      config.asesorActivoCargo = '';
      safeSetItem(STORAGE_KEY_CONFIG, JSON.stringify(config));
    }
    if (!config.parametrosMineduc) {
      config.parametrosMineduc = { ...PARAMETROS_MINEDUC_DEFAULT };
    }
    if (!config.gemini) {
      config.gemini = { ...GEMINI_CONFIG_DEFAULT };
    }
    if (!config.ui) {
      config.ui = { ...UI_CONFIG_DEFAULT };
    }
    config.featureFlags = {
      ...FEATURE_FLAGS_MOVILIDAD_DEFAULT,
      ...(config.featureFlags || {})
    };

    return config;
  } catch (e) {
    console.error('Error al cargar configuración general:', e);
    return {
      ...CONFIGURACION_DEFAULT,
      featureFlags: { ...FEATURE_FLAGS_MOVILIDAD_DEFAULT }
    };
  }
}

/**
 * Obtiene el estado vigente de los feature flags del módulo Mesa de Movilidad.
 */
export function obtenerFeatureFlagsMovilidad(): FeatureFlagsMovilidad {
  const config = cargarConfiguracionGeneral();
  return {
    ...FEATURE_FLAGS_MOVILIDAD_DEFAULT,
    ...(config.featureFlags || {})
  };
}

/**
 * Actualiza parcialmente los feature flags de Movilidad y persiste la configuración.
 */
export function actualizarFeatureFlagsMovilidad(
  parcial: Partial<FeatureFlagsMovilidad>,
  actualizadoPor?: string
): ConfiguracionGeneral {
  const config = cargarConfiguracionGeneral();
  const actualizados: FeatureFlagsMovilidad = {
    ...FEATURE_FLAGS_MOVILIDAD_DEFAULT,
    ...(config.featureFlags || {}),
    ...parcial
  };
  const siguiente: ConfiguracionGeneral = {
    ...config,
    featureFlags: actualizados
  };
  guardarConfiguracionGeneral(siguiente, actualizadoPor);
  return siguiente;
}

/**
 * Guarda la configuración general en localStorage, SQLite (background) y Supabase.
 */
export function guardarConfiguracionGeneral(config: ConfiguracionGeneral, actualizadoPor?: string): void {
  try {
    const ultimaModificacion = new Date().toISOString();
    config.ultimaModificacion = ultimaModificacion;
    const featureFlagsNorm: FeatureFlagsMovilidad = {
      ...FEATURE_FLAGS_MOVILIDAD_DEFAULT,
      ...(config.featureFlags || {})
    };
    config.featureFlags = featureFlagsNorm;

    // Si estamos en entorno Electron, persistir API Key de forma segura con safeStorage
    if (typeof window !== 'undefined' && window.electronAPI?.setGeminiKey) {
      window.electronAPI.setGeminiKey(config.gemini.apiKey || '').catch(err => {
        console.warn('Error al guardar API Key en safeStorage:', err);
      });
      // Purgar de localStorage para resguardar la seguridad de la clave
      safeRemoveItem('gemini_api_key');
    } else {
      // Fallback web tradicional
      if (config.gemini.apiKey) {
        safeSetItem('gemini_api_key', config.gemini.apiKey);
      } else {
        safeRemoveItem('gemini_api_key');
      }
    }

    safeSetItem(STORAGE_KEY_CONFIG, JSON.stringify(config));
    safeSetItem('gemini_model', config.gemini.model || 'gemini-2.5-flash');
    safeSetItem('gemini_export_analizar_todos', String(config.gemini.analizarTodosAlExportar));

    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('slep:config_updated', { detail: config }));
    }

    // Persistencia local en SQLite (row id = 'global') en background no bloqueante
    import('../database/dbCore')
      .then(async ({ getDb, persistDb }) => {
        const db = await getDb();
        db.run(
          `INSERT INTO configuracion_general (
            id, parametros_mineduc_json, ui_config_json, asesores_registrados_json,
            feature_flags_json, actualizado_por, ultima_modificacion
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET
            parametros_mineduc_json = excluded.parametros_mineduc_json,
            ui_config_json = excluded.ui_config_json,
            asesores_registrados_json = excluded.asesores_registrados_json,
            feature_flags_json = excluded.feature_flags_json,
            actualizado_por = COALESCE(excluded.actualizado_por, configuracion_general.actualizado_por),
            ultima_modificacion = excluded.ultima_modificacion;`,
          [
            'global',
            JSON.stringify(config.parametrosMineduc || PARAMETROS_MINEDUC_DEFAULT),
            JSON.stringify(config.ui || UI_CONFIG_DEFAULT),
            JSON.stringify(config.asesoresRegistrados || []),
            JSON.stringify(featureFlagsNorm),
            actualizadoPor || config.asesorActivoEmail || config.asesorActivoNombre || null,
            ultimaModificacion
          ]
        );
        await persistDb(true);
      })
      .catch(err => console.warn('[configuracionGeneral] Aviso guardando en SQLite:', err));

    if (isSupabaseEnabled()) {
      const payloadConFlags = {
        id: 'global',
        parametros_mineduc_json: config.parametrosMineduc,
        ui_config_json: config.ui,
        asesores_registrados_json: config.asesoresRegistrados,
        feature_flags_json: featureFlagsNorm,
        actualizado_por: actualizadoPor || config.asesorActivoEmail || null,
        ultima_modificacion: config.ultimaModificacion
      };
      supabase
        .from('configuracion_general')
        .upsert(payloadConFlags, { onConflict: 'id' })
        .then(async (res: any) => {
          if (res?.error?.code === 'PGRST204' && String(res.error.message || '').includes('feature_flags_json')) {
            const { feature_flags_json: _omit, ...fallbackPayload } = payloadConFlags;
            const retry = await supabase
              .from('configuracion_general')
              .upsert(fallbackPayload, { onConflict: 'id' });
            if (retry?.error) {
              console.warn('[configuracionGeneral] Error sincronizando con Supabase (fallback):', retry.error);
            }
          } else if (res?.error) {
            console.warn('[configuracionGeneral] Error sincronizando con Supabase:', res.error);
          }
        }, (err: any) => console.warn('[configuracionGeneral] Error sincronizando con Supabase:', err));
    }
  } catch (e) {
    console.error('Error al guardar configuración general:', e);
  }
}

/**
 * Consulta y sincroniza la configuración general desde Supabase en la nube
 */
export async function cargarConfiguracionGeneralRemota(): Promise<ConfiguracionGeneral | null> {
  if (!isSupabaseEnabled()) return null;
  try {
    const { data, error } = await supabase
      .from('configuracion_general')
      .select('*')
      .eq('id', 'global')
      .maybeSingle();

    if (!error && data) {
      const local = cargarConfiguracionGeneral();
      let remoteFlags: Partial<FeatureFlagsMovilidad> = {};
      if (data.feature_flags_json) {
        try {
          remoteFlags = typeof data.feature_flags_json === 'string'
            ? JSON.parse(data.feature_flags_json)
            : data.feature_flags_json;
        } catch {}
      }
      const updated: ConfiguracionGeneral = {
        ...local,
        parametrosMineduc: data.parametros_mineduc_json || local.parametrosMineduc,
        ui: data.ui_config_json || local.ui,
        asesoresRegistrados: Array.isArray(data.asesores_registrados_json) && data.asesores_registrados_json.length > 0
          ? data.asesores_registrados_json
          : local.asesoresRegistrados,
        featureFlags: {
          ...FEATURE_FLAGS_MOVILIDAD_DEFAULT,
          ...(local.featureFlags || {}),
          ...remoteFlags
        },
        ultimaModificacion: data.ultima_modificacion || local.ultimaModificacion
      };
      safeSetItem(STORAGE_KEY_CONFIG, JSON.stringify(updated));
      return updated;
    }
  } catch (err) {
    console.warn('[configuracionGeneral] Error leyendo configuración de Supabase:', err);
  }
  return null;
}

/**
 * Obtiene el asesor activo configurado en el sistema.
 */
export function obtenerAsesorActivo(): PerfilAsesor {
  const config = cargarConfiguracionGeneral();
  const asesor = config.asesoresRegistrados.find(a => a.id === config.asesorActivoId || a.nombre === config.asesorActivoNombre);
  if (asesor) return asesor;
  return {
    id: config.asesorActivoId || 'asesor-1',
    nombre: config.asesorActivoNombre || 'Rodrigo Fuentes Uribe',
    email: config.asesorActivoEmail || 'rodrigo.fuentes@slepvallediguillin.cl',
    telefono: config.asesorActivoTelefono,
    cargo: config.asesorActivoCargo || 'Asesor Técnico Pedagógico UATP'
  };
}

/**
 * Establece el asesor activo actual.
 */
export function establecerAsesorActivo(asesorId: string): ConfiguracionGeneral {
  const config = cargarConfiguracionGeneral();
  const asesor = config.asesoresRegistrados.find(a => a.id === asesorId);
  if (asesor) {
    config.asesorActivoId = asesor.id;
    config.asesorActivoNombre = asesor.nombre;
    config.asesorActivoEmail = asesor.email;
    config.asesorActivoTelefono = asesor.telefono;
    config.asesorActivoCargo = asesor.cargo;
    guardarConfiguracionGeneral(config);
  }
  return config;
}

/**
 * Agrega o actualiza un asesor en la lista de asesores registrados.
 * Unifica por id, correo institucional o nombre completo para evitar duplicaciones.
 */
export function guardarPerfilAsesor(asesor: PerfilAsesor): ConfiguracionGeneral {
  const config = cargarConfiguracionGeneral();
  const cleanId = (asesor.id || '').trim();
  const cleanEmail = (asesor.email || '').trim().toLowerCase();
  const cleanNombre = (asesor.nombre || '').trim().toLowerCase();

  const idx = config.asesoresRegistrados.findIndex(a => {
    if (cleanId && a.id === cleanId) return true;
    if (cleanEmail && (a.email || '').trim().toLowerCase() === cleanEmail) return true;
    if (cleanNombre && (a.nombre || '').trim().toLowerCase() === cleanNombre) return true;
    return false;
  });

  if (idx >= 0) {
    const previo = config.asesoresRegistrados[idx];
    config.asesoresRegistrados[idx] = {
      ...previo,
      ...asesor,
      id: previo.id || asesor.id,
      nombre: asesor.nombre.trim(),
      email: asesor.email.trim(),
      cargo: asesor.cargo?.trim() || previo.cargo,
      telefono: asesor.telefono?.trim() || previo.telefono,
      colorBadge: asesor.colorBadge || previo.colorBadge || '#2563eb'
    };
    if (config.asesorActivoId === previo.id || config.asesorActivoId === asesor.id) {
      config.asesorActivoNombre = asesor.nombre.trim();
      config.asesorActivoEmail = asesor.email.trim();
      config.asesorActivoTelefono = asesor.telefono;
      config.asesorActivoCargo = asesor.cargo;
    }
  } else {
    config.asesoresRegistrados.push({
      ...asesor,
      id: asesor.id || `asesor-${Date.now()}`,
      nombre: asesor.nombre.trim(),
      email: asesor.email.trim()
    });
  }
  guardarConfiguracionGeneral(config);
  return config;
}

/**
 * Elimina un asesor del registro.
 */
export function eliminarPerfilAsesor(asesorId: string): ConfiguracionGeneral {
  const config = cargarConfiguracionGeneral();
  config.asesoresRegistrados = config.asesoresRegistrados.filter(a => a.id !== asesorId);
  if (config.asesorActivoId === asesorId && config.asesoresRegistrados.length > 0) {
    const primer = config.asesoresRegistrados[0];
    config.asesorActivoId = primer.id;
    config.asesorActivoNombre = primer.nombre;
    config.asesorActivoEmail = primer.email;
    config.asesorActivoTelefono = primer.telefono;
    config.asesorActivoCargo = primer.cargo;
  }
  guardarConfiguracionGeneral(config);
  return config;
}

/**
 * Reconcilia bidireccionalmente el registro de Asesores UATP de la configuración con
 * los usuarios del sistema que posean el rol 'asesor_uatp'.
 */
export function sincronizarEquipoAsesoresConUsuariosLocales(
  usuarios: { id: string; username: string; nombreCompleto: string; email?: string; role: string; cargo?: string; carteraRbds?: string[] }[],
  colegios: Establecimiento[] = []
): ConfiguracionGeneral {
  const config = cargarConfiguracionGeneral();
  let huboCambios = false;

  const nombresPrueba = new Set([
    'rodrigo fuentes uribe',
    'marcela navarrete díaz',
    'marcela navarrete diaz',
    'claudia morales san martín',
    'claudia morales san martin',
    'gonzalo sepúlveda alarcón',
    'gonzalo sepulveda alarcon',
    'uatp valle diguillín',
    'uatp valle diguillin'
  ]);

  const asesoresUsuarios = usuarios.filter(u => u.role === 'asesor_uatp');

  // Purga estricta: los asesores registrados deben corresponder a usuarios activos con rol asesor_uatp
  if (asesoresUsuarios.length > 0) {
    const validEmails = new Set(asesoresUsuarios.map(u => (u.email || '').trim().toLowerCase()).filter(Boolean));
    const validUsernames = new Set(asesoresUsuarios.map(u => u.username.trim().toLowerCase()));
    const validNombres = new Set(asesoresUsuarios.map(u => u.nombreCompleto.trim().toLowerCase()));
    const validIds = new Set(asesoresUsuarios.map(u => u.id));

    const previosCount = config.asesoresRegistrados.length;
    config.asesoresRegistrados = config.asesoresRegistrados.filter(a => {
      const nom = a.nombre.trim().toLowerCase();
      const mail = (a.email || '').trim().toLowerCase();
      if (nombresPrueba.has(nom)) return false;
      return validIds.has(a.id) || validEmails.has(mail) || validNombres.has(nom);
    });

    if (config.asesoresRegistrados.length !== previosCount) {
      huboCambios = true;
    }
  }

  for (const u of asesoresUsuarios) {
    const cleanEmail = (u.email || '').trim().toLowerCase();
    const cleanNombre = u.nombreCompleto.trim().toLowerCase();

    const idx = config.asesoresRegistrados.findIndex(a =>
      a.id === u.id ||
      (cleanEmail && (a.email || '').trim().toLowerCase() === cleanEmail) ||
      (a.nombre || '').trim().toLowerCase() === cleanNombre
    );

    if (idx >= 0) {
      const previo = config.asesoresRegistrados[idx];
      if (
        previo.nombre !== u.nombreCompleto ||
        (u.email && previo.email !== u.email) ||
        (u.cargo && previo.cargo !== u.cargo)
      ) {
        config.asesoresRegistrados[idx] = {
          ...previo,
          nombre: u.nombreCompleto,
          email: u.email || previo.email,
          cargo: u.cargo || previo.cargo
        };
        huboCambios = true;
      }
    } else {
      config.asesoresRegistrados.push({
        id: u.id,
        nombre: u.nombreCompleto,
        email: u.email || `${u.username}@slepvallediguillin.cl`,
        cargo: u.cargo || 'Asesor Técnico Pedagógico UATP',
        colorBadge: '#2563eb'
      });
      huboCambios = true;
    }
  }

  if (huboCambios) {
    guardarConfiguracionGeneral(config);
  }
  return config;
}

/**
 * Reasigna masivamente un conjunto de establecimientos por RBD a un asesor UATP en SQLite y Supabase.
 */
export async function reasignarColegiosMasivo(
  rbds: string[],
  nuevoAsesorNombre: string,
  colegiosActuales: Establecimiento[]
): Promise<void> {
  const rbdSet = new Set(rbds.map(r => r.trim()).filter(Boolean));
  if (rbdSet.size === 0) return;

  const targetAsesor = nuevoAsesorNombre.trim();
  const targetNorm = targetAsesor.toLowerCase();
  const modificados: Establecimiento[] = [];
  const cambiosBatch: { rbd: string; asesorUatp?: string }[] = [];

  for (const est of colegiosActuales) {
    const estRbd = est.rbd.trim();
    if (rbdSet.has(estRbd)) {
      const actualizado: Establecimiento = {
        ...est,
        asesorUatp: targetAsesor || undefined
      };
      modificados.push(actualizado);
      cambiosBatch.push({ rbd: estRbd, asesorUatp: targetAsesor || undefined });
    }
  }

  if (cambiosBatch.length > 0) {
    await actualizarAsesorUatpBatch(cambiosBatch);
  }

  if (modificados.length > 0 && isSupabaseEnabled()) {
    await SupabaseDotacionService.guardarEstablecimientosBatch(modificados);
  }

  // Mantener sincronizada la carteraRbds de los usuarios asesor_uatp (solo en reasignaciones acotadas < 50 RBDs
  // para evitar que una asignación masiva territorial borre silenciosamente la cartera de todo el equipo UATP)
  if (rbdSet.size < 50) {
    try {
      const usuarios = AuthService.getUsuariosLocal();
      const usuariosModificados = [];
      for (const u of usuarios) {
        if (normalizarRol(u.role) !== 'asesor_uatp') continue;
        const esDestino = Boolean(targetNorm && u.nombreCompleto.trim().toLowerCase() === targetNorm);
        const actual = (u.carteraRbds || []).map(r => r.trim()).filter(Boolean);
        let siguiente: string[];
        if (esDestino) {
          siguiente = Array.from(new Set([...actual, ...rbdSet]));
        } else {
          siguiente = actual.filter(r => !rbdSet.has(r));
        }
        if (siguiente.length !== actual.length || siguiente.some((r, idx) => r !== actual[idx])) {
          usuariosModificados.push({ ...u, carteraRbds: siguiente });
        }
      }
      if (usuariosModificados.length > 0) {
        const idsMod = new Map(usuariosModificados.map(u => [u.id, u]));
        const listaActualizada = usuarios.map(u => idsMod.get(u.id) || u);
        if (typeof localStorage !== 'undefined') {
          localStorage.setItem('slep_usuarios_sistema_v2', JSON.stringify(listaActualizada));
        }
        await guardarUsuariosBatchDb(usuariosModificados);
      }
    } catch (err) {
      console.warn('[reasignarColegiosMasivo] Aviso sincronizando carteraRbds de usuarios:', err);
    }
  }
}

/**
 * Actualiza la lista exacta de colegios asignados a un asesor UATP.
 * Asigna los colegios seleccionados y desasigna los que fueron removidos de su cartera
 * (considerando también el nombre anterior del asesor si fue renombrado).
 */
export async function actualizarColegiosDeAsesor(
  asesorNombre: string,
  rbdsSeleccionados: string[],
  colegiosActuales: Establecimiento[],
  nombreAnteriorAsesor?: string
): Promise<void> {
  const rbdSet = new Set(rbdsSeleccionados.map(r => r.trim()));
  const asesorNorm = asesorNombre.trim().toLowerCase();
  const anteriorNorm = (nombreAnteriorAsesor || asesorNombre).trim().toLowerCase();
  const modificados: Establecimiento[] = [];
  const cambiosBatch: { rbd: string; asesorUatp?: string }[] = [];

  for (const est of colegiosActuales) {
    const estRbd = est.rbd.trim();
    const estAsesor = (est.asesorUatp || '').trim().toLowerCase();

    if (rbdSet.has(estRbd)) {
      if (estAsesor !== asesorNorm || est.asesorUatp !== asesorNombre.trim()) {
        const actualizado: Establecimiento = {
          ...est,
          asesorUatp: asesorNombre.trim()
        };
        modificados.push(actualizado);
        cambiosBatch.push({ rbd: estRbd, asesorUatp: asesorNombre.trim() });
      }
    } else {
      if (estAsesor === asesorNorm || (anteriorNorm && estAsesor === anteriorNorm)) {
        const actualizado: Establecimiento = {
          ...est,
          asesorUatp: undefined
        };
        modificados.push(actualizado);
        cambiosBatch.push({ rbd: estRbd, asesorUatp: undefined });
      }
    }
  }

  if (cambiosBatch.length > 0) {
    await actualizarAsesorUatpBatch(cambiosBatch);
  }

  if (modificados.length > 0 && isSupabaseEnabled()) {
    await SupabaseDotacionService.guardarEstablecimientosBatch(modificados);
  }
}

/**
 * Restablece todas las configuraciones a sus valores de fábrica.
 */
export function restablecerConfiguracionPorDefecto(): ConfiguracionGeneral {
  const def = {
    ...CONFIGURACION_DEFAULT,
    featureFlags: { ...FEATURE_FLAGS_MOVILIDAD_DEFAULT },
    ultimaModificacion: new Date().toISOString()
  };
  guardarConfiguracionGeneral(def);
  return def;
}
