import { describe, it, expect } from 'vitest';
import { calcularBrechasPieParvulariaTerritorio } from '../src/services/brechasPieParvulariaTerritorialService';
import {
  Establecimiento,
  CursoSae,
  Docente,
  AsistenteEducacion,
  AsignacionHoraria
} from '../src/types';

describe('Servicio Territorial de Brechas PIE (Docentes / Asistentes PAE) y Educación Parvularia', () => {
  const colegio1: Establecimiento = {
    id: 'est-1',
    rbd: '3663',
    nombre: 'Escuela República de México',
    comuna: 'Chillán',
    regimen: 'JEC',
    porcentajePrioritarios: 70 // Mixto: NT1-4°B = 60/40, 5°B+ = 65/35
  };

  const colegio2: Establecimiento = {
    id: 'est-2',
    rbd: '4001',
    nombre: 'Escuela Rural San Ignacio',
    comuna: 'San Ignacio',
    regimen: 'No JEC',
    porcentajePrioritarios: 85 // 60/40 todo el colegio
  };

  it('separa PIE Docentes (HA y contrato 60/40 vs 65/35) de Asistentes PAE, excluyendo Técnicos y Docentes de Aula Art. 86, y descuenta segundas funciones', () => {
    const cursos: CursoSae[] = [
      // 3° Básico JEC con 5 NEET + 1 NEEP -> Demanda PIE: 11 HA Dif (60/40 por 70% prioritarios) + 4.75h PAE
      {
        id: 'c-3b',
        rbd: '3663',
        periodo: 2027,
        nivel: '3° Básico',
        letra: 'A',
        regimen: 'JEC',
        cupoSae: 35,
        matriculaProyectada: 30,
        alumnosNeet: 5,
        alumnosNeep: 1
      },
      // 6° Básico JEC con 5 NEET + 0 NEEP -> Demanda PIE: 8 HA Dif (65/35 por 70% prioritarios) + 4h PAE
      {
        id: 'c-6b',
        rbd: '3663',
        periodo: 2027,
        nivel: '6° Básico',
        letra: 'A',
        regimen: 'JEC',
        cupoSae: 35,
        matriculaProyectada: 28,
        alumnosNeet: 5,
        alumnosNeep: 0
      }
    ];

    const docentes: Docente[] = [
      // Educadora Diferencial: 20h contrato PIE (2h Coord PIE -> 18h directas < 23h requeridas)
      {
        id: 'doc-dif-1',
        rbd: '3663',
        periodo: 2027,
        run: '15.111.222-3',
        nombres: 'Ana',
        apellidos: 'Diferencial',
        estamento: 'DOCENTE_DIFERENCIAL',
        calidadJuridica: 'CONTRATA',
        horasContrato: 20,
        horasPieContrata: 20,
        horasCoordinacionPie: 2
      },
      // Docente de Aula Regular con 3h PIE de Trabajo Colaborativo Art. 86: NO debe contarse como Educadora Diferencial
      {
        id: 'doc-aula-art86',
        rbd: '3663',
        periodo: 2027,
        run: '12.333.444-5',
        nombres: 'Pedro',
        apellidos: 'Aula Regular',
        estamento: 'DOCENTE_AULA',
        calidadJuridica: 'TITULAR',
        horasContrato: 38,
        horasSubvencionGeneralTitular: 35,
        horasPieTitular: 3,
        horasTrabajoColaborativo: 3
      }
    ];

    const asistentes: AsistenteEducacion[] = [
      // Profesional PAE con segunda función: 44h contrato = 40h PIE + 4h Taller SEP -> solo 40h disponibles para PIE PAE
      {
        id: 'asis-pae-1',
        rbd: '3663',
        periodo: 2027,
        run: '18.222.333-4',
        nombres: 'Arol',
        apellidos: 'Viviana',
        cargoFuncion: 'Fonoaudióloga PIE',
        estamento: 'PROFESIONAL',
        horasContrato: 44,
        horasSubvencionGeneralIndefinido: 0,
        horasSubvencionGeneralPlazoFijo: 0,
        horasSepIndefinido: 0,
        horasSepPlazoFijo: 4,
        horasPieIndefinido: 40,
        horasPiePlazoFijo: 0,
        activo: true
      },
      // Técnico Diferencial: debe excluirse de Asistentes PAE por Ord. 2622/2026
      {
        id: 'asis-tec-1',
        rbd: '3663',
        periodo: 2027,
        run: '19.444.555-6',
        nombres: 'Carla',
        apellidos: 'Técnica',
        cargoFuncion: 'Técnico Diferencial PIE',
        estamento: 'TECNICO',
        horasContrato: 44,
        horasSubvencionGeneralIndefinido: 0,
        horasSubvencionGeneralPlazoFijo: 0,
        horasSepIndefinido: 0,
        horasSepPlazoFijo: 0,
        horasPieIndefinido: 0,
        horasPiePlazoFijo: 44,
        activo: true
      },
      // Asistente Diferencial (sin la palabra "Técnico"): también debe excluirse de Asistentes PAE
      {
        id: 'asis-dif-1',
        rbd: '3663',
        periodo: 2027,
        run: '20.555.666-7',
        nombres: 'Marta',
        apellidos: 'Asistente Dif',
        cargoFuncion: 'Asistente Diferencial',
        estamento: 'TECNICO',
        horasContrato: 40,
        horasSubvencionGeneralIndefinido: 0,
        horasSubvencionGeneralPlazoFijo: 0,
        horasSepIndefinido: 0,
        horasSepPlazoFijo: 0,
        horasPieIndefinido: 40,
        horasPiePlazoFijo: 0,
        activo: true
      }
    ];

    const asignaciones: AsignacionHoraria[] = [
      // Educadora asignada 8 HA en 3° Básico (faltan 3 HA en 3°B y 8 HA en 6°B -> total 11 HA por cubrir)
      {
        id: 'a1',
        rbd: '3663',
        periodo: 2027,
        cursoId: 'c-3b',
        docenteId: 'doc-dif-1',
        asignatura: 'Apoyo PIE - Co-docencia Aula Común',
        horasPedagogicasAula: 8,
        horasCronologicasPie: 6,
        esCoDocencia: true,
        esProporcionDocente: true,
        tipoApoyo: 'Co-Docencia en Aula Regular'
      },
      // PAE asignada 4h en 3° Básico (falta 0.75h en 3°B y 4h en 6°B -> 4.75h por cubrir)
      {
        id: 'a2',
        rbd: '3663',
        periodo: 2027,
        cursoId: 'c-3b',
        docenteId: 'asis-pae-1',
        asignatura: 'Apoyo Especializado PAE - Fonoaudióloga PIE',
        horasPedagogicasAula: 5,
        horasCronologicasPie: 4,
        esCoDocencia: true,
        esProporcionDocente: false,
        tipoApoyo: 'Apoyo Multidisciplinario / Clínico PAE'
      },
      // Asignación de Asistente Diferencial en curso PIE: NO debe contar como cobertura PAE
      {
        id: 'a3',
        rbd: '3663',
        periodo: 2027,
        cursoId: 'c-6b',
        docenteId: 'asis-dif-1',
        asignatura: 'Apoyo PIE - Asistente Diferencial',
        horasPedagogicasAula: 5,
        horasCronologicasPie: 4,
        esCoDocencia: true,
        esProporcionDocente: false,
        tipoApoyo: 'Apoyo PIE'
      }
    ];

    const res = calcularBrechasPieParvulariaTerritorio({
      colegios: [colegio1],
      cursos,
      docentes,
      asistentes,
      asignaciones
    });

    const c = res.colegios[0];
    expect(c.pieDocentes.docentesCount).toBe(1); // Pedro (Art. 86) NO entra
    expect(c.pieDocentes.haDemanda).toBe(19); // 11 HA (3°B) + 8 HA (6°B)
    expect(c.pieDocentes.haAsignadas).toBe(8);
    expect(c.pieDocentes.haPorCubrir).toBe(11);
    expect(c.pieDocentes.horasContratadasDirectas).toBe(18); // 20 - 2 coord
    // 11 HA en 60/40 (14h tabla MINEDUC) + 8 HA en 65/35 (9h tabla MINEDUC) = 23h contrato requerido
    expect(c.pieDocentes.contratoRequerido).toBe(23);
    expect(c.pieDocentes.saldoContrato).toBe(-5); // 18 - 23 = -5h déficit contrato

    // PAE separado: solo Arol Viviana (40h PIE), Carla Técnica excluida
    expect(c.pieAsistentes.profesionalesCount).toBe(1);
    expect(c.pieAsistentes.horasContratadas).toBe(40);
    expect(c.pieAsistentes.horasDemanda).toBe(8.75); // 4.75 + 4
    expect(c.pieAsistentes.horasAsignadas).toBe(4);
    expect(c.pieAsistentes.horasPorCubrir).toBe(4.75);
    expect(c.pieAsistentes.horasLibresDisponibles).toBe(36); // 40 - 4
    // Conteo informativo separado de Técnicos/Asistentes Diferenciales con fondos PIE (44h + 40h = 84h)
    expect(c.pieAsistentes.tecnicosDiferencialesPieCount).toBe(2);
    expect(c.pieAsistentes.horasTecnicosDiferencialesPie).toBe(84);
  });

  it('calcula horas de permanencia por cubrir, contrato 2da educadora y déficit de técnicos TEP en Educación Parvularia', () => {
    const cursosParv: CursoSae[] = [
      {
        id: 'c-nt1',
        rbd: '4001',
        periodo: 2027,
        nivel: 'NT1 (Pre-Kínder)',
        letra: 'A',
        regimen: 'No JEC',
        cupoSae: 25,
        matriculaProyectada: 22, // > 15 -> requiere 1 Técnico TEP (Dto. 315)
        alumnosNeet: 0,
        alumnosNeep: 0
      }
    ];

    const docentesParv: Docente[] = [
      // Educadora de Párvulos con 30h contrato en colegio 85% prioritarios (60/40 -> 18h aula titular < 22h permanencia NT1)
      {
        id: 'doc-parv-1',
        rbd: '4001',
        periodo: 2027,
        run: '16.555.666-7',
        nombres: 'Lucía',
        apellidos: 'Párvulos',
        estamento: 'EDUCADORA_PARVULO',
        calidadJuridica: 'TITULAR',
        horasContrato: 30,
        horasSubvencionGeneralTitular: 30,
        esEducadoraParvulo: true
      }
    ];

    const asignacionesParv: AsignacionHoraria[] = [
      {
        id: 'ap1',
        rbd: '4001',
        periodo: 2027,
        cursoId: 'c-nt1',
        docenteId: 'doc-parv-1',
        asignatura: 'Educación Parvularia',
        horasPedagogicasAula: 18
      }
    ];

    const res = calcularBrechasPieParvulariaTerritorio({
      colegios: [colegio2],
      cursos: cursosParv,
      docentes: docentesParv,
      asistentes: [], // 0 técnicos contratados -> 1 TEP por cubrir
      asignaciones: asignacionesParv
    });

    const c = res.colegios[0];
    expect(c.parvularia.cursosParvularia).toBe(1);
    expect(c.parvularia.matriculaParvularia).toBe(22);
    expect(c.parvularia.horasPermanenciaRequeridas).toBe(22);
    expect(c.parvularia.horasCubiertasPermanencia).toBe(18);
    expect(c.parvularia.horasDeficitPermanenciaRestante).toBe(4);
    expect(c.parvularia.horasContratoSegundaEducadoraRestante).toBeGreaterThan(0);
    expect(c.parvularia.tecnicosRequeridosDto315).toBe(1);
    expect(c.parvularia.tecnicosContratados).toBe(0);
    expect(c.parvularia.tecnicosPorCubrir).toBe(1);
    expect(res.totales.colegiosConBrechaParvularia).toBe(1);
  });
});
