import { describe, it, expect, beforeEach, vi } from 'vitest';

const supabaseMocks = vi.hoisted(() => ({
  fromMock: vi.fn(),
  isSupabaseEnabledMock: vi.fn(() => true)
}));

vi.mock('../src/services/supabaseClient', () => ({
  SUPABASE_URL: 'https://example.supabase.co',
  SUPABASE_ANON_KEY: 'anon-key',
  SUPABASE_PUBLISHABLE_KEY: 'pub-key',
  isSupabaseEnabled: () => supabaseMocks.isSupabaseEnabledMock(),
  supabase: {
    from: supabaseMocks.fromMock
  }
}));

import {
  getDb,
  guardarEstablecimiento,
  reiniciarTodaLaBaseDatos
} from '../src/database/db';
import {
  esRbdEliminado,
  registrarRbdEliminado
} from '../src/database/repositories/establecimientosRepo';
import {
  guardarAsistentesBatchSync,
  listarAsistentesSync,
  obtenerAsistentePorIdSync
} from '../src/database/repositories/asistentesRepo';
import { SupabaseDotacionService } from '../src/services/supabaseDotacionService';
import { AsistenteEducacion, Establecimiento } from '../src/types';

const PERIODO = 2027;
const RBD = '88991';

const escuelaFixture: Establecimiento = {
  id: `est_${RBD}`,
  rbd: RBD,
  nombre: 'ESCUELA BLINDAJE SYNC',
  comuna: 'Chillán',
  regimen: 'JEC',
  porcentajePrioritarios: 60,
  tipoPerfil: 'BASICA',
  modalidadesAutorizadas: ['BASICA']
};

