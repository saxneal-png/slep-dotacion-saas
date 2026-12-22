import { describe, it, expect } from 'vitest';
import {
  calcularEstadisticasColegio,
  calcularEstadisticasTerritoriales,
  calcularEstadisticasAsistentesColegio,
  clasificarCategoriaEstablecimiento,
  esPropuestaNoContinuidad,
  esDocenteReemplazo,
  esAsistenteReemplazo,
  filtrarCarteraPorTipoYContinuidad,
  extraerDocentesContratoCalculadoExcedido,
  CATEGORIAS_ESCOLARES_SIN_VTF,
  EstadisticasTerritorialesHoras,
} from '../src/services/estadisticasHorasService';
import {
  esDocenteEducacionEspecialPie,
  normalizarFuentesFinanciamientoDocente,
  normalizarFuentesFinanciamientoAsistente,
  obtenerHorasCronologicasExactasAsig
} from '../src/services/auditoriaDocenteService';
import { Establecimiento, CursoSae, Docente, AsignacionHoraria, AsistenteEducacion } from '../src/types';

describe('Servicio de Estadísticas y Auditoría de Dotación de Personal SLEP', () => {
  const colegioMock: Establecimiento = {
    id: 'col-1',
    rbd: '1234',
    nombre: 'Escuela Diguillín Central',
    comuna: 'San Ignacio',
    regimen: 'JEC',
    porcentajePrioritarios: 55,
    director: 'Juan Pérez'
  };

  const cursosMock: CursoSae[] = [
    {
      id: 'c-1',
      rbd: '1234',
      nivel: '1° Básico',
      letra: 'A',
      regimen: 'JEC',
      cupoSae: 35,
      matriculaProyectada: 30,
      alumnosNeet: 5,
      alumnosNeep: 2
    },
    {
      id: 'c-2',
      rbd: '1234',
      nivel: '2° Básico',
      letra: 'A',
      regimen: 'JEC',
      cupoSae: 35,
      matriculaProyectada: 32,
      alumnosNeet: 4,
      alumnosNeep: 1
    }
  ];

  const docentesMock: Docente[] = [
    {
      id: 'doc-1',
      rbd: '1234',
      run: '11.111.111-1',
      nombres: 'María',
      apellidos: 'González',
      calidadJuridica: 'TITULAR',
      estamento: 'DOCENTE_AULA',
      horasContrato: 44,
      horasSubvencionGeneralTitular: 44
    },
    {
      id: 'doc-2',
      rbd: '1234',
      run: '22.222.222-2',
      nombres: 'Carlos',
      apellidos: 'Muñoz',
      calidadJuridica: 'POSTULANDO_A_TITULARIDAD',
      estamento: 'DOCENTE_AULA',
      horasContrato: 30,
      horasSubvencionGeneralContrata: 30
    },
    {
      id: 'doc-3',
      rbd: '1234',
      run: '33.333.333-3',
      nombres: 'Lucía',
      apellidos: 'Reyes',
      calidadJuridica: 'CONTRATA',
      estamento: 'DOCENTE_DIFERENCIAL',
      horasContrato: 44,
      horasPieContrata: 44
    }
  ];

  const asignacionesMock: AsignacionHoraria[] = [
    {
      id: 'asig-1',
      rbd: '1234',
      cursoId: 'c-1',
      docenteId: 'doc-1',
      asignatura: 'Lenguaje y Comunicación',
      horasPedagogicasAula: 8
    },
    {
      id: 'asig-2',
      rbd: '1234',
      cursoId: 'c-1',
      docenteId: 'doc-1',
      asignatura: 'Matemática',
      horasPedagogicasAula: 6
    },
    {
      id: 'asig-3',
      rbd: '1234',
      cursoId: 'c-2',
      docenteId: 'doc-2',
      asignatura: 'Ciencias Naturales',
      horasPedagogicasAula: 4
    }
  ];

  const asistentesMock: AsistenteEducacion[] = [
    {
      id: 'asist-1',
      rbd: '1234',
      periodo: 2027,
      run: '44.444.444-4',
      nombres: 'Pedro',
      apellidos: 'Soto',
      cargoFuncion: 'Psicólogo Dupla',
      estamento: 'PROFESIONAL',
      horasContrato: 44,
      horasSubvencionGeneralIndefinido: 44,
      horasSubvencionGeneralPlazoFijo: 0,
      horasSepIndefinido: 0,
      horasSepPlazoFijo: 0,
      horasPieIndefinido: 0,
      horasPiePlazoFijo: 0,
      esDuplaPsicosocial: true,
      activo: true
    },
    {
      id: 'asist-2',
      rbd: '1234',
      periodo: 2027,
      run: '55.555.555-5',
      nombres: 'Ana',
      apellidos: 'López',
      cargoFuncion: 'Auxiliar de Aseo',
      estamento: 'AUXILIAR',
      horasContrato: 44,
      horasSubvencionGeneralIndefinido: 0,
      horasSubvencionGeneralPlazoFijo: 44,
      horasSepIndefinido: 0,
      horasSepPlazoFijo: 0,
      horasPieIndefinido: 0,
      horasPiePlazoFijo: 0,
      esAuxiliarServicio: true,
      activo: true
    }
  ];

  it('debe desglosar fielmente la calidad jurídica docente distinguiendo Titulares, Postulando a Titularidad y Contrata', () => {
    const stats = calcularEstadisticasColegio(colegioMock, cursosMock, docentesMock, asignacionesMock, asistentesMock);

    expect(stats.calidadJuridica.titularesCount).toBe(1);
    expect(stats.calidadJuridica.titularesHoras).toBe(44);

    expect(stats.calidadJuridica.postulandoTitularidadCount).toBe(1);
    expect(stats.calidadJuridica.postulandoTitularidadHoras).toBe(30);

    expect(stats.calidadJuridica.contrataCount).toBe(1);
    expect(stats.calidadJuridica.contrataHoras).toBe(44);

    // Total de horas docentes = 44 + 30 + 44 = 118
    expect(stats.horasContratoTotal).toBe(118);

    // Porcentaje a contrata (44h / 118h = ~37.3%)
    expect(stats.calidadJuridica.porcentajeContrata).toBeCloseTo(37.3, 0);
    expect(stats.calidadJuridica.cumpleNorma8020).toBe(false); // Supera el 20%
  });

  it('debe integrar y auditar a los Asistentes de la Educación según Ley 21.109', () => {
    const stats = calcularEstadisticasColegio(colegioMock, cursosMock, docentesMock, asignacionesMock, asistentesMock);

    expect(stats.asistentes.totalAsistentes).toBe(2);
    expect(stats.asistentes.totalHorasContrato).toBe(88);
    expect(stats.asistentes.profesionalesCount).toBe(1);
    expect(stats.asistentes.auxiliaresCount).toBe(1);
    expect(stats.asistentes.horasIndefinidas).toBe(44);
    expect(stats.asistentes.horasPlazoFijo).toBe(44);

    // Ratio de alumnos por auxiliar (62 matrícula / 1 auxiliar = 62)
    expect(stats.asistentes.ratioAlumnosPorAuxiliar).toBe(62);

    // Dupla Psicosocial detectada
    expect(stats.asistentes.duplaPsicosocial.tienePsicologo).toBe(true);
  });

  it('debe consolidar la dotación de personal completa del establecimiento (Docentes + Asistentes)', () => {
    const stats = calcularEstadisticasColegio(colegioMock, cursosMock, docentesMock, asignacionesMock, asistentesMock);

    // Total funcionarios = 3 docentes + 2 asistentes = 5
    expect(stats.consolidadoPersonal.totalFuncionarios).toBe(5);

    // Total horas contratadas = 118 (docentes) + 88 (asistentes) = 206 hrs
    expect(stats.consolidadoPersonal.totalHorasContratadas).toBe(206);
  });

  it('debe cuadrar exactamente la jornada docente sumando el 100% sin horas perdidas ni porcentajes fantasma', () => {
    const stats = calcularEstadisticasColegio(colegioMock, cursosMock, docentesMock, asignacionesMock, asistentesMock);

    const sumaPorcentajes =
      stats.porcentajeAula +
      stats.porcentajeNoLectivo +
      stats.porcentajeRecreo +
      stats.porcentajeInstitucional +
      stats.porcentajeVacantes;

    // La suma de los porcentajes de la jornada debe dar exactamente 100%
    expect(sumaPorcentajes).toBe(100);

    // Debe calcular con precisión las horas vacantes/libres
    expect(stats.horasVacantesLibresTotal).toBeGreaterThan(0);
  });

  it('debe calcular exactamente las horas de holgura / libres individuales por docente (sin función asignada)', () => {
    const stats = calcularEstadisticasColegio(colegioMock, cursosMock, docentesMock, asignacionesMock, asistentesMock);

    const doc1 = stats.desgloseDocentes.find(d => d.id === 'doc-1')!;
    const doc2 = stats.desgloseDocentes.find(d => d.id === 'doc-2')!;

    // doc-1 tiene 44h contrato y 14 HA asignadas (requieren 16h base MINEDUC). Sus horas libres son 44 - 16 = 28h
    expect(doc1.horasComprometidasDocente).toBe(16);
    expect(doc1.horasLibresDocente).toBe(28);

    // doc-2 tiene 30h contrato y 4 HA asignadas (requieren 5h base MINEDUC). Sus horas libres son 30 - 5 = 25h
    expect(doc2.horasComprometidasDocente).toBe(5);
    expect(doc2.horasLibresDocente).toBe(25);

    // La suma de horas libres de los docentes debe igualar exactamente a horasVacantesLibresTotal del colegio
    const sumaLibresDocentes = stats.desgloseDocentes.reduce((s, d) => s + d.horasLibresDocente, 0);
    expect(stats.horasVacantesLibresTotal).toBe(sumaLibresDocentes);
  });

  it('debe calcular estadísticas territoriales consolidadas incluyendo comunas, RUNs únicos y regla 80/20', () => {
    const colegio2: Establecimiento = {
      id: 'col-2',
      rbd: '5678',
      nombre: 'Liceo Yungay Alto',
      comuna: 'Yungay',
      regimen: 'JEC',
      porcentajePrioritarios: 85
    };

    const statsTerr = calcularEstadisticasTerritoriales(
      [colegioMock, colegio2],
      cursosMock,
      docentesMock,
      asignacionesMock,
      asistentesMock
    );

    expect(statsTerr.totalEstablecimientos).toBe(2);
    expect(statsTerr.totalDocentesPlanta).toBe(3);
    expect(statsTerr.asistentesTerritorio.totalAsistentes).toBe(2);
    expect(statsTerr.totalPersonalSlep).toBe(5);

    // Debe agrupar por comunas existentes
    expect(statsTerr.porComuna['San Ignacio']).toBeDefined();
    expect(statsTerr.porComuna['San Ignacio'].colegiosCount).toBe(1);
    expect(statsTerr.porComuna['Yungay']).toBeDefined();
    expect(statsTerr.porComuna['Yungay'].colegiosCount).toBe(1);
  });

  it('debe deduplicar docentes, asistentes y asignaciones idénticas, cuadrar fuentes con contrato y evitar decimales .3/.7/.8 en PIE', () => {
    const col: Establecimiento = {
      id: 'est-campanario',
      rbd: '3941',
      nombre: 'Liceo Campanario',
      comuna: 'Yungay',
      regimen: 'JEC',
      porcentajePrioritarios: 85 // 60/40
    };

    const cursosCol: CursoSae[] = [
      {
        id: 'cur-1',
        rbd: '3941',
        nivel: '1° Básico',
        letra: 'A',
        regimen: 'JEC',
        cupoSae: 35,
        matriculaProyectada: 28,
        regimenProporcion: '60_40'
      }
    ];

    // Docente duplicado con ID distinto + Educadora Diferencial importada como DOCENTE_AULA con fuente PIE+Subv duplicada (88h en contrato de 44h)
    const docentesConDups: Docente[] = [
      {
        id: 'doc-3941-11111111',
        rbd: '3941',
        run: '16.218.098-3',
        nombres: 'Andrea',
        apellidos: 'Polanco',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 20,
        horasSubvencionGeneralTitular: 20
      },
      {
        id: 'doc-1793895363164', // Mismo RUN en el mismo RBD, sin asignaciones
        rbd: '3941',
        run: '16.218.098-3',
        nombres: 'Andrea',
        apellidos: 'Polanco',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 20,
        horasSubvencionGeneralTitular: 20
      },
      {
        id: 'doc-dif-mal-estamento',
        rbd: '3941',
        run: '15.222.333-4',
        nombres: 'Fabiola',
        apellidos: 'Gajardo',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        asignaturaPrincipal: 'Educadora Diferencial',
        horasContrato: 44,
        horasSubvencionGeneralContrata: 44, // Fuente inflada heredada (44 + 44 = 88h)
        horasPieContrata: 44
      }
    ];

    expect(esDocenteEducacionEspecialPie(docentesConDups[2])).toBe(true);

    // Asignaciones con duplicado exacto + Aula de Recursos transversal (antes convertida a 2.3h decimales)
    const asigsConDups: AsignacionHoraria[] = [
      {
        id: 'asig-1',
        rbd: '3941',
        cursoId: 'cur-1',
        docenteId: 'doc-3941-11111111',
        asignatura: 'Lenguaje y Comunicación',
        horasPedagogicasAula: 8
      },
      {
        id: 'asig-1-dup',
        rbd: '3941',
        cursoId: 'cur-1',
        docenteId: 'doc-3941-11111111',
        asignatura: 'Lenguaje y Comunicación',
        horasPedagogicasAula: 8
      },
      {
        id: 'asig-recurso-3ha',
        rbd: '3941',
        cursoId: 'TRANSVERSAL',
        docenteId: 'doc-dif-mal-estamento',
        asignatura: 'Apoyo PIE - Aula de Recursos',
        tipoApoyo: 'Aula de Recursos / Refuerzo Especializado',
        horasPedagogicasAula: 3,
        horasCronologicasPie: 2.3, // Antiguo redondeo artificial
        esCoDocencia: true,
        esProporcionDocente: false
      }
    ];

    // Confirmar conversión exacta en cuartos de hora cuando aplica (3 HA * 0.75 = 2.25, jamás 2.3)
    expect(obtenerHorasCronologicasExactasAsig(asigsConDups[2])).toBe(2.25);

    const asistentesConDups: AsistenteEducacion[] = [
      {
        id: 'asist_3941_12318364_17',
        rbd: '3941',
        periodo: 2027,
        run: '12318364-K',
        nombres: 'Marcela',
        apellidos: 'Silva',
        cargoFuncion: 'Auxiliar',
        estamento: 'AUXILIAR',
        horasContrato: 44,
        horasSubvencionGeneralIndefinido: 44,
        horasPieIndefinido: 44, // Fuente inflada 44 + 44 = 88h
        activo: true
      },
      {
        id: 'asist_3941_12318364_35',
        rbd: '3941',
        periodo: 2027,
        run: '12318364-K',
        nombres: 'Marcela',
        apellidos: 'Silva',
        cargoFuncion: 'Auxiliar',
        estamento: 'AUXILIAR',
        horasContrato: 44,
        horasSubvencionGeneralIndefinido: 44,
        activo: true
      }
    ];

    const stats = calcularEstadisticasColegio(col, cursosCol, docentesConDups, asigsConDups, asistentesConDups);

    // 1. Deduplicación exacta: 2 docentes (no 3), 1 asistente (no 2)
    expect(stats.totalDocentes).toBe(2);
    expect(stats.horasContratoTotal).toBe(64); // 20 + 44
    expect(stats.asistentes.totalAsistentes).toBe(1);
    expect(stats.asistentes.totalHorasContrato).toBe(44);

    // 2. Cuadre exacto de fuentes: Subv Gen + SEP + PIE === horasContratoTotal (tanto docentes como asistentes)
    expect(stats.financiamiento.total).toBe(64);
    expect(stats.financiamiento.pieTotal).toBe(44);
    expect(stats.financiamiento.subvencionGeneralTotal).toBe(20);
    expect(stats.asistentes.subvencionGeneralHoras + stats.asistentes.sepHoras + stats.asistentes.pieHoras).toBe(44);

    // 3. Asignación duplicada eliminada (8 HA, no 16 HA) + Educadora Diferencial evalúa 3 HA Aula de Recursos por tabla 60/40 (4h contrato req -> 40h libres exactos, jamás .3/.7/.8)
    const fabiola = stats.desgloseDocentes.find(d => d.id === 'doc-dif-mal-estamento')!;
    const andrea = stats.desgloseDocentes.find(d => d.id === 'doc-3941-11111111')!;
    expect(andrea.horasAulaPedagogicas).toBe(8);
    expect(fabiola.horasAulaPedagogicas).toBe(3);
    expect(fabiola.horasComprometidasDocente).toBe(4);
    expect(fabiola.horasLibresDocente).toBe(40);
    expect(Number.isInteger(stats.horasVacantesLibresTotal)).toBe(true);

    // 4. Estadísticas territoriales coherentes con porColegio deduplicado
    const statsTerr = calcularEstadisticasTerritoriales([col], cursosCol, docentesConDups, asigsConDups, asistentesConDups);
    expect(statsTerr.totalDocentesPlanta).toBe(2);
    expect(statsTerr.asistentesTerritorio.totalAsistentes).toBe(1);
    expect(statsTerr.totalHorasPersonalSlep).toBe(108); // 64 + 44
    expect(statsTerr.totalHorasSubvencionGeneralPersonal + statsTerr.totalHorasSepPersonal + statsTerr.totalHorasPiePersonal).toBe(108);

    // 5. Verificar helpers de normalización de fuentes directamente
    const fDoc = normalizarFuentesFinanciamientoDocente(44, 'TITULAR', 44, 0, 0, 0, 3, 0);
    expect(fDoc.pieTitular).toBe(3);
    expect(fDoc.subvGenTitular).toBe(41);

    const fAst = normalizarFuentesFinanciamientoAsistente(44, 44, 0, 0, 0, 44, 0, 0);
    expect(fAst.pieIndefinido).toBe(44);
    expect(fAst.subvGenIndefinido).toBe(0);
  });

  it('Filtra cartera territorial por tipo de establecimiento (aislando Jardines VTF) y excluye No Continuidad', () => {
    const estEscuela: Establecimiento = {
      rbd: '4001',
      nombre: 'Escuela Básica Norte',
      comuna: 'Chillán',
      tipo: 'ESCUELA',
      perfilEstablecimiento: 'ESCUELA_BASICA',
      matricula: 300,
    };
    const estLiceo: Establecimiento = {
      rbd: '4002',
      nombre: 'Liceo Bicentenario',
      comuna: 'Bulnes',
      tipo: 'LICEO',
      perfilEstablecimiento: 'LICEO_HC',
      matricula: 600,
    };
    const estJardin: Establecimiento = {
      rbd: '9001',
      nombre: 'Jardín Infantil Los Peumos VTF',
      comuna: 'Chillán',
      tipo: 'JARDIN',
      perfilEstablecimiento: 'JARDIN_SALA_CUNA',
      matricula: 80,
    };

    expect(clasificarCategoriaEstablecimiento(estEscuela)).toBe('ESCUELA');
    expect(clasificarCategoriaEstablecimiento(estLiceo)).toBe('LICEO');
    expect(clasificarCategoriaEstablecimiento(estJardin)).toBe('JARDIN_VTF');

    // Regresión: Escuela cuyo nombre contiene "Jardines" (ej. RBD 3707 Escuela Los Jardines de Lautaro)
    // debe clasificarse como ESCUELA y nunca como JARDIN_VTF.
    expect(
      clasificarCategoriaEstablecimiento({
        rbd: '3707',
        nombre: 'ESCUELA LOS JARDINES DE LAUTARO',
        comuna: 'Chillán',
        tipo: 'ESCUELA',
        tipoPerfil: 'ESCUELA_BASICA',
        matricula: 220,
      })
    ).toBe('ESCUELA');
    expect(
      clasificarCategoriaEstablecimiento({
        rbd: '99999',
        nombre: 'Escuela Los Jardines de Prueba',
        comuna: 'Chillán',
        tipo: 'ESCUELA',
        matricula: 150,
      })
    ).toBe('ESCUELA');
    expect(
      clasificarCategoriaEstablecimiento({
        rbd: '99998',
        nombre: 'Escuela Jardines del Sur',
        comuna: 'Chillán',
        matricula: 100,
      })
    ).toBe('ESCUELA');

    expect(esPropuestaNoContinuidad('No Continuidad')).toBe(true);
    expect(esPropuestaNoContinuidad('no continuidad')).toBe(true);
    expect(esPropuestaNoContinuidad('Continuidad')).toBe(false);
    expect(esPropuestaNoContinuidad(undefined)).toBe(false);

    const docentesMix: Docente[] = [
      {
        id: 'd-esc-cont',
        rbd: '4001',
        nombre: 'Docente Escuela Cont',
        rut: '11.111.111-1',
        horasContrato: 44,
        propuestaGdp: 'Continuidad',
      },
      {
        id: 'd-esc-nocont',
        rbd: '4001',
        nombre: 'Docente Escuela NoCont',
        rut: '22.222.222-2',
        horasContrato: 30,
        propuestaGdp: 'No Continuidad',
      },
      {
        id: 'd-lic-cont',
        rbd: '4002',
        nombre: 'Docente Liceo Cont',
        rut: '33.333.333-3',
        horasContrato: 44,
        propuestaGdp: 'Continuidad',
      },
      {
        id: 'd-jar-cont',
        rbd: '9001',
        nombre: 'Educadora Párvulos VTF',
        rut: '44.444.444-4',
        horasContrato: 44,
        propuestaGdp: 'Continuidad',
      },
    ];

    const asistentesMix: AsistenteEducacion[] = [
      {
        id: 'a-esc-nocont',
        rbd: '4001',
        nombre: 'Asistente NoCont',
        rut: '55.555.555-5',
        estamento: 'PARADOCENTE',
        calidadJuridica: 'PLAZO_FIJO',
        horasContrato: 44,
        propuestaGdp: 'No Continuidad',
      },
      {
        id: 'a-jar-cont',
        rbd: '9001',
        nombre: 'Técnico VTF',
        rut: '66.666.666-6',
        estamento: 'TECNICO',
        calidadJuridica: 'INDEFINIDO',
        horasContrato: 44,
        propuestaGdp: 'Continuidad',
      },
    ];

    const asigsMix: AsignacionHoraria[] = [
      { id: 'as-1', rbd: '4001', docenteId: 'd-esc-cont', cursoId: 'c1', asignatura: 'Matemática', horasAula: 24, esSep: false, esPie: false },
      { id: 'as-2', rbd: '4001', docenteId: 'd-esc-nocont', cursoId: 'c1', asignatura: 'Lenguaje', horasAula: 20, esSep: false, esPie: false },
      { id: 'as-3', rbd: '9001', docenteId: 'd-jar-cont', cursoId: 'c2', asignatura: 'Párvulos', horasAula: 30, esSep: false, esPie: false },
    ];

    const cursosMix: CursoSae[] = [
      { id: 'c1', rbd: '4001', nivel: '1° Básico', letra: 'A', anio: 2026, matriculaActual: 30, cuposSae: 35, tipoJornada: 'JEC' },
      { id: 'c2', rbd: '9001', nivel: 'NT1', letra: 'A', anio: 2026, matriculaActual: 20, cuposSae: 24, tipoJornada: 'SIN_JEC' },
    ];

    const resSinVtfNiNoCont = filtrarCarteraPorTipoYContinuidad({
      colegios: [estEscuela, estLiceo, estJardin],
      cursos: cursosMix,
      docentes: docentesMix,
      asignaciones: asigsMix,
      asistentes: asistentesMix,
      categoriasSeleccionadas: CATEGORIAS_ESCOLARES_SIN_VTF,
      incluirNoContinuidad: false,
    });

    expect(resSinVtfNiNoCont.colegiosFiltrados.map(c => c.rbd)).toEqual(['4001', '4002']);
    expect(resSinVtfNiNoCont.conteosPorCategoria).toEqual({ ESCUELA: 1, LICEO: 1, JARDIN_VTF: 1 });
    expect(resSinVtfNiNoCont.docentesFiltrados.map(d => d.id)).toEqual(['d-esc-cont', 'd-lic-cont']);
    expect(resSinVtfNiNoCont.asignacionesFiltradas.map(a => a.id)).toEqual(['as-1']);
    expect(resSinVtfNiNoCont.asistentesFiltrados).toHaveLength(0);
    expect(resSinVtfNiNoCont.conteoNoContinuidadDocentes).toBe(1);
    expect(resSinVtfNiNoCont.horasNoContinuidadDocentes).toBe(30);
    expect(resSinVtfNiNoCont.conteoNoContinuidadAsistentes).toBe(1);
    expect(resSinVtfNiNoCont.horasNoContinuidadAsistentes).toBe(44);
  });
});

