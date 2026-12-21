import initSqlJs, { Database } from 'sql.js';
import { getEmbeddedSqlWasm } from './sqlWasmBinary';
import { INIT_SCHEMA_SQL, runMigrations, hasAppliedMigration, markAppliedMigration } from './schema';
import { getIdbBytes, setIdbBytes, deleteIdbBytes } from './idbStorage';

let dbInstance: Database | null = null;
let dbInitPromise: Promise<Database> | null = null;
let dirtyVersion = 0;
let persistedVersion = 0;
const STORAGE_KEY = 'slep_valle_diguillin_sqlite_db_2027';
const LEGACY_STORAGE_KEY = 'slep_valle_diguillin_sqlite_db';

export async function getDb(): Promise<Database> {
  if (dbInstance) return dbInstance;
  if (dbInitPromise) return dbInitPromise;

  dbInitPromise = (async () => {

  // Limpieza proactiva de caché previa pre-2027 en el navegador
  if (typeof localStorage !== 'undefined') {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
  }
  try {
    await deleteIdbBytes(LEGACY_STORAGE_KEY);
  } catch (_) {}

  let SQL: any;
  try {
    const wasmBytes = getEmbeddedSqlWasm();
    const arrayBuffer = wasmBytes.buffer.slice(
      wasmBytes.byteOffset,
      wasmBytes.byteOffset + wasmBytes.byteLength
    ) as ArrayBuffer;

    SQL = await initSqlJs({
      wasmBinary: arrayBuffer
    });
  } catch (err) {
    console.warn('Fallo inicialización con wasmBinary embebido, intentando locateFile:', err);
    SQL = await initSqlJs({
      locateFile: file => `./${file}`
    });
  }

  let db: Database;
  let rawBytes: Uint8Array | null = await getIdbBytes(STORAGE_KEY);

  // Si no está en IndexedDB, verificar si existe migración pendiente desde localStorage
  if (!rawBytes && typeof localStorage !== 'undefined') {
    const savedData = localStorage.getItem(STORAGE_KEY);
    if (savedData) {
      try {
        rawBytes = new Uint8Array(JSON.parse(savedData));
        // Migrar a IndexedDB y limpiar localStorage
        await setIdbBytes(STORAGE_KEY, rawBytes);
        localStorage.removeItem(STORAGE_KEY);
        console.log('Migración exitosa de SQLite DB desde localStorage a IndexedDB.');
      } catch (e) {
        console.error('Error al migrar datos desde localStorage:', e);
      }
    }
  }

  if (rawBytes) {
    try {
      db = new SQL.Database(rawBytes);
    } catch (e) {
      console.error('Error al restaurar SQLite DB, creando nueva:', e);
      db = new SQL.Database();
    }
  } else {
    db = new SQL.Database();
  }

  dbInstance = db;
  try {
    dbInstance.run("PRAGMA foreign_keys = ON;");
  } catch (e) {
    console.warn('Advertencia al habilitar PRAGMA foreign_keys:', e);
  }
  runMigrations(dbInstance);

  // Control interno SQLite para inicio 2027: nunca borrar datos 2027 existentes por pérdida de localStorage
  if (!hasAppliedMigration(dbInstance, 'clean_init_2027_v1')) {
    try {
      const yaTieneDatos2027 =
        Number(dbInstance.exec("SELECT COUNT(*) FROM docentes WHERE periodo = 2027;")[0]?.values[0]?.[0] || 0) > 0 ||
        Number(dbInstance.exec("SELECT COUNT(*) FROM cursos_sae WHERE periodo = 2027;")[0]?.values[0]?.[0] || 0) > 0 ||
        Number(dbInstance.exec("SELECT COUNT(*) FROM asistentes_educacion WHERE periodo = 2027;")[0]?.values[0]?.[0] || 0) > 0;
      const teniaFlagLegacy =
        typeof localStorage !== 'undefined' && localStorage.getItem('slep_dotacion_2027_clean_v1') === 'true';

      if (!yaTieneDatos2027 && !teniaFlagLegacy) {
        dbInstance.run("DELETE FROM asignaciones_horarias WHERE periodo < 2027;");
        dbInstance.run("DELETE FROM cursos_sae WHERE periodo < 2027;");
        dbInstance.run("DELETE FROM docentes WHERE periodo < 2027;");
        dbInstance.run("DELETE FROM asistentes_educacion WHERE periodo < 2027;");
      }
      markAppliedMigration(dbInstance, 'clean_init_2027_v1');
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem('slep_dotacion_2027_clean_v1', 'true');
      }
    } catch (e) {
      console.warn('[SQLite] Aviso durante verificación de migración 2027:', e);
    }
  }

  persistDb();
  return dbInstance;
  })();

  try {
    return await dbInitPromise;
  } finally {
    dbInitPromise = null;
  }
}

let lastPersistTime: string = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export type PersistListener = (status: 'saved' | 'error', time: string, error?: string) => void;
let persistListeners: PersistListener[] = [];

export function subscribePersist(cb: PersistListener): () => void {
  persistListeners.push(cb);
  return () => {
    persistListeners = persistListeners.filter(l => l !== cb);
  };
}

