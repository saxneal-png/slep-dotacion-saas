import { describe, it, expect } from 'vitest';
import { AsignacionHoraria, CursoSae, Docente, Establecimiento } from '../src/types';
import { auditarCargaDocenteIntegral, esDocenteEducadoraParvulos } from '../src/services/auditoriaDocenteService';
import { calcularDiagnosticoColegio, obtenerDocentesConsolidadosTerritorio } from '../src/services/dotacionCalculationService';
import { homologarDocenteAPal } from '../src/services/depHomologationEngine';

describe('Docentes de Aula Regular en cursos de Educación Parvularia (cálculo en 45 min)', () => {
  const colegio: Establecimiento = {
    id: 'est-1',
    rbd: '3971',
    nombre: 'Escuela Demo',
    comuna: 'Chillán',
    regimen: 'JEC',
    porcentajePrioritarios: 75
  };

  const kinder: CursoSae = {
    id: 'curso-kinder-a',
    rbd: '3971',
    periodo: 2027,
    nivel: 'Kínder',
    letra: 'A',
    regimen: 'JEC',
    cupoSae: 30,
    matriculaProyectada: 22
  };

  const primeroBasico: CursoSae = {
    id: 'curso-1b-a',
    rbd: '3971',
    periodo: 2027,
    nivel: '1° Básico',
    letra: 'A',
    regimen: 'JEC',
    regimenProporcion: '65_35',
    cupoSae: 35,
    matriculaProyectada: 28
  };

  const profeEdFisica: Docente = {
    id: 'doc-edfis-1',
    rbd: '3971',
    run: '16.555.444-3',
    nombres: 'Carlos',
    apellidos: 'Mendoza',
    estamento: 'DOCENTE_AULA',
    calidadJuridica: 'TITULAR',
    asignaturaPrincipal: 'Educación Física y Salud',
    horasContrato: 35,
    horasSubvencionGeneralTitular: 35
  };

  it('calcula al docente de aula regular con horas en Kínder + Básica en bloques de 45 min y régimen 65/35', () => {
    expect(esDocenteEducadoraParvulos(profeEdFisica)).toBe(false);

    const asigs: AsignacionHoraria[] = [
      {
        id: 'a-kinder',
        rbd: '3971',
        cursoId: kinder.id,
        docenteId: profeEdFisica.id,
        asignatura: 'Taller de Educación Física',
        horasPedagogicasAula: 4,
        esCoDocencia: true,
        esProporcionDocente: true
      },
      {
        id: 'a-1b',
        rbd: '3971',
        cursoId: primeroBasico.id,
        docenteId: profeEdFisica.id,
        asignatura: 'Educación Física y Salud',
        horasPedagogicasAula: 26
      }
    ];

    const cursosMap = new Map<string, CursoSae>([
      [kinder.id, kinder],
      [primeroBasico.id, primeroBasico]
    ]);

    const audit = auditarCargaDocenteIntegral(profeEdFisica, asigs, [], cursosMap, 75);

    expect(audit.isEducadoraParvulo).toBe(false);
    // 4 HA en Kínder + 26 HA en 1° Básico = 30 HA (45 min) en 65/35 -> 35h contrato
    expect(audit.ha65_35).toBe(30);
    expect(audit.ha60_40).toBe(0);
    expect(audit.auditDoc.req65_35).toBe(35);
    expect(audit.auditDoc.contratoCalculadoTotal).toBe(35);
    expect(audit.auditDoc.saldoHoras).toBe(0);
    expect(audit.auditDoc.esInfractorExcesoLectivo).toBe(false);
  });

  it('no clasifica al docente de aula regular como Educadora de Párvulos en homologarDocenteAPal cuando solo tiene horas en Kínder', () => {
    const profeSoloKinder: Docente = {
      ...profeEdFisica,
      id: 'doc-edfis-2',
      horasContrato: 6,
      horasSubvencionGeneralTitular: 6
    };

    const asigSoloKinder: AsignacionHoraria = {
      id: 'a-kinder-only',
      rbd: '3971',
      cursoId: kinder.id,
      docenteId: profeSoloKinder.id,
      asignatura: 'Educación Física',
      horasPedagogicasAula: 4,
      esProporcionDocente: true
    };

    const filasPal = homologarDocenteAPal(
      profeSoloKinder,
      colegio,
      [kinder],
      [asigSoloKinder]
    );

    expect(filasPal.length).toBeGreaterThan(0);
    expect(filasPal[0].estamento).toBe('Docente');
    expect(filasPal[0].nivel).not.toBe('Educación Parvularia');
    expect(filasPal[0].nivel).toBe('Educación Básica');
    expect(filasPal[0].proporcionHa).toBe('65/35');
    expect(filasPal[0].hrsLectivasBasica).toBe(4);
  });

  it('calcula exactamente en 60m (Parvularia) + 45m (Básica) a una Educadora de Párvulos con carga mixta en todos los servicios', () => {
    const educadoraMixta: Docente = {
      id: 'doc-edparv-mix',
      rbd: '3971',
      run: '17.222.333-4',
      nombres: 'María',
      apellidos: 'Parvularia Mixta',
      estamento: 'EDUCADORA_PARVULO',
      esEducadoraParvulo: true,
      calidadJuridica: 'TITULAR',
      horasContrato: 32,
      horasSubvencionGeneralTitular: 32
    };

    const asigsMixta: AsignacionHoraria[] = [
      {
        id: 'a-ed-kinder',
        rbd: '3971',
        cursoId: kinder.id,
        docenteId: educadoraMixta.id,
        asignatura: 'Lenguaje Verbal',
        horasPedagogicasAula: 18 // 18h * 60m = 1080 min
      },
      {
        id: 'a-ed-1b',
        rbd: '3971',
        cursoId: primeroBasico.id,
        docenteId: educadoraMixta.id,
        asignatura: 'Artes Visuales',
        horasPedagogicasAula: 4 // 4 HA * 45m = 180 min
      }
    ];

    const cursosMix: CursoSae[] = [
      { ...kinder, regimenProporcion: '65_35' },
      primeroBasico
    ];
    const cursosMap = new Map<string, CursoSae>(cursosMix.map(c => [c.id, c]));

    // 1. Auditoría integral: 1080 + 180 = 1260 min (21h cronológicas) -> en tabla oficial 65/35 equivale exactamente a 32h de contrato (y nunca 34h)
    const audit = auditarCargaDocenteIntegral(educadoraMixta, asigsMixta, [], cursosMap, 75);
    expect(audit.isEducadoraParvulo).toBe(true);
    expect(audit.auditDoc.req65_35).toBe(32);
    expect(audit.auditDoc.contratoCalculadoTotal).toBe(32);
    expect(audit.auditDoc.saldoHoras).toBe(0);
    expect(audit.auditDoc.esInfractorExcesoLectivo).toBe(false);
    // Porcentaje lectivo real: 21h cron / 32h = 65.6% (1260 min de 1920 min, nunca 22/32 = 68.8%)
    expect(audit.auditDoc.porcentajeLectivoReal).toBe(65.6);

    // 2. Consolidado territorial (Balanza / Ficha Detalle)
    const consolidado = obtenerDocentesConsolidadosTerritorio([colegio], [educadoraMixta], asigsMixta, cursosMix);
    const contrato = consolidado[0]?.contratos[0];
    expect(contrato).toBeDefined();
    expect(contrato?.contratoCalculadoTotal).toBe(32);
    expect(contrato?.saldoHoras).toBe(0);
    expect(contrato?.esInfractorExcesoLectivo).toBe(false);
    expect(contrato?.porcentajeLectivoReal).toBe(65.6);

    // 3. Diagnóstico colegio (sin alertas falsas de sobreasignación y con 0 horas vacantes = 32h cubiertas exactas)
    const diag = calcularDiagnosticoColegio(colegio, [], cursosMix, [educadoraMixta], asigsMixta);
    expect(diag.balanzaGeneral.sobreasignacionesAlertas.length).toBe(0);
    expect(diag.estadoDocentes[0]?.estaSobreasignado).toBe(false);
    expect(diag.estadoDocentes[0]?.horasVacantes).toBe(0);
    expect(diag.estadoDocentes[0]?.horasSubvGeneralSinAsignar).toBe(0);
  });
});