describe('Indicadores ejecutivos de decisión (Holgura Contrata vs Titular, Desajuste Interno y Riesgos)', () => {
  const colegioBase: Establecimiento = {
    id: 'col-dec-1',
    rbd: '7777',
    nombre: 'Escuela Decisión Estratégica',
    comuna: 'Bulnes',
    regimen: 'JEC',
    porcentajePrioritarios: 60,
    director: 'Directora Test'
  };

  const cursoBase: CursoSae[] = [
    {
      id: 'cur-dec-1',
      rbd: '7777',
      nivel: '5° Básico',
      letra: 'A',
      regimen: 'JEC',
      cupoSae: 35,
      matriculaProyectada: 30,
      alumnosNeet: 0,
      alumnosNeep: 0
    }
  ];

  it('debe identificar 44h a Contrata sin función cuando un docente 100% Contrata no tiene asignaciones', () => {
    const docentes: Docente[] = [
      {
        id: 'd-con-libre',
        rbd: '7777',
        run: '12.345.678-9',
        nombres: 'Docente',
        apellidos: 'Contrata Ocioso',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralContrata: 44
      }
    ];

    const stats = calcularEstadisticasColegio(colegioBase, cursoBase, docentes, [], []);
    const d = stats.desgloseDocentes[0];

    expect(d.horasContrataDoc).toBe(44);
    expect(d.horasTitularDoc).toBe(0);
    expect(d.horasLibresDocente).toBe(44);
    expect(d.horasLibresContrataDoc).toBe(44);
    expect(d.horasLibresTitularDoc).toBe(0);
    expect(d.sinFuncionTotal).toBe(true);

    expect(stats.indicadoresDecision.horasLibresContrata).toBe(44);
    expect(stats.indicadoresDecision.docentesConLibresContrata).toBe(1);
    expect(stats.indicadoresDecision.horasLibresTitular).toBe(0);
    expect(stats.indicadoresDecision.docentesSinFuncionTotal).toBe(1);
    expect(stats.indicadoresDecision.horasSinFuncionTotal).toBe(44);
    expect(stats.indicadoresDecision.tieneDesajusteInterno).toBe(true);
  });

  it('debe imputar la holgura primero a Contrata y el excedente a Titular en contratos mixtos', () => {
    const docentes: Docente[] = [
      {
        id: 'd-mix-parcial',
        rbd: '7777',
        run: '13.111.111-1',
        nombres: 'Mixto',
        apellidos: 'Parcial',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 30,
        horasSubvencionGeneralContrata: 14
      },
      {
        id: 'd-mix-mayor',
        rbd: '7777',
        run: '14.222.222-2',
        nombres: 'Mixto',
        apellidos: 'Mayor',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 30,
        horasSubvencionGeneralContrata: 14,
        horasDirectivas: 24
      }
    ];

    // d-mix-parcial: 29 HA en 65/35 equivalen a 33h de contrato comprometidas -> 11h libres (< 14h Contrata)
    // d-mix-mayor: 24h directivas comprometidas -> 20h libres (14h Contrata + 6h Titular)
    const asigs: AsignacionHoraria[] = [
      {
        id: 'asig-mix-1',
        rbd: '7777',
        cursoId: 'cur-dec-1',
        docenteId: 'd-mix-parcial',
        asignatura: 'Lenguaje y Comunicación',
        horasPedagogicasAula: 29
      }
    ];

    const stats = calcularEstadisticasColegio(colegioBase, cursoBase, docentes, asigs, []);
    const parcial = stats.desgloseDocentes.find(x => x.id === 'd-mix-parcial')!;
    const mayor = stats.desgloseDocentes.find(x => x.id === 'd-mix-mayor')!;

    expect(parcial.horasLibresDocente).toBe(11);
    expect(parcial.horasLibresContrataDoc).toBe(11);
    expect(parcial.horasLibresTitularDoc).toBe(0);
    expect(parcial.sinFuncionTotal).toBe(false);

    expect(mayor.horasLibresDocente).toBe(20);
    expect(mayor.horasLibresContrataDoc).toBe(14);
    expect(mayor.horasLibresTitularDoc).toBe(6);
    expect(mayor.sinFuncionTotal).toBe(false);
  });

  it('debe asignar 0h libres a Contrata cuando el docente es 100% Titular', () => {
    const docentes: Docente[] = [
      {
        id: 'd-tit-libre',
        rbd: '7777',
        run: '15.333.333-3',
        nombres: 'Docente',
        apellidos: 'Titular Libre',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 30,
        horasSubvencionGeneralTitular: 30
      }
    ];

    const stats = calcularEstadisticasColegio(colegioBase, cursoBase, docentes, [], []);
    const d = stats.desgloseDocentes[0];

    expect(d.horasLibresDocente).toBe(30);
    expect(d.horasLibresContrataDoc).toBe(0);
    expect(d.horasLibresTitularDoc).toBe(30);
    expect(stats.indicadoresDecision.horasLibresContrata).toBe(0);
    expect(stats.indicadoresDecision.horasLibresTitular).toBe(30);
  });

  it('debe consolidar indicadoresDecision territoriales, por comuna y topColegiosHolguraContrata', () => {
    const col2: Establecimiento = {
      id: 'col-dec-2',
      rbd: '8888',
      nombre: 'Escuela Chillán Sur',
      comuna: 'Chillán',
      regimen: 'JEC',
      porcentajePrioritarios: 50,
      director: 'Director 2'
    };

    const cursos2: CursoSae[] = [
      ...cursoBase,
      {
        id: 'cur-dec-2',
        rbd: '8888',
        nivel: '6° Básico',
        letra: 'A',
        regimen: 'JEC',
        cupoSae: 35,
        matriculaProyectada: 28,
        alumnosNeet: 0,
        alumnosNeep: 0
      }
    ];

    const docentesTerr: Docente[] = [
      {
        id: 'dt-1',
        rbd: '7777',
        run: '16.111.111-1',
        nombres: 'Ana',
        apellidos: 'Contrata',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralContrata: 44
      },
      {
        id: 'dt-2',
        rbd: '8888',
        run: '17.222.222-2',
        nombres: 'Luis',
        apellidos: 'Titular',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 30,
        horasSubvencionGeneralTitular: 30
      }
    ];

    const terr = calcularEstadisticasTerritoriales([colegioBase, col2], cursos2, docentesTerr, [], []);

    expect(terr.indicadoresDecision.horasLibresContrataTotal).toBe(44);
    expect(terr.indicadoresDecision.horasLibresTitularTotal).toBe(30);
    expect(terr.indicadoresDecision.pctHolguraEnContrata).toBe(59);
    expect(terr.indicadoresDecision.docentesContrataSinFuncion).toHaveLength(1);
    expect(terr.indicadoresDecision.docentesContrataSinFuncion[0].rbd).toBe('7777');
    expect(terr.indicadoresDecision.topColegiosHolguraContrata).toHaveLength(1);
    expect(terr.indicadoresDecision.topColegiosHolguraContrata[0].rbd).toBe('7777');
    expect(terr.porComuna['Bulnes'].horasLibresContrata).toBe(44);
    expect(terr.porComuna['Chillán'].horasLibresTitular).toBe(30);
    expect(terr.indicadoresDecision.colegiosConDesajusteInternoCount).toBe(2);
  });

  it('debe excluir cursos EPJA de la demanda PIE normativa', () => {
    const cursosEpjaYRegular: CursoSae[] = [
      {
        id: 'c-epja-1',
        rbd: '7777',
        nivel: '1° Nivel Medio EPJA',
        letra: 'A',
        regimen: 'SIN_JEC',
        cupoSae: 30,
        matriculaProyectada: 25,
        alumnosNeet: 5,
        alumnosNeep: 2
      },
      {
        id: 'c-reg-1',
        rbd: '7777',
        nivel: '1° Básico',
        letra: 'A',
        regimen: 'JEC',
        cupoSae: 35,
        matriculaProyectada: 30,
        alumnosNeet: 5,
        alumnosNeep: 2
      }
    ];

    const statsSoloEpja = calcularEstadisticasColegio(colegioBase, [cursosEpjaYRegular[0]], [], [], []);
    expect(statsSoloEpja.horasDemandaPieNormativa).toBe(0);
    expect(statsSoloEpja.horasColaborativasDemandadasPie).toBe(0);

    const statsAmbos = calcularEstadisticasColegio(colegioBase, cursosEpjaYRegular, [], [], []);
    const statsSoloRegular = calcularEstadisticasColegio(colegioBase, [cursosEpjaYRegular[1]], [], [], []);
    expect(statsAmbos.horasDemandaPieNormativa).toBe(statsSoloRegular.horasDemandaPieNormativa);
    expect(statsAmbos.horasColaborativasDemandadasPie).toBe(statsSoloRegular.horasColaborativasDemandadasPie);
  });

  it('debe excluir asignaciones PIE / Trabajo Colaborativo Art. 86 transversales de horasAulaDemandadasPlan', () => {
    const docentes: Docente[] = [
      {
        id: 'd-pie-t',
        rbd: '7777',
        run: '18.111.111-1',
        nombres: 'Docente',
        apellidos: 'PIE',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_DIFERENCIAL',
        horasContrato: 44,
        horasPieContrata: 44
      }
    ];

    const asigs: AsignacionHoraria[] = [
      {
        id: 'asig-pie-trans',
        rbd: '7777',
        cursoId: 'TRANSVERSAL',
        docenteId: 'd-pie-t',
        asignatura: 'Apoyo PIE - Aula de Recursos',
        tipoApoyo: 'Decreto 170',
        horasPedagogicasAula: 6
      },
      {
        id: 'asig-art86-trans',
        rbd: '7777',
        cursoId: 'SIN_CURSO',
        docenteId: 'd-pie-t',
        asignatura: 'Trabajo Colaborativo Art. 86',
        esTrabajoColaborativo: true,
        horasPedagogicasAula: 4
      },
      {
        id: 'asig-taller-trans',
        rbd: '7777',
        cursoId: 'TRANSVERSAL',
        docenteId: 'd-pie-t',
        asignatura: 'Taller de Robótica',
        horasPedagogicasAula: 2
      }
    ];

    const statsSinTrans = calcularEstadisticasColegio(colegioBase, cursoBase, docentes, [], []);
    const statsConTrans = calcularEstadisticasColegio(colegioBase, cursoBase, docentes, asigs, []);

    // Solo el taller institucional de 2 HA debe sumarse a la demanda del plan; PIE y Art. 86 quedan excluidos
    expect(statsConTrans.horasAulaDemandadasPlan).toBe(statsSinTrans.horasAulaDemandadasPlan + 2);
  });

  it('debe derivar horas institucionales desde funcionesNoAula cuando existan elementos', () => {
    const docentes: Docente[] = [
      {
        id: 'd-inst-fn',
        rbd: '7777',
        run: '19.222.222-2',
        nombres: 'Directivo',
        apellidos: 'Multifunción',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_DIRECTIVO',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 44,
        // Campos planos legados intencionalmente distintos para verificar precedencia de funcionesNoAula
        horasDirectivas: 5,
        funcionesNoAula: [
          { id: 'fn-1', tipo: 'DIRECTIVA', nombre: 'Dirección', horas: 12 },
          { id: 'fn-2', tipo: 'INSPECTORIA', nombre: 'Inspectoría General', horas: 8 },
          { id: 'fn-3', tipo: 'UTP', nombre: 'Jefatura UTP', horas: 6 },
          { id: 'fn-4', tipo: 'ORIENTACION', nombre: 'Orientación', horas: 4 },
          { id: 'fn-5', tipo: 'CRA', nombre: 'Encargado CRA', horas: 5 },
          { id: 'fn-6', tipo: 'GREMIAL', nombre: 'Fuero Gremial', horas: 3 }
        ]
      }
    ];

    const stats = calcularEstadisticasColegio(colegioBase, cursoBase, docentes, [], []);

    expect(stats.horasDirectivas).toBe(12);
    expect(stats.horasInspectorGeneral).toBe(8);
    expect(stats.horasTecnicoPedagogicas).toBe(10); // UTP (6) + ORIENTACION (4)
    expect(stats.horasCoordinacion).toBe(8); // CRA (5) + GREMIAL (3)
    expect(stats.horasInstitucionalesTotal).toBe(38);
    expect(stats.porcentajeInstitucional).toBeGreaterThan(0);
  });

  it('debe evitar doble conteo cuando coexisten titular activo y vacante condicional de egreso', () => {
    const docentes: Docente[] = [
      {
        id: 'd-tit-activo',
        rbd: '7777',
        periodo: 2027,
        run: '12.345.678-5',
        nombres: 'Titular',
        apellidos: 'Activo',
        calidadJuridica: 'TITULAR',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralTitular: 44,
        situacionFinalGdp: 'Continuidad'
      },
      {
        id: 'd-vac-cond',
        rbd: '7777',
        periodo: 2027,
        run: '99.999.999-9',
        nombres: 'Vacante',
        apellidos: 'Condicional Egreso',
        calidadJuridica: 'CONTRATA',
        estamento: 'DOCENTE_AULA',
        horasContrato: 44,
        horasSubvencionGeneralContrata: 44,
        vacanteCondicional: true,
        tipoVacante: 'CONDICIONAL_EGRESO',
        reemplazoDeRun: '12.345.678-5'
      }
    ];

    const stats = calcularEstadisticasColegio(colegioBase, cursoBase, docentes, [], []);

    expect(stats.totalDocentes).toBe(1);
    expect(stats.horasContratoTotal).toBe(44);
  });
});