describe('Blindaje de Sincronización Híbrida (Bloque 1B)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabaseMocks.isSupabaseEnabledMock.mockReturnValue(true);
  });

  it('guardarAsistentesBatchSync preserva las 5 columnas de vacantes al guardar y leer desde SQLite', async () => {
    const db = await getDb();
    await reiniciarTodaLaBaseDatos();
    await guardarEstablecimiento(escuelaFixture);

    const vacante: AsistenteEducacion = {
      id: `ast_vac_${RBD}_1`,
      rbd: RBD,
      periodo: PERIODO,
      run: 'NN-VAC-001',
      nombres: 'VACANTE',
      apellidos: 'ASISTENTE PIE',
      cargoFuncion: 'Fonoaudiólogo/a',
      estamento: 'PROFESIONAL',
      horasContrato: 30,
      horasSubvencionGeneralIndefinido: 0,
      horasSubvencionGeneralPlazoFijo: 0,
      horasSepIndefinido: 0,
      horasSepPlazoFijo: 0,
      horasPieIndefinido: 0,
      horasPiePlazoFijo: 30,
      esDuplaPsicosocial: false,
      esEquipoPie: true,
      esTecnicoParvulo: false,
      esAuxiliarServicio: false,
      esInspectorPatio: false,
      activo: true,
      esVacanteNn: true,
      tipoVacante: 'NUEVA_CREACION',
      justificacionVacante: 'Incremento cobertura PIE decreto 170',
      estadoNecesidad: 'ENVIADA_A_MOVILIDAD',
      motivoEstadoNecesidad: 'Validada por jefatura UATP'
    };

    const titular: AsistenteEducacion = {
      id: `ast_tit_${RBD}_2`,
      rbd: RBD,
      periodo: PERIODO,
      run: '12.345.678-5',
      nombres: 'ANA',
      apellidos: 'PEREZ',
      cargoFuncion: 'Inspector/a de Patio',
      estamento: 'PARADOCENTE',
      horasContrato: 44,
      horasSubvencionGeneralIndefinido: 44,
      horasSubvencionGeneralPlazoFijo: 0,
      horasSepIndefinido: 0,
      horasSepPlazoFijo: 0,
      horasPieIndefinido: 0,
      horasPiePlazoFijo: 0,
      esDuplaPsicosocial: false,
      esEquipoPie: false,
      esTecnicoParvulo: false,
      esAuxiliarServicio: false,
      esInspectorPatio: true,
      activo: true,
      esVacanteNn: false
    };

    guardarAsistentesBatchSync(db, [vacante, titular], RBD, PERIODO, true);

    const recuperado = obtenerAsistentePorIdSync(db, vacante.id);
    expect(recuperado).not.toBeNull();
    expect(recuperado?.esVacanteNn).toBe(true);
    expect(recuperado?.tipoVacante).toBe('NUEVA_CREACION');
    expect(recuperado?.justificacionVacante).toBe('Incremento cobertura PIE decreto 170');
    expect(recuperado?.estadoNecesidad).toBe('ENVIADA_A_MOVILIDAD');
    expect(recuperado?.motivoEstadoNecesidad).toBe('Validada por jefatura UATP');

    const lista = listarAsistentesSync(db, RBD, PERIODO);
    expect(lista).toHaveLength(2);
    const vacanteEnLista = lista.find(a => a.id === vacante.id);
    expect(vacanteEnLista?.esVacanteNn).toBe(true);
    expect(vacanteEnLista?.tipoVacante).toBe('NUEVA_CREACION');
    expect(vacanteEnLista?.justificacionVacante).toBe('Incremento cobertura PIE decreto 170');
    expect(vacanteEnLista?.estadoNecesidad).toBe('ENVIADA_A_MOVILIDAD');
    expect(vacanteEnLista?.motivoEstadoNecesidad).toBe('Validada por jefatura UATP');

    const titularEnLista = lista.find(a => a.id === titular.id);
    expect(titularEnLista?.esVacanteNn).toBe(false);
    expect(titularEnLista?.tipoVacante).toBeUndefined();
    expect(titularEnLista?.justificacionVacante).toBeUndefined();
    expect(titularEnLista?.estadoNecesidad).toBeUndefined();
    expect(titularEnLista?.motivoEstadoNecesidad).toBeUndefined();
  });

  it('SupabaseDotacionService.fetchAllRows propaga el error en la primera página en vez de retornar []', async () => {
    const dbError = { message: 'JWT expired', code: 'PGRST301' };
    supabaseMocks.fromMock.mockReturnValue({
      select: () => ({
        range: async () => ({ data: null, error: dbError })
      })
    });

    await expect(SupabaseDotacionService.fetchAllRows('docentes')).rejects.toEqual(dbError);
  });

  it('SupabaseDotacionService.fetchAllRows propaga el error en una página posterior en vez de truncar resultados', async () => {
    const networkError = new Error('Network timeout on page 2');
    const page1 = [{ id: 'd1' }, { id: 'd2' }];
    let callCount = 0;

    supabaseMocks.fromMock.mockReturnValue({
      select: () => ({
        range: async () => {
          callCount += 1;
          if (callCount === 1) {
            return { data: page1, error: null };
          }
          return { data: null, error: networkError };
        }
      })
    });

    await expect(SupabaseDotacionService.fetchAllRows('docentes', undefined, 2)).rejects.toThrow(
      'Network timeout on page 2'
    );
    expect(callCount).toBe(2);
  });

  it('guardarEstablecimiento no desmarca un RBD eliminado cuando skipCloudSync=true y sí lo desmarca cuando es false', async () => {
    await getDb();
    await reiniciarTodaLaBaseDatos();
    supabaseMocks.fromMock.mockReturnValue({
      upsert: async () => ({ error: null })
    });

    await registrarRbdEliminado(RBD, 'Super Usuario');
    expect(await esRbdEliminado(RBD)).toBe(true);

    // Sincronización desde nube / seedData (skipCloudSync = true) NO debe resucitar/desmarcar
    await guardarEstablecimiento(escuelaFixture, true);
    expect(await esRbdEliminado(RBD)).toBe(true);

    // Guardado manual (skipCloudSync = false) SÍ debe desmarcar
    await guardarEstablecimiento(escuelaFixture, false);
    expect(await esRbdEliminado(RBD)).toBe(false);
  });
});
