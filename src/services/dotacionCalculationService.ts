import {
  calcularJornadaMinutos,
  obtenerTramoMineduc,
  validarSobreasignacionDocente,
  calcularAuditoriaDocenteMultitramo,
  buscarContratoMinimoPorTabla,
  calcularDemandaNormativaPieCurso,
  evaluarCapacidadSaeYInfraestructura,
  obtenerPlanPorCurso,
  calcularHorasPlanCurso,
  esModalidadAdultos,
  esNivelParvulario,
  determinarRegimenNormativo,
  calcularDotacionParvulariaCurso,
  buscarContratoMinimoParvulariaPorMinutos,
  consolidarDotacionParvulariaEstablecimiento,
  ConsolidadoDotacionParvulariaColegio,
  ResultadoDotacionParvulariaCurso
} from '@slep/mineduc-engine';
import {
  esExentoImprocedenciaPieEspecial,
  calcularMinutosLectivosEducadoraAsig,
  normalizarFuentesFinanciamientoDocente
} from './auditoriaDocenteService';
import {
  Establecimiento,
  SalaInfraestructura,
  CursoSae,
  Docente,
  AsignacionHoraria,
  BalanzaHorariaColegio,
  InconsistenciaTerritorial,
  DocenteCompartidoTerritorial,
  DocenteConsolidadoTerritorial,
  ContratoDocenteColegio,
  PlanEstudioCurricular,
  AsistenteEducacion,
  AsistenteConsolidadoTerritorial,
  ContratoAsistenteColegio
} from '../types';
import { normalizarRut, esRunValidoParaDedup } from '../utils/rutUtils';
import {
  resolverPlanCurso,
  esAsignacionLibreDisposicionJec,
  sonAsignaturasEquivalentes
} from './curricularPlanService';
import {
  esAsignacionTrabajoColaborativo,
  obtenerHorasCronologicasTrabajoColab,
  getHorasAulaLectivaAsig,
  esTrabajoNoAulaPie
} from './auditoriaDocenteService';
import { filtrarDocentesSinDobleConteoCondicional } from './movilidadTerritorialService';

export interface DiagnosticoEspecialidad {
  asignatura: string;
  horasDemandadas: number;
  horasAsignadas: number;
  balance: number; // positivo = superavit, negativo = deficit
  docentesAsignados: string[];
}

export interface DiagnosticoColegioCompleto {
  establecimiento: Establecimiento;
  balanzaGeneral: BalanzaHorariaColegio;
  diagnosticoPorEspecialidad: DiagnosticoEspecialidad[];
  evaluacionesSalasSae: ReturnType<typeof evaluarCapacidadSaeYInfraestructura>[];
  demandaPiePorCurso: {
    curso: CursoSae;
    demanda: ReturnType<typeof calcularDemandaNormativaPieCurso>;
  }[];
  consolidadoParvularia?: ConsolidadoDotacionParvulariaColegio;
  estadoDocentes: {
    docente: Docente;
    horasPedagogicasAsignadas: number;
    horasAulaRegular?: number;
    horasCoDocencia?: number;
    horasTallerSep?: number;
    horasTrabajoColaborativo?: number;
    horasDocenciaAfecta?: number;
    horasExentas?: number;
    horasLectivasMaximas: number;
    estaSobreasignado: boolean;
    excesoHoras: number;
    horasVacantes: number;
    horasSepSinAsignar?: number;
    horasPieSinAsignar?: number;
    horasSubvGeneralSinAsignar?: number;
  }[];
}

/**
 * Calcula el diagnóstico integral de dotación, capacidad y balance de un establecimiento escolar
 */
