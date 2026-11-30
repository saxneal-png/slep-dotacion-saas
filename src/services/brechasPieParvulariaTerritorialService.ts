import {
  Establecimiento,
  CursoSae,
  Docente,
  AsignacionHoraria,
  AsistenteEducacion
} from '../types';
import {
  calcularDemandaNormativaPieCurso,
  cronologicasAPedagogicasPie,
  esModalidadAdultos,
  esModalidadEspecial,
  esNivelParvulario,
  determinarRegimenNormativo,
  buscarContratoMinimoPorTabla,
  calcularJornadaMinutos,
  consolidarDotacionParvulariaEstablecimiento,
  ConsolidadoDotacionParvulariaColegio
} from '@slep/mineduc-engine';
import {
  esDocenteEducacionEspecialPie,
  getHorasAulaLectivaAsig,
  obtenerHorasCronologicasExactasAsig,
  auditarCargaDocenteIntegral
} from './auditoriaDocenteService';

export interface BrechaPieDocentesColegio {
  cursosConPie: number;
  haDemanda: number;
  haAsignadas: number;
  haPorCubrir: number;
  contratoRequerido: number;
  horasContratadasDirectas: number;
  haCapacidadMax: number;
  haLibresDisponibles: number;
  saldoContrato: number;
  docentesCount: number;
}

export interface BrechaPieAsistentesPaeColegio {
  horasDemanda: number;
  horasAsignadas: number;
  horasPorCubrir: number;
  horasContratadas: number;
  horasLibresDisponibles: number;
  saldoHoras: number;
  profesionalesCount: number;
  horasTecnicosDiferencialesPie: number;
  tecnicosDiferencialesPieCount: number;
}

export interface BrechaParvulariaColegio {
  cursosParvularia: number;
  matriculaParvularia: number;
  horasPermanenciaRequeridas: number;
  horasCubiertasPermanencia: number;
  horasDeficitPermanenciaRestante: number;
  horasContratoSegundaEducadoraRestante: number;
  contratoPoolSugeridoHoras: number;
  educadorasContratadasCount: number;
  tecnicosRequeridosDto315: number;
  tecnicosContratados: number;
  tecnicosPorCubrir: number;
}

export interface BrechaColegioTerritorial {
  rbd: string;
  nombre: string;
  comuna: string;
  tipoEstablecimiento: string;
  porcentajePrioritarios: number;
  pieDocentes: BrechaPieDocentesColegio;
  pieAsistentes: BrechaPieAsistentesPaeColegio;
  parvularia: BrechaParvulariaColegio;
  tieneAlgunaBrecha: boolean;
  tieneAlgunaHolgura: boolean;
}

export interface ResumenComunaBrechas {
  comuna: string;
  colegiosCount: number;
  pieDocentesHaPorCubrir: number;
  pieDocentesHaLibres: number;
  pieDocentesSaldoContrato: number;
  pieAsistentesHorasPorCubrir: number;
  pieAsistentesHorasLibres: number;
  pieAsistentesSaldoHoras: number;
  parvulariaHorasPermanenciaPorCubrir: number;
  parvulariaContratoSegundaEducadoraRestante: number;
  parvulariaTecnicosPorCubrir: number;
}

