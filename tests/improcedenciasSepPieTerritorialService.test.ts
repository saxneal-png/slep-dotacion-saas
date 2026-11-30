import { describe, it, expect } from 'vitest';
import { calcularImprocedenciasSepPieTerritorio } from '../src/services/improcedenciasSepPieTerritorialService';
import { Establecimiento, CursoSae, Docente, AsignacionHoraria } from '../src/types';

describe('Servicio Territorial de Improcedencias Financieras PIE / SEP', () => {
  const colegio1: Establecimiento = {
    id: 'est-1',
    rbd: '3663',
    nombre: 'Escuela República de México',
    comuna: 'Chillán',
    regimen: 'JEC',
    porcentajePrioritarios: 70
  };

  const colegioEspecial: Establecimiento = {
    id: 'est-esp',
    rbd: '9999',
    nombre: 'Escuela Especial Valle',
    comuna: 'Chillán',
    regimen: 'No JEC',
    porcentajePrioritarios: 85
  };

  const cursoRegular: CursoSae = {
    id: 'c-6b',
    rbd: '3663',
    periodo: 2027,
    nivel: '6° Básico',
    letra: 'A',
    regimen: 'JEC',
    regimenProporcion: '65_35',
    cupoSae: 35,
    matriculaProyectada: 30,
    alumnosNeet: 0,
    alumnosNeep: 0
  };

  const cursoEspecial: CursoSae = {
    id: 'c-esp',
    rbd: '9999',
    periodo: 2027,
    nivel: 'Especial - Reto Múltiple',
    letra: 'A',
    regimen: 'No JEC',
    tipoModalidad: 'ESPECIAL',
    cupoSae: 10,
    matriculaProyectada: 8,
    alumnosNeet: 0,
    alumnosNeep: 0
  };

  it('detecta improcedencia SEP e improcedencia PIE cuando un docente imparte Plan de Estudio regular sin respaldo suficiente de Subvención General', () => {
    const docentes: Docente[] = [
      // Caso 1: Docente con 0h Subv Gen y 30h SEP impartiendo 16 HA de Matemática curricular (req 25h Subv Gen -> 25h improcedentes SEP)
      {
        id: 'd-sep',
        rbd: '3663',
        periodo: 2027,
        run: '15.111.111-1',
        nombres: 'Luis',
        apellidos: 'Matemática SEP',
        estamento: 'DOCENTE_AULA',
        calidadJuridica: 'CONTRATA',
        horasContrato: 30,
        horasSubvencionGeneralTitular: 0,
        horasSubvencionGeneralContrata: 0,
        horasSepContrata: 30
      },
      // Caso 2: Docente con 10h Subv Gen y 20h PIE impartiendo 16 HA de Lenguaje curricular (req 25h Subv Gen -> 15h improcedentes PIE)
      {
        id: 'd-pie',
        rbd: '3663',
        periodo: 2027,
        run: '16.222.222-2',
        nombres: 'Clara',
        apellidos: 'Lenguaje PIE',
        estamento: 'DOCENTE_AULA',
        calidadJuridica: 'CONTRATA',
        horasContrato: 30,
        horasSubvencionGeneralContrata: 10,
        horasPieContrata: 20
      },
      // Caso 3: Docente con 30h Subv Gen suficientes para sus 16 HA -> 0 improcedencia
      {
        id: 'd-ok',
        rbd: '3663',
        periodo: 2027,
        run: '17.333.333-3',
        nombres: 'Mario',
        apellidos: 'SubvGen OK',
        estamento: 'DOCENTE_AULA',
        calidadJuridica: 'TITULAR',
        horasContrato: 30,
        horasSubvencionGeneralTitular: 30
      }
    ];

    const asignaciones: AsignacionHoraria[] = [
      {
        id: 'a-sep',
        rbd: '3663',
        periodo: 2027,
        cursoId: 'c-6b',
        docenteId: 'd-sep',
        asignatura: 'Matemática',
        horasPedagogicasAula: 16
      },
      {
        id: 'a-pie',
        rbd: '3663',
        periodo: 2027,
        cursoId: 'c-6b',
        docenteId: 'd-pie',
        asignatura: 'Lenguaje y Comunicación',
        horasPedagogicasAula: 16
      },
      {
        id: 'a-ok',
        rbd: '3663',
        periodo: 2027,
        cursoId: 'c-6b',
        docenteId: 'd-ok',
        asignatura: 'Historia',
        horasPedagogicasAula: 16
      }
    ];

    const res = calcularImprocedenciasSepPieTerritorio({
      colegios: [colegio1],
      cursos: [cursoRegular],
      docentes,
      asignaciones
    });

    expect(res.totales.totalColegiosConImprocedencia).toBe(1);
    expect(res.totales.totalDocentesImprocedentes).toBe(2);
    expect(res.totales.casosSoloSep).toBe(1);
    expect(res.totales.casosSoloPie).toBe(1);
    // En tabla 65/35 MINEDUC, 16 HA equivalen exactamente a 18h de contrato
    expect(res.totales.horasSoloSep).toBe(18);
    expect(res.totales.horasSoloPie).toBe(8); // 18 - 10 Subv Gen = 8h PIE
    expect(res.totales.totalHorasImprocedentes).toBe(26);

    const casoSep = res.casos.find(c => c.docenteId === 'd-sep');
    expect(casoSep?.fuenteAfectada).toBe('SEP');
    expect(casoSep?.cursosAfectados[0]).toContain('6° Básico A (Matemática · 16 HA)');

    const casoPie = res.casos.find(c => c.docenteId === 'd-pie');
    expect(casoPie?.fuenteAfectada).toBe('PIE');
    expect(casoPie?.horasImprocedentes).toBe(8);
  });

  it('exime a DOCENTE_DIFERENCIAL con contrato PIE que atiende cursos de Modalidad Especial', () => {
    const docEsp: Docente = {
      id: 'd-esp',
      rbd: '9999',
      periodo: 2027,
      run: '18.444.444-4',
      nombres: 'Sofía',
      apellidos: 'Especial',
      estamento: 'DOCENTE_DIFERENCIAL',
      calidadJuridica: 'TITULAR',
      horasContrato: 30,
      horasPieTitular: 30
    };

    const asigEsp: AsignacionHoraria = {
      id: 'a-esp',
      rbd: '9999',
      periodo: 2027,
      cursoId: 'c-esp',
      docenteId: 'd-esp',
      asignatura: 'Lenguaje Funcional Especial',
      horasPedagogicasAula: 18
    };

    const res = calcularImprocedenciasSepPieTerritorio({
      colegios: [colegioEspecial],
      cursos: [cursoEspecial],
      docentes: [docEsp],
      asignaciones: [asigEsp]
    });

    expect(res.totales.totalDocentesImprocedentes).toBe(0);
    expect(res.totales.totalHorasImprocedentes).toBe(0);
    expect(res.casos).toHaveLength(0);
  });
});