export function getUltimaHoraGuardado(): string {
  return lastPersistTime;
}

let persistDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let isDbDirty = false;
let persistChain: Promise<void> = Promise.resolve();

const SYNC_CHANNEL_NAME = 'slep_sqlite_sync';
const tabId =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

type SqliteSyncMessage = { type: 'DB_SAVED'; tabId: string; ts: number };

let syncChannel: BroadcastChannel | null = null;
if (typeof BroadcastChannel !== 'undefined') {
  try {
    syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    syncChannel.addEventListener('message', (event: MessageEvent<SqliteSyncMessage>) => {
      const msg = event?.data;
      if (!msg || msg.type !== 'DB_SAVED' || msg.tabId === tabId) return;
      console.warn('[SQLite] Base de datos actualizada en otra pestaña:', msg);
      if (typeof window !== 'undefined' && typeof CustomEvent !== 'undefined') {
        window.dispatchEvent(new CustomEvent('slep-sqlite-external-update', { detail: msg }));
      }
    });
  } catch (_) {
    syncChannel = null;
  }
}

function notifyDbSaved(): void {
  if (!syncChannel) return;
  try {
    const msg: SqliteSyncMessage = { type: 'DB_SAVED', tabId, ts: Date.now() };
    syncChannel.postMessage(msg);
  } catch (_) {}
}

function flushDbToIdb(): void {
  if (!isDbDirty || !dbInstance) return;
  try {
    const data = dbInstance.export();
    if (typeof indexedDB !== 'undefined') {
      setIdbBytes(STORAGE_KEY, data)
        .then(() => {
          notifyDbSaved();
        })
        .catch(() => {});
    } else if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(data)));
      notifyDbSaved();
    }
  } catch (e) {
    console.error('Error al exportar SQLite en flush de ciclo de vida:', e);
  }
}

// Auto-guardado de emergencia en cierre, ocultamiento o desenfoque de ventana
if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', flushDbToIdb);
  window.addEventListener('pagehide', flushDbToIdb);
}
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushDbToIdb();
    }
  });
}

export function flushPersistAsync(): Promise<void> {
  if (!dbInstance || dirtyVersion <= persistedVersion) return persistChain;

  const targetVersion = dirtyVersion;
  let snapshot: Uint8Array;
  try {
    snapshot = dbInstance.export();
  } catch (e: any) {
    console.error('Error al exportar SQLite snapshot:', e);
    return persistChain;
  }

  const timestamp = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  lastPersistTime = timestamp;

  persistChain = persistChain.then(async () => {
    try {
      if (typeof indexedDB !== 'undefined') {
        await setIdbBytes(STORAGE_KEY, snapshot);
      } else if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(Array.from(snapshot)));
      }
      if (targetVersion > persistedVersion) {
        persistedVersion = targetVersion;
      }
      isDbDirty = dirtyVersion > persistedVersion;
      notifyDbSaved();
      persistListeners.forEach(l => l('saved', timestamp));
    } catch (err: any) {
      isDbDirty = true; // Mantener dirty para reintentar si falló el I/O
      console.error('Error al persistir SQLite DB en IndexedDB:', err);
      const msg = err?.name === 'QuotaExceededError'
        ? 'Límite de almacenamiento local excedido. Por favor exporta una copia SQLite como respaldo.'
        : (err?.message || 'Error de persistencia');
      persistListeners.forEach(l => l('error', timestamp, msg));
    }
  });

  return persistChain;
}

let persistPendingResolvers: Array<() => void> = [];

function resolvePendingPersistWaiters(): void {
  const resolvers = persistPendingResolvers;
  persistPendingResolvers = [];
  for (const r of resolvers) {
    try {
      r();
    } catch (_) {}
  }
}

export function persistDb(forceImmediate = false): Promise<void> {
  dirtyVersion += 1;
  isDbDirty = true;

  if (persistDebounceTimer) {
    clearTimeout(persistDebounceTimer);
    persistDebounceTimer = null;
  }

  if (forceImmediate) {
    return flushPersistAsync().finally(resolvePendingPersistWaiters);
  }

  return new Promise((resolve) => {
    persistPendingResolvers.push(resolve);
    persistDebounceTimer = setTimeout(() => {
      persistDebounceTimer = null;
      flushPersistAsync().finally(resolvePendingPersistWaiters);
    }, 300); // 300ms de debounce máximo y sin requestIdleCallback
  });
}

/**
 * Exporta el archivo binario nativo SQLite (.sqlite / .db)
 */
export async function exportarBaseDatosSqlite(): Promise<Uint8Array> {
  const db = await getDb();
  return db.export();
}

/**
 * Restaura la base de datos SQLite directamente desde un archivo binario (.sqlite / .db)
 */
/**
 * Restaura la base de datos SQLite directamente desde un archivo binario (.sqlite / .db)
 */