export function calcularDiagnosticoColegio(
  est: Establecimiento,
  salas: SalaInfraestructura[],
  cursos: CursoSae[],
  docentes: Docente[],
  asignaciones: AsignacionHoraria[],
  planesDb: PlanEstudioCurricular[] = []
): DiagnosticoColegioCompleto {
  const regimenTabla = est.porcentajePrioritarios >= 80 ? '60_40' : '65_35';
  const regimenProporcion = est.porcentajePrioritarios >= 80 ? '60/40' : '65/35';

  const { docentesEfectivos } = filtrarDocentesSinDobleConteoCondicional(docentes);

  // Mapas e índices O(1) para evitar búsquedas cuadráticas en memoria
  const cursosMap = new Map<string, CursoSae>(cursos.map(c => [c.id, c]));
  const docentesMap = new Map<string, Docente>(docentesEfectivos.map(d => [d.id, d]));
  const asigsPorDocente = new Map<string, AsignacionHoraria[]>();
  const coAsigsPorDocente = new Map<string, AsignacionHoraria[]>();

  for (const a of asignaciones) {
    if (a.docenteId) {
      let arr = asigsPorDocente.get(a.docenteId);
      if (!arr) {
        arr = [];
        asigsPorDocente.set(a.docenteId, arr);
      }
      arr.push(a);
    }
    if (a.coDocenteId && a.tieneCoDocente) {
      let arr = coAsigsPorDocente.get(a.coDocenteId);
      if (!arr) {
        arr = [];
        coAsigsPorDocente.set(a.coDocenteId, arr);
      }
      arr.push(a);
    }
  }

  // 1. Capacidad Física de Salas y Cruce SAE
  const evaluacionesSalasSae: ReturnType<typeof evaluarCapacidadSaeYInfraestructura>[] = [];
  const alertasInfraestructura: string[] = [];

  let totalMatriculaProyectada = 0;
  let totalCuposSae = 0;

  for (const curso of cursos) {
    totalMatriculaProyectada += curso.matriculaProyectada;
    totalCuposSae += curso.cupoSae;

    const salaAsoc = salas.find(s => s.id === curso.salaId) || {
      id: 'default',
      rbd: est.rbd,
      nombreSala: 'Sin Sala Asignada',
      superficieM2: 45,
      tipo: 'REGULAR' as const,
      aforoMaximo: 40
    };

    const ev = evaluarCapacidadSaeYInfraestructura(
      `${curso.nivel} ${curso.letra}`,
      salaAsoc,
      curso.cupoSae,
      curso.matriculaProyectada
    );
    evaluacionesSalasSae.push(ev);

    // Nota: Alertas de hacinamiento físico (ALERTA_SOBRECUPO_FISICO) deshabilitadas temporalmente
    // mientras no se integre el aforo real por sala reportado por la plataforma.
    if (ev.estadoAforo === 'EXCEDE_SAE') {
      alertasInfraestructura.push(`${ev.cursoNombre}: Matrícula supera cupo SAE.`);
    }
  }

  // 2. Demanda Curricular según Planes MINEDUC/Personalizados y Talleres JEC
  let horasAulaDemandadasCurriculo = 0;
  const demandaPorAsignatura: { [asig: string]: number } = {};
  const infoPlanPorCurso = new Map<string, ReturnType<typeof resolverPlanCurso>>();

  for (const curso of cursos) {
    const infoPlan = resolverPlanCurso(curso, planesDb);
    infoPlanPorCurso.set(curso.id, infoPlan);
    const planMineduc = obtenerPlanPorCurso(curso.nivel, curso.regimen, curso.especialidadTp);
    const horasPlan = infoPlan.esPersonalizadoBd && infoPlan.totalHorasPlan
      ? infoPlan.totalHorasPlan
      : (planMineduc ? planMineduc.totalHorasPlan : calcularHorasPlanCurso(curso.nivel, curso.regimen, curso.especialidadTp));
    const horasTalleres = (curso.talleresJec || []).reduce((sum, t) => sum + t.horas, 0);

    horasAulaDemandadasCurriculo += (horasPlan + horasTalleres);

    for (const asig of infoPlan.asignaturas) {
      demandaPorAsignatura[asig.nombre] = (demandaPorAsignatura[asig.nombre] || 0) + asig.horas;
    }

    if (infoPlan.horasLibreDisposicion > 0 && (!curso.talleresJec || curso.talleresJec.length === 0)) {
      demandaPorAsignatura['Libre Disposición JEC'] = (demandaPorAsignatura['Libre Disposición JEC'] || 0) + infoPlan.horasLibreDisposicion;
    }

    if (curso.talleresJec && curso.talleresJec.length > 0) {
      for (const t of curso.talleresJec) {
        demandaPorAsignatura[t.nombre] = (demandaPorAsignatura[t.nombre] || 0) + t.horas;
      }
    }
  }

  // 2.1 Talleres Institucionales / Transversales (no asociados a un curso específico)
  // Excluir únicamente asignaciones PIE / Aula de Recursos / Art. 86 sin curso para no contaminar el plan curricular
  const asignacionesTransversales = asignaciones.filter(a => {
    const sinCurso = !a.cursoId || a.cursoId === 'TRANSVERSAL' || a.cursoId === 'SIN_CURSO';
    if (!sinCurso) return false;
    const esPieSinCurso = Boolean(
      a.esTrabajoColaborativo ||
      (a.tipoApoyo && /pie|decreto 170|recurso|colaborativo|art\.?\s*86|cl[ií]nico/i.test(a.tipoApoyo)) ||
      (a.asignatura && /pie|decreto 170|aula de recurso|colaborativo|art\.?\s*86/i.test(a.asignatura))
    );
    return !esPieSinCurso;
  });
  for (const asig of asignacionesTransversales) {
    const hrs = asig.horasPedagogicasAula || 0;
    if (hrs > 0) {
      horasAulaDemandadasCurriculo += hrs;
      const nombreTaller = asig.asignatura || 'Taller Institucional Transversal';
      demandaPorAsignatura[nombreTaller] = (demandaPorAsignatura[nombreTaller] || 0) + hrs;
    }
  }

  // 3. Demanda PIE Decreto 170 y Trabajo Colaborativo
  let horasPieDemandadas = 0;
  let horasColaborativasDemandadas = 0;
  const demandaPiePorCurso: { curso: CursoSae; demanda: ReturnType<typeof calcularDemandaNormativaPieCurso> }[] = [];
  const alertasAforoPie: string[] = [];

  for (const curso of cursos) {
    const isJec = curso.regimen === 'JEC';
    const esEpja = esModalidadAdultos(curso.nivel) || ((curso as any).nombre ? esModalidadAdultos((curso as any).nombre) : false);
    const demanda = esEpja
      ? {
          horasTotalCronologicas: 0,
          horasDiferencialDecimal: 0,
          horasDiferencialHHMM: "00:00",
          horasPaeDecimal: 0,
          horasPaeHHMM: "00:00",
          horasTrabajoColaborativoCronologicas: 0,
          neetCount: curso.alumnosNeet,
          neepCount: curso.alumnosNeep,
          isJec,
          cumpleAforo: true,
          observacionNormativa: "EPJA no elegible para Programa de Integración Escolar (PIE)."
        }
      : calcularDemandaNormativaPieCurso(curso.alumnosNeet, curso.alumnosNeep, isJec);

    demandaPiePorCurso.push({ curso, demanda });

    horasPieDemandadas += demanda.horasTotalCronologicas;
    horasColaborativasDemandadas += demanda.horasTrabajoColaborativoCronologicas;

    if (!demanda.cumpleAforo && !esEpja) {
      alertasAforoPie.push(`${curso.nivel} ${curso.letra}: Aforo PIE excedido (${curso.alumnosNeet} NEET, ${curso.alumnosNeep} NEEP).`);
    }
  }

  // 3.1 Diagnóstico de Educación Parvularia (Decreto 306/2007, Ley 20.903 y DTO 315)
  const cursosParvularios = cursos.filter(c => esNivelParvulario(c.nivel));
  const diagnosticoParvulariaAlertas: string[] = [];
  let consolidadoParvularia: ConsolidadoDotacionParvulariaColegio | undefined = undefined;

  if (cursosParvularios.length > 0) {
    const titularesMap = new Map<string, { horasContrato: number; aplicaArticulo69?: boolean }>();

    for (const c of cursosParvularios) {
      const asigTitular = asignaciones.find(
        a => a.cursoId === c.id && !a.esCoDocencia && !a.esCoDocenciaParvularia && !a.esTallerSep && !a.esTrabajoColaborativo
      );
      if (asigTitular) {
        const docTitular = docentesMap.get(asigTitular.docenteId);
        if (docTitular) {
          titularesMap.set(c.id, {
            horasContrato: docTitular.horasContrato,
            aplicaArticulo69: docTitular.aplicaArticulo69
          });
        }
      }
    }

    // Mapa de asignaciones reales por curso para calculo dinamico de cobertura y deficit
    const asignacionesPorCurso = new Map<string, { horasAsignadasTitular?: number; horasAsignadasSegundaEducadora?: number }>();
    for (const c of cursosParvularios) {
      const asigsC = asignaciones.filter(a => a.cursoId === c.id);
      let hTitular = 0;
      let hSegunda = 0;

      // En Educación Parvularia (DTO 306), la permanencia es cubierta ÚNICA y EXCLUSIVAMENTE por Educadoras de Párvulos.
      // El apoyo PIE (Decreto 170 / Docente Diferencial) ingresa como recurso adicional para NEE y NO descuenta permanencia.
      const asigsCParvPermanencia = asigsC.filter(a => {
        const d = docentesMap.get(a.docenteId);
        const esEd = Boolean(d && (
          d.estamento === 'EDUCADORA_PARVULO' ||
          Boolean(d.esEducadoraParvulo) ||
          Boolean(d.cargoInstitucional && /p[aá]rvulo|infantil|prek[ií]nder|k[ií]nder/i.test(d.cargoInstitucional)) ||
          Boolean(d.titulo && /p[aá]rvulo|infantil|preescolar/i.test(d.titulo))
        ));
        const esPie = Boolean(
          (d && d.estamento === 'DOCENTE_DIFERENCIAL') ||
          (a.tipoApoyo && /pie|decreto 170|recurso/i.test(a.tipoApoyo)) ||
          (a.asignatura && /pie|decreto 170/i.test(a.asignatura))
        );
        return esEd && !esPie && !a.esTrabajoColaborativo && !a.esTallerSep;
      });

      const asigTitular = asigsCParvPermanencia.find(a => !a.esCoDocenciaParvularia);
      const titularDocId = asigTitular?.docenteId;

      asigsCParvPermanencia.forEach(a => {
        const h = a.horasPedagogicasAula || a.horasCronologicasPie || 0;
        if (a.esCoDocenciaParvularia || (titularDocId && a.docenteId !== titularDocId)) {
          hSegunda += h;
        } else {
          hTitular += h;
        }
      });
      asignacionesPorCurso.set(c.id, {
        horasAsignadasTitular: hTitular,
        horasAsignadasSegundaEducadora: hSegunda
      });
    }

    consolidadoParvularia = consolidarDotacionParvulariaEstablecimiento(
      cursosParvularios.map(c => ({
        id: c.id,
        nivel: c.nivel,
        letra: c.letra,
        regimen: c.regimen,
        matriculaProyectada: c.matriculaProyectada,
        esCombinado: c.esCombinado
      })),
      est.porcentajePrioritarios,
      titularesMap,
      asignacionesPorCurso
    );

    for (const d of consolidadoParvularia.diagnosticoCursos) {
      if (d.segundaEducadoraRequerida) {
        diagnosticoParvulariaAlertas.push(
          `PARVULARIA (DTO 306/2007): ${d.nivel} ${d.letra || ''}: Permanencia (${d.permanenciaTexto}) supera tope aula titular (${d.minutosAulaTitularTexto}). Déficit: ${d.minutosDeficitTexto}. Proyectar 2da Educadora de ${d.horasContratoSegundaEducadora} hrs (Régimen ${d.regimenNormativoProporcion}).`
        );
      }
      if (d.requiereTecnicoParvuloDto315) {
        diagnosticoParvulariaAlertas.push(
          `COEFICIENTE TÉCNICO (DTO 315/2010): ${d.nivel} ${d.letra || ''}: Matrícula (${cursosMap.get(d.cursoId || '')?.matriculaProyectada || 0} alumnos) > 15 requiere 1 Técnico en Educación Parvularia (TEP).`
        );
      }
    }
  }

  // 4. Dotación Docente y Detección de Sobreasignación (considerando Directivas, Inspectoría General, UTP, Coordinación, Taller SEP, Trabajo Colaborativo y Co-Docencia)
  let horasContratadasTotales = 0;
  let horasDirectivasTotales = 0;
  let horasInspectorGeneralTotales = 0;
  let horasTecnicoPedagogicasTotales = 0;
  let horasCoordinacionTotales = 0;
  let horasLectivasDisponibles = 0;
  let horasLectivasAsignadas = 0;
  const sobreasignacionesAlertas: string[] = [];

  const estadoDocentes = docentesEfectivos.map(doc => {
    horasContratadasTotales += doc.horasContrato;
    const hDir = doc.horasDirectivas || 0;
    const hInsp = doc.horasInspectorGeneral || 0;
    const hTec = doc.horasTecnicoPedagogicas || 0;
    const hCoord = doc.horasCoordinacion || 0;
    const hCoordPie = doc.horasCoordinacionPie || 0;
    const hConv = doc.horasConvivenciaEscolar || 0;
    const hExtra = doc.horasExtraescolar || 0;
    const hTallerSepDoc = doc.horasTallerSep || 0;
    const hColabDoc = doc.horasTrabajoColaborativo || 0;

    let hDirEfectivo = hDir;
    let hInspEfectivo = hInsp;
    let hTecEfectivo = hTec;
    let hCoordEfectivo = hCoord;
    if (doc.funcionesNoAula && doc.funcionesNoAula.length > 0) {
      hDirEfectivo = doc.funcionesNoAula.filter(f => f.tipo === 'DIRECTIVA').reduce((s, f) => s + Number(f.horas || 0), 0);
      hInspEfectivo = doc.funcionesNoAula.filter(f => f.tipo === 'INSPECTORIA').reduce((s, f) => s + Number(f.horas || 0), 0);
      hTecEfectivo = doc.funcionesNoAula.filter(f => f.tipo === 'UTP' || f.tipo === 'EVALUACION' || f.tipo === 'ORIENTACION').reduce((s, f) => s + Number(f.horas || 0), 0);
      hCoordEfectivo = doc.funcionesNoAula.filter(f => f.tipo === 'COORDINACION' || f.tipo === 'CONVIVENCIA' || f.tipo === 'CRA' || f.tipo === 'ENLACES' || f.tipo === 'EXTRAESCOLAR' || f.tipo === 'GREMIAL' || f.tipo === 'ADMINISTRATIVA' || f.tipo === 'OTRA').reduce((s, f) => s + Number(f.horas || 0), 0);
    }

    // Inferencia automática de horas institucionales para Directores, Inspectores y Jefes UTP
    const docNombreCompleto = `${doc.nombres} ${doc.apellidos}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const docApellidosNombres = `${doc.apellidos} ${doc.nombres}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const directorColegioNorm = (est?.director || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const esDirectorPorNombre = Boolean(directorColegioNorm && (docNombreCompleto.includes(directorColegioNorm) || directorColegioNorm.includes(docNombreCompleto) || docApellidosNombres.includes(directorColegioNorm)));
    const esCargoDirector = Boolean(doc.cargoInstitucional && /director|directora|rector/i.test(doc.cargoInstitucional)) || doc.estamento === 'DIRECTIVO';
    const esInspectorGeneral = Boolean(doc.cargoInstitucional && /inspector/i.test(doc.cargoInstitucional));
    const esJefeUtp = Boolean(doc.cargoInstitucional && /utp|tecnico pedag/i.test(doc.cargoInstitucional)) || doc.estamento === 'TECNICO_PEDAGOGICO';

    const docenteAsigs = asigsPorDocente.get(doc.id) || [];
    if (hDirEfectivo === 0 && (esDirectorPorNombre || esCargoDirector) && docenteAsigs.length === 0) {
      hDirEfectivo = doc.horasContrato;
    } else if (hInspEfectivo === 0 && esInspectorGeneral && docenteAsigs.length === 0) {
      hInspEfectivo = doc.horasContrato;
    } else if (hTecEfectivo === 0 && esJefeUtp && docenteAsigs.length === 0) {
      hTecEfectivo = doc.horasContrato;
    }

    horasDirectivasTotales += hDirEfectivo;
    horasInspectorGeneralTotales += hInspEfectivo;
    horasTecnicoPedagogicasTotales += hTecEfectivo;
    horasCoordinacionTotales += hCoordEfectivo;

    // Clasificar asignaciones del docente en este establecimiento
    const coDocenteAsigs = coAsigsPorDocente.get(doc.id) || [];
    const asigsTrabajoColaborativo = docenteAsigs.filter(a => esAsignacionTrabajoColaborativo(a));

    const asigsCoDocencia = [
      ...docenteAsigs.filter(
        a =>
          !asigsTrabajoColaborativo.includes(a) &&
          (a.esCoDocencia ||
            a.esCoDocenciaParvularia ||
            a.esAgrupacionFlexible ||
            a.tipoApoyo === 'CO_DOCENCIA' ||
            a.tipoApoyo === 'AGRUPACION_FLEXIBLE' ||
            a.tipoApoyo === 'REFUERZO_AULA' ||
            a.tipoApoyo === 'APOYO_DOCENTE')
      ),
      ...coDocenteAsigs
    ];
    const asigsTallerSep = docenteAsigs.filter(a => (a.esTallerSep || a.tipoApoyo === 'TALLER_SEP') && !asigsCoDocencia.includes(a));

    const subTotalDoc = Number(doc.horasSubvencionGeneralTitular || 0) + Number(doc.horasSubvencionGeneralContrata || 0);
    const contratoSepDoc = Number(doc.horasSepTitular || 0) + Number(doc.horasSepContrata || 0);
    const contratoPieDoc = Number(doc.horasPieTitular || 0) + Number(doc.horasPieContrata || 0);

    const isPieDoc = doc.estamento === 'DOCENTE_DIFERENCIAL' || (contratoPieDoc > 0 && subTotalDoc === 0 && contratoSepDoc === 0);
    const isSepDoc = contratoSepDoc > 0 && contratoPieDoc === 0 && subTotalDoc === 0;

    const isSepFin = (f: any) => {
      if (f.financiamiento && /sep/i.test(f.financiamiento)) return true;
      if (f.tipo === 'COORDINACION_SEP') return true;
      return false;
    };

    const isPieFin = (f: any) => {
      if (f.financiamiento && /pie/i.test(f.financiamiento)) return true;
      if (f.tipo === 'COORDINACION_PIE') return true;
      if (f.nombre && /\bpie\b/i.test(f.nombre)) return true;
      if (isPieDoc && (!f.financiamiento || f.financiamiento === 'PIE')) return true;
      return false;
    };

    // Clasificación de asignaciones:
    // Si la asignación está explícitamente marcada como SEP o el docente es 100% SEP, se clasifica como SEP (nunca como PIE)
    const esSepAsig = (a: any) => Boolean(
      a.esTallerSep || 
      a.tipoApoyo === 'TALLER_SEP' || 
      (a.tipoApoyo && /sep/i.test(a.tipoApoyo)) || 
      (a.asignatura && /sep/i.test(a.asignatura)) ||
      (isSepDoc && !/pie|decreto 170|recurso|cl[ií]nico/i.test(a.asignatura || '') && !/pie|decreto 170|recurso|cl[ií]nico/i.test(a.tipoApoyo || ''))
    );

    const esPieAsig = (a: any) => !esSepAsig(a) && Boolean(
      (a.tipoApoyo && /pie|decreto 170|aula de recurso|apoyo especializado|cl[ií]nico/i.test(a.tipoApoyo)) || 
      (a.asignatura && /pie|decreto 170|aula de recurso/i.test(a.asignatura)) ||
      doc.estamento === 'DOCENTE_DIFERENCIAL' || 
      (contratoPieDoc > 0 && subTotalDoc === 0 && contratoSepDoc === 0)
    );

    const asigsCoDocenciaPie = asigsCoDocencia.filter(a => esPieAsig(a));
    const asigsCoDocenciaSep = asigsCoDocencia.filter(a => !asigsCoDocenciaPie.includes(a) && (esSepAsig(a) || isSepDoc));
    const asigsCoDocenciaSubvGen = asigsCoDocencia.filter(a => 
      !asigsCoDocenciaPie.includes(a) && 
      !asigsCoDocenciaSep.includes(a)
    );

    const asigsAulaRegular = [
      ...docenteAsigs.filter(a => !asigsCoDocencia.includes(a) && !asigsTallerSep.includes(a) && !asigsTrabajoColaborativo.includes(a)),
      ...asigsCoDocenciaSubvGen
    ];

    const pedAulaRegular = asigsAulaRegular.reduce((sum, a) => sum + a.horasPedagogicasAula, 0);
    const pedCoDocencia = asigsCoDocencia.reduce((sum, a) => sum + a.horasPedagogicasAula, 0);
    const pedTallerSep = asigsTallerSep.reduce((sum, a) => sum + a.horasPedagogicasAula, 0);
    const pedTrabajoColab = asigsTrabajoColaborativo.reduce((sum, a) => sum + a.horasPedagogicasAula, 0);
    const pedTotalAsignadas = [
      ...docenteAsigs,
      ...coDocenteAsigs
    ].reduce((sum, a) => sum + a.horasPedagogicasAula, 0);

    // Solo las horas de aula regular lectivas se comparan con la demanda curricular del plan
    horasLectivasAsignadas += pedAulaRegular;

    const sumFuncionesNoAulaSep = (doc.funcionesNoAula && doc.funcionesNoAula.length > 0)
      ? doc.funcionesNoAula.filter(f => isSepFin(f)).reduce((s, f) => s + (Number(f.horas) || 0), 0)
      : 0;
    const sumFuncionesNoAulaPie = (doc.funcionesNoAula && doc.funcionesNoAula.length > 0)
      ? doc.funcionesNoAula.filter(f => isPieFin(f)).reduce((s, f) => s + (Number(f.horas) || 0), 0)
      : 0;
    const sumFuncionesNoAulaSubvGen = (doc.funcionesNoAula && doc.funcionesNoAula.length > 0)
      ? doc.funcionesNoAula.filter(f => !isSepFin(f) && !isPieFin(f)).reduce((s, f) => s + (Number(f.horas) || 0), 0)
      : (hDir + hInsp + hTec + hCoord + hConv + hExtra);

    // Asignaciones de co-docencia PIE / Aula de Recursos con proporción docente Ley 20.903 (45 min)
    // Para Educadoras Diferenciales (isPieDoc), tanto Co-Docencia como Aula de Recursos son siempre HA (45m)
    const asigsCoDocenciaPieProporcional = asigsCoDocenciaPie.filter(a => {
      if (esTrabajoNoAulaPie(a) || getHorasAulaLectivaAsig(a) <= 0) return false;
      if (isPieDoc) return true;
      const tieneCurso = Boolean(a.cursoId && a.cursoId !== 'TRANSVERSAL' && a.cursoId !== 'SIN_CURSO');
      return tieneCurso && Boolean(a.esProporcionDocente);
    });
    const asigsCoDocenciaPieCronologicas = asigsCoDocenciaPie.filter(a => 
      !asigsCoDocenciaPieProporcional.includes(a)
    );

    // Conversión rigurosa de horas cronológicas: Trabajo Colaborativo Art. 86 es 1:1 cronológico para Docente de Aula (!isPieDoc)
    const cronTrabajoColab = asigsTrabajoColaborativo.reduce((s, a) => s + obtenerHorasCronologicasTrabajoColab(a, isPieDoc), 0);
    const cronCoDocenciaPie = asigsCoDocenciaPieCronologicas.reduce((s, a) => s + (a.horasCronologicasPie ?? Math.round(a.horasPedagogicasAula * 0.75 * 10) / 10), 0);
    const cronCoDocenciaSep = asigsCoDocenciaSep.reduce((s, a) => s + (a.horasCronologicasPie ?? Math.round(a.horasPedagogicasAula * 0.75 * 10) / 10), 0);
    const cronTallerSep = asigsTallerSep.reduce((s, a) => s + (a.horasCronologicasPie ?? Math.round(a.horasPedagogicasAula * 0.75 * 10) / 10), 0);
    const cronApoyoPie = Math.round((cronTrabajoColab + cronCoDocenciaPie) * 10) / 10;
    const cronSepTotal = Math.round((cronCoDocenciaSep + cronTallerSep) * 10) / 10;

    // Docencia efectiva de aula lectiva que requiere proporción Ley 20.903 (HNL + recreos)
    // Para docentes con contrato SEP estándar de aula (como Laura de la Hoz y Valentina Alarcón), las horas de aula (co-docencia y talleres) forman parte de su carga lectiva regulada
    const asigsTallerSepLectivos = (hTallerSepDoc > 0) ? [] : asigsTallerSep;
    const asigsCandidatasAula = [...asigsAulaRegular, ...asigsCoDocenciaSep, ...asigsTallerSepLectivos, ...asigsCoDocenciaPieProporcional];
    const pedCandidatas = asigsCandidatasAula.reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);
    const esSepProporcional = isSepDoc && (doc.horasContrato > 0 && buscarContratoMinimoPorTabla(pedCandidatas, regimenTabla) <= doc.horasContrato);

    const asigsDocenciaAulaEfectiva = isPieDoc
      ? [...asigsAulaRegular, ...asigsCoDocenciaPieProporcional]
      : ((isSepDoc && !esSepProporcional) ? asigsAulaRegular : asigsCandidatasAula);

    const sepExentas = (isPieDoc || (isSepDoc && !esSepProporcional))
      ? (cronSepTotal > 0 || hTallerSepDoc > 0 || sumFuncionesNoAulaSep > 0
          ? Math.max(contratoSepDoc, hTallerSepDoc, cronSepTotal + sumFuncionesNoAulaSep)
          : 0)
      : (hTallerSepDoc + sumFuncionesNoAulaSep);

    const colabPieEfectivo = Math.max(cronTrabajoColab, hColabDoc);
    const hNoAulaPieEfectivas = Math.max(colabPieEfectivo + hCoordPie, sumFuncionesNoAulaPie);
    const pieCronologicas = isPieDoc
      ? (asigsCoDocenciaPieProporcional.length > 0
          ? (cronCoDocenciaPie + hNoAulaPieEfectivas)
          : (cronApoyoPie > 0
              ? Math.max(cronCoDocenciaPie + hNoAulaPieEfectivas, Math.min(contratoPieDoc, buscarContratoMinimoPorTabla(pedCoDocencia + pedTrabajoColab, regimenTabla) + hNoAulaPieEfectivas))
              : hNoAulaPieEfectivas))
      : Math.max(cronCoDocenciaPie + colabPieEfectivo + sumFuncionesNoAulaPie, colabPieEfectivo + hCoordPie);

    const hInstNoAula = sumFuncionesNoAulaSubvGen;
    const hExentas = hInstNoAula + sepExentas + pieCronologicas;
    const horasParaDocenciaAula = Math.max(0, doc.horasContrato - hExentas);

    const isEducadoraParvuloDoc = !isPieDoc && (
      doc.estamento === 'EDUCADORA_PARVULO' ||
      Boolean(doc.esEducadoraParvulo) ||
      Boolean(doc.cargoInstitucional && /p[aá]rvulo|infantil|prek[ií]nder|k[ií]nder/i.test(doc.cargoInstitucional)) ||
      Boolean(doc.titulo && /p[aá]rvulo|infantil|preescolar/i.test(doc.titulo)) ||
      Boolean(doc.funcionPrincipal && /p[aá]rvulo|infantil|prek[ií]nder|k[ií]nder/i.test(doc.funcionPrincipal))
    );

    const cursosParvulariosColegio = cursos.filter(x => esNivelParvulario(x.nivel));
    const regimenParvularioPredominante: '65_35' | '60_40' =
      cursosParvulariosColegio.find(x => x.regimenProporcion)?.regimenProporcion ||
      est.regimenProporcion ||
      '65_35';

    const esCurso60ParvORegular = (c: CursoSae | undefined): boolean => {
      const esParv = Boolean(c && esNivelParvulario(c.nivel));
      if (c?.regimenProporcion) return c.regimenProporcion === '60_40';
      if (isEducadoraParvuloDoc && (esParv || !c)) {
        return regimenParvularioPredominante === '60_40';
      }
      if (est.regimenProporcion) return est.regimenProporcion === '60_40';
      if (c) {
        if (esParv && !isEducadoraParvuloDoc) {
          return est.porcentajePrioritarios >= 80;
        }
        return determinarRegimenNormativo(est.porcentajePrioritarios, c.nivel) === '60_40';
      }
      return est.porcentajePrioritarios >= 80;
    };

    // Separar horas de docencia efectiva según régimen del curso (60/40 vs 65/35) para cálculo independiente
    const ped60 = asigsDocenciaAulaEfectiva
      .filter(a => {
        const c = cursosMap.get(a.cursoId);
        return esCurso60ParvORegular(c);
      })
      .reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);

    const ped65 = asigsDocenciaAulaEfectiva
      .filter(a => {
        const c = cursosMap.get(a.cursoId);
        return !esCurso60ParvORegular(c);
      })
      .reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);

    let auditDoc = calcularAuditoriaDocenteMultitramo({
      horasAula65_35: ped65,
      horasAula60_40: ped60,
      horasPieCronologicas: pieCronologicas,
      horasTallerSepExento: sepExentas,
      horasPieSepCronologicas: pieCronologicas,
      horasNoAulaInstitucionales: hInstNoAula,
      horasContratoReal: doc.horasContrato,
      aplicaArticulo69: Boolean(doc.aplicaArticulo69)
    });

    if (isEducadoraParvuloDoc && (ped65 > 0 || ped60 > 0)) {
      const minsEduc65 = asigsDocenciaAulaEfectiva
        .filter(a => !esCurso60ParvORegular(cursosMap.get(a.cursoId)))
        .reduce((s, a) => s + calcularMinutosLectivosEducadoraAsig(a, cursosMap.get(a.cursoId), getHorasAulaLectivaAsig(a)), 0);
      const minsEduc60 = asigsDocenciaAulaEfectiva
        .filter(a => esCurso60ParvORegular(cursosMap.get(a.cursoId)))
        .reduce((s, a) => s + calcularMinutosLectivosEducadoraAsig(a, cursosMap.get(a.cursoId), getHorasAulaLectivaAsig(a)), 0);

      const match65 = buscarContratoMinimoParvulariaPorMinutos(minsEduc65, '65_35');
      const match60 = buscarContratoMinimoParvulariaPorMinutos(minsEduc60, '60_40');
      const reqAulaParv = match65.horasContrato + match60.horasContrato;
      const contratoCalcParv = reqAulaParv + pieCronologicas + sepExentas + hInstNoAula;
      const saldoParv = Math.round((doc.horasContrato - contratoCalcParv) * 10) / 10;
      const minHnlParv = match65.minutosHnl + match60.minutosHnl;
      const minRecParv = match65.minutosRecreo + match60.minutosRecreo;
      const minAulaTablaParv = match65.minutosAula + match60.minutosAula;
      const totalMinsAulaParv = minsEduc65 + minsEduc60;
      const pctRealParv = horasParaDocenciaAula > 0
        ? Math.round((totalMinsAulaParv / (horasParaDocenciaAula * 60)) * 1000) / 10
        : 0;
      const pctLimiteParv = minsEduc60 > minsEduc65 ? 60 : 65;

      auditDoc = {
        ...auditDoc,
        req65_35: match65.horasContrato,
        req60_40: match60.horasContrato,
        contratoPonderado65_35: match65.horasContrato,
        contratoPonderado60_40: match60.horasContrato,
        contratoCalculadoTotal: contratoCalcParv,
        saldoHoras: saldoParv,
        esInfractorExcesoLectivo: saldoParv < 0 || Boolean(doc.aplicaArticulo69 && totalMinsAulaParv > 24 * 60 + 3),
        porcentajeLectivoReal: pctRealParv,
        porcentajeLimitePonderado: pctLimiteParv,
        minutosLectivosTablaTotal: minAulaTablaParv,
        minutosLimitePermitido: minAulaTablaParv,
        minutosHnlTotal: minHnlParv,
        minutosRecreoTotal: minRecParv,
        minutosHnlPlanificacion40: Math.round(minHnlParv * 0.40)
      };
    }

    const maxHAPermitidas = isEducadoraParvuloDoc
      ? Math.round((auditDoc.minutosLimitePermitido / 60) * 100) / 100
      : Math.floor(auditDoc.minutosLimitePermitido / 45);
    horasLectivasDisponibles += maxHAPermitidas;

    const totalHADocente = ped65 + ped60;
    if (auditDoc.esInfractorExcesoLectivo || (doc.horasContrato > 0 && auditDoc.saldoHoras < 0)) {
      const exceso = Math.max(0, totalHADocente - maxHAPermitidas);
      sobreasignacionesAlertas.push(
        `${doc.nombres} ${doc.apellidos} (${doc.run}): Asignadas ${totalHADocente} HA efectivas (${ped65} HA en 65/35 + ${ped60} HA en 60/40) de máx ${maxHAPermitidas} HA (+${exceso} HA).`
      );
    }

    if (doc.aplicaArticulo69 && (isEducadoraParvuloDoc ? totalHADocente > 24 : totalHADocente > 32)) {
      sobreasignacionesAlertas.push(
        `ALERTA ARTÍCULO 69: ${doc.nombres} ${doc.apellidos} (${doc.run}): Asignadas ${totalHADocente} HA, excediendo el tope legal de 24h cronológicas aula (32 HA).`
      );
    }

    // Auditoría Financiera: El Plan de Estudio titular debe financiarse con Subvención General.
    // Para docentes de aula regular, las horas de co-docencia frente a curso pueden ser financiadas con cualquier subvención (Subv. General, SEP o PIE), por lo que NO deben imputarse como requerimiento forzoso de Subvención General ni marcar improcedencia.
    const asigsCurricularesTitulares = docenteAsigs.filter(
      a =>
        !asigsCoDocencia.includes(a) &&
        !asigsTallerSep.includes(a) &&
        !asigsTrabajoColaborativo.includes(a) &&
        !esExentoImprocedenciaPieEspecial(doc, cursosMap.get(a.cursoId))
    );
    const pedCurricular65 = asigsCurricularesTitulares
      .filter(a => {
        const c = cursosMap.get(a.cursoId);
        return !esCurso60ParvORegular(c);
      })
      .reduce((s, a) => s + a.horasPedagogicasAula, 0);
    const pedCurricular60 = asigsCurricularesTitulares
      .filter(a => {
        const c = cursosMap.get(a.cursoId);
        return esCurso60ParvORegular(c);
      })
      .reduce((s, a) => s + a.horasPedagogicasAula, 0);

    const pedTitularTotal = pedCurricular65 + pedCurricular60;
    const minsCurricularEduc65 = isEducadoraParvuloDoc
      ? asigsCurricularesTitulares
          .filter(a => !esCurso60ParvORegular(cursosMap.get(a.cursoId)))
          .reduce((s, a) => s + calcularMinutosLectivosEducadoraAsig(a, cursosMap.get(a.cursoId), a.horasPedagogicasAula), 0)
      : 0;
    const minsCurricularEduc60 = isEducadoraParvuloDoc
      ? asigsCurricularesTitulares
          .filter(a => esCurso60ParvORegular(cursosMap.get(a.cursoId)))
          .reduce((s, a) => s + calcularMinutosLectivosEducadoraAsig(a, cursosMap.get(a.cursoId), a.horasPedagogicasAula), 0)
      : 0;
    const reqSubvDoc = (pedTitularTotal > 0
      ? (isEducadoraParvuloDoc
          ? (buscarContratoMinimoParvulariaPorMinutos(minsCurricularEduc65, '65_35').horasContrato +
             buscarContratoMinimoParvulariaPorMinutos(minsCurricularEduc60, '60_40').horasContrato)
          : (buscarContratoMinimoPorTabla(pedCurricular65, '65_35') +
             buscarContratoMinimoPorTabla(pedCurricular60, '60_40')))
      : 0) + sumFuncionesNoAulaSubvGen;
    const sepPieTotalDoc = contratoSepDoc + contratoPieDoc;
    if (reqSubvDoc > subTotalDoc && sepPieTotalDoc > 0 && pedTitularTotal > 0) {
      const defSub = reqSubvDoc - subTotalDoc;
      sobreasignacionesAlertas.push(
        `ALERTA FINANCIERA: ${doc.nombres} ${doc.apellidos} (${doc.run}): Imparte ${pedTitularTotal} HA de Plan de Estudio titular que exigen ${reqSubvDoc}h de Subvención General, pero solo tiene ${subTotalDoc}h de Subv. General (Déficit de ${defSub}h cubiertas improcedentemente con fondos SEP o PIE).`
      );
    }

    // Requerimientos específicos por fuente de financiamiento
    const asigsSepAula = isPieDoc ? [] : [
      ...asigsCoDocenciaSep,
      ...asigsTallerSep
    ];
    const pedSep65 = asigsSepAula
      .filter(a => {
        const c = cursosMap.get(a.cursoId);
        return c ? c.regimenProporcion !== '60_40' : (est.porcentajePrioritarios < 80);
      })
      .reduce((s, a) => s + a.horasPedagogicasAula, 0);
    const pedSep60 = asigsSepAula
      .filter(a => {
        const c = cursosMap.get(a.cursoId);
        return c ? c.regimenProporcion === '60_40' : (est.porcentajePrioritarios >= 80);
      })
      .reduce((s, a) => s + a.horasPedagogicasAula, 0);

    const reqSepDoc = (pedSep65 > 0 || pedSep60 > 0)
      ? (buscarContratoMinimoPorTabla(pedSep65, '65_35') + buscarContratoMinimoPorTabla(pedSep60, '60_40') + sumFuncionesNoAulaSep)
      : (isSepDoc ? (cronSepTotal > 0 || hTallerSepDoc > 0 || sumFuncionesNoAulaSep > 0 ? Math.max(contratoSepDoc, hTallerSepDoc, cronSepTotal + sumFuncionesNoAulaSep) : 0) : (sumFuncionesNoAulaSep + hTallerSepDoc));

    // Carga total de trabajo calculada por auditoría oficial
    const cargaTotalTrabajo = auditDoc.contratoCalculadoTotal;
    const horasVacantesFuncionario = Math.max(0, doc.horasContrato - cargaTotalTrabajo);

    const horasSepSinAsignarDoc = Math.max(0, contratoSepDoc - reqSepDoc);
    // Docente diferencial: sus horas lectivas frente a curso (con proporci�n Ley 20.903) tambi�n consumen contrato PIE
    // Docente diferencial: solo sus horas PIE lectivas (co-docencia / aula de recursos) consumen contrato PIE
    const pedPie65 = asigsCoDocenciaPieProporcional
      .filter(a => !esCurso60ParvORegular(cursosMap.get(a.cursoId)))
      .reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);
    const pedPie60 = asigsCoDocenciaPieProporcional
      .filter(a => esCurso60ParvORegular(cursosMap.get(a.cursoId)))
      .reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);
    const pieLectivoReqDoc = (pedPie65 > 0 || pedPie60 > 0)
      ? (buscarContratoMinimoPorTabla(pedPie65, '65_35') + buscarContratoMinimoPorTabla(pedPie60, '60_40'))
      : 0;
    const horasPieSinAsignarDoc = Math.max(0, contratoPieDoc - pieCronologicas - pieLectivoReqDoc);
    const horasSubvGenSinAsignarDoc = Math.max(0, subTotalDoc - reqSubvDoc);

    return {
      docente: doc,
      horasPedagogicasAsignadas: pedTotalAsignadas,
      horasAulaRegular: pedAulaRegular,
      horasCoDocencia: pedCoDocencia,
      horasTallerSep: pedTallerSep,
      horasTrabajoColaborativo: pedTrabajoColab,
      horasDocenciaAfecta: horasParaDocenciaAula,
      horasExentas: hExentas,
      horasLectivasMaximas: maxHAPermitidas,
      estaSobreasignado: auditDoc.esInfractorExcesoLectivo || (doc.horasContrato > 0 && auditDoc.saldoHoras < 0),
      excesoHoras: Math.max(0, totalHADocente - maxHAPermitidas),
      horasVacantes: horasVacantesFuncionario,
      horasSepSinAsignar: horasSepSinAsignarDoc,
      horasPieSinAsignar: horasPieSinAsignarDoc,
      horasSubvGeneralSinAsignar: horasSubvGenSinAsignarDoc
    };
  });

  // 5. Diagnóstico por Especialidad (unificado por equivalencia curricular y separado de Libre Disposición JEC)
  const demandaKeys = Object.keys(demandaPorAsignatura);
  const asignadoPorAsignatura: { [asig: string]: { horas: number; docentes: string[] } } = {};
  for (const asig of asignaciones) {
    const esCoDoc = Boolean(
      asig.esCoDocencia ||
      asig.esCoDocenciaParvularia ||
      asig.esAgrupacionFlexible ||
      asig.tipoApoyo === 'CO_DOCENCIA' ||
      asig.tipoApoyo === 'AGRUPACION_FLEXIBLE' ||
      asig.tipoApoyo === 'REFUERZO_AULA' ||
      asig.tipoApoyo === 'APOYO_DOCENTE' ||
      (asig.asignatura && /co.*docenc|codocenc|agrupaci/i.test(asig.asignatura))
    );
    const esSep = Boolean(asig.esTallerSep || asig.tipoApoyo === 'TALLER_SEP');
    const esColab = Boolean(asig.esTrabajoColaborativo || asig.tipoApoyo === 'TRABAJO_COLABORATIVO' || (asig.asignatura && /colaborativ/i.test(asig.asignatura)));
    const esPie = Boolean((asig.tipoApoyo && /pie|decreto 170|recurso/i.test(asig.tipoApoyo)) || (asig.asignatura && /pie|decreto 170|recurso/i.test(asig.asignatura)));

    // La co-docencia, independiente de la subvención con la que se financie, no debe sumar a las horas del plan de estudio del curso
    if (esCoDoc || esSep || esColab || esPie) {
      continue;
    }

    const cursoAsig = cursosMap.get(asig.cursoId) || null;
    const infoPlanAsig = cursoAsig ? (infoPlanPorCurso.get(cursoAsig.id) || resolverPlanCurso(cursoAsig, planesDb)) : null;

    let claveAsig = asig.asignatura;
    if (cursoAsig && infoPlanAsig && esAsignacionLibreDisposicionJec(asig, cursoAsig, infoPlanAsig)) {
      claveAsig = demandaPorAsignatura[asig.asignatura] !== undefined ? asig.asignatura : 'Libre Disposición JEC';
    } else if (demandaPorAsignatura[asig.asignatura] === undefined) {
      const claveEquiv = demandaKeys.find(k => k !== 'Libre Disposición JEC' && sonAsignaturasEquivalentes(k, asig.asignatura));
      if (claveEquiv) {
        claveAsig = claveEquiv;
      }
    }

    if (!asignadoPorAsignatura[claveAsig]) {
      asignadoPorAsignatura[claveAsig] = { horas: 0, docentes: [] };
    }
    asignadoPorAsignatura[claveAsig].horas += asig.horasPedagogicasAula;
    const doc = docentesMap.get(asig.docenteId);
    if (doc) {
      const nombreD = `${doc.nombres} ${doc.apellidos}`;
      if (!asignadoPorAsignatura[claveAsig].docentes.includes(nombreD)) {
        asignadoPorAsignatura[claveAsig].docentes.push(nombreD);
      }
    }
  }

  const todasLasAsignaturas = Array.from(
    new Set([...Object.keys(demandaPorAsignatura), ...Object.keys(asignadoPorAsignatura)])
  );

  const diagnosticoPorEspecialidad: DiagnosticoEspecialidad[] = todasLasAsignaturas.map(asig => {
    const demandadas = demandaPorAsignatura[asig] || 0;
    const asignadas = asignadoPorAsignatura[asig]?.horas || 0;
    return {
      asignatura: asig,
      horasDemandadas: demandadas,
      horasAsignadas: asignadas,
      balance: asignadas - demandadas,
      docentesAsignados: asignadoPorAsignatura[asig]?.docentes || []
    };
  }).sort((a, b) => a.balance - b.balance);

  const superavitDeficitLectivo = horasLectivasDisponibles - horasAulaDemandadasCurriculo;

  const balanzaGeneral: BalanzaHorariaColegio = {
    rbd: est.rbd,
    nombre: est.nombre,
    comuna: est.comuna,
    totalCursos: cursos.length,
    totalMatriculaProyectada,
    totalCuposSae,
    horasAulaDemandadasCurriculo,
    horasPieDemandadas: parseFloat(horasPieDemandadas.toFixed(1)),
    horasColaborativasDemandadas: parseFloat(horasColaborativasDemandadas.toFixed(1)),
    horasContratadasTotales,
    horasDirectivasTotales,
    horasInspectorGeneralTotales,
    horasTecnicoPedagogicasTotales,
    horasCoordinacionTotales,
    horasLectivasDisponibles,
    horasLectivasAsignadas,
    superavitDeficitLectivo,
    sobreasignacionesAlertas,
    alertasInfraestructura,
    alertasAforoPie,
    diagnosticoParvulariaAlertas,
    totalSegundaEducadoraParvulariaSugeridaHoras: consolidadoParvularia?.contratoSugeridoPoolSegundaEducadoraHoras || 0
  };

  return {
    establecimiento: est,
    balanzaGeneral,
    diagnosticoPorEspecialidad,
    evaluacionesSalasSae,
    demandaPiePorCurso,
    consolidadoParvularia,
    estadoDocentes
  };
}

