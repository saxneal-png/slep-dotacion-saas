import { describe, it, expect } from 'vitest';
import { calcularPlanOptimizacionHoras } from '../src/services/optimizadorHorasService';
import {
  AsignacionHoraria,
  CursoSae,
  Docente,
  Establecimiento
} from '../src/types';

describe('Optimizador Normativo de Horas (Contrata → Titular / Postulando a Titularidad)', () => {
  const colegioBasico: Establecimiento = {
    id: 'col-opt-1',
    rbd: '5001',
    nombre: 'Escuela Optimización Diguillín',
    comuna: 'Bulnes',
    regimen: 'JEC',
    porcentajePrioritarios: 60,
    director: 'Director Test'
  };

  const cursoBasica: CursoSae = {
    id: 'c-5a',
    rbd: '5001',
    nivel: '5° Básico',
    letra: 'A',
    regimen: 'JEC',
    cupoSae: 35,
    matriculaProyectada: 30,
    alumnosNeet: 0,
    alumnosNeep: 0
  };

  const cursoMedia: CursoSae = {
    id: 'c-3ma',
    rbd: '5001',
    nivel: '3° Medio HC',
    letra: 'A',
    regimen: 'JEC',
    cupoSae: 35,
    matriculaProyectada: 30,
    alumnosNeet: 0,
    alumnosNeep: 0
  };

  const cursoParvulo: CursoSae = {
    id: 'c-nt1',
    rbd: '5001',
    nivel: 'NT1',
    letra: 'A',
    regimen: 'No JEC',
    cupoSae: 25,
    matriculaProyectada: 22,
    alumnosNeet: 0,
    alumnosNeep: 0
  };

  it('1. propone reasignación válida de CONTRATA a TITULAR con misma especialidad y calcula ahorro', () => {
    const docentes: Docente[] = [
      {
        id: 'tit-1',
        rbd: '5001',
        run: '11.111.111-1',
        nombres: 'Elena',
        apellidos: 'Titular',
        titulo: 'Profesora de Lenguaje y Comunicación',
        asignaturaPrincipal: 'Lenguaje y Comunicación',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 44
      },
      {
        id: 'con-1',
        rbd: '5001',
        run: '22.222.222-2',
        nombres: 'Pablo',
        apellidos: 'Contrata',
        titulo: 'Profesor de Lenguaje y Comunicación',
        asignaturaPrincipal: 'Lenguaje y Comunicación',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 10,
        horasSubvencionGeneralContrata: 10
      }
    ];

    const asignaciones: AsignacionHoraria[] = [
      {
        id: 'a-tit-1',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'tit-1',
        asignatura: 'Lenguaje y Comunicación',
        horasPedagogicasAula: 20
      },
      {
        id: 'a-con-1',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'con-1',
        asignatura: 'Lenguaje y Comunicación',
        horasPedagogicasAula: 6
      }
    ];

    const plan = calcularPlanOptimizacionHoras({
      colegio: colegioBasico,
      cursos: [cursoBasica],
      docentes,
      asignaciones
    });

    expect(plan.propuestas).toHaveLength(1);
    expect(plan.propuestas[0].donanteId).toBe('con-1');
    expect(plan.propuestas[0].receptorId).toBe('tit-1');
    expect(plan.propuestas[0].liberaContratoContrataCompleto).toBe(true);
    expect(plan.propuestas[0].asignacionActualizada.docenteId).toBe('tit-1');
    expect(plan.resumen.contratosContrataLiberadosCompletos).toBe(1);
    expect(plan.resumen.horasContrataReduciblesTotal).toBe(10);
    expect(plan.resumen.porcentajeContrataProyectado).toBe(0);
  });

  it('2. bloquea que un generalista básica absorba asignatura de Enseñanza Media', () => {
    const docentes: Docente[] = [
      {
        id: 'tit-gen',
        rbd: '5001',
        run: '11.111.111-1',
        nombres: 'Laura',
        apellidos: 'Generalista',
        titulo: 'Profesora de Educación General Básica',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 44
      },
      {
        id: 'con-fis',
        rbd: '5001',
        run: '22.222.222-2',
        nombres: 'Mario',
        apellidos: 'Física',
        titulo: 'Profesor de Física',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 10,
        horasSubvencionGeneralContrata: 10
      }
    ];

    const asignaciones: AsignacionHoraria[] = [
      {
        id: 'a-fis-media',
        rbd: '5001',
        cursoId: 'c-3ma',
        docenteId: 'con-fis',
        asignatura: 'Física',
        horasPedagogicasAula: 4
      }
    ];

    const plan = calcularPlanOptimizacionHoras({
      colegio: colegioBasico,
      cursos: [cursoMedia],
      docentes,
      asignaciones
    });

    expect(plan.propuestas).toHaveLength(0);
  });

  it('3. bloquea movimiento cuando supera el tope de 32 HA del Artículo 69', () => {
    const docentes: Docente[] = [
      {
        id: 'tit-art69',
        rbd: '5001',
        run: '11.111.111-1',
        nombres: 'Rosa',
        apellidos: 'Art69',
        titulo: 'Profesora de Matemática',
        asignaturaPrincipal: 'Matemática',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 44,
        aplicaArticulo69: true
      },
      {
        id: 'con-mat',
        rbd: '5001',
        run: '22.222.222-2',
        nombres: 'Diego',
        apellidos: 'Contrata',
        titulo: 'Profesor de Matemática',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 8,
        horasSubvencionGeneralContrata: 8
      }
    ];

    const asignaciones: AsignacionHoraria[] = [
      {
        id: 'a-art69-base',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'tit-art69',
        asignatura: 'Matemática',
        horasPedagogicasAula: 30
      },
      {
        id: 'a-con-4ha',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'con-mat',
        asignatura: 'Matemática',
        horasPedagogicasAula: 4
      }
    ];

    const plan = calcularPlanOptimizacionHoras({
      colegio: colegioBasico,
      cursos: [cursoBasica],
      docentes,
      asignaciones
    });

    // 30 HA + 4 HA = 34 HA > 32 HA límite Art. 69
    expect(plan.propuestas).toHaveLength(0);
    expect(plan.holgurasNoAbsorbibles.some(h => h.docenteId === 'tit-art69' && h.motivoPrincipal.includes('Artículo 69'))).toBe(true);
  });

  it('4. bloquea improcedencia SEP/PIE cuando el Titular tiene 0h Subvención General y la asignación es Plan Común', () => {
    const docentes: Docente[] = [
      {
        id: 'tit-sep',
        rbd: '5001',
        run: '11.111.111-1',
        nombres: 'Camila',
        apellidos: 'SoloSEP',
        titulo: 'Profesora de Historia',
        asignaturaPrincipal: 'Historia, Geografía y Ciencias Sociales',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 20,
        horasSubvencionGeneralTitular: 0,
        horasSepTitular: 20
      },
      {
        id: 'con-hist',
        rbd: '5001',
        run: '22.222.222-2',
        nombres: 'Tomás',
        apellidos: 'Contrata',
        titulo: 'Profesor de Historia',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 8,
        horasSubvencionGeneralContrata: 8
      }
    ];

    const asignaciones: AsignacionHoraria[] = [
      {
        id: 'a-hist-plan',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'con-hist',
        asignatura: 'Historia, Geografía y Ciencias Sociales',
        horasPedagogicasAula: 4
      }
    ];

    const plan = calcularPlanOptimizacionHoras({
      colegio: colegioBasico,
      cursos: [cursoBasica],
      docentes,
      asignaciones
    });

    expect(plan.propuestas).toHaveLength(0);
  });

  it('5. respeta piso titular (Art. 42) en donantes mixtos (Titular + Contrata)', () => {
    const docentes: Docente[] = [
      {
        id: 'tit-rec',
        rbd: '5001',
        run: '11.111.111-1',
        nombres: 'Sofía',
        apellidos: 'Receptora',
        titulo: 'Profesora de Ciencias Naturales',
        asignaturaPrincipal: 'Ciencias Naturales',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 44
      },
      {
        id: 'don-mixto',
        rbd: '5001',
        run: '22.222.222-2',
        nombres: 'Javier',
        apellidos: 'Mixto',
        titulo: 'Profesor de Ciencias Naturales',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 30,
        horasSubvencionGeneralContrata: 14
      }
    ];

    // don-mixto tiene 28 HA (~32h comprometidas -> 30h Titular + 2h Contrata): solo puede ceder hasta quedar >= 30h Titular
    const asignaciones: AsignacionHoraria[] = [
      {
        id: 'a-mix-1',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'don-mixto',
        asignatura: 'Ciencias Naturales',
        horasPedagogicasAula: 24
      },
      {
        id: 'a-mix-2',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'don-mixto',
        asignatura: 'Ciencias Naturales',
        horasPedagogicasAula: 4
      }
    ];

    const plan = calcularPlanOptimizacionHoras({
      colegio: colegioBasico,
      cursos: [cursoBasica],
      docentes,
      asignaciones
    });

    // Mover a-mix-2 (4 HA) deja 24 HA (~28h < 30h piso titular), así que no debe bajar del piso titular de 30h
    for (const p of plan.propuestas) {
      expect(p.donanteComprometidasDespues).toBeGreaterThanOrEqual(30);
    }
    const ajusteMixto = plan.ajustesContratoSugeridos.find(a => a.docenteId === 'don-mixto');
    if (ajusteMixto) {
      expect(ajusteMixto.nuevoContratoSugerido).toBeGreaterThanOrEqual(30);
    }
  });

  it('6. aísla cursos de Educación Parvularia (DTO 306) exclusivamente hacia Educadoras de Párvulos', () => {
    const docentes: Docente[] = [
      {
        id: 'tit-basica',
        rbd: '5001',
        run: '11.111.111-1',
        nombres: 'Pedro',
        apellidos: 'Básica',
        titulo: 'Profesor de Educación General Básica',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 44
      },
      {
        id: 'tit-parv',
        rbd: '5001',
        run: '33.333.333-3',
        nombres: 'Valeria',
        apellidos: 'Párvulos',
        titulo: 'Educadora de Párvulos',
        calidadJuridica: 'TITULAR',
        estamento: 'EDUCADORA_PARVULO',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 44
      },
      {
        id: 'con-parv',
        rbd: '5001',
        run: '22.222.222-2',
        nombres: 'Carla',
        apellidos: 'ContrataPárvulos',
        titulo: 'Educadora de Párvulos',
        calidadJuridica: 'CONTRATA',
        estamento: 'EDUCADORA_PARVULO',
        horasContrato: 12,
        horasSubvencionGeneralContrata: 12
      }
    ];

    const asignaciones: AsignacionHoraria[] = [
      {
        id: 'a-parv-1',
        rbd: '5001',
        cursoId: 'c-nt1',
        docenteId: 'con-parv',
        asignatura: 'Educación Parvularia',
        horasPedagogicasAula: 8
      }
    ];

    const plan = calcularPlanOptimizacionHoras({
      colegio: colegioBasico,
      cursos: [cursoParvulo],
      docentes,
      asignaciones
    });

    expect(plan.propuestas).toHaveLength(1);
    expect(plan.propuestas[0].receptorId).toBe('tit-parv');
  });

  it('7. encadena múltiples movimientos hacia un Titular sin provocar sobreasignación acumulada', () => {
    const docentes: Docente[] = [
      {
        id: 'tit-cap',
        rbd: '5001',
        run: '11.111.111-1',
        nombres: 'Andrés',
        apellidos: 'Titular',
        titulo: 'Profesor de Matemática',
        asignaturaPrincipal: 'Matemática',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 44
      },
      {
        id: 'con-m1',
        rbd: '5001',
        run: '22.222.222-2',
        nombres: 'Luis',
        apellidos: 'Contrata1',
        titulo: 'Profesor de Matemática',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 10,
        horasSubvencionGeneralContrata: 10
      },
      {
        id: 'con-m2',
        rbd: '5001',
        run: '33.333.333-3',
        nombres: 'Marta',
        apellidos: 'Contrata2',
        titulo: 'Profesora de Matemática',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 10,
        horasSubvencionGeneralContrata: 10
      }
    ];

    // tit-cap tiene 30 HA (máx 38 HA en 44h régimen 65/35) -> solo caben 8 HA adicionales
    const asignaciones: AsignacionHoraria[] = [
      {
        id: 'a-tit-30',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'tit-cap',
        asignatura: 'Matemática',
        horasPedagogicasAula: 30
      },
      {
        id: 'a-con-6',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'con-m1',
        asignatura: 'Matemática',
        horasPedagogicasAula: 6
      },
      {
        id: 'a-con-6b',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'con-m2',
        asignatura: 'Matemática',
        horasPedagogicasAula: 6
      }
    ];

    const plan = calcularPlanOptimizacionHoras({
      colegio: colegioBasico,
      cursos: [cursoBasica],
      docentes,
      asignaciones
    });

    // Solo cabe 1 asignación de 6 HA (30 + 6 = 36 <= 38), la segunda (42 > 38) debe quedar bloqueada
    expect(plan.propuestas).toHaveLength(1);
    expect(plan.propuestas[0].horasPedagogicasAula).toBe(6);
  });
});