export interface ResumenBrechasPieParvulariaTerritorio {
  colegios: BrechaColegioTerritorial[];
  totales: {
    totalColegios: number;
    colegiosConBrechaPieDocentes: number;
    colegiosConBrechaPieAsistentes: number;
    colegiosConBrechaParvularia: number;
    pieDocentes: BrechaPieDocentesColegio;
    pieAsistentes: BrechaPieAsistentesPaeColegio;
    parvularia: BrechaParvulariaColegio;
  };
  porComuna: ResumenComunaBrechas[];
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

const RX_EXCLUIDO_PAE =
  /\bt[eé]c(?:nico|nica|\.)\b|asistente\s+(?:de\s+)?(?:aula|diferencial|educaci[oó]n\s+especial|p[aá]rvul)|paradocente|inspector|auxiliar|administrativ|monitor/i;

const RX_CARGO_CLINICO_PAE =
  /fonoaudi|psic[oó]log|terapeuta|kinesi[oó]log|asistente\s+social|trabajador(?:a)?\s+social|psicopedag/i;

export function esTecnicoOExcluidoPae(textoCargo: string, estamento?: string): boolean {
  const est = (estamento || '').toUpperCase();
  if (['TECNICO', 'ADMINISTRATIVO', 'AUXILIAR', 'PARADOCENTE_INSPECTORIA'].includes(est)) {
    return true;
  }
  return RX_EXCLUIDO_PAE.test(textoCargo || '');
}

export function esAsistenteProfesionalPaeValido(a: AsistenteEducacion): boolean {
  const textoCargo = `${a.cargoFuncion || ''} ${a.descripcionFuncionGdp || ''}`.trim();
  if (esTecnicoOExcluidoPae(textoCargo, a.estamento)) {
    return false;
  }
  const est = (a.estamento || '').toUpperCase();
  return est === 'PROFESIONAL' || RX_CARGO_CLINICO_PAE.test(a.cargoFuncion || '');
}

export function esTecnicoDiferencialPie(a: AsistenteEducacion): boolean {
  const hPie = (Number(a.horasPieIndefinido) || 0) + (Number(a.horasPiePlazoFijo) || 0);
  if (hPie <= 0) return false;
  if (esAsistenteProfesionalPaeValido(a)) return false;
  const est = (a.estamento || '').toUpperCase();
  const textoCargo = `${a.cargoFuncion || ''} ${a.descripcionFuncionGdp || ''}`;
  return (
    est === 'TECNICO' ||
    /\bt[eé]c(?:nico|nica|\.)\b|asistente\s+(?:de\s+)?(?:aula|diferencial|educaci[oó]n\s+especial)/i.test(textoCargo)
  );
}

function esTecnicoParvuloAsistente(a: AsistenteEducacion): boolean {
  return Boolean(
    a.esTecnicoParvulo ||
      a.funcionVtf === 'Técnico de Educación Parvularia' ||
      /t[eé]cnico.*p[aá]rvul|p[aá]rvul.*t[eé]cnico|\btep\b/i.test(a.cargoFuncion || '')
  );
}

function esAsignacionNoPie(asig: AsignacionHoraria): boolean {
  return Boolean(
    asig.esTallerSep ||
      asig.esTrabajoColaborativo ||
      (asig.tipoApoyo && /sep|taller|colaborativ|apoyo al aula|agrupaci[oó]n flexible/i.test(asig.tipoApoyo))
  );
}

function calcularBrechaPieColegio(
  colegio: Establecimiento,
  cursosColegio: CursoSae[],
  docentesColegio: Docente[],
  asistentesColegio: AsistenteEducacion[],
  asignacionesColegio: AsignacionHoraria[]
): {
  pieDocentes: BrechaPieDocentesColegio;
  pieAsistentes: BrechaPieAsistentesPaeColegio;
} {
  const pctPrioritarios = Number(colegio.porcentajePrioritarios || 0);
  const docentesMap = new Map(docentesColegio.map(d => [d.id, d]));
  const asistentesMap = new Map(asistentesColegio.map(a => [a.id, a]));
  const cursosMap = new Map(cursosColegio.map(c => [c.id, c]));

  let cursosConPie = 0;
  let haDemanda = 0;
  let haAsignadas = 0;
  let haPorCubrir = 0;
  let haDemanda65 = 0;
  let haDemanda60 = 0;

  let paeHorasDemanda = 0;
  let paeHorasAsignadasCursos = 0;
  let paeHorasPorCubrir = 0;

  for (const c of cursosColegio) {
    const esEpja = esModalidadAdultos(c.nivel);
    const esEspecial = esModalidadEspecial(c.nivel);
    const esExento = esEpja || esEspecial;

    const neet = Number(c.alumnosNeet || 0);
    const neep = Number(c.alumnosNeep || 0);
    const isJec = c.regimen === 'JEC';

    const dem = esExento
      ? null
      : calcularDemandaNormativaPieCurso(neet, neep, isJec);

    if (dem && (dem.neetCount > 0 || dem.neepCount > 0)) {
      cursosConPie++;
    }

    const asigsCurso = asignacionesColegio.filter(a => a.cursoId === c.id);
    const asigsPie = asigsCurso.filter(a => {
      if (a.esTallerSep || a.esTrabajoColaborativo || (a.tipoApoyo && /sep|colaborativ/i.test(a.tipoApoyo))) {
        return false;
      }
      if (
        a.tipoApoyo &&
        /apoyo al aula|agrupaci[oó]n flexible/i.test(a.tipoApoyo) &&
        !/pie|decreto 170|recurso|pae|cl[ií]nico/i.test(a.tipoApoyo)
      ) {
        return false;
      }
      // Técnicos y Asistentes Diferenciales NO cubren horas Docentes ni horas PAE (Ord. N° 2622/2026)
      const asisPrincipal = asistentesMap.get(a.docenteId);
      if (asisPrincipal && !esAsistenteProfesionalPaeValido(asisPrincipal)) {
        return false;
      }
      if (/t[eé]c(?:nico|nica|\.)\s*(?:diferencial|especial|pie)|asistente\s+diferencial/i.test(`${a.asignatura || ''} ${a.tipoApoyo || ''}`)) {
        return false;
      }
      const docPrincipal = docentesMap.get(a.docenteId);
      const esDocPrincipalPie =
        docPrincipal &&
        (esDocenteEducacionEspecialPie(docPrincipal) || docPrincipal.estamento === 'PROFESIONAL_PAE');
      const esEtiquetaPieExplicita = Boolean(
        (a.tipoApoyo && /pie|decreto 170|recurso|pae|cl[ií]nico|co-docencia en aula regular/i.test(a.tipoApoyo)) ||
          (a.asignatura && /pie|decreto 170|recurso/i.test(a.asignatura))
      );
      return Boolean(esDocPrincipalPie || esEtiquetaPieExplicita);
    });

    const asigsDiferencial = asigsPie.filter(a => {
      const doc = docentesMap.get(a.docenteId) || (a.coDocenteId ? docentesMap.get(a.coDocenteId) : undefined);
      if (doc?.estamento === 'PROFESIONAL_PAE') return false;
      if (a.tipoApoyo && /pae|cl[ií]nico/i.test(a.tipoApoyo)) return false;
      return Boolean(
        (doc && esDocenteEducacionEspecialPie(doc)) ||
          (a.tipoApoyo && /co-docencia|recurso|diferencial/i.test(a.tipoApoyo)) ||
          (a.asignatura && /co-docencia|recurso|diferencial/i.test(a.asignatura))
      );
    });

    const asigsPae = asigsPie.filter(a => {
      if (asigsDiferencial.includes(a)) return false;
      const asis = asistentesMap.get(a.docenteId);
      if (asis && !esAsistenteProfesionalPaeValido(asis)) return false;
      const textoAsig = `${a.asignatura || ''} ${a.tipoApoyo || ''}`;
      if (/t[eé]c(?:nico|nica|\.)\s*(?:diferencial|especial|pie)|asistente\s+diferencial/i.test(textoAsig)) {
        return false;
      }
      return true;
    });

    const haDifAsigCurso = asigsDiferencial.reduce((s, a) => s + getHorasAulaLectivaAsig(a), 0);
    const haDifReqCurso = dem ? cronologicasAPedagogicasPie(dem.horasDiferencialDecimal) : 0;

    haDemanda += haDifReqCurso;
    haAsignadas += haDifAsigCurso;
    haPorCubrir += Math.max(0, haDifReqCurso - haDifAsigCurso);

    if (haDifReqCurso > 0) {
      const regimenCurso = c.regimenProporcion || determinarRegimenNormativo(pctPrioritarios, c.nivel);
      if (regimenCurso === '60_40') {
        haDemanda60 += haDifReqCurso;
      } else {
        haDemanda65 += haDifReqCurso;
      }
    }

    const cronPaeAsigCurso = asigsPae.reduce((s, a) => s + obtenerHorasCronologicasExactasAsig(a), 0);
    const cronPaeReqCurso = dem ? dem.horasPaeDecimal : 0;

    paeHorasDemanda += cronPaeReqCurso;
    paeHorasAsignadasCursos += cronPaeAsigCurso;
    paeHorasPorCubrir += Math.max(0, cronPaeReqCurso - cronPaeAsigCurso);
  }

  // Oferta real de Educadoras Diferenciales (excluye DOCENTE_AULA con horas Art. 86 y PROFESIONAL_PAE)
  const docentesDiferenciales = docentesColegio.filter(
    d => esDocenteEducacionEspecialPie(d) && d.estamento !== 'PROFESIONAL_PAE'
  );

  let horasContratadasDirectas = 0;
  let haCapacidadMax = 0;
  let haLibresDisponibles = 0;

  for (const d of docentesDiferenciales) {
    const hPie = (Number(d.horasPieTitular) || 0) + (Number(d.horasPieContrata) || 0);
    const horasTotal = hPie > 0 ? hPie : Number(d.horasContrato || 0);
    const coordFunciones =
      d.funcionesNoAula && d.funcionesNoAula.length > 0
        ? d.funcionesNoAula
            .filter(
              f =>
                (f.tipo === 'COORDINACION' && f.financiamiento === 'PIE') ||
                (f.financiamiento === 'PIE' && /coord/i.test(f.nombre || ''))
            )
            .reduce((s, f) => s + (Number(f.horas) || 0), 0)
        : 0;
    const horasCoord = coordFunciones > 0 ? coordFunciones : Number(d.horasCoordinacionPie || 0);
    const horasDirectasDisponibles = Math.max(0, horasTotal - horasCoord);

    const docenteAsigs = asignacionesColegio.filter(a => a.docenteId === d.id);
    const coDocenteAsigs = asignacionesColegio.filter(a => a.coDocenteId === d.id && a.tieneCoDocente);
    const audit = auditarCargaDocenteIntegral(d, docenteAsigs, coDocenteAsigs, cursosMap, pctPrioritarios);

    const regimenCapDoc: '65_35' | '60_40' =
      pctPrioritarios >= 80 || audit.ha60_40 > audit.ha65_35 ? '60_40' : '65_35';
    const capSoloPie = calcularJornadaMinutos(
      horasDirectasDisponibles,
      0,
      regimenCapDoc,
      Boolean(d.aplicaArticulo69)
    );
    const maxHaDoc =
      hPie > 0 && hPie < Number(d.horasContrato || 0)
        ? Math.min(audit.maxHAPermitidas, capSoloPie.horasPedagogicasDisponiblesMax)
        : audit.maxHAPermitidas;

    horasContratadasDirectas += horasDirectasDisponibles;
    haCapacidadMax += maxHaDoc;
    haLibresDisponibles += Math.max(0, maxHaDoc - audit.haDocenciaEfectiva);
  }

  const contratoRequerido =
    (haDemanda65 > 0 ? buscarContratoMinimoPorTabla(Math.ceil(haDemanda65), '65_35') : 0) +
    (haDemanda60 > 0 ? buscarContratoMinimoPorTabla(Math.ceil(haDemanda60), '60_40') : 0);

  // Oferta real de Profesionales Asistentes PAE (docentes PROFESIONAL_PAE + asistentes PAE, excluyendo Técnicos/Asistentes Diferenciales)
  const docentesPae = docentesColegio.filter(
    d =>
      d.estamento === 'PROFESIONAL_PAE' &&
      !esTecnicoOExcluidoPae(`${d.titulo || ''} ${d.cargoInstitucional || ''} ${d.funcionPrincipal || ''}`)
  );
  const runsDocentesPae = new Set(docentesPae.map(d => (d.run || '').trim()).filter(Boolean));

  let paeHorasContratadas = 0;
  let paeHorasAsignadasOferta = 0;
  let paeHorasLibresDisponibles = 0;
  let paeCount = 0;

  for (const d of docentesPae) {
    paeCount++;
    const hPie = (Number(d.horasPieTitular) || 0) + (Number(d.horasPieContrata) || 0);
    const coordPie =
      (d.funcionesNoAula || [])
        .filter(f => f.financiamiento === 'PIE' && (f.tipo === 'COORDINACION' || /coord/i.test(f.nombre || '')))
        .reduce((s, f) => s + (Number(f.horas) || 0), 0) || Number(d.horasCoordinacionPie || 0);
    const otrasFuncionesNoAula = (d.funcionesNoAula || [])
      .filter(f => f.financiamiento !== 'PIE')
      .reduce((s, f) => s + (Number(f.horas) || 0), 0);

    const asigsDoc = asignacionesColegio.filter(a => a.docenteId === d.id);
    const asigsPieDoc = asigsDoc.filter(a => !esAsignacionNoPie(a));
    const horasNoPieAsig = asigsDoc
      .filter(esAsignacionNoPie)
      .reduce((s, a) => s + obtenerHorasCronologicasExactasAsig(a), 0);

    const hContratoDoc = Number(d.horasContrato || 0);
    const horasOtrasFunciones =
      hPie > 0 && hPie < hContratoDoc
        ? Math.max(0, hContratoDoc - hPie)
        : Math.max(otrasFuncionesNoAula, horasNoPieAsig);
    const horasPae =
      hPie > 0
        ? Math.max(0, hPie - coordPie - (hPie === hContratoDoc ? horasOtrasFunciones : 0))
        : Math.max(0, hContratoDoc - coordPie - horasOtrasFunciones);

    const horasAsig = asigsPieDoc.reduce((s, a) => s + obtenerHorasCronologicasExactasAsig(a), 0);
    paeHorasContratadas += horasPae;
    paeHorasAsignadasOferta += horasAsig;
    paeHorasLibresDisponibles += Math.max(0, horasPae - horasAsig);
  }

  for (const a of asistentesColegio) {
    if (!esAsistenteProfesionalPaeValido(a)) continue;
    const hPieRaw = (Number(a.horasPieIndefinido) || 0) + (Number(a.horasPiePlazoFijo) || 0);
    if (a.run && runsDocentesPae.has(a.run.trim())) continue;

    paeCount++;
    const hOtrasFuentes =
      (Number(a.horasSubvencionGeneralIndefinido) || 0) +
      (Number(a.horasSubvencionGeneralPlazoFijo) || 0) +
      (Number(a.horasSepIndefinido) || 0) +
      (Number(a.horasSepPlazoFijo) || 0) +
      (Number(a.horasProRetencion) || 0);

    const asigsAsis = asignacionesColegio.filter(asig => asig.docenteId === a.id);
    const asigsPieAsis = asigsAsis.filter(asig => !esAsignacionNoPie(asig));
    const horasNoPieAsig = asigsAsis
      .filter(esAsignacionNoPie)
      .reduce((s, asig) => s + obtenerHorasCronologicasExactasAsig(asig), 0);

    const horasContratoTotal = Number(a.horasContrato || 0);
    const horasOtrasFunciones = hOtrasFuentes > 0 ? hOtrasFuentes : horasNoPieAsig;
    const hPie =
      hPieRaw > 0
        ? hPieRaw === horasContratoTotal && horasOtrasFunciones > 0
          ? Math.max(0, hPieRaw - horasOtrasFunciones)
          : hPieRaw
        : Math.max(0, horasContratoTotal - horasOtrasFunciones);

    const horasAsig = asigsPieAsis.reduce((s, asig) => s + obtenerHorasCronologicasExactasAsig(asig), 0);
    paeHorasContratadas += hPie;
    paeHorasAsignadasOferta += horasAsig;
    paeHorasLibresDisponibles += Math.max(0, hPie - horasAsig);
  }

  let horasTecnicosDiferencialesPie = 0;
  let tecnicosDiferencialesPieCount = 0;
  for (const a of asistentesColegio) {
    if (!esTecnicoDiferencialPie(a)) continue;
    const hPie = (Number(a.horasPieIndefinido) || 0) + (Number(a.horasPiePlazoFijo) || 0);
    horasTecnicosDiferencialesPie += hPie;
    tecnicosDiferencialesPieCount++;
  }

  return {
    pieDocentes: {
      cursosConPie,
      haDemanda: round2(haDemanda),
      haAsignadas: round2(haAsignadas),
      haPorCubrir: round2(haPorCubrir),
      contratoRequerido: round2(contratoRequerido),
      horasContratadasDirectas: round2(horasContratadasDirectas),
      haCapacidadMax: round2(haCapacidadMax),
      haLibresDisponibles: round2(haLibresDisponibles),
      saldoContrato: round2(horasContratadasDirectas - contratoRequerido),
      docentesCount: docentesDiferenciales.length
    },
    pieAsistentes: {
      horasDemanda: round2(paeHorasDemanda),
      horasAsignadas: round2(Math.max(paeHorasAsignadasCursos, paeHorasAsignadasOferta)),
      horasPorCubrir: round2(paeHorasPorCubrir),
      horasContratadas: round2(paeHorasContratadas),
      horasLibresDisponibles: round2(paeHorasLibresDisponibles),
      saldoHoras: round2(paeHorasContratadas - paeHorasDemanda),
      profesionalesCount: paeCount,
      horasTecnicosDiferencialesPie: round2(horasTecnicosDiferencialesPie),
      tecnicosDiferencialesPieCount
    }
  };
}

function esEducadoraParvuloDocente(d: Docente): boolean {
  return Boolean(
    d.estamento === 'EDUCADORA_PARVULO' ||
      d.esEducadoraParvulo ||
      (d.cargoInstitucional && /p[aá]rvulo|infantil|prek[ií]nder|k[ií]nder/i.test(d.cargoInstitucional)) ||
      (d.titulo && /p[aá]rvulo|infantil|preescolar/i.test(d.titulo))
  );
}

function calcularBrechaParvulariaColegio(
  colegio: Establecimiento,
  cursosColegio: CursoSae[],
  docentesColegio: Docente[],
  asistentesColegio: AsistenteEducacion[],
  asignacionesColegio: AsignacionHoraria[]
): BrechaParvulariaColegio {
  const cursosParvularios = cursosColegio.filter(c => esNivelParvulario(c.nivel));
  const educadorasParvuloCount = docentesColegio.filter(
    d => esEducadoraParvuloDocente(d) && !esDocenteEducacionEspecialPie(d)
  ).length;
  const tecnicosContratados = asistentesColegio.filter(esTecnicoParvuloAsistente).length;

  if (cursosParvularios.length === 0) {
    return {
      cursosParvularia: 0,
      matriculaParvularia: 0,
      horasPermanenciaRequeridas: 0,
      horasCubiertasPermanencia: 0,
      horasDeficitPermanenciaRestante: 0,
      horasContratoSegundaEducadoraRestante: 0,
      contratoPoolSugeridoHoras: 0,
      educadorasContratadasCount: educadorasParvuloCount,
      tecnicosRequeridosDto315: 0,
      tecnicosContratados,
      tecnicosPorCubrir: 0
    };
  }

  const docentesMap = new Map(docentesColegio.map(d => [d.id, d]));
  const titularesMap = new Map<string, { horasContrato: number; aplicaArticulo69?: boolean }>();
  const asignacionesPorCurso = new Map<
    string,
    { horasAsignadasTitular?: number; horasAsignadasSegundaEducadora?: number }
  >();

  for (const c of cursosParvularios) {
    const asigsC = asignacionesColegio.filter(a => a.cursoId === c.id);
    const asigsCParvPermanencia = asigsC.filter(a => {
      const d = docentesMap.get(a.docenteId);
      const esEd = Boolean(d && esEducadoraParvuloDocente(d));
      const esPie = Boolean(
        (d && d.estamento === 'DOCENTE_DIFERENCIAL') ||
          (a.tipoApoyo && /pie|decreto 170|recurso/i.test(a.tipoApoyo)) ||
          (a.asignatura && /pie|decreto 170/i.test(a.asignatura))
      );
      return esEd && !esPie && !a.esTrabajoColaborativo && !a.esTallerSep;
    });

    const asigTitular = asigsCParvPermanencia.find(a => !a.esCoDocenciaParvularia);
    if (asigTitular) {
      const docTitular = docentesMap.get(asigTitular.docenteId);
      if (docTitular) {
        titularesMap.set(c.id, {
          horasContrato: docTitular.horasContrato,
          aplicaArticulo69: docTitular.aplicaArticulo69
        });
      }
    }

    let hTitular = 0;
    let hSegunda = 0;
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

  const consolidado: ConsolidadoDotacionParvulariaColegio = consolidarDotacionParvulariaEstablecimiento(
    cursosParvularios.map(c => ({
      id: c.id,
      nivel: c.nivel,
      letra: c.letra,
      regimen: c.regimen,
      regimenProporcion: c.regimenProporcion,
      matriculaProyectada: Number(c.matriculaProyectada ?? (c as any).alumnosTotales ?? 0),
      esCombinado: c.esCombinado
    })),
    Number(colegio.porcentajePrioritarios || 0),
    titularesMap,
    asignacionesPorCurso
  );

  let minutosCubiertos = 0;
  let minutosDeficitRestante = 0;
  let horasContratoSegundaRestante = 0;

  for (const diag of consolidado.diagnosticoCursos) {
    minutosCubiertos += diag.minutosCubiertosTotales;
    minutosDeficitRestante += diag.minutosDeficitRestante;
    horasContratoSegundaRestante += diag.horasContratoSegundaEducadoraRestante;
  }

  const tecnicosPorCubrir = Math.max(0, consolidado.totalTecnicosParvuloRequeridosDto315 - tecnicosContratados);

  return {
    cursosParvularia: consolidado.totalCursosParvularia,
    matriculaParvularia: consolidado.totalMatriculaParvularia,
    horasPermanenciaRequeridas: round2(consolidado.totalPermanenciaMinutos / 60),
    horasCubiertasPermanencia: round2(minutosCubiertos / 60),
    horasDeficitPermanenciaRestante: round2(minutosDeficitRestante / 60),
    horasContratoSegundaEducadoraRestante: round2(horasContratoSegundaRestante),
    contratoPoolSugeridoHoras: round2(consolidado.contratoSugeridoPoolSegundaEducadoraHoras),
    educadorasContratadasCount: educadorasParvuloCount,
    tecnicosRequeridosDto315: consolidado.totalTecnicosParvuloRequeridosDto315,
    tecnicosContratados,
    tecnicosPorCubrir
  };
}

/**
 * Calcula las necesidades y brechas por cubrir a nivel territorial en 3 ejes independientes:
 * 1) PIE Docentes Diferenciales (en HA 45m y contrato Ley 20.903)
 * 2) PIE Profesionales Asistentes PAE (en horas cronológicas 60m)
 * 3) Educación Parvularia (permanencia Dto. 306, contrato 2da educadora y técnicos Dto. 315)
 */
export function calcularBrechasPieParvulariaTerritorio(params: {
  colegios: Establecimiento[];
  cursos: CursoSae[];
  docentes: Docente[];
  asistentes: AsistenteEducacion[];
  asignaciones: AsignacionHoraria[];
}): ResumenBrechasPieParvulariaTerritorio {
  const { colegios, cursos, docentes, asistentes, asignaciones } = params;

  const colegiosResultado: BrechaColegioTerritorial[] = [];
  const comunaMap = new Map<string, ResumenComunaBrechas>();

  const totPieDoc: BrechaPieDocentesColegio = {
    cursosConPie: 0,
    haDemanda: 0,
    haAsignadas: 0,
    haPorCubrir: 0,
    contratoRequerido: 0,
    horasContratadasDirectas: 0,
    haCapacidadMax: 0,
    haLibresDisponibles: 0,
    saldoContrato: 0,
    docentesCount: 0
  };
  const totPieAsis: BrechaPieAsistentesPaeColegio = {
    horasDemanda: 0,
    horasAsignadas: 0,
    horasPorCubrir: 0,
    horasContratadas: 0,
    horasLibresDisponibles: 0,
    saldoHoras: 0,
    profesionalesCount: 0,
    horasTecnicosDiferencialesPie: 0,
    tecnicosDiferencialesPieCount: 0
  };
  const totParv: BrechaParvulariaColegio = {
    cursosParvularia: 0,
    matriculaParvularia: 0,
    horasPermanenciaRequeridas: 0,
    horasCubiertasPermanencia: 0,
    horasDeficitPermanenciaRestante: 0,
    horasContratoSegundaEducadoraRestante: 0,
    contratoPoolSugeridoHoras: 0,
    educadorasContratadasCount: 0,
    tecnicosRequeridosDto315: 0,
    tecnicosContratados: 0,
    tecnicosPorCubrir: 0
  };

  let colegiosConBrechaPieDocentes = 0;
  let colegiosConBrechaPieAsistentes = 0;
  let colegiosConBrechaParvularia = 0;

  for (const col of colegios) {
    const cursosCol = cursos.filter(c => c.rbd === col.rbd);
    const docentesCol = docentes.filter(d => d.rbd === col.rbd);
    const asistentesCol = asistentes.filter(a => a.rbd === col.rbd);
    const asignacionesCol = asignaciones.filter(a => a.rbd === col.rbd);

    const { pieDocentes, pieAsistentes } = calcularBrechaPieColegio(
      col,
      cursosCol,
      docentesCol,
      asistentesCol,
      asignacionesCol
    );
    const parvularia = calcularBrechaParvulariaColegio(
      col,
      cursosCol,
      docentesCol,
      asistentesCol,
      asignacionesCol
    );

    const tieneBrechaDoc = pieDocentes.haPorCubrir > 0 || pieDocentes.saldoContrato < 0;
    const tieneBrechaAsis = pieAsistentes.horasPorCubrir > 0 || pieAsistentes.saldoHoras < 0;
    const tieneBrechaParv =
      parvularia.horasDeficitPermanenciaRestante > 0 ||
      parvularia.horasContratoSegundaEducadoraRestante > 0 ||
      parvularia.tecnicosPorCubrir > 0;

    if (tieneBrechaDoc) colegiosConBrechaPieDocentes++;
    if (tieneBrechaAsis) colegiosConBrechaPieAsistentes++;
    if (tieneBrechaParv) colegiosConBrechaParvularia++;

    const tieneAlgunaBrecha = tieneBrechaDoc || tieneBrechaAsis || tieneBrechaParv;
    const tieneAlgunaHolgura =
      pieDocentes.haLibresDisponibles > 0 || pieAsistentes.horasLibresDisponibles > 0;

    const item: BrechaColegioTerritorial = {
      rbd: col.rbd,
      nombre: col.nombre,
      comuna: col.comuna,
      tipoEstablecimiento: col.tipo || col.tipoPerfil || 'ESCUELA',
      porcentajePrioritarios: Number(col.porcentajePrioritarios || 0),
      pieDocentes,
      pieAsistentes,
      parvularia,
      tieneAlgunaBrecha,
      tieneAlgunaHolgura
    };
    colegiosResultado.push(item);

    // Acumular totales territoriales
    totPieDoc.cursosConPie += pieDocentes.cursosConPie;
    totPieDoc.haDemanda = round2(totPieDoc.haDemanda + pieDocentes.haDemanda);
    totPieDoc.haAsignadas = round2(totPieDoc.haAsignadas + pieDocentes.haAsignadas);
    totPieDoc.haPorCubrir = round2(totPieDoc.haPorCubrir + pieDocentes.haPorCubrir);
    totPieDoc.contratoRequerido = round2(totPieDoc.contratoRequerido + pieDocentes.contratoRequerido);
    totPieDoc.horasContratadasDirectas = round2(totPieDoc.horasContratadasDirectas + pieDocentes.horasContratadasDirectas);
    totPieDoc.haCapacidadMax = round2(totPieDoc.haCapacidadMax + pieDocentes.haCapacidadMax);
    totPieDoc.haLibresDisponibles = round2(totPieDoc.haLibresDisponibles + pieDocentes.haLibresDisponibles);
    totPieDoc.saldoContrato = round2(totPieDoc.saldoContrato + pieDocentes.saldoContrato);
    totPieDoc.docentesCount += pieDocentes.docentesCount;

    totPieAsis.horasDemanda = round2(totPieAsis.horasDemanda + pieAsistentes.horasDemanda);
    totPieAsis.horasAsignadas = round2(totPieAsis.horasAsignadas + pieAsistentes.horasAsignadas);
    totPieAsis.horasPorCubrir = round2(totPieAsis.horasPorCubrir + pieAsistentes.horasPorCubrir);
    totPieAsis.horasContratadas = round2(totPieAsis.horasContratadas + pieAsistentes.horasContratadas);
    totPieAsis.horasLibresDisponibles = round2(totPieAsis.horasLibresDisponibles + pieAsistentes.horasLibresDisponibles);
    totPieAsis.saldoHoras = round2(totPieAsis.saldoHoras + pieAsistentes.saldoHoras);
    totPieAsis.profesionalesCount += pieAsistentes.profesionalesCount;
    totPieAsis.horasTecnicosDiferencialesPie = round2(
      totPieAsis.horasTecnicosDiferencialesPie + pieAsistentes.horasTecnicosDiferencialesPie
    );
    totPieAsis.tecnicosDiferencialesPieCount += pieAsistentes.tecnicosDiferencialesPieCount;

    totParv.cursosParvularia += parvularia.cursosParvularia;
    totParv.matriculaParvularia += parvularia.matriculaParvularia;
    totParv.horasPermanenciaRequeridas = round2(totParv.horasPermanenciaRequeridas + parvularia.horasPermanenciaRequeridas);
    totParv.horasCubiertasPermanencia = round2(totParv.horasCubiertasPermanencia + parvularia.horasCubiertasPermanencia);
    totParv.horasDeficitPermanenciaRestante = round2(
      totParv.horasDeficitPermanenciaRestante + parvularia.horasDeficitPermanenciaRestante
    );
    totParv.horasContratoSegundaEducadoraRestante = round2(
      totParv.horasContratoSegundaEducadoraRestante + parvularia.horasContratoSegundaEducadoraRestante
    );
    totParv.contratoPoolSugeridoHoras = round2(totParv.contratoPoolSugeridoHoras + parvularia.contratoPoolSugeridoHoras);
    totParv.educadorasContratadasCount += parvularia.educadorasContratadasCount;
    totParv.tecnicosRequeridosDto315 += parvularia.tecnicosRequeridosDto315;
    totParv.tecnicosContratados += parvularia.tecnicosContratados;
    totParv.tecnicosPorCubrir += parvularia.tecnicosPorCubrir;

    // Agrupar por comuna
    const comKey = col.comuna || 'Sin Comuna';
    const prevCom = comunaMap.get(comKey) || {
      comuna: comKey,
      colegiosCount: 0,
      pieDocentesHaPorCubrir: 0,
      pieDocentesHaLibres: 0,
      pieDocentesSaldoContrato: 0,
      pieAsistentesHorasPorCubrir: 0,
      pieAsistentesHorasLibres: 0,
      pieAsistentesSaldoHoras: 0,
      parvulariaHorasPermanenciaPorCubrir: 0,
      parvulariaContratoSegundaEducadoraRestante: 0,
      parvulariaTecnicosPorCubrir: 0
    };
    prevCom.colegiosCount++;
    prevCom.pieDocentesHaPorCubrir = round2(prevCom.pieDocentesHaPorCubrir + pieDocentes.haPorCubrir);
    prevCom.pieDocentesHaLibres = round2(prevCom.pieDocentesHaLibres + pieDocentes.haLibresDisponibles);
    prevCom.pieDocentesSaldoContrato = round2(prevCom.pieDocentesSaldoContrato + pieDocentes.saldoContrato);
    prevCom.pieAsistentesHorasPorCubrir = round2(prevCom.pieAsistentesHorasPorCubrir + pieAsistentes.horasPorCubrir);
    prevCom.pieAsistentesHorasLibres = round2(prevCom.pieAsistentesHorasLibres + pieAsistentes.horasLibresDisponibles);
    prevCom.pieAsistentesSaldoHoras = round2(prevCom.pieAsistentesSaldoHoras + pieAsistentes.saldoHoras);
    prevCom.parvulariaHorasPermanenciaPorCubrir = round2(
      prevCom.parvulariaHorasPermanenciaPorCubrir + parvularia.horasDeficitPermanenciaRestante
    );
    prevCom.parvulariaContratoSegundaEducadoraRestante = round2(
      prevCom.parvulariaContratoSegundaEducadoraRestante + parvularia.horasContratoSegundaEducadoraRestante
    );
    prevCom.parvulariaTecnicosPorCubrir += parvularia.tecnicosPorCubrir;
    comunaMap.set(comKey, prevCom);
  }

  return {
    colegios: colegiosResultado,
    totales: {
      totalColegios: colegiosResultado.length,
      colegiosConBrechaPieDocentes,
      colegiosConBrechaPieAsistentes,
      colegiosConBrechaParvularia,
      pieDocentes: totPieDoc,
      pieAsistentes: totPieAsis,
      parvularia: totParv
    },
    porComuna: Array.from(comunaMap.values()).sort((a, b) => a.comuna.localeCompare(b.comuna))
  };
}