/**
 * Consolidador Territorial SLEP Valle Diguillín:
 * Reúne y audita de forma cruzada todos los colegios de la cartera.
 */
export function consolidarCarteraTerritorial(
  establecimientos: Establecimiento[],
  docentes: Docente[],
  diagnosticos: DiagnosticoColegioCompleto[],
  asistentes: AsistenteEducacion[] = []
): {
  inconsistencias: InconsistenciaTerritorial[];
  docentesCompartidos: DocenteCompartidoTerritorial[];
  resumenPorComuna: {
    [comuna: string]: {
      colegiosCount: number;
      matriculaTotal: number;
      cuposSaeTotal: number;
      horasDemandadasTotal: number;
      horasDisponiblesTotal: number;
      balanceHoras: number;
    };
  };
  vacantesCruzadas: {
    asignatura: string;
    colegiosConDeficit: { colegio: string; rbd: string; comuna: string; deficit: number }[];
    colegiosConSuperavit: { colegio: string; rbd: string; comuna: string; superavit: number }[];
  }[];
} {
  const inconsistencias: InconsistenciaTerritorial[] = [];
  const docentesCompartidos: DocenteCompartidoTerritorial[] = [];
  const estMap = new Map<string, Establecimiento>(establecimientos.map(e => [e.rbd, e]));

  const { docentesEfectivos } = filtrarDocentesSinDobleConteoCondicional(docentes);

  // 1. Auditoría Territorial: Multicontratos Legales vs. Infracción por Sobrecarga (>44h)
  const docentesPorRun: { [run: string]: Docente[] } = {};
  for (const d of docentesEfectivos) {
    if (d.esVacanteNn) continue;
    const runLimpio = normalizarRut(d.run);
    if (!runLimpio) continue;
    if (!docentesPorRun[runLimpio]) {
      docentesPorRun[runLimpio] = [];
    }
    docentesPorRun[runLimpio].push(d);
  }

  for (const [run, list] of Object.entries(docentesPorRun)) {
    if (list.length > 1) {
      const horasTotales = list.reduce((sum, doc) => sum + doc.horasContrato, 0);
      const nombresColegios = list.map(doc => {
        const est = estMap.get(doc.rbd);
        return est ? `${est.nombre} (${doc.horasContrato}h)` : `RBD ${doc.rbd} (${doc.horasContrato}h)`;
      });

      const colegiosDetalle = list.map(doc => {
        const est = estMap.get(doc.rbd);
        return {
          colegio: est ? est.nombre : `RBD ${doc.rbd}`,
          rbd: doc.rbd,
          comuna: est?.comuna,
          horas: doc.horasContrato,
          regimen: est?.regimen
        };
      });

      if (horasTotales > 44) {
        // INFRACCIÓN CRÍTICA REAL: Sobrepasa el tope legal de 44 hrs del Estatuto Docente
        inconsistencias.push({
          tipo: 'EXCESO_JORNADA_GLOBAL',
          severidad: 'CRITICA',
          run: list[0].run,
          docenteNombre: `${list[0].nombres} ${list[0].apellidos}`,
          colegiosInvolucrados: nombresColegios,
          horasTotalesSumadas: horasTotales,
          descripcion: `Infracción Territorial: El docente suma ${horasTotales} hrs semanales entre múltiples escuelas (Límite legal de 44 hrs). Exceso de +${horasTotales - 44} hrs.`
        });
      } else {
        // CONTRATOS COMPARTIDOS CONFORMES A LA LEY (<= 44 hrs)
        const holgura = 44 - horasTotales;
        docentesCompartidos.push({
          run: list[0].run,
          docenteNombre: `${list[0].nombres} ${list[0].apellidos}`,
          colegiosInvolucrados: colegiosDetalle,
          horasTotalesSumadas: horasTotales,
          horasDisponiblesHastaTope: holgura,
          descripcion: `Docente compartido en ${list.length} escuelas con ${horasTotales} hrs semanales (${holgura > 0 ? `+${holgura}h holgura disponible` : 'jornada completa de 44h'}).`
        });
      }
    }
  }

  // Ordenar docentes compartidos por total de horas descendente
  docentesCompartidos.sort((a, b) => b.horasTotalesSumadas - a.horasTotalesSumadas);

  // 1b. Auditoría Territorial de Asistentes de la Educación (>44h multi-escuela)
  if (asistentes.length > 0) {
    const esNoContinuidad = (propuestaGdp?: string): boolean => {
      if (!propuestaGdp) return false;
      const norm = propuestaGdp
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .trim();
      return norm === 'no continuidad' || norm.includes('no continuidad');
    };
    const asistentesPorRun: { [run: string]: AsistenteEducacion[] } = {};
    for (const a of asistentes) {
      const esCondicional = Boolean((a as { vacanteCondicional?: boolean }).vacanteCondicional);
      if (a.esVacanteNn || esCondicional || esNoContinuidad(a.propuestaGdp)) continue;
      if (!esRunValidoParaDedup(a.run)) continue;
      const runLimpio = normalizarRut(a.run);
      if (!runLimpio) continue;
      if (!asistentesPorRun[runLimpio]) {
        asistentesPorRun[runLimpio] = [];
      }
      asistentesPorRun[runLimpio].push(a);
    }

    for (const [, list] of Object.entries(asistentesPorRun)) {
      if (list.length > 1) {
        const horasTotales = list.reduce((sum, ast) => sum + (Number(ast.horasContrato) || 0), 0);
        if (horasTotales > 44) {
          const nombresColegios = list.map(ast => {
            const est = estMap.get(ast.rbd);
            return est ? `${est.nombre} (${ast.horasContrato}h)` : `RBD ${ast.rbd} (${ast.horasContrato}h)`;
          });
          inconsistencias.push({
            tipo: 'EXCESO_JORNADA_GLOBAL',
            severidad: 'CRITICA',
            run: list[0].run,
            docenteNombre: `${list[0].nombres} ${list[0].apellidos}`.trim() + ' (Asistente de la Educación)',
            colegiosInvolucrados: nombresColegios,
            horasTotalesSumadas: horasTotales,
            descripcion: `Infracción Territorial (Asistente de la Educación): El funcionario suma ${horasTotales} hrs semanales entre múltiples escuelas (Límite legal de 44 hrs). Exceso de +${horasTotales - 44} hrs.`
          });
        }
      }
    }
  }

  // 2. Resumen Agregado por Comuna (Bulnes, Chillán Viejo, Yungay, etc.)
  const resumenPorComuna: {
    [comuna: string]: {
      colegiosCount: number;
      matriculaTotal: number;
      cuposSaeTotal: number;
      horasDemandadasTotal: number;
      horasDisponiblesTotal: number;
      balanceHoras: number;
    };
  } = {};

  for (const diag of diagnosticos) {
    const com = diag.establecimiento.comuna;
    if (!resumenPorComuna[com]) {
      resumenPorComuna[com] = {
        colegiosCount: 0,
        matriculaTotal: 0,
        cuposSaeTotal: 0,
        horasDemandadasTotal: 0,
        horasDisponiblesTotal: 0,
        balanceHoras: 0
      };
    }
    const r = resumenPorComuna[com];
    r.colegiosCount += 1;
    r.matriculaTotal += diag.balanzaGeneral.totalMatriculaProyectada;
    r.cuposSaeTotal += diag.balanzaGeneral.totalCuposSae;
    r.horasDemandadasTotal += diag.balanzaGeneral.horasAulaDemandadasCurriculo;
    r.horasDisponiblesTotal += diag.balanzaGeneral.horasLectivasDisponibles;
    r.balanceHoras += diag.balanzaGeneral.superavitDeficitLectivo;
  }

  // 3. Matriz de Emparejamiento de Vacantes Cruzadas por Especialidad
  const especialidadesMap: {
    [asig: string]: {
      deficits: { colegio: string; rbd: string; comuna: string; deficit: number }[];
      superavits: { colegio: string; rbd: string; comuna: string; superavit: number }[];
    };
  } = {};

  for (const diag of diagnosticos) {
    for (const esp of diag.diagnosticoPorEspecialidad) {
      if (esp.balance === 0) continue;
      if (!especialidadesMap[esp.asignatura]) {
        especialidadesMap[esp.asignatura] = { deficits: [], superavits: [] };
      }
      if (esp.balance < 0) {
        especialidadesMap[esp.asignatura].deficits.push({
          colegio: diag.establecimiento.nombre,
          rbd: diag.establecimiento.rbd,
          comuna: diag.establecimiento.comuna,
          deficit: Math.abs(esp.balance)
        });
      } else {
        especialidadesMap[esp.asignatura].superavits.push({
          colegio: diag.establecimiento.nombre,
          rbd: diag.establecimiento.rbd,
          comuna: diag.establecimiento.comuna,
          superavit: esp.balance
        });
      }
    }
  }

  const vacantesCruzadas = Object.entries(especialidadesMap)
    .filter(([, data]) => data.deficits.length > 0 || data.superavits.length > 0)
    .map(([asignatura, data]) => ({
      asignatura,
      colegiosConDeficit: data.deficits,
      colegiosConSuperavit: data.superavits
    }));

  return {
    inconsistencias,
    docentesCompartidos,
    resumenPorComuna,
    vacantesCruzadas
  };
}

