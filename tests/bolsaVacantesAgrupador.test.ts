import { describe, it, expect } from 'vitest';
import {
  agruparVacantesBolsa,
  evaluarPaqueteHorasSeleccionado
} from '../src/views/movilidad/bolsaVacantesAgrupador';
import { Docente, Establecimiento } from '../src/types';

const colegiosByRbd = new Map<string, Establecimiento>([
  [
    '1001',
    {
      id: 'est_1001',
      rbd: '1001',
      nombre: 'Escuela Los Tilcos',
      comuna: 'Bulnes',
      regimen: 'JEC',
      porcentajePrioritarios: 70
    }
  ],
  [
    '1002',
    {
      id: 'est_1002',
      rbd: '1002',
      nombre: 'Liceo Santa Clara',
      comuna: 'Bulnes',
      regimen: 'JEC',
      porcentajePrioritarios: 72
    }
  ],
  [
    '1003',
    {
      id: 'est_1003',
      rbd: '1003',
      nombre: 'Escuela Quillón Sur',
      comuna: 'Quillón',
      regimen: 'JEC',
      porcentajePrioritarios: 68
    }
  ]
]);

function makeVacante(overrides: Partial<Docente> & { id: string; rbd: string }): Docente {
  return {
    run: `VAC-${overrides.rbd}-1000`,
    nombres: 'VACANTE POR PROVEER',
    apellidos: 'DOCENTE',
    calidadJuridica: 'CONTRATA',
    estamento: 'DOCENTE_AULA',
    horasContrato: 20,
    horasSubvencionGeneralContrata: 20,
    esVacanteNn: true,
    tipoVacante: 'NECESIDAD_ESCUELA',
    ...overrides
  };
}

describe('bolsaVacantesAgrupador - Agrupación y Paquetes de Horas', () => {
  const v1 = makeVacante({
    id: 'v1',
    rbd: '1001',
    asignaturaPrincipal: 'Matemática',
    horasContrato: 18,
    horasSubvencionGeneralContrata: 18
  });
  const v2 = makeVacante({
    id: 'v2',
    rbd: '1002',
    asignaturaPrincipal: 'Matematica',
    horasContrato: 22,
    horasSubvencionGeneralContrata: 22
  });
  const v3 = makeVacante({
    id: 'v3',
    rbd: '1003',
    asignaturaPrincipal: 'Módulo Gastronomía TP',
    horasContrato: 30,
    horasSubvencionGeneralContrata: 0,
    horasSepContrata: 30
  });
  const v4 = makeVacante({
    id: 'v4',
    rbd: '1001',
    asignaturaPrincipal: 'Módulo Gastronomía TP',
    horasContrato: 24,
    horasSubvencionGeneralContrata: 24
  });

  it('1. Agrupa por ASIGNATURA_MODULO unificando variantes con y sin tilde y marca paquete viable <= 44h', () => {
    const grupos = agruparVacantesBolsa({
      vacantes: [v1, v2, v3, v4],
      modo: 'ASIGNATURA_MODULO',
      colegiosByRbd
    });

    expect(grupos).toHaveLength(2);
    // Ordenados por totalHoras descendente: Gastronomía (54h), Matemática (40h)
    expect(grupos[0].titulo).toBe('Módulo Gastronomía TP');
    expect(grupos[0].totalHoras).toBe(54);
    expect(grupos[0].sugerenciaPaquete.tipo).toBe('EXCEDE_44H');
    expect(grupos[0].sugerenciaPaquete.docentesEquivalentes).toBe(2);

    expect(grupos[1].titulo).toBe('Matemática');
    expect(grupos[1].vacantes).toHaveLength(2);
    expect(grupos[1].totalHoras).toBe(40);
    expect(grupos[1].sugerenciaPaquete.tipo).toBe('COMBINABLE_44H');
    expect(grupos[1].sugerenciaPaquete.horasRestantes44).toBe(4);
  });

  it('2. Agrupa por ASIGNATURA_COMUNA y COMUNA correctamente', () => {
    const gruposAsigCom = agruparVacantesBolsa({
      vacantes: [v1, v2, v3, v4],
      modo: 'ASIGNATURA_COMUNA',
      colegiosByRbd
    });
    expect(gruposAsigCom).toHaveLength(3);
    const matBulnes = gruposAsigCom.find(g => g.clave === 'matematica__bulnes');
    expect(matBulnes?.totalHoras).toBe(40);
    expect(matBulnes?.totalEstablecimientos).toBe(2);

    const gruposComuna = agruparVacantesBolsa({
      vacantes: [v1, v2, v3, v4],
      modo: 'COMUNA',
      colegiosByRbd
    });
    expect(gruposComuna).toHaveLength(2);
    const bulnes = gruposComuna.find(g => g.clave === 'bulnes');
    expect(bulnes?.totalHoras).toBe(64);
    expect(bulnes?.vacantes).toHaveLength(3);
  });

  it('3. evaluarPaqueteHorasSeleccionado calcula tope 44h, itinerancia, comunas y texto resumen', () => {
    const evalOk = evaluarPaqueteHorasSeleccionado([v1, v2], colegiosByRbd);
    expect(evalOk.cantidad).toBe(2);
    expect(evalOk.totalHoras).toBe(40);
    expect(evalOk.horasDisponiblesHasta44).toBe(4);
    expect(evalOk.excede44h).toBe(false);
    expect(evalOk.establecimientosDistintos).toBe(2);
    expect(evalOk.requiereItinerancia).toBe(true);
    expect(evalOk.comunasDistintas).toEqual(['Bulnes']);
    expect(evalOk.textoResumen).toContain('40h / 44h');
    expect(evalOk.textoResumen).toContain('Escuela Los Tilcos');

    const evalExceso = evaluarPaqueteHorasSeleccionado([v3, v4], colegiosByRbd);
    expect(evalExceso.excede44h).toBe(true);
    expect(evalExceso.totalHoras).toBe(54);
    expect(evalExceso.comunasDistintas).toEqual(['Bulnes', 'Quillón']);
  });
});
