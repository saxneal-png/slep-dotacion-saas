import { supabase, isSupabaseEnabled } from '../supabaseClient';
import {
  mapAsistenteFromDb,
  mapDocenteFromDb,
  mapEstablecimientoFromDb
} from '../supabaseDotacionService';
import type { AsistenteEducacion, Docente, Establecimiento } from '../../types';

const PAGE_SIZE = 1000;

/**
 * Lectura paginada estrictamente de SOLO LECTURA (.select exclusivamente).
 * Prohibido ejecutar INSERT, UPDATE, DELETE o UPSERT desde este módulo.
 */
async function selectPaginadoSoloLectura<T>(
  tabla: 'establecimientos' | 'docentes' | 'asistentes_educacion',
  mapper: (row: any) => T,
  periodo?: number
): Promise<T[]> {
  if (!isSupabaseEnabled() || !supabase) {
    throw new Error('Supabase no está habilitado en este entorno.');
  }

  const results: T[] = [];
  let from = 0;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    let query = supabase.from(tabla).select('*').range(from, from + PAGE_SIZE - 1);
    if (periodo !== undefined && tabla !== 'establecimientos') {
      query = query.eq('periodo', periodo);
    }
    const { data, error } = await query;
    if (error) {
      throw new Error(`Error leyendo ${tabla} (solo lectura): ${error.message}`);
    }
    if (!data || data.length === 0) break;
    for (const row of data) {
      results.push(mapper(row));
    }
    if (data.length < PAGE_SIZE) break;
    from += PAGE_SIZE;
  }

  return results;
}

export async function cargarDatosAuditoriaDesdeSupabaseSoloLectura(
  periodo: number = 2027
): Promise<{
  establecimientos: Establecimiento[];
  docentes: Docente[];
  asistentes: AsistenteEducacion[];
}> {
  const [establecimientos, docentes, asistentes] = await Promise.all([
    selectPaginadoSoloLectura('establecimientos', mapEstablecimientoFromDb),
    selectPaginadoSoloLectura('docentes', mapDocenteFromDb, periodo),
    selectPaginadoSoloLectura('asistentes_educacion', mapAsistenteFromDb, periodo)
  ]);

  return { establecimientos, docentes, asistentes };
}