describe('Filtro y conteo de Reemplazos en Estadísticas', () => {
  const colegio: Establecimiento = {
    id: 'col-reemp',
    rbd: '9001',
    nombre: 'Escuela Prueba Reemplazos',
    comuna: 'Chillán',
    regimen: 'JEC',
    porcentajePrioritarios: 60
  };

  const cursos: CursoSae[] = [
    {
      id: 'cur-reemp-1',
      rbd: '9001',
      nivel: '1° Básico',
      letra: 'A',
      regimen: 'JEC',
      cupoSae: 35,
      matriculaProyectada: 28
    }
  ];

  const docentes: Docente[] = [
    {
      id: 'd-tit',
      rbd: '9001',
      run: '10.111.111-1',
      nombres: 'Elena',
      apellidos: 'Titular',
      calidadJuridica: 'TITULAR',
      estamento: 'DOCENTE_AULA',
      horasContrato: 44,
      horasSubvencionGeneralTitular: 44
    },
    {
      id: 'd-reemp',
      rbd: '9001',
      run: '10.222.222-2',
      nombres: 'Tomás',
      apellidos: 'Reemplazo',
      calidadJuridica: 'REEMPLAZANTE',
      estamento: 'DOCENTE_AULA',
      horasContrato: 30,
      horasSubvencionGeneralContrata: 30
    },
    {
      id: 'd-reemp-nocont',
      rbd: '9001',
      run: '10.333.333-3',
      nombres: 'Sofía',
      apellidos: 'ReempNoCont',
      calidadJuridica: 'REEMPLAZANTE',
      estamento: 'DOCENTE_AULA',
      horasContrato: 20,
      propuestaGdp: 'No Continuidad'
    }
  ];

  const asignaciones: AsignacionHoraria[] = [
    {
      id: 'asig-tit',
      rbd: '9001',
      cursoId: 'cur-reemp-1',
      docenteId: 'd-tit',
      asignatura: 'Lenguaje y Comunicación',
      horasPedagogicasAula: 8
    },
    {
      id: 'asig-reemp',
      rbd: '9001',
      cursoId: 'cur-reemp-1',
      docenteId: 'd-reemp',
      asignatura: 'Matemática',
      horasPedagogicasAula: 6
    }
  ];

  const asistentes: AsistenteEducacion[] = [
    {
      id: 'a-fijo',
      rbd: '9001',
      periodo: 2027,
      run: '11.444.444-4',
      nombres: 'Luis',
      apellidos: 'Planta',
      cargoFuncion: 'Inspector',
      estamento: 'ADMINISTRATIVO',
      horasContrato: 44,
      horasSubvencionGeneralIndefinido: 44,
      activo: true
    },
    {
      id: 'a-reemp',
      rbd: '9001',
      periodo: 2027,
      run: '11.555.555-5',
      nombres: 'Camila',
      apellidos: 'Reemplazo',
      cargoFuncion: 'Técnico en Párvulos',
      estamento: 'TECNICO',
      horasContrato: 35,
      horasSubvencionGeneralPlazoFijo: 35,
      esReemplazo: true,
      activo: true
    }
  ];

  it('esDocenteReemplazo y esAsistenteReemplazo identifican correctamente a los reemplazos', () => {
    expect(esDocenteReemplazo(docentes[0])).toBe(false);
    expect(esDocenteReemplazo(docentes[1])).toBe(true);
    expect(esAsistenteReemplazo(asistentes[0])).toBe(false);
    expect(esAsistenteReemplazo(asistentes[1])).toBe(true);
    expect(esAsistenteReemplazo({ esReemplazo: undefined })).toBe(false);
  });

  it('filtrarCarteraPorTipoYContinuidad incluye reemplazos por defecto y los excluye cuando incluirReemplazos=false', () => {
    const conReemplazos = filtrarCarteraPorTipoYContinuidad({
      colegios: [colegio],
      cursos,
      docentes,
      asignaciones,
      asistentes,
      categoriasSeleccionadas: ['ESCUELA'],
      incluirNoContinuidad: true,
      incluirReemplazos: true
    });

    expect(conReemplazos.docentesFiltrados.map(d => d.id)).toEqual(['d-tit', 'd-reemp', 'd-reemp-nocont']);
    expect(conReemplazos.asistentesFiltrados.map(a => a.id)).toEqual(['a-fijo', 'a-reemp']);
    expect(conReemplazos.asignacionesFiltradas.map(a => a.id)).toEqual(['asig-tit', 'asig-reemp']);
    expect(conReemplazos.conteoReemplazosDocentes).toBe(2);
    expect(conReemplazos.horasReemplazosDocentes).toBe(50);
    expect(conReemplazos.conteoReemplazosAsistentes).toBe(1);
    expect(conReemplazos.horasReemplazosAsistentes).toBe(35);

    const sinReemplazos = filtrarCarteraPorTipoYContinuidad({
      colegios: [colegio],
      cursos,
      docentes,
      asignaciones,
      asistentes,
      categoriasSeleccionadas: ['ESCUELA'],
      incluirNoContinuidad: true,
      incluirReemplazos: false
    });

    expect(sinReemplazos.docentesFiltrados.map(d => d.id)).toEqual(['d-tit']);
    expect(sinReemplazos.asistentesFiltrados.map(a => a.id)).toEqual(['a-fijo']);
    expect(sinReemplazos.asignacionesFiltradas.map(a => a.id)).toEqual(['asig-tit']);
    expect(sinReemplazos.conteoReemplazosDocentes).toBe(2);
    expect(sinReemplazos.horasReemplazosDocentes).toBe(50);
    expect(sinReemplazos.conteoReemplazosAsistentes).toBe(1);
    expect(sinReemplazos.horasReemplazosAsistentes).toBe(35);
    expect(sinReemplazos.conteoNoContinuidadDocentes).toBe(1);
    expect(sinReemplazos.horasNoContinuidadDocentes).toBe(20);
  });

  it('calcularEstadisticasAsistentesColegio reporta reemplazosCount y reemplazosHoras', () => {
    const stats = calcularEstadisticasAsistentesColegio(colegio, asistentes, 28);
    expect(stats.totalAsistentes).toBe(2);
    expect(stats.totalHorasContrato).toBe(79);
    expect(stats.reemplazosCount).toBe(1);
    expect(stats.reemplazosHoras).toBe(35);
  });
});