/**
 * Agrupa y consolida todos los contratos docentes a nivel territorial (SLEP)
 * permitiendo auditar la carga en cada escuela, fuentes de financiamiento y límite legal de 44 hrs.
 */
export function obtenerDocentesConsolidadosTerritorio(
  establecimientos: Establecimiento[],
  docentes: Docente[],
  asignaciones: AsignacionHoraria[],
  cursos: CursoSae[] = []
): DocenteConsolidadoTerritorial[] {
  // Pre-indexacion O(1)
  const estMap = new Map<string, Establecimiento>(establecimientos.map(e => [e.rbd, e]));
  const cursosMap = new Map<string, CursoSae>(cursos.map(c => [c.id, c]));

  // Indexar asignaciones por [rbd + "_" + docenteId]
  const asigsPorColegioDocente = new Map<string, AsignacionHoraria[]>();
  for (const a of asignaciones) {
    if (a.docenteId) {
      const k1 = a.rbd + "_" + a.docenteId;
      let arr1 = asigsPorColegioDocente.get(k1);
      if (!arr1) {
        arr1 = [];
        asigsPorColegioDocente.set(k1, arr1);
      }
      arr1.push(a);
    }
    if (a.coDocenteId && a.tieneCoDocente && a.coDocenteId !== a.docenteId) {
      const k2 = a.rbd + "_" + a.coDocenteId;
      let arr2 = asigsPorColegioDocente.get(k2);
      if (!arr2) {
        arr2 = [];
        asigsPorColegioDocente.set(k2, arr2);
      }
      arr2.push(a);
    }
  }

  const { docentesEfectivos } = filtrarDocentesSinDobleConteoCondicional(docentes);

  // Agrupar por RUN
  const porRun: { [run: string]: Docente[] } = {};
  for (const d of docentesEfectivos) {
    if (d.esVacanteNn) continue;
    const cleanRun = normalizarRut(d.run);
    if (!cleanRun) continue;
    if (!porRun[cleanRun]) {
      porRun[cleanRun] = [];
    }
    porRun[cleanRun].push(d);
  }

  const resultado: DocenteConsolidadoTerritorial[] = [];

  for (const [run, listaDocentes] of Object.entries(porRun)) {
    const primerDoc = listaDocentes[0];
    const contratos: ContratoDocenteColegio[] = [];

    let totalHorasSlep = 0;
    let totalPedAula = 0;
    let totalAulaRegular = 0;
    let totalCoDocencia = 0;
    let totalTallerSep = 0;
    let totalTrabajoColaborativo = 0;
    let totalInstitucionalesNoAula = 0;

    let totalSubvTitular = 0;
    let totalSubvContrata = 0;
    let totalSepTitular = 0;
    let totalSepContrata = 0;
    let totalPieTitular = 0;
    let totalPieContrata = 0;

    for (const doc of listaDocentes) {
      const colegio = estMap.get(doc.rbd) || {
        id: `est-${doc.rbd}`,
        rbd: doc.rbd,
        nombre: `Establecimiento RBD ${doc.rbd}`,
        comuna: 'Bulnes' as any,
        regimen: 'JEC' as any,
        porcentajePrioritarios: 70
      };

      const asigsColegio = asigsPorColegioDocente.get(doc.rbd + "_" + doc.id) || [];

      const asigsTrabajoColaborativo = asigsColegio.filter(
        a => a.docenteId === doc.id && esAsignacionTrabajoColaborativo(a)
      );
      const asigsCoDocencia = asigsColegio.filter(
        a =>
          !asigsTrabajoColaborativo.includes(a) &&
          ((a.coDocenteId === doc.id && a.tieneCoDocente) ||
            (a.docenteId === doc.id &&
              (a.esCoDocencia ||
                a.esAgrupacionFlexible ||
                a.tipoApoyo === 'CO_DOCENCIA' ||
                a.tipoApoyo === 'AGRUPACION_FLEXIBLE' ||
                a.tipoApoyo === 'REFUERZO_AULA' ||
                a.tipoApoyo === 'APOYO_DOCENTE')))
      );
      const asigsTallerSep = asigsColegio.filter(
        a => a.docenteId === doc.id && (a.esTallerSep || a.tipoApoyo === 'TALLER_SEP') && !asigsCoDocencia.includes(a)
      );

      // Fuentes de financiamiento normalizadas
      const normFuentes = normalizarFuentesFinanciamientoDocente(
        doc.horasContrato,
        doc.calidadJuridica,
        Number(doc.horasSubvencionGeneralTitular || 0),
        Number(doc.horasSubvencionGeneralContrata || 0),
        Number(doc.horasSepTitular || 0),
        Number(doc.horasSepContrata || 0),
        Number(doc.horasPieTitular || 0),
        Number(doc.horasPieContrata || 0)
      );
      const subTit = normFuentes.subvGenTitular;
      const subCon = normFuentes.subvGenContrata;
      const sepTit = normFuentes.sepTitular;
      const sepCon = normFuentes.sepContrata;
      const pieTit = normFuentes.pieTitular;
      const pieCon = normFuentes.pieContrata;

      const subTotalDoc = subTit + subCon;
      const contratoSepDoc = sepTit + sepCon;
      const contratoPieDoc = pieTit + pieCon;

      const isPieDoc = doc.estamento === 'DOCENTE_DIFERENCIAL' || (contratoPieDoc > 0 && subTotalDoc === 0 && contratoSepDoc === 0);
      const isSepDoc = contratoSepDoc > 0 && contratoPieDoc === 0 && subTotalDoc === 0;

      const isSepFin = (f: any) => {
        if (f.financiamiento && /sep/i.test(f.financiamiento)) return true;
        if (f.tipo === 'COORDINACION_SEP') return true;
        return false;
      };

      const isPieFin = (f: any) => {
        if (f.financiamiento && /pie/i.test(f.financiamiento)) return true;
        if (f.tipo === 'COORDINACION_PIE') return true;
        if (f.nombre && /\bpie\b/i.test(f.nombre)) return true;
        if (isPieDoc && (!f.financiamiento || f.financiamiento === 'PIE')) return true;
        return false;
      };

      // Clasificación de asignaciones:
      // Si la asignación está explícitamente marcada como SEP o el docente es 100% SEP, se clasifica como SEP (nunca como PIE)
      const esSepAsig = (a: any) => Boolean(
        a.esTallerSep || 
        a.tipoApoyo === 'TALLER_SEP' || 
        (a.tipoApoyo && /sep/i.test(a.tipoApoyo)) || 
        (a.asignatura && /sep/i.test(a.asignatura)) ||
        (isSepDoc && !/pie|decreto 170|recurso|cl[ií]nico/i.test(a.asignatura || '') && !/pie|decreto 170|recurso|cl[ií]nico/i.test(a.tipoApoyo || ''))
      );

      const esPieAsig = (a: any) => !esSepAsig(a) && Boolean(
      (a.tipoApoyo && /pie|decreto 170|aula de recurso|apoyo especializado|cl[ií]nico/i.test(a.tipoApoyo)) || 
        (a.asignatura && /pie|decreto 170|aula de recurso/i.test(a.asignatura)) ||
        doc.estamento === 'DOCENTE_DIFERENCIAL' || 
        (contratoPieDoc > 0 && subTotalDoc === 0 && contratoSepDoc === 0)
      );

      const asigsCoDocenciaPie = asigsCoDocencia.filter(a => esPieAsig(a));
      const asigsCoDocenciaSep = asigsCoDocencia.filter(a => !asigsCoDocenciaPie.includes(a) && (esSepAsig(a) || isSepDoc));
      const asigsCoDocenciaSubvGen = asigsCoDocencia.filter(a => 
        !asigsCoDocenciaPie.includes(a) && 
        !asigsCoDocenciaSep.includes(a)
      );

      const asigsAulaRegular = [
        ...asigsColegio.filter(a => a.docenteId === doc.id && !asigsCoDocencia.includes(a) && !asigsTallerSep.includes(a) && !asigsTrabajoColaborativo.includes(a)),
        ...asigsCoDocenciaSubvGen
      ];

      const pedAulaRegular = asigsAulaRegular.reduce((s, a) => s + a.horasPedagogicasAula, 0);
      const pedCoDocencia = asigsCoDocencia.reduce((s, a) => s + a.horasPedagogicasAula, 0);
      const pedTallerSep = asigsTallerSep.reduce((s, a) => s + a.horasPedagogicasAula, 0);
      const pedTrabajoColab = asigsTrabajoColaborativo.reduce((s, a) => s + a.horasPedagogicasAula, 0);
      const pedTotalAsignadas = asigsColegio.reduce((s, a) => s + a.horasPedagogicasAula, 0);

      const hDir = doc.horasDirectivas || 0;
      const hInsp = doc.horasInspectorGeneral || 0;
      const hTec = doc.horasTecnicoPedagogicas || 0;
      const hCoord = doc.horasCoordinacion || 0;
      const hCoordPie = doc.horasCoordinacionPie || 0;
      const hConv = doc.horasConvivenciaEscolar || 0;
      const hExtra = doc.horasExtraescolar || 0;
      const hTallerSepDoc = doc.horasTallerSep || 0;
      const hColabDoc = doc.horasTrabajoColaborativo || 0;

      const sumFuncionesNoAulaSep = (doc.funcionesNoAula && doc.funcionesNoAula.length > 0)
        ? doc.funcionesNoAula.filter(f => isSepFin(f)).reduce((s, f) => s + (Number(f.horas) || 0), 0)
        : 0;
      const sumFuncionesNoAulaPie = (doc.funcionesNoAula && doc.funcionesNoAula.length > 0)
        ? doc.funcionesNoAula.filter(f => isPieFin(f)).reduce((s, f) => s + (Number(f.horas) || 0), 0)
        : 0;
      const sumFuncionesNoAulaSubvGen = (doc.funcionesNoAula && doc.funcionesNoAula.length > 0)
        ? doc.funcionesNoAula.filter(f => !isSepFin(f) && !isPieFin(f)).reduce((s, f) => s + (Number(f.horas) || 0), 0)
        : (hDir + hInsp + hTec + hCoord + hConv + hExtra);

      // Asignaciones de co-docencia PIE / Aula de Recursos con proporción docente Ley 20.903 (45 min)
      const asigsCoDocenciaPieProporcional = asigsCoDocenciaPie.filter(a => {
        if (esTrabajoNoAulaPie(a) || getHorasAulaLectivaAsig(a) <= 0) return false;
        if (isPieDoc) return true;
        const tieneCurso = Boolean(a.cursoId && a.cursoId !== 'TRANSVERSAL' && a.cursoId !== 'SIN_CURSO');
        return tieneCurso && Boolean(a.esProporcionDocente);
      });
      const asigsCoDocenciaPieCronologicas = asigsCoDocenciaPie.filter(a => 
        !asigsCoDocenciaPieProporcional.includes(a)
      );

      // Conversión rigurosa de horas cronológicas: Trabajo Colaborativo Art. 86 es 1:1 cronológico para Docente de Aula (!isPieDoc)
      const cronTrabajoColab = asigsTrabajoColaborativo.reduce((s, a) => s + obtenerHorasCronologicasTrabajoColab(a, isPieDoc), 0);
      const cronCoDocenciaPie = asigsCoDocenciaPieCronologicas.reduce((s, a) => s + (a.horasCronologicasPie ?? Math.round(a.horasPedagogicasAula * 0.75 * 10) / 10), 0);
      const cronCoDocenciaSep = asigsCoDocenciaSep.reduce((s, a) => s + (a.horasCronologicasPie ?? Math.round(a.horasPedagogicasAula * 0.75 * 10) / 10), 0);
      const cronTallerSep = asigsTallerSep.reduce((s, a) => s + (a.horasCronologicasPie ?? Math.round(a.horasPedagogicasAula * 0.75 * 10) / 10), 0);
      const cronApoyoPie = Math.round((cronTrabajoColab + cronCoDocenciaPie) * 10) / 10;
      const cronSepTotal = Math.round((cronCoDocenciaSep + cronTallerSep) * 10) / 10;

      const regimen: '65/35' | '60/40' = colegio.porcentajePrioritarios >= 80 ? '60/40' : '65/35';
      const regimenTabla = regimen === '60/40' ? '60_40' : '65_35';

      // Docencia efectiva de aula lectiva que requiere proporción Ley 20.903 (HNL + recreos)
      // Para docentes con contrato SEP estándar de aula (como Laura de la Hoz y Valentina Alarcón), las horas de aula (co-docencia y talleres) forman parte de su carga lectiva regulada
      const asigsTallerSepLectivos = (hTallerSepDoc > 0) ? [] : asigsTallerSep;
      const asigsCandidatasAula = [...asigsAulaRegular, ...asigsCoDocenciaSep, ...asigsTallerSepLectivos, ...asigsCoDocenciaPieProporcional];
      const pedCandidatas = asigsCandidatasAula.reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);
      const esSepProporcional = isSepDoc && (doc.horasContrato > 0 && buscarContratoMinimoPorTabla(pedCandidatas, regimenTabla) <= doc.horasContrato);

      const asigsDocenciaAulaEfectiva = isPieDoc
        ? [...asigsAulaRegular, ...asigsCoDocenciaPieProporcional]
        : ((isSepDoc && !esSepProporcional) ? asigsAulaRegular : asigsCandidatasAula);

      const sepExentas = (isPieDoc || (isSepDoc && !esSepProporcional))
        ? (cronSepTotal > 0 || hTallerSepDoc > 0 || sumFuncionesNoAulaSep > 0
            ? Math.max(contratoSepDoc, hTallerSepDoc, cronSepTotal + sumFuncionesNoAulaSep)
            : 0)
        : (hTallerSepDoc + sumFuncionesNoAulaSep);

      const colabPieEfectivo = Math.max(cronTrabajoColab, hColabDoc);
      const hNoAulaPieEfectivas = Math.max(colabPieEfectivo + hCoordPie, sumFuncionesNoAulaPie);
      const pieCronologicas = isPieDoc
        ? (asigsCoDocenciaPieProporcional.length > 0
            ? (cronCoDocenciaPie + hNoAulaPieEfectivas)
            : (cronApoyoPie > 0
                ? Math.max(cronCoDocenciaPie + hNoAulaPieEfectivas, Math.min(contratoPieDoc, buscarContratoMinimoPorTabla(pedCoDocencia + pedTrabajoColab, regimenTabla) + hNoAulaPieEfectivas))
                : hNoAulaPieEfectivas))
        : Math.max(cronCoDocenciaPie + colabPieEfectivo + sumFuncionesNoAulaPie, colabPieEfectivo + hCoordPie);

      const hInstNoAula = sumFuncionesNoAulaSubvGen;
      const hExentas = hInstNoAula + sepExentas + pieCronologicas;
      const horasDocenciaNeta = isPieDoc
        ? Math.max(0, doc.horasContrato - hInstNoAula - hNoAulaPieEfectivas - sumFuncionesNoAulaSep)
        : Math.max(0, doc.horasContrato - hExentas);

      // Proporción evaluada sobre horas de aula (para Educadora Diferencial se calcula sobre su jornada neta de aula PIE)
      const calculo = horasDocenciaNeta > 0
        ? calcularJornadaMinutos(horasDocenciaNeta, isPieDoc ? pedTotalAsignadas : pedAulaRegular, regimenTabla, Boolean(doc.aplicaArticulo69))
        : {
            horasContrato: 0,
            minutosContratoTotales: 0,
            horasPedagogicasDisponiblesMax: 0,
            minutosLectivosDisponiblesMax: 0,
            horasPedagogicasAsignadas: pedAulaRegular,
            minutosLectivosAsignados: pedAulaRegular * 45,
            horasPedagogicasVacantes: 0,
            minutosLectivosVacantes: 0,
            minutosRecreoAsignados: 0,
            minutosNoLectivosCalculados: 0,
            minutosUsadosTotales: 0,
            esSobreasignado: pedAulaRegular > 0,
            minutosSobreasignados: pedAulaRegular * 45,
            cumple65_35: pedAulaRegular === 0,
            aplicaArticulo69: Boolean(doc.aplicaArticulo69),
            minutosReduccionArticulo69: 0,
            horasReduccionArticulo69: 0
          };

      const valSobre = horasDocenciaNeta > 0
        ? validarSobreasignacionDocente(horasDocenciaNeta, pedAulaRegular, regimen)
        : {
            estaSobreasignado: pedAulaRegular > 0,
            horasAsignadas: pedAulaRegular,
            horasMaxLectivasPermitidas: 0,
            excesoHoras: pedAulaRegular,
            mensaje: ''
          };
      const cursosColegio = (cursos || []).filter(c => c.rbd === colegio.rbd);

      const isEducadoraParvuloDoc = !isPieDoc && (
        doc.estamento === 'EDUCADORA_PARVULO' ||
        Boolean(doc.esEducadoraParvulo) ||
        Boolean(doc.cargoInstitucional && /p[aá]rvulo|infantil|prek[ií]nder|k[ií]nder/i.test(doc.cargoInstitucional)) ||
        Boolean(doc.titulo && /p[aá]rvulo|infantil|preescolar/i.test(doc.titulo)) ||
        Boolean(doc.funcionPrincipal && /p[aá]rvulo|infantil|prek[ií]nder|k[ií]nder/i.test(doc.funcionPrincipal))
      );

      const cursosParvulariosColegio = cursosColegio.filter(x => esNivelParvulario(x.nivel));
      const regimenParvularioPredominante: '65_35' | '60_40' =
        cursosParvulariosColegio.find(x => x.regimenProporcion)?.regimenProporcion ||
        (('regimenProporcion' in colegio && colegio.regimenProporcion) ? colegio.regimenProporcion : undefined) ||
        '65_35';

      const esCurso60ParvORegular = (c: CursoSae | undefined): boolean => {
        const esParv = Boolean(c && esNivelParvulario(c.nivel));
        if (c?.regimenProporcion) return c.regimenProporcion === '60_40';
        if (isEducadoraParvuloDoc && (esParv || !c)) {
          return regimenParvularioPredominante === '60_40';
        }
        if ('regimenProporcion' in colegio && colegio.regimenProporcion) return colegio.regimenProporcion === '60_40';
        if (c) {
          if (esParv && !isEducadoraParvuloDoc) {
            return colegio.porcentajePrioritarios >= 80;
          }
          return determinarRegimenNormativo(colegio.porcentajePrioritarios, c.nivel) === '60_40';
        }
        return colegio.porcentajePrioritarios >= 80;
      };

      const horasAula65_35 = asigsDocenciaAulaEfectiva
        .filter(a => {
          const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
          return !esCurso60ParvORegular(c);
        })
        .reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);

      const horasAula60_40 = asigsDocenciaAulaEfectiva
        .filter(a => {
          const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
          return esCurso60ParvORegular(c);
        })
        .reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);

      let auditMulti = calcularAuditoriaDocenteMultitramo({
        horasAula65_35,
        horasAula60_40,
        horasPieCronologicas: pieCronologicas,
        horasTallerSepExento: sepExentas,
        horasPieSepCronologicas: pieCronologicas,
        horasNoAulaInstitucionales: hInstNoAula,
        horasContratoReal: doc.horasContrato,
        aplicaArticulo69: Boolean(doc.aplicaArticulo69)
      });

      if (isEducadoraParvuloDoc && (horasAula65_35 > 0 || horasAula60_40 > 0)) {
        const minsEduc65 = asigsDocenciaAulaEfectiva
          .filter(a => {
            const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
            return !esCurso60ParvORegular(c);
          })
          .reduce((s, a) => {
            const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
            return s + calcularMinutosLectivosEducadoraAsig(a, c, getHorasAulaLectivaAsig(a));
          }, 0);
        const minsEduc60 = asigsDocenciaAulaEfectiva
          .filter(a => {
            const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
            return esCurso60ParvORegular(c);
          })
          .reduce((s, a) => {
            const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
            return s + calcularMinutosLectivosEducadoraAsig(a, c, getHorasAulaLectivaAsig(a));
          }, 0);

        const match65 = buscarContratoMinimoParvulariaPorMinutos(minsEduc65, '65_35');
        const match60 = buscarContratoMinimoParvulariaPorMinutos(minsEduc60, '60_40');
        const reqAulaParv = match65.horasContrato + match60.horasContrato;
        const contratoCalcParv = reqAulaParv + pieCronologicas + sepExentas + hInstNoAula;
        const saldoParv = Math.round((doc.horasContrato - contratoCalcParv) * 10) / 10;
        const minHnlParv = match65.minutosHnl + match60.minutosHnl;
        const minRecParv = match65.minutosRecreo + match60.minutosRecreo;
        const minAulaTablaParv = match65.minutosAula + match60.minutosAula;
        const totalMinsAulaParv = minsEduc65 + minsEduc60;
        const pctRealParv = horasDocenciaNeta > 0
          ? Math.round((totalMinsAulaParv / (horasDocenciaNeta * 60)) * 1000) / 10
          : 0;
        const pctLimiteParv = minsEduc60 > minsEduc65 ? 60 : 65;

        auditMulti = {
          ...auditMulti,
          req65_35: match65.horasContrato,
          req60_40: match60.horasContrato,
          contratoPonderado65_35: match65.horasContrato,
          contratoPonderado60_40: match60.horasContrato,
          contratoCalculadoTotal: contratoCalcParv,
          saldoHoras: saldoParv,
          esInfractorExcesoLectivo: saldoParv < 0 || Boolean(doc.aplicaArticulo69 && totalMinsAulaParv > 24 * 60 + 3),
          porcentajeLectivoReal: pctRealParv,
          porcentajeLimitePonderado: pctLimiteParv,
          minutosLectivosTablaTotal: minAulaTablaParv,
          minutosLimitePermitido: minAulaTablaParv,
          minutosHnlTotal: minHnlParv,
          minutosRecreoTotal: minRecParv,
          minutosHnlPlanificacion40: Math.round(minHnlParv * 0.40)
        };
      }

      totalSubvTitular += subTit;
      totalSubvContrata += subCon;
      totalSepTitular += sepTit;
      totalSepContrata += sepCon;
      totalPieTitular += pieTit;
      totalPieContrata += pieCon;

      totalHorasSlep += doc.horasContrato;
      totalPedAula += pedTotalAsignadas;
      totalAulaRegular += pedAulaRegular;
      totalCoDocencia += pedCoDocencia;
      totalTallerSep += (hTallerSepDoc || pedTallerSep);
      totalTrabajoColaborativo += (hColabDoc || pedTrabajoColab);
      totalInstitucionalesNoAula += hInstNoAula;

      // Auditoría Financiera: Restricción de financiamiento de Plan de Estudio con SEP/PIE
      // Las horas de co-docencia de docentes de aula regular pueden financiarse con cualquier subvención (Subv. General, SEP o PIE).
      const asigsCurricularesTitulares = asigsColegio.filter(
        a =>
          !asigsCoDocencia.includes(a) &&
          !asigsTallerSep.includes(a) &&
          !asigsTrabajoColaborativo.includes(a) &&
          !esExentoImprocedenciaPieEspecial(doc, cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId))
      );
      const pedCurricular65 = asigsCurricularesTitulares
        .filter(a => {
          const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
          return !esCurso60ParvORegular(c);
        })
        .reduce((s, a) => s + a.horasPedagogicasAula, 0);
      const pedCurricular60 = asigsCurricularesTitulares
        .filter(a => {
          const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
          return esCurso60ParvORegular(c);
        })
        .reduce((s, a) => s + a.horasPedagogicasAula, 0);

      const horasAulaPlanEstudioYJec = pedCurricular65 + pedCurricular60;
      const minsCurricularEduc65 = isEducadoraParvuloDoc
        ? asigsCurricularesTitulares
            .filter(a => {
              const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
              return !esCurso60ParvORegular(c);
            })
            .reduce((s, a) => {
              const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
              return s + calcularMinutosLectivosEducadoraAsig(a, c, a.horasPedagogicasAula);
            }, 0)
        : 0;
      const minsCurricularEduc60 = isEducadoraParvuloDoc
        ? asigsCurricularesTitulares
            .filter(a => {
              const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
              return esCurso60ParvORegular(c);
            })
            .reduce((s, a) => {
              const c = cursosMap.get(a.cursoId) || cursosColegio.find(x => x.id === a.cursoId);
              return s + calcularMinutosLectivosEducadoraAsig(a, c, a.horasPedagogicasAula);
            }, 0)
        : 0;
      const contratoReqSubvencionGeneral = (horasAulaPlanEstudioYJec > 0
        ? (isEducadoraParvuloDoc
            ? (buscarContratoMinimoParvulariaPorMinutos(minsCurricularEduc65, '65_35').horasContrato +
               buscarContratoMinimoParvulariaPorMinutos(minsCurricularEduc60, '60_40').horasContrato)
            : (buscarContratoMinimoPorTabla(pedCurricular65, '65_35') +
               buscarContratoMinimoPorTabla(pedCurricular60, '60_40')))
        : 0) + sumFuncionesNoAulaSubvGen;
      const subvencionGeneralContratoTotal = subTit + subCon;
      const sepPieContratoTotal = sepTit + sepCon + pieTit + pieCon;

      let deficitSubvencionGeneral = 0;
      let esImprocedenteFinanciamientoSepPie = false;
      let alertaFinanciamientoSepPie = '';

      if (contratoReqSubvencionGeneral > subvencionGeneralContratoTotal && sepPieContratoTotal > 0 && horasAulaPlanEstudioYJec > 0) {
        deficitSubvencionGeneral = contratoReqSubvencionGeneral - subvencionGeneralContratoTotal;
        esImprocedenteFinanciamientoSepPie = true;
        alertaFinanciamientoSepPie = `Improcedencia Financiera: El docente imparte ${horasAulaPlanEstudioYJec} HA de Plan de Estudio titular que exigen ${contratoReqSubvencionGeneral}h de Subvención General, pero su contrato solo dispone de ${subvencionGeneralContratoTotal}h de Subv. General (Déficit: ${deficitSubvencionGeneral}h cubiertas improcedentemente con fondos SEP o PIE).`;
      }

      const maxPermitidasDoc = isEducadoraParvuloDoc
        ? Math.round((auditMulti.minutosLimitePermitido / 60) * 100) / 100
        : (isPieDoc && auditMulti.minutosLimitePermitido === 0 && horasDocenciaNeta > 0)
        ? calculo.horasPedagogicasDisponiblesMax
        : Math.floor(auditMulti.minutosLimitePermitido / 45);
      const minsLectivosDoc = (isPieDoc && auditMulti.minutosLectivosTablaTotal === 0 && horasDocenciaNeta > 0)
        ? calculo.minutosLectivosDisponiblesMax
        : auditMulti.minutosLectivosTablaTotal;
      const minsRecreoDoc = (isPieDoc && auditMulti.minutosRecreoTotal === 0 && horasDocenciaNeta > 0)
        ? Math.max(0, calculo.minutosContratoTotales - calculo.minutosLectivosDisponiblesMax - calculo.minutosNoLectivosCalculados)
        : auditMulti.minutosRecreoTotal;
      const minsHnlDoc = (isPieDoc && auditMulti.minutosHnlTotal === 0 && horasDocenciaNeta > 0)
        ? calculo.minutosNoLectivosCalculados
        : auditMulti.minutosHnlTotal;
      const minsPlan40Doc = (isPieDoc && auditMulti.minutosHnlPlanificacion40 === 0 && horasDocenciaNeta > 0)
        ? Math.round(calculo.minutosNoLectivosCalculados * 0.40)
        : auditMulti.minutosHnlPlanificacion40;

      const regimenEfectivoContrato: '60/40' | '65/35' = isEducadoraParvuloDoc
        ? (horasAula60_40 > horasAula65_35 ? '60/40' : (horasAula65_35 > 0 ? '65/35' : (regimenParvularioPredominante === '60_40' ? '60/40' : '65/35')))
        : regimen;

      contratos.push({
        colegio,
        docente: doc,
        asignaciones: asigsColegio,
        horasDocenciaNeta,
        horasDirectivas: hDir,
        horasInspectorGeneral: hInsp,
        horasTecnicoPedagogicas: hTec,
        horasCoordinacion: hCoord,
        horasTallerSep: sepExentas,
        horasTrabajoColaborativo: pieCronologicas,
        horasCoDocencia: pedCoDocencia,
        horasAulaRegular: pedAulaRegular,
        esExentoProporcion: horasDocenciaNeta === 0,
        horasPedagogicasAsignadas: pedTotalAsignadas,
        regimen: regimenEfectivoContrato,
        maxHorasPedagogicasMineduc: doc.aplicaArticulo69 ? Math.min(maxPermitidasDoc, isEducadoraParvuloDoc ? 24 : 32) : maxPermitidasDoc,
        minutosLectivosMineduc: doc.aplicaArticulo69 ? Math.min(minsLectivosDoc, 1440) : minsLectivosDoc,
        minutosRecreoMineduc: minsRecreoDoc,
        minutosNoLectivosMineduc: minsHnlDoc,
        minutosTotalesContrato: Math.round(doc.horasContrato * 60),
        estaSobreasignado: auditMulti.esInfractorExcesoLectivo || (isPieDoc && calculo.esSobreasignado) || (doc.horasContrato > 0 && auditMulti.saldoHoras < 0),
        excesoHorasAula: Math.max(0, (isPieDoc ? pedTotalAsignadas : pedAulaRegular) - (doc.aplicaArticulo69 ? Math.min(maxPermitidasDoc, 32) : maxPermitidasDoc)),
        fuentesFinanciamiento: {
          subvencionGeneralTitular: subTit,
          subvencionGeneralContrata: subCon,
          sepTitular: sepTit,
          sepContrata: sepCon,
          pieTitular: pieTit,
          pieContrata: pieCon,
          total: doc.horasContrato
        },
        horasAula65_35,
        horasAula60_40,
        horasPieCronologicas: pieCronologicas,
        horasTallerSepExento: sepExentas,
        horasPieSepCronologicas: pieCronologicas,
        contratoCalculadoTotal: auditMulti.contratoCalculadoTotal,
        contratoReq65_35: auditMulti.req65_35,
        contratoReq60_40: auditMulti.req60_40,
        contratoPonderado65_35: auditMulti.contratoPonderado65_35,
        contratoPonderado60_40: auditMulti.contratoPonderado60_40,
        minutosHnlPlanificacion40: minsPlan40Doc,
        porcentajeLectivoReal: auditMulti.porcentajeLectivoReal,
        porcentajeLimitePonderado: auditMulti.porcentajeLimitePonderado,
        esInfractorExcesoLectivo: auditMulti.esInfractorExcesoLectivo,
        saldoHoras: auditMulti.saldoHoras,
        estadoSaldo: auditMulti.estadoSaldo,
        horasAulaPlanEstudioYJec,
        contratoReqSubvencionGeneral,
        subvencionGeneralContratoTotal,
        deficitSubvencionGeneral,
        esImprocedenteFinanciamientoSepPie,
        alertaFinanciamientoSepPie,
        funcionesNoAula: doc.funcionesNoAula,
        aplicaArticulo69: Boolean(doc.aplicaArticulo69),
        horasReduccionArticulo69: auditMulti.horasReduccionArticulo69 || calculo.horasReduccionArticulo69 || 0,
        minutosReduccionArticulo69: auditMulti.minutosReduccionArticulo69 || calculo.minutosReduccionArticulo69 || 0,
        horasSepSinAsignar: Math.max(0, contratoSepDoc - (cronSepTotal + sumFuncionesNoAulaSep + hTallerSepDoc)),
        horasPieSinAsignar: Math.max(0, contratoPieDoc - (cronApoyoPie + sumFuncionesNoAulaPie + hColabDoc + hCoordPie) - (isPieDoc ? (auditMulti.req65_35 + auditMulti.req60_40) : 0)),
        horasSubvGeneralSinAsignar: Math.max(0, subTotalDoc - (auditMulti.req65_35 + auditMulti.req60_40 + sumFuncionesNoAulaSubvGen))
      });
    }

    const excede = totalHorasSlep > 44;
    const exceso = Math.max(0, totalHorasSlep - 44);

    const colegiosNombres = Array.from(new Set(contratos.map(c => c.colegio.nombre)));

    resultado.push({
      run: primerDoc.run,
      nombres: primerDoc.nombres,
      apellidos: primerDoc.apellidos,
      titulo: primerDoc.titulo,
      estamentoPrincipal: primerDoc.estamento,
      contratos,
      horasTotalesSlep: totalHorasSlep,
      excedeLimiteSlep: excede,
      excesoHorasSlep: exceso,
      colegiosNombres,
      totalHorasPedagogicasAula: totalPedAula,
      totalHorasAulaRegular: totalAulaRegular,
      totalHorasCoDocencia: totalCoDocencia,
      totalHorasTallerSep: totalTallerSep,
      totalHorasTrabajoColaborativo: totalTrabajoColaborativo,
      totalHorasInstitucionalesNoAula: totalInstitucionalesNoAula,
      funcionesNoAula: primerDoc.funcionesNoAula,
      aplicaArticulo69: Boolean(primerDoc.aplicaArticulo69 || listaDocentes.some(d => d.aplicaArticulo69)),
      resumenFinanciamiento: {
        subvencionGeneralTitular: totalSubvTitular,
        subvencionGeneralContrata: totalSubvContrata,
        sepTitular: totalSepTitular,
        sepContrata: totalSepContrata,
        pieTitular: totalPieTitular,
        pieContrata: totalPieContrata,
        subvencionGeneral: totalSubvTitular + totalSubvContrata,
        sep: totalSepTitular + totalSepContrata,
        pie: totalPieTitular + totalPieContrata,
        titular: totalSubvTitular + totalSepTitular + totalPieTitular,
        contrata: totalSubvContrata + totalSepContrata + totalPieContrata,
        total: totalHorasSlep
      }
    });
  }

  // Ordenar por apellidos, nombres
  return resultado.sort((a, b) => {
    const ap = a.apellidos.localeCompare(b.apellidos);
    if (ap !== 0) return ap;
    return a.nombres.localeCompare(b.nombres);
  });
}

