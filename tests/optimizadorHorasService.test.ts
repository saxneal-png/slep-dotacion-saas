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

  it('8. bloquea como receptor a docente multi-escuela que supera 44h en el SLEP (ej. Pueblo Seco + Nueva Esperanza)', () => {
    const liceoPuebloSeco: Establecimiento = {
      id: 'col-ps',
      rbd: '5001',
      nombre: 'Liceo Bicentenario de Excelencia Pueblo Seco',
      comuna: 'San Ignacio',
      regimen: 'JEC',
      porcentajePrioritarios: 60,
      director: 'Dir PS'
    };
    const escuelaNuevaEsperanza: Establecimiento = {
      id: 'col-ne',
      rbd: '5002',
      nombre: 'Escuela Nueva Esperanza',
      comuna: 'San Ignacio',
      regimen: 'JEC',
      porcentajePrioritarios: 60,
      director: 'Dir NE'
    };

    const fernandaPS: Docente = {
      id: 'doc-fs-ps',
      rbd: '5001',
      run: '18.123.456-7',
      nombres: 'Fernanda',
      apellidos: 'Salazar',
      titulo: 'Profesora de Lenguaje y Comunicación',
      asignaturaPrincipal: 'Lenguaje y Comunicación',
      calidadJuridica: 'TITULAR',
      estamento: 'DOCENTE_AULA',
      horasContrato: 30,
      horasSubvencionGeneralTitular: 30
    };
    const fernandaNE: Docente = {
      id: 'doc-fs-ne',
      rbd: '5002',
      run: '18.123.456-7',
      nombres: 'Fernanda',
      apellidos: 'Salazar',
      titulo: 'Profesora de Lenguaje y Comunicación',
      asignaturaPrincipal: 'Lenguaje y Comunicación',
      calidadJuridica: 'TITULAR',
      estamento: 'DOCENTE_AULA',
      horasContrato: 20,
      horasSubvencionGeneralTitular: 20
    };
    const donanteContrata: Docente = {
      id: 'con-fs-ps',
      rbd: '5001',
      run: '19.111.222-3',
      nombres: 'Pedro',
      apellidos: 'Contrata',
      titulo: 'Profesor de Lenguaje y Comunicación',
      calidadJuridica: 'CONTRATA',
      estamento: 'DOCENTE_AULA',
      horasContrato: 10,
      horasSubvencionGeneralContrata: 10
    };

    // En Pueblo Seco tiene 20h directivas (10h locales libres), pero suma 30h + 20h = 50h > 44h en el SLEP
    const asigsPS: AsignacionHoraria[] = [
      {
        id: 'a-con-leng',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'con-fs-ps',
        asignatura: 'Lenguaje y Comunicación',
        horasPedagogicasAula: 6
      }
    ];
    const fernandaPSConCarga: Docente = { ...fernandaPS, horasDirectivas: 20 };

    const plan = calcularPlanOptimizacionHoras({
      colegio: liceoPuebloSeco,
      cursos: [cursoBasica],
      docentes: [fernandaPSConCarga, donanteContrata],
      asignaciones: asigsPS,
      todosLosDocentes: [fernandaPSConCarga, fernandaNE, donanteContrata],
      todosLosColegios: [liceoPuebloSeco, escuelaNuevaEsperanza],
      todasLasAsignaciones: asigsPS,
      todosLosCursos: [cursoBasica]
    });

    expect(plan.propuestas).toHaveLength(0);
    expect(plan.resumen.holguraReceptoresAntes).toBe(0);
    expect(plan.resumen.docentesBloqueadosTerritorialCount).toBe(1);
    expect(plan.resumen.holguraBloqueadaTerritorial).toBe(10);

    const bloq = plan.holgurasNoAbsorbibles.find(h => h.docenteId === 'doc-fs-ps');
    expect(bloq).toBeDefined();
    expect(bloq?.tipoBloqueo).toBe('EXCESO_44H');
    expect(bloq?.horasTotalesSlep).toBe(50);
    expect(bloq?.excesoHorasSlep).toBe(6);
    expect(bloq?.otrasEscuelas).toEqual([
      expect.objectContaining({
        nombreColegio: 'Escuela Nueva Esperanza',
        horasContrato: 20
      })
    ]);
  });

  it('9. bloquea como receptor a docente multi-escuela <=44h que está sobreasignado en otro establecimiento', () => {
    const otraEscuela: Establecimiento = {
      id: 'col-2',
      rbd: '5002',
      nombre: 'Escuela Vecina',
      comuna: 'Bulnes',
      regimen: 'JEC',
      porcentajePrioritarios: 60,
      director: 'Dir 2'
    };
    const cursoOtra: CursoSae = {
      id: 'c-otra',
      rbd: '5002',
      nivel: '6° Básico',
      letra: 'A',
      regimen: 'JEC',
      cupoSae: 35,
      matriculaProyectada: 28,
      alumnosNeet: 0,
      alumnosNeep: 0
    };

    const titLocal: Docente = {
      id: 'tit-local',
      rbd: '5001',
      run: '17.000.111-2',
      nombres: 'Clara',
      apellidos: 'Multi',
      titulo: 'Profesora de Lenguaje y Comunicación',
      calidadJuridica: 'TITULAR',
      estamento: 'DOCENTE_AULA',
      horasContrato: 20,
      horasSubvencionGeneralTitular: 20
    };
    const titOtra: Docente = {
      id: 'tit-otra',
      rbd: '5002',
      run: '17.000.111-2',
      nombres: 'Clara',
      apellidos: 'Multi',
      titulo: 'Profesora de Lenguaje y Comunicación',
      calidadJuridica: 'TITULAR',
      estamento: 'DOCENTE_AULA',
      horasContrato: 10,
      horasSubvencionGeneralTitular: 10
    };
    const donante: Docente = {
      id: 'con-ok',
      rbd: '5001',
      run: '16.999.888-7',
      nombres: 'Luis',
      apellidos: 'Contrata',
      titulo: 'Profesor de Lenguaje y Comunicación',
      calidadJuridica: 'CONTRATA',
      estamento: 'DOCENTE_AULA',
      horasContrato: 10,
      horasSubvencionGeneralContrata: 10
    };

    // En col-2 tiene 10h contrato (máx 9 HA en 65/35) pero tiene 12 HA -> sobreasignado allá aunque total SLEP = 30h <= 44h
    const asigLocal: AsignacionHoraria = {
      id: 'a-local',
      rbd: '5001',
      cursoId: 'c-5a',
      docenteId: 'con-ok',
      asignatura: 'Lenguaje y Comunicación',
      horasPedagogicasAula: 4
    };
    const asigOtraSobreasig: AsignacionHoraria = {
      id: 'a-otra-exceso',
      rbd: '5002',
      cursoId: 'c-otra',
      docenteId: 'tit-otra',
      asignatura: 'Lenguaje y Comunicación',
      horasPedagogicasAula: 12
    };

    const plan = calcularPlanOptimizacionHoras({
      colegio: colegioBasico,
      cursos: [cursoBasica],
      docentes: [titLocal, donante],
      asignaciones: [asigLocal],
      todosLosDocentes: [titLocal, titOtra, donante],
      todosLosColegios: [colegioBasico, otraEscuela],
      todasLasAsignaciones: [asigLocal, asigOtraSobreasig],
      todosLosCursos: [cursoBasica, cursoOtra]
    });

    expect(plan.propuestas).toHaveLength(0);
    const bloq = plan.holgurasNoAbsorbibles.find(h => h.docenteId === 'tit-local');
    expect(bloq?.tipoBloqueo).toBe('SOBREASIGNADO_OTRA_ESCUELA');
  });

  it('10. respeta tope Artículo 69 multi-escuela (máx. 32 HA sumando todas las escuelas)', () => {
    const otraEscuela: Establecimiento = {
      id: 'col-2',
      rbd: '5002',
      nombre: 'Escuela Anexa',
      comuna: 'Bulnes',
      regimen: 'JEC',
      porcentajePrioritarios: 60,
      director: 'Dir 2'
    };
    const cursoOtra: CursoSae = {
      id: 'c-otra-69',
      rbd: '5002',
      nivel: '6° Básico',
      letra: 'A',
      regimen: 'JEC',
      cupoSae: 35,
      matriculaProyectada: 28,
      alumnosNeet: 0,
      alumnosNeep: 0
    };

    const titLocal69: Docente = {
      id: 'tit-69-a',
      rbd: '5001',
      run: '15.222.333-4',
      nombres: 'Marta',
      apellidos: 'Art69Multi',
      titulo: 'Profesora de Matemática',
      calidadJuridica: 'TITULAR',
      estamento: 'DOCENTE_AULA',
      horasContrato: 20,
      horasSubvencionGeneralTitular: 20,
      aplicaArticulo69: true
    };
    const titOtra69: Docente = {
      id: 'tit-69-b',
      rbd: '5002',
      run: '15.222.333-4',
      nombres: 'Marta',
      apellidos: 'Art69Multi',
      titulo: 'Profesora de Matemática',
      calidadJuridica: 'TITULAR',
      estamento: 'DOCENTE_AULA',
      horasContrato: 24,
      horasSubvencionGeneralTitular: 24,
      aplicaArticulo69: true
    };
    const donanteMat: Docente = {
      id: 'con-mat-69',
      rbd: '5001',
      run: '14.555.666-7',
      nombres: 'Raúl',
      apellidos: 'Contrata',
      titulo: 'Profesor de Matemática',
      calidadJuridica: 'CONTRATA',
      estamento: 'DOCENTE_AULA',
      horasContrato: 8,
      horasSubvencionGeneralContrata: 8
    };

    // Total SLEP = 20h + 24h = 44h (<= 44h OK), pero HA = 20 HA (otra) + 10 HA (local) = 30 HA -> absorber 4 HA = 34 HA > 32 HA Art. 69
    const asigTitLocal: AsignacionHoraria = {
      id: 'a-t69-a',
      rbd: '5001',
      cursoId: 'c-5a',
      docenteId: 'tit-69-a',
      asignatura: 'Matemática',
      horasPedagogicasAula: 10
    };
    const asigTitOtra: AsignacionHoraria = {
      id: 'a-t69-b',
      rbd: '5002',
      cursoId: 'c-otra-69',
      docenteId: 'tit-69-b',
      asignatura: 'Matemática',
      horasPedagogicasAula: 20
    };
    const asigDonante4: AsignacionHoraria = {
      id: 'a-con-4',
      rbd: '5001',
      cursoId: 'c-5a',
      docenteId: 'con-mat-69',
      asignatura: 'Matemática',
      horasPedagogicasAula: 4
    };

    const plan = calcularPlanOptimizacionHoras({
      colegio: colegioBasico,
      cursos: [cursoBasica],
      docentes: [titLocal69, donanteMat],
      asignaciones: [asigTitLocal, asigDonante4],
      todosLosDocentes: [titLocal69, titOtra69, donanteMat],
      todosLosColegios: [colegioBasico, otraEscuela],
      todasLasAsignaciones: [asigTitLocal, asigTitOtra, asigDonante4],
      todosLosCursos: [cursoBasica, cursoOtra]
    });

    expect(plan.propuestas).toHaveLength(0);
    const det = plan.holgurasNoAbsorbibles.find(h => h.docenteId === 'tit-69-a');
    expect(det?.tipoBloqueo).toBe('ART_69_TERRITORIAL');
  });

  it('11. prioriza liberar horas de donantes Contrata con exceso >44h y marca saneamiento', () => {
    const otraEscuela: Establecimiento = {
      id: 'col-2',
      rbd: '5002',
      nombre: 'Escuela Sur',
      comuna: 'Bulnes',
      regimen: 'JEC',
      porcentajePrioritarios: 60,
      director: 'Dir 2'
    };

    const titReceptor: Docente = {
      id: 'tit-rec-sanea',
      rbd: '5001',
      run: '11.000.000-1',
      nombres: 'Sofía',
      apellidos: 'Titular',
      titulo: 'Profesora de Lenguaje y Comunicación',
      calidadJuridica: 'TITULAR',
      estamento: 'DOCENTE_AULA',
      horasContrato: 20,
      horasSubvencionGeneralTitular: 20
    };
    const donanteNormal: Docente = {
      id: 'con-normal',
      rbd: '5001',
      run: '12.000.000-2',
      nombres: 'Hugo',
      apellidos: 'Normal',
      titulo: 'Profesor de Lenguaje y Comunicación',
      calidadJuridica: 'CONTRATA',
      estamento: 'DOCENTE_AULA',
      horasContrato: 10,
      horasSubvencionGeneralContrata: 10
    };
    const donanteExcesoLocal: Docente = {
      id: 'con-exceso-a',
      rbd: '5001',
      run: '13.000.000-3',
      nombres: 'Nadia',
      apellidos: 'Exceso44',
      titulo: 'Profesora de Lenguaje y Comunicación',
      calidadJuridica: 'CONTRATA',
      estamento: 'DOCENTE_AULA',
      horasContrato: 10,
      horasSubvencionGeneralContrata: 10
    };
    const donanteExcesoOtra: Docente = {
      id: 'con-exceso-b',
      rbd: '5002',
      run: '13.000.000-3',
      nombres: 'Nadia',
      apellidos: 'Exceso44',
      titulo: 'Profesora de Lenguaje y Comunicación',
      calidadJuridica: 'CONTRATA',
      estamento: 'DOCENTE_AULA',
      horasContrato: 40,
      horasSubvencionGeneralContrata: 40
    };

    // titReceptor tiene 12 HA (máx 17 HA en 20h 65/35) -> solo cabe 1 de las 2 asignaciones de 5 HA
    const asigs: AsignacionHoraria[] = [
      {
        id: 'a-tit-12',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'tit-rec-sanea',
        asignatura: 'Lenguaje y Comunicación',
        horasPedagogicasAula: 12
      },
      {
        id: 'a-normal-5',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'con-normal',
        asignatura: 'Lenguaje y Comunicación',
        horasPedagogicasAula: 5
      },
      {
        id: 'a-exceso-5',
        rbd: '5001',
        cursoId: 'c-5a',
        docenteId: 'con-exceso-a',
        asignatura: 'Lenguaje y Comunicación',
        horasPedagogicasAula: 5
      }
    ];

    const plan = calcularPlanOptimizacionHoras({
      colegio: colegioBasico,
      cursos: [cursoBasica],
      docentes: [titReceptor, donanteNormal, donanteExcesoLocal],
      asignaciones: asigs,
      todosLosDocentes: [titReceptor, donanteNormal, donanteExcesoLocal, donanteExcesoOtra],
      todosLosColegios: [colegioBasico, otraEscuela],
      todasLasAsignaciones: asigs,
      todosLosCursos: [cursoBasica]
    });

    expect(plan.propuestas).toHaveLength(1);
    expect(plan.propuestas[0].donanteId).toBe('con-exceso-a');
    expect(plan.propuestas[0].saneaExcesoTerritorialDonante).toBe(true);
    expect(plan.propuestas[0].donanteHorasTotalesSlep).toBe(50);

    const ajusteExceso = plan.ajustesContratoSugeridos.find(a => a.docenteId === 'con-exceso-a');
    expect(ajusteExceso).toBeDefined();
    expect(ajusteExceso?.saneaExceso44h).toBe(true);
    expect(ajusteExceso?.horasTotalesSlepProyectado).toBeLessThanOrEqual(44);
  });
});