describe('extraerDocentesContratoCalculadoExcedido', () => {
  const crearDocenteStats = (overrides: Record<string, unknown>) => ({
    id: 'd-base',
    run: '11.111.111-1',
    nombreCompleto: 'Docente Base',
    estamento: 'DOCENTE_AULA',
    calidadJuridica: 'CONTRATA',
    horasContrato: 44,
    horasAulaPedagogicas: 28,
    horasNoLectivas: 14,
    horasRecreo: 2,
    horasColaborativo: 0,
    horasSep: 0,
    horasPie: 0,
    horasSubvGeneral: 44,
    horasInstitucionales: 0,
    estaSobreasignado: false,
    horasSepAsignadas: 0,
    horasSepSinAsignar: 0,
    horasPieAsignadas: 0,
    horasPieSinAsignar: 0,
    horasSubvGeneralSinAsignar: 0,
    totalHorasSinAsignar: 0,
    horasLibresDocente: 0,
    horasComprometidasDocente: 44,
    horasContrataDoc: 44,
    horasTitularDoc: 0,
    horasLibresContrataDoc: 0,
    horasLibresTitularDoc: 0,
    sinFuncionTotal: false,
    esImprocedenteSepPie: false,
    deficitSubvencionGeneral: 0,
    ...overrides
  });

  const statsMock = {
    porColegio: [
      {
        rbd: '1001',
        nombre: 'Escuela Norte',
        comuna: 'Chillán',
        desgloseDocentes: [
          crearDocenteStats({
            id: 'd-solo-real',
            run: '10.000.001-1',
            nombreCompleto: 'Ana Solo Real',
            horasContrato: 30,
            horasComprometidasDocente: 34.5
          }),
          crearDocenteStats({
            id: 'd-ok-exacto',
            run: '10.000.002-2',
            nombreCompleto: 'Bruno Exacto',
            horasContrato: 44,
            horasComprometidasDocente: 44
          }),
          crearDocenteStats({
            id: 'd-ok-epsilon',
            run: '10.000.003-3',
            nombreCompleto: 'Carla Epsilon',
            horasContrato: 44,
            horasComprometidasDocente: 44.005
          }),
          crearDocenteStats({
            id: 'd-solo-44',
            run: '10.000.004-4',
            nombreCompleto: 'Diego Solo 44',
            horasContrato: 48,
            horasComprometidasDocente: 46
          }),
          crearDocenteStats({
            id: 'd-ambos-menor',
            run: '10.000.005-5',
            nombreCompleto: 'Elena Ambos Menor',
            horasContrato: 40,
            horasComprometidasDocente: 46
          }),
          crearDocenteStats({
            id: 'd-ambos-mayor',
            run: '10.000.006-6',
            nombreCompleto: 'Felipe Ambos Mayor',
            horasContrato: 44,
            horasComprometidasDocente: 49.25
          })
        ]
      }
    ]
  } as unknown as EstadisticasTerritorialesHoras;

  it('clasifica correctamente AMBOS, SOLO_SUPERIOR_44 y SOLO_SUPERIOR_REAL excluyendo límites dentro de tolerancia', () => {
    const res = extraerDocentesContratoCalculadoExcedido(statsMock);

    expect(res).toHaveLength(4);
    expect(res.map(r => r.id)).toEqual([
      'd-ambos-mayor',
      'd-ambos-menor',
      'd-solo-44',
      'd-solo-real'
    ]);

    const felipe = res[0];
    expect(felipe.categoria).toBe('AMBOS');
    expect(felipe.supera44).toBe(true);
    expect(felipe.superaContratoReal).toBe(true);
    expect(felipe.excesoSobre44).toBe(5.25);
    expect(felipe.excesoSobreReal).toBe(5.25);

    const elena = res[1];
    expect(elena.categoria).toBe('AMBOS');
    expect(elena.excesoSobre44).toBe(2);
    expect(elena.excesoSobreReal).toBe(6);

    const diego = res[2];
    expect(diego.categoria).toBe('SOLO_SUPERIOR_44');
    expect(diego.supera44).toBe(true);
    expect(diego.superaContratoReal).toBe(false);
    expect(diego.excesoSobre44).toBe(2);
    expect(diego.excesoSobreReal).toBe(0);

    const ana = res[3];
    expect(ana.categoria).toBe('SOLO_SUPERIOR_REAL');
    expect(ana.supera44).toBe(false);
    expect(ana.superaContratoReal).toBe(true);
    expect(ana.excesoSobre44).toBe(0);
    expect(ana.excesoSobreReal).toBe(4.5);
  });

  it('devuelve arreglo vacío cuando ningún docente excede 44h ni su contrato real', () => {
    const limpio = {
      porColegio: [
        {
          rbd: '1002',
          nombre: 'Escuela Limpia',
          comuna: 'Bulnes',
          desgloseDocentes: [
            crearDocenteStats({ horasContrato: 44, horasComprometidasDocente: 40 }),
            crearDocenteStats({ id: 'd-2', horasContrato: 30, horasComprometidasDocente: 30.01 })
          ]
        }
      ]
    } as unknown as EstadisticasTerritorialesHoras;

    expect(extraerDocentesContratoCalculadoExcedido(limpio)).toEqual([]);
  });
});