/**
 * Consolida la nómina territorial de Asistentes de la Educación agrupando por RUN válido
 * (o por ID individual si el registro no posee RUN válido para evitar fusiones erróneas),
 * calculando total de horas SLEP, infracciones >44h y desglose financiero/contractual.
 */
export function obtenerAsistentesConsolidadosTerritorio(
  establecimientos: Establecimiento[],
  asistentes: AsistenteEducacion[]
): AsistenteConsolidadoTerritorial[] {
  const estMap = new Map<string, Establecimiento>(
    establecimientos.map(e => [String(e.rbd), e])
  );

  const grupos = new Map<string, { tieneRunValido: boolean; runVisual: string; items: AsistenteEducacion[] }>();

  for (const a of asistentes) {
    if (a.activo === false) continue;

    const cleanRun = normalizarRut(a.run);
    const tieneRunValido = /^\d{5,9}-[0-9K]$/.test(cleanRun);
    const key = tieneRunValido ? `RUN:${cleanRun}` : `ID:${a.id}`;

    const existente = grupos.get(key);
    if (existente) {
      existente.items.push(a);
    } else {
      grupos.set(key, {
        tieneRunValido,
        runVisual: tieneRunValido ? cleanRun : (a.run || '').trim(),
        items: [a]
      });
    }
  }

  const resultado: AsistenteConsolidadoTerritorial[] = [];

  for (const [idKey, grupo] of grupos.entries()) {
    const lista = grupo.items;
    const primero = lista[0];
    const contratos: ContratoAsistenteColegio[] = [];

    let totalHorasSlep = 0;
    let totalSubGenInd = 0;
    let totalSubGenPf = 0;
    let totalSepInd = 0;
    let totalSepPf = 0;
    let totalPieInd = 0;
    let totalPiePf = 0;
    let totalHonorarios = 0;
    let totalProRetencion = 0;

    let esDuplaPsicosocial = false;
    let esEquipoPie = false;
    let esTecnicoParvulo = false;
    let esAuxiliarServicio = false;
    let esInspectorPatio = false;

    const cargosSet = new Set<string>();

    for (const asis of lista) {
      const rbdStr = String(asis.rbd);
      const colegio = estMap.get(rbdStr) || {
        id: `est-${rbdStr}`,
        rbd: rbdStr,
        nombre: `Establecimiento RBD ${rbdStr}`,
        comuna: 'Bulnes' as any,
        regimen: 'JEC' as any,
        porcentajePrioritarios: 70
      };

      const subInd = Number(asis.horasSubvencionGeneralIndefinido || 0);
      const subPf = Number(asis.horasSubvencionGeneralPlazoFijo || 0);
      const sepInd = Number(asis.horasSepIndefinido || 0);
      const sepPf = Number(asis.horasSepPlazoFijo || 0);
      const pieInd = Number(asis.horasPieIndefinido || 0);
      const piePf = Number(asis.horasPiePlazoFijo || 0);
      const hon = Number(asis.horasHonorarios || 0);
      const proRet = Number(asis.horasProRetencion || 0);
      const horasContrato = Number(asis.horasContrato || 0);

      totalHorasSlep += horasContrato;
      totalSubGenInd += subInd;
      totalSubGenPf += subPf;
      totalSepInd += sepInd;
      totalSepPf += sepPf;
      totalPieInd += pieInd;
      totalPiePf += piePf;
      totalHonorarios += hon;
      totalProRetencion += proRet;

      if (asis.cargoFuncion && asis.cargoFuncion.trim()) {
        cargosSet.add(asis.cargoFuncion.trim());
      }

      if (asis.esDuplaPsicosocial) esDuplaPsicosocial = true;
      if (asis.esEquipoPie || pieInd + piePf > 0) esEquipoPie = true;
      if (asis.esTecnicoParvulo) esTecnicoParvulo = true;
      if (asis.esAuxiliarServicio) esAuxiliarServicio = true;
      if (asis.esInspectorPatio) esInspectorPatio = true;

      contratos.push({
        colegio,
        asistente: asis,
        horasContrato,
        fuentesFinanciamiento: {
          subvencionGeneralIndefinido: subInd,
          subvencionGeneralPlazoFijo: subPf,
          sepIndefinido: sepInd,
          sepPlazoFijo: sepPf,
          pieIndefinido: pieInd,
          piePlazoFijo: piePf,
          honorarios: hon,
          proRetencion: proRet,
          total: horasContrato
        }
      });
    }

    const excedeLimiteSlep = totalHorasSlep > 44;
    const excesoHorasSlep = Math.max(0, totalHorasSlep - 44);
    const colegiosNombres = Array.from(new Set(contratos.map(c => c.colegio.nombre)));
    const estamentoPrincipal = primero.estamento === 'PARADOCENTE_INSPECTORIA'
      ? 'ADMINISTRATIVO'
      : primero.estamento;

    resultado.push({
      idKey,
      run: grupo.runVisual || 'Sin RUN',
      nombres: primero.nombres || '',
      apellidos: primero.apellidos || '',
      estamentoPrincipal,
      cargosPrincipales: Array.from(cargosSet),
      contratos,
      colegiosNombres,
      horasTotalesSlep: totalHorasSlep,
      excedeLimiteSlep,
      excesoHorasSlep,
      esDuplaPsicosocial,
      esEquipoPie,
      esTecnicoParvulo,
      esAuxiliarServicio,
      esInspectorPatio,
      resumenFinanciamiento: {
        subvencionGeneralIndefinido: totalSubGenInd,
        subvencionGeneralPlazoFijo: totalSubGenPf,
        sepIndefinido: totalSepInd,
        sepPlazoFijo: totalSepPf,
        pieIndefinido: totalPieInd,
        piePlazoFijo: totalPiePf,
        honorarios: totalHonorarios,
        proRetencion: totalProRetencion,
        subvencionGeneral: totalSubGenInd + totalSubGenPf,
        sep: totalSepInd + totalSepPf,
        pie: totalPieInd + totalPiePf,
        indefinido: totalSubGenInd + totalSepInd + totalPieInd,
        plazoFijo: totalSubGenPf + totalSepPf + totalPiePf,
        total: totalHorasSlep
      }
    });
  }

  return resultado.sort((a, b) => {
    const ap = a.apellidos.localeCompare(b.apellidos);
    if (ap !== 0) return ap;
    return a.nombres.localeCompare(b.nombres);
  });
}