export async function importarBaseDatosSqlite(bytes: Uint8Array): Promise<void> {
  if (persistDebounceTimer) {
    clearTimeout(persistDebounceTimer);
    persistDebounceTimer = null;
  }
  await persistChain;

  let SQL: any;
  try {
    const wasmBytes = getEmbeddedSqlWasm();
    const arrayBuffer = wasmBytes.buffer.slice(
      wasmBytes.byteOffset,
      wasmBytes.byteOffset + wasmBytes.byteLength
    ) as ArrayBuffer;
    SQL = await initSqlJs({ wasmBinary: arrayBuffer });
  } catch (err) {
    SQL = await initSqlJs({ locateFile: file => `./${file}` });
  }
  const db = new SQL.Database(bytes);
  dbInstance = db;
  try {
    db.run("PRAGMA foreign_keys = ON;");
  } catch (_) {}
  runMigrations(db);
  await persistDb(true);
}
/**
 * Borra masivamente la dotación de un periodo específico (opcionalmente filtrado por RBD).
 */
export async function borrarDotacionPeriodo(periodo: number, rbd?: string): Promise<{
  cursosBorrados: number;
  docentesBorrados: number;
  asignacionesBorradas: number;
  asistentesBorrados: number;
}> {
  const db = await getDb();
  let whereClause = "WHERE (periodo = ? OR (periodo IS NULL AND ? = 2026))";
  let params: any[] = [periodo, periodo];

  if (rbd) {
    whereClause += " AND rbd = ?";
    params.push(rbd);
  }

  db.run("BEGIN TRANSACTION;");
  try {
    const countAsig = db.exec(`SELECT count(*) FROM asignaciones_horarias ${whereClause}`, params);
    const countCursos = db.exec(`SELECT count(*) FROM cursos_sae ${whereClause}`, params);
    const countDoc = db.exec(`SELECT count(*) FROM docentes ${whereClause}`, params);
    const countAst = db.exec(`SELECT count(*) FROM asistentes_educacion ${whereClause}`, params);

    const asignacionesBorradas = (countAsig[0]?.values[0]?.[0] as number) || 0;
    const cursosBorrados = (countCursos[0]?.values[0]?.[0] as number) || 0;
    const docentesBorrados = (countDoc[0]?.values[0]?.[0] as number) || 0;
    const asistentesBorrados = (countAst[0]?.values[0]?.[0] as number) || 0;

    db.run(`DELETE FROM asignaciones_horarias ${whereClause}`, params);
    db.run(`DELETE FROM cursos_sae ${whereClause}`, params);
    db.run(`DELETE FROM docentes ${whereClause}`, params);
    db.run(`DELETE FROM asistentes_educacion ${whereClause}`, params);

    db.run("COMMIT;");
    await persistDb(true);

    import('../services/supabaseDotacionService').then(({ SupabaseDotacionService }) => {
      SupabaseDotacionService.borrarDotacionPeriodo(periodo, rbd).catch(err =>
        console.warn('[dbCore] Aviso borrando dotación en Supabase:', err)
      );
    }).catch(() => {});

    return {
      cursosBorrados,
      docentesBorrados,
      asignacionesBorradas,
      asistentesBorrados
    };
  } catch (err) {
    db.run("ROLLBACK;");
    throw err;
  }
}

/**
 * Purga localmente las tablas del módulo Mesa de Movilidad / Egresos
 * para aislar las sesiones de establecimientos escolares.
 */
export async function purgarTablasMovilidadParaEscuela(): Promise<void> {
  const db = await getDb();
  db.run("BEGIN TRANSACTION;");
  try {
    db.run("DELETE FROM escenarios_consolidacion_snapshots;");
    db.run("DELETE FROM sync_pendientes_movilidad;");
    db.run("DELETE FROM propuestas_calce;");
    db.run("DELETE FROM escenarios_calce;");
    db.run("DELETE FROM solicitudes_movilidad;");
    db.run("DELETE FROM egresos_proyectados;");
    db.run("COMMIT;");
  } catch (err) {
    db.run("ROLLBACK;");
    throw err;
  }
  await persistDb(true);
}

/**
 * Reinicia completamente la base de datos a su estado inicial, eliminando todas las tablas y datos.
 */
export async function reiniciarTodaLaBaseDatos(): Promise<void> {
  const db = await getDb();
  db.run("BEGIN TRANSACTION;");
  try {
    db.run("DELETE FROM escenarios_consolidacion_snapshots");
    db.run("DELETE FROM sync_pendientes_movilidad");
    db.run("DELETE FROM propuestas_calce");
    db.run("DELETE FROM escenarios_calce");
    db.run("DELETE FROM solicitudes_movilidad");
    db.run("DELETE FROM egresos_proyectados");
    db.run("DELETE FROM asignaciones_horarias");
    db.run("DELETE FROM cursos_sae");
    db.run("DELETE FROM docentes");
    db.run("DELETE FROM asistentes_educacion");
    db.run("DELETE FROM salas_infraestructura");
    db.run("DELETE FROM establecimientos");
    db.run("DELETE FROM planes_estudio_mineduc");
    db.run("COMMIT;");
  } catch (err) {
    db.run("ROLLBACK;");
    throw err;
  }

  try {
    await deleteIdbBytes(STORAGE_KEY);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch (e) {
    console.error('Error clearing SQLite database storage:', e);
  }

  runMigrations(db);
  await persistDb(true);
}
