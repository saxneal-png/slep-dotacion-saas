import { describe, it, expect } from 'vitest';
import { 
  obtenerDocentesConsolidadosTerritorio,
  consolidarCarteraTerritorial 
} from '../src/services/dotacionCalculationService';
import {
  evaluarTopeTerritorialDocente,
  evaluarTopeTerritorialAsistente,
  normalizarFuentesFinanciamientoAsistente
} from '../src/services/auditoriaDocenteService';
import type { Establecimiento, Docente, AsignacionHoraria } from '../src/types';
import type { AsistenteEducacion } from '../src/types/asistentesTypes';

describe('Consolidación Territorial de Docentes Multi-Contrato y Financiamiento', () => {
  const colegioA: Establecimiento = {
    id: 'est-1',
    rbd: '3451',
    nombre: 'Liceo Manuel Bulnes',
    comuna: 'Bulnes',
    regimen: 'JEC',
    porcentajePrioritarios: 82.5 // Régimen 60/40
  };

  const colegioB: Establecimiento = {
    id: 'est-2',
    rbd: '3480',
    nombre: 'Colegio Quilamapu',
    comuna: 'Chillán Viejo',
    regimen: 'JEC',
    porcentajePrioritarios: 65.0 // Régimen 65/35
  };

  it('debe consolidar a un docente compartido entre 2 escuelas con régimen mixto y validar que 30h + 14h = 44h no infringe límite', () => {
    const docentes: Docente[] = [
      {
        id: 'doc-1',
        rbd: '3451',
        run: '13.345.678-2',
        nombres: 'Mónica',
        apellidos: 'Reyes Troncoso',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 30,
        horasSubvencionGeneralContrata: 20,
        horasSepContrata: 10
      },
      {
        id: 'doc-2',
        rbd: '3480',
        run: '13.345.678-2',
        nombres: 'Mónica',
        apellidos: 'Reyes Troncoso',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 14,
        horasSubvencionGeneralContrata: 14
      }
    ];

    const asignaciones: AsignacionHoraria[] = [
      {
        id: 'asig-1',
        rbd: '3451',
        cursoId: 'curso-1',
        docenteId: 'doc-1',
        asignatura: 'Inglés',
        horasPedagogicasAula: 12
      },
      {
        id: 'asig-2',
        rbd: '3480',
        cursoId: 'curso-2',
        docenteId: 'doc-2',
        asignatura: 'Inglés',
        horasPedagogicasAula: 8
      }
    ];

    const consolidados = obtenerDocentesConsolidadosTerritorio([colegioA, colegioB], docentes, asignaciones);

    expect(consolidados.length).toBe(1);
    const monica = consolidados[0];
    expect(monica.run).toBe('13.345.678-2');
    expect(monica.horasTotalesSlep).toBe(44);
    expect(monica.excedeLimiteSlep).toBe(false);
    expect(monica.excesoHorasSlep).toBe(0);
    expect(monica.contratos.length).toBe(2);

    // Contrato 1: Colegio A (Bulnes) bajo régimen 60/40
    const contratoA = monica.contratos.find(c => c.colegio.rbd === '3451');
    expect(contratoA).toBeDefined();
    expect(contratoA?.regimen).toBe('60/40');
    expect(contratoA?.horasPedagogicasAsignadas).toBe(12);
    expect(contratoA?.fuentesFinanciamiento.subvencionGeneralContrata).toBe(20);
    expect(contratoA?.fuentesFinanciamiento.sepContrata).toBe(10);

    // Contrato 2: Colegio B (Quilamapu) bajo régimen 65/35
    const contratoB = monica.contratos.find(c => c.colegio.rbd === '3480');
    expect(contratoB).toBeDefined();
    expect(contratoB?.regimen).toBe('65/35');
    expect(contratoB?.horasPedagogicasAsignadas).toBe(8);
    expect(contratoB?.fuentesFinanciamiento.subvencionGeneralContrata).toBe(14);

    // Resumen de financiamiento total
    expect(monica.resumenFinanciamiento.subvencionGeneral).toBe(34);
    expect(monica.resumenFinanciamiento.sep).toBe(10);
    expect(monica.resumenFinanciamiento.total).toBe(44);
  });

  it('debe detectar sobrecarga ilegal cuando la suma de horas en el SLEP supera las 44 hrs', () => {
    const docentes: Docente[] = [
      {
        id: 'doc-1',
        rbd: '3451',
        run: '9.876.543-1',
        nombres: 'Pedro',
        apellidos: 'Soto Valdés',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 30,
        horasSubvencionGeneralTitular: 30
      },
      {
        id: 'doc-2',
        rbd: '3480',
        run: '9.876.543-1',
        nombres: 'Pedro',
        apellidos: 'Soto Valdés',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 18, // 30 + 18 = 48 hrs (>44h)
        horasSubvencionGeneralContrata: 18
      }
    ];

    const consolidados = obtenerDocentesConsolidadosTerritorio([colegioA, colegioB], docentes, []);
    expect(consolidados.length).toBe(1);
    const pedro = consolidados[0];
    expect(pedro.horasTotalesSlep).toBe(48);
    expect(pedro.excedeLimiteSlep).toBe(true);
    expect(pedro.excesoHorasSlep).toBe(4);
  });

  it('debe separar horas de Inspectoría General y Coordinaciones UTP, y eximir del cálculo de proporción a directivos/técnicos 100% no aula', () => {
    const docentes: Docente[] = [
      {
        id: 'doc-dir',
        rbd: '3451',
        run: '10.111.222-3',
        nombres: 'Carlos',
        apellidos: 'Inspector Directivo',
        calidadJuridica: 'TITULAR',
        estamento: 'DIRECTIVO',
        horasContrato: 44,
        horasDirectivas: 22, // Dirección
        horasInspectorGeneral: 22, // Inspectoría General (separado de UTP)
        horasSubvencionGeneralTitular: 44
      },
      {
        id: 'doc-utp',
        rbd: '3451',
        run: '11.222.333-4',
        nombres: 'María',
        apellidos: 'Jefa UTP y CRA',
        calidadJuridica: 'TITULAR',
        estamento: 'TECNICO_PEDAGOGICO',
        horasContrato: 44,
        horasTecnicoPedagogicas: 30, // Jefatura UTP
        horasCoordinacion: 14, // Coordinaciones UTP (CRA)
        tipoCoordinacion: 'CRA',
        horasSubvencionGeneralTitular: 44
      },
      {
        id: 'doc-mixto',
        rbd: '3451',
        run: '12.333.444-5',
        nombres: 'Andrés',
        apellidos: 'Docente y Coordinador TIC',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasCoordinacion: 14, // Coordinación Enlaces UTP
        tipoCoordinacion: 'ENLACES',
        horasSubvencionGeneralContrata: 44
      }
    ];

    const asignaciones: AsignacionHoraria[] = [
      {
        id: 'asig-mixto',
        rbd: '3451',
        cursoId: 'c-1',
        docenteId: 'doc-mixto',
        asignatura: 'Tecnología',
        horasPedagogicasAula: 15
      }
    ];

    const consolidados = obtenerDocentesConsolidadosTerritorio([colegioA], docentes, asignaciones);
    expect(consolidados.length).toBe(3);

    // 1. Docente 100% Directivo (Dirección 22h + Inspector General 22h = 44h)
    const carlos = consolidados.find(c => c.run === '10.111.222-3');
    expect(carlos).toBeDefined();
    const contratoCarlos = carlos?.contratos[0];
    expect(contratoCarlos?.horasDirectivas).toBe(22);
    expect(contratoCarlos?.horasInspectorGeneral).toBe(22);
    expect(contratoCarlos?.horasDocenciaNeta).toBe(0);
    expect(contratoCarlos?.esExentoProporcion).toBe(true);
    expect(contratoCarlos?.maxHorasPedagogicasMineduc).toBe(0); // Exento, no tiene horas aula
    expect(contratoCarlos?.estaSobreasignado).toBe(false);

    // 2. Docente 100% UTP/Coordinación (Jefatura UTP 30h + Coordinación CRA 14h = 44h)
    const maria = consolidados.find(c => c.run === '11.222.333-4');
    expect(maria).toBeDefined();
    const contratoMaria = maria?.contratos[0];
    expect(contratoMaria?.horasTecnicoPedagogicas).toBe(30);
    expect(contratoMaria?.horasCoordinacion).toBe(14);
    expect(contratoMaria?.horasDocenciaNeta).toBe(0);
    expect(contratoMaria?.esExentoProporcion).toBe(true);
    expect(contratoMaria?.maxHorasPedagogicasMineduc).toBe(0);
    expect(contratoMaria?.estaSobreasignado).toBe(false);

    // 3. Docente Mixto (44h contrato - 14h Coordinación = 30h Docencia Neta disponible)
    const andres = consolidados.find(c => c.run === '12.333.444-5');
    expect(andres).toBeDefined();
    const contratoAndres = andres?.contratos[0];
    expect(contratoAndres?.horasCoordinacion).toBe(14);
    expect(contratoAndres?.horasDocenciaNeta).toBe(30);
    expect(contratoAndres?.esExentoProporcion).toBe(false);
    // Para 30h en 60/40: cálculo de jornada sobre 30h
    expect(contratoAndres?.maxHorasPedagogicasMineduc).toBeGreaterThan(0);
    expect(contratoAndres?.horasPedagogicasAsignadas).toBe(15);
  });

  it('consolidarCarteraTerritorial: debe clasificar a docentes con multicontrato <= 44h en docentesCompartidos y NO en inconsistencias', () => {
    const docentes: Docente[] = [
      {
        id: 'doc-comp-1',
        rbd: '3451',
        run: '15.234.567-8',
        nombres: 'Andrea',
        apellidos: 'Garrido Flores',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 22
      },
      {
        id: 'doc-comp-2',
        rbd: '3480',
        run: '15.234.567-8',
        nombres: 'Andrea',
        apellidos: 'Garrido Flores',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 18
      },
      {
        id: 'doc-infractor-1',
        rbd: '3451',
        run: '8.765.432-1',
        nombres: 'Roberto',
        apellidos: 'Morales Alarcón',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 30
      },
      {
        id: 'doc-infractor-2',
        rbd: '3480',
        run: '8.765.432-1',
        nombres: 'Roberto',
        apellidos: 'Morales Alarcón',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 16 // 30 + 16 = 46h (>44h)
      }
    ];

    const resultado = consolidarCarteraTerritorial([colegioA, colegioB], docentes, []);

    // 1. Docente compartido legal (22h + 18h = 40h <= 44h) debe estar en docentesCompartidos
    expect(resultado.docentesCompartidos.length).toBe(1);
    const andrea = resultado.docentesCompartidos[0];
    expect(andrea.run).toBe('15.234.567-8');
    expect(andrea.horasTotalesSumadas).toBe(40);
    expect(andrea.horasDisponiblesHastaTope).toBe(4); // 44 - 40 = 4h
    expect(andrea.colegiosInvolucrados.length).toBe(2);

    // 2. Docente infractor (30h + 16h = 46h > 44h) debe estar en inconsistencias y NO en docentesCompartidos
    expect(resultado.inconsistencias.length).toBe(1);
    const roberto = resultado.inconsistencias[0];
    expect(roberto.tipo).toBe('EXCESO_JORNADA_GLOBAL');
    expect(roberto.run).toBe('8.765.432-1');
    expect(roberto.horasTotalesSumadas).toBe(46);

    // Andrea NO debe figurar en inconsistencias como falso positivo
    const falsoPositivoAndrea = resultado.inconsistencias.find(i => i.run === '15.234.567-8');
    expect(falsoPositivoAndrea).toBeUndefined();
  });

  it('evaluarTopeTerritorialDocente calcula margen disponible, exceso >44h y sobreasignación en otro colegio', () => {
    const docentes: Docente[] = [
      {
        id: 'd-a',
        rbd: '3451',
        run: '14.555.666-7',
        nombres: 'Luis',
        apellidos: 'Méndez',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 30
      },
      {
        id: 'd-b',
        rbd: '3480',
        run: '14555666-7', // sin puntos, debe normalizarse igual
        nombres: 'Luis',
        apellidos: 'Méndez',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 20
      },
      {
        id: 'd-nn-a',
        rbd: '3451',
        run: 'POR PROVEER',
        nombres: 'Vacante',
        apellidos: 'A',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 30,
        esVacanteNn: true
      },
      {
        id: 'd-nn-b',
        rbd: '3480',
        run: 'POR PROVEER',
        nombres: 'Vacante',
        apellidos: 'B',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 30,
        esVacanteNn: true
      }
    ];

    // Asignación excesiva en Colegio B (20h contrato -> máx ~17 HA, pero tiene 28 HA)
    const asigsExcesivas: AsignacionHoraria[] = [
      {
        id: 'a-exc',
        rbd: '3480',
        cursoId: 'c-b',
        docenteId: 'd-b',
        asignatura: 'Matemática',
        horasPedagogicasAula: 28
      }
    ];

    const evalColegioA = evaluarTopeTerritorialDocente({
      run: '14.555.666-7',
      rbdActual: '3451',
      horasContratoActual: 30,
      todosLosDocentes: docentes,
      todosLosColegios: [colegioA, colegioB],
      todasLasAsignaciones: asigsExcesivas
    });

    expect(evalColegioA.esMultiEscuela).toBe(true);
    expect(evalColegioA.horasOtrasEscuelas).toBe(20);
    expect(evalColegioA.horasTotalesSlep).toBe(50);
    expect(evalColegioA.excedeLimite44h).toBe(true);
    expect(evalColegioA.excesoHoras).toBe(6);
    expect(evalColegioA.margenDisponibleEnSlep).toBe(24);
    expect(evalColegioA.tieneSobreasignacionEnOtraEscuela).toBe(true);
    expect(evalColegioA.otrasEscuelas).toHaveLength(1);
    expect(evalColegioA.otrasEscuelas[0].nombreColegio).toBe('Colegio Quilamapu');

    // Vacante NN no debe cruzarse entre colegios
    const evalNn = evaluarTopeTerritorialDocente({
      run: 'POR PROVEER',
      rbdActual: '3451',
      horasContratoActual: 30,
      todosLosDocentes: docentes,
      todosLosColegios: [colegioA, colegioB]
    });
    expect(evalNn.esMultiEscuela).toBe(false);
    expect(evalNn.excedeLimite44h).toBe(false);
  });

  it('evaluarTopeTerritorialDocente excluye vacanteCondicional y No Continuidad de otros colegios (y respeta excluirNoContinuidad: false)', () => {
    const docentes: Docente[] = [
      {
        id: 'd-actual',
        rbd: '3451',
        run: '16.111.222-3',
        nombres: 'Carla',
        apellidos: 'Rojas',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 30
      },
      {
        id: 'd-otro-cond',
        rbd: '3480',
        run: '16111222-3',
        nombres: 'Carla',
        apellidos: 'Rojas',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 15,
        vacanteCondicional: true
      },
      {
        id: 'd-otro-nc',
        rbd: '3480',
        run: '16.111.222-3',
        nombres: 'Carla',
        apellidos: 'Rojas',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 20,
        propuestaGdp: 'No Continuidad'
      }
    ];

    const evalPorDefecto = evaluarTopeTerritorialDocente({
      run: '16.111.222-3',
      rbdActual: '3451',
      horasContratoActual: 30,
      todosLosDocentes: docentes,
      todosLosColegios: [colegioA, colegioB]
    });
    expect(evalPorDefecto.esMultiEscuela).toBe(false);
    expect(evalPorDefecto.horasOtrasEscuelas).toBe(0);
    expect(evalPorDefecto.horasTotalesSlep).toBe(30);
    expect(evalPorDefecto.excedeLimite44h).toBe(false);

    const evalIncluyendoNc = evaluarTopeTerritorialDocente({
      run: '16.111.222-3',
      rbdActual: '3451',
      horasContratoActual: 30,
      todosLosDocentes: docentes,
      todosLosColegios: [colegioA, colegioB],
      excluirNoContinuidad: false
    });
    expect(evalIncluyendoNc.esMultiEscuela).toBe(true);
    expect(evalIncluyendoNc.horasOtrasEscuelas).toBe(20); // sigue excluyendo vacanteCondicional
    expect(evalIncluyendoNc.horasTotalesSlep).toBe(50);
    expect(evalIncluyendoNc.excedeLimite44h).toBe(true);
    expect(evalIncluyendoNc.excesoHoras).toBe(6);
  });

  it('evaluarTopeTerritorialAsistente detecta exceso >44h multi-escuela, ignora RUN NN y excluye No Continuidad', () => {
    const baseAsist = {
      periodo: 2027,
      cargoFuncion: 'Inspector de Patio',
      estamento: 'PARADOCENTE_INSPECTORIA' as const,
      horasSubvencionGeneralIndefinido: 0,
      horasSubvencionGeneralPlazoFijo: 0,
      horasSepIndefinido: 0,
      horasSepPlazoFijo: 0,
      horasPieIndefinido: 0,
      horasPiePlazoFijo: 0,
      activo: true
    };

    const asistentes: AsistenteEducacion[] = [
      {
        ...baseAsist,
        id: 'as-a',
        rbd: '3451',
        run: '17.222.333-4',
        nombres: 'Jorge',
        apellidos: 'Vidal',
        horasContrato: 30,
        horasSubvencionGeneralIndefinido: 30
      },
      {
        ...baseAsist,
        id: 'as-b',
        rbd: '3480',
        run: '17222333-4',
        nombres: 'Jorge',
        apellidos: 'Vidal',
        horasContrato: 20,
        horasSubvencionGeneralPlazoFijo: 20
      },
      {
        ...baseAsist,
        id: 'as-b-nc',
        rbd: '3480',
        run: '17.222.333-4',
        nombres: 'Jorge',
        apellidos: 'Vidal',
        horasContrato: 10,
        propuestaGdp: 'No Continuidad'
      },
      {
        ...baseAsist,
        id: 'as-nn-a',
        rbd: '3451',
        run: 'POR PROVEER',
        nombres: 'Vacante',
        apellidos: 'A',
        horasContrato: 44,
        esVacanteNn: true
      },
      {
        ...baseAsist,
        id: 'as-nn-b',
        rbd: '3480',
        run: 'POR PROVEER',
        nombres: 'Vacante',
        apellidos: 'B',
        horasContrato: 44,
        esVacanteNn: true
      }
    ];

    const evalMulti = evaluarTopeTerritorialAsistente({
      run: '17.222.333-4',
      rbdActual: '3451',
      horasContratoActual: 30,
      todosLosAsistentes: asistentes,
      todosLosColegios: [colegioA, colegioB]
    });

    expect(evalMulti.esMultiEscuela).toBe(true);
    expect(evalMulti.horasOtrasEscuelas).toBe(20); // excluye No Continuidad (10h)
    expect(evalMulti.horasTotalesSlep).toBe(50);
    expect(evalMulti.excedeLimite44h).toBe(true);
    expect(evalMulti.excesoHoras).toBe(6);
    expect(evalMulti.margenDisponibleEnSlep).toBe(24);
    expect(evalMulti.otrasEscuelas).toHaveLength(1);
    expect(evalMulti.otrasEscuelas[0].nombreColegio).toBe('Colegio Quilamapu');

    const evalNn = evaluarTopeTerritorialAsistente({
      run: 'POR PROVEER',
      rbdActual: '3451',
      horasContratoActual: 44,
      todosLosAsistentes: asistentes,
      todosLosColegios: [colegioA, colegioB]
    });
    expect(evalNn.esMultiEscuela).toBe(false);
    expect(evalNn.excedeLimite44h).toBe(false);
    expect(evalNn.horasOtrasEscuelas).toBe(0);
  });

  it('normalizarFuentesFinanciamientoAsistente preserva horasProRetencion y mantiene suma igual a horasContrato', () => {
    const exacto = normalizarFuentesFinanciamientoAsistente(40, 20, 0, 10, 0, 0, 0, 0, 10);
    expect(exacto.proRetencion).toBe(10);
    expect(
      exacto.subvGenIndefinido +
        exacto.subvGenPlazoFijo +
        exacto.sepIndefinido +
        exacto.sepPlazoFijo +
        exacto.pieIndefinido +
        exacto.piePlazoFijo +
        exacto.honorarios +
        exacto.proRetencion
    ).toBe(40);

    const ajustado = normalizarFuentesFinanciamientoAsistente(30, 20, 0, 10, 0, 0, 0, 0, 8);
    expect(ajustado.proRetencion).toBe(8);
    expect(ajustado.sepIndefinido).toBe(10);
    expect(ajustado.subvGenIndefinido).toBe(12);
    expect(
      ajustado.subvGenIndefinido +
        ajustado.subvGenPlazoFijo +
        ajustado.sepIndefinido +
        ajustado.sepPlazoFijo +
        ajustado.pieIndefinido +
        ajustado.piePlazoFijo +
        ajustado.honorarios +
        ajustado.proRetencion
    ).toBe(30);
  });
});
