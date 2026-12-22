import {
  CarrilMovilidad as CarrilMovilidadEngine,
  DocenteCandidatoCalce,
  EstamentoAsistenteMotor,
  evaluarCalceAsistenteLey21109,
  ResultadoEvaluacionCalce,
  sugerirCalcesAutomaticos,
  VacanteObjetivoCalce
} from '@slep/mineduc-engine';
import {
  Docente,
  Establecimiento,
  PropuestaCalce,
  SolicitudMovilidad
} from '../../types';
import { esPropuestaNoContinuidad } from '../../services/estadisticasHorasService';
import {
  AsistenteNoContinuidadItem,
  calcularDesgloseTitularContrata,
  inferirFuenteDocente,
  inferirFuenteVacante,
  RemanenteItem
} from './movilidadHelpers';

export interface ExplicacionHumanaCalce {
  semaforo: 'VERDE' | 'AMARILLO' | 'ROJO';
  resumenCorto: string;
  detallesTecnicos: string[];
}

export type OrigenCandidatoLaMesa =
  | 'SOLICITUD'
  | 'GDP_PENDIENTE'
  | 'REMANENTE'
  | 'ASISTENTE_SOLICITUD'
  | 'ASISTENTE_PENDIENTE';

export interface CandidatoSugeridoMesa {
  solicitud: SolicitudMovilidad;
  solicitudId?: string;
  estamentoPersonal?: 'DOCENTE' | 'ASISTENTE';
  origenTipo?: OrigenCandidatoLaMesa;
  candidato: DocenteCandidatoCalce;
  evaluacion: ResultadoEvaluacionCalce;
  puntajePrioridad: number;
  explicacion: ExplicacionHumanaCalce;
}

export interface CasoVacanteLaMesa {
  vacante: Docente;
  establecimiento?: Establecimiento;
  estado: 'ABIERTA' | 'CUBIERTA';
  tipoPersonal?: 'DOCENTE' | 'ASISTENTE';
  propuesta?: PropuestaCalce;
  candidatosSugeridos: CandidatoSugeridoMesa[];
}

export function construirExplicacionHumanaCalce(
  evaluacion: ResultadoEvaluacionCalce,
  params: {
    horasContratoDocente: number;
    horasVacante: number;
    calidadJuridica: string;
    comunaOrigen?: string;
    comunaDestino?: string;
  }
): ExplicacionHumanaCalce {
  const semaforo: 'VERDE' | 'AMARILLO' | 'ROJO' = evaluacion.bloqueaConsolidacion
    ? 'ROJO'
    : evaluacion.alertasNormativas.length > 0 || evaluacion.indiceCompatibilidad < 75
    ? 'AMARILLO'
    : 'VERDE';

  const partes: string[] = [];

  if (evaluacion.puntajeIdoneidad >= 100) {
    partes.push('Especialidad exacta');
  } else if (evaluacion.puntajeIdoneidad >= 75) {
    partes.push('Especialidad afín');
  } else if (evaluacion.puntajeIdoneidad >= 55) {
    partes.push('Habilitación generalista');
  } else {
    partes.push('Especialidad distinta');
  }

  if (evaluacion.distanciaKm === 0) {
    partes.push('Misma comuna');
  } else if (evaluacion.distanciaKm > 0) {
    partes.push(`${evaluacion.distanciaKm} km`);
  }

  if (evaluacion.alertaMenoscaboArt42) {
    partes.push('Menor jornada titular');
  } else if (evaluacion.excedeTope44h) {
    partes.push('Excede tope 44h');
  } else {
    partes.push(`Mantiene jornada (${params.horasVacante}h)`);
  }

  if (semaforo === 'VERDE') {
    partes.push('Cumple normativa');
  }

  const detallesTecnicos: string[] = [
    `Régimen destino: ${evaluacion.regimenDestino} · Compatibilidad: ${evaluacion.indiceCompatibilidad}%`,
    `Minutos totales multi-escuela: ${evaluacion.minutosTotalesMultiEscuela}/2640 min`
  ];
  if (evaluacion.motivoBloqueo) {
    detallesTecnicos.push(`Bloqueo: ${evaluacion.motivoBloqueo}`);
  }
  for (const alerta of evaluacion.alertasNormativas) {
    if (!detallesTecnicos.includes(alerta)) {
      detallesTecnicos.push(alerta);
    }
  }

  return {
    semaforo,
    resumenCorto: partes.join(' · '),
    detallesTecnicos
  };
}

function mapCarrilToEngine(carril: SolicitudMovilidad['carril']): CarrilMovilidadEngine {
  return carril === 'NO_CONTINUIDAD_ASISTENTE_INDEFINIDO'
    ? 'NO_CONTINUIDAD_TITULAR'
    : carril;
}

export function construirCasosLaMesa(params: {
  vacantesNn: Docente[];
  solicitudes: SolicitudMovilidad[];
  docentesTerritorio: Docente[];
  propuestas: PropuestaCalce[];
  colegiosByRbd: Map<string, Establecimiento>;
  vacantesAsistentesNn?: Docente[];
  asistentesPendientes?: AsistenteNoContinuidadItem[];
  remanentes?: RemanenteItem[];
}): CasoVacanteLaMesa[] {
  const {
    vacantesNn,
    solicitudes,
    docentesTerritorio,
    propuestas,
    colegiosByRbd,
    vacantesAsistentesNn = [],
    asistentesPendientes = [],
    remanentes = []
  } = params;

  const propPorVacanteId = new Map<string, PropuestaCalce>();
  const docentesEnPropuestas = new Set<string>();
  for (const p of propuestas) {
    if (p.vacanteDestinoId) propPorVacanteId.set(p.vacanteDestinoId, p);
    docentesEnPropuestas.add(p.docenteOrigenId);
  }

  const docMap = new Map<string, Docente>(docentesTerritorio.map(d => [d.id, d]));

  const solicitudesElegibles = solicitudes.filter(
    s =>
      s.estamentoPersonal !== 'ASISTENTE' &&
      s.estadoFlujo !== 'CONSOLIDADO' &&
      s.estadoFlujo !== 'RESOLUCION_EMITIDA' &&
      s.estadoFlujo !== 'RECHAZADO' &&
      !docentesEnPropuestas.has(s.docenteId)
  );

  const candidatosPorDocId = new Map<
    string,
    {
      solicitud: SolicitudMovilidad;
      solicitudId?: string;
      origenTipo: OrigenCandidatoLaMesa;
      candidato: DocenteCandidatoCalce;
    }
  >();
  const candidatosDisponibles: DocenteCandidatoCalce[] = [];

  for (const sol of solicitudesElegibles) {
    const doc = docMap.get(sol.docenteId);
    const estOrig = colegiosByRbd.get(sol.rbdOrigen);
    const carrilEngine = mapCarrilToEngine(sol.carril);
    const esTrasladoCompleto = sol.carril !== 'HORAS_REMANENTES';

    const cand: DocenteCandidatoCalce = {
      docenteId: sol.docenteId,
      calidadJuridica: doc?.calidadJuridica || sol.calidadJuridica,
      asignaturaDocente: sol.asignaturaPrincipal || doc?.asignaturaPrincipal || doc?.funcionPrincipal,
      tituloMencion: sol.tituloMencion || doc?.titulo,
      aplicaArticulo69: sol.aplicaArticulo69 ?? Boolean(doc?.aplicaArticulo69),
      horasContratoActual: doc?.horasContrato ?? sol.horasContratoActual,
      horasTitularesActuales: sol.horasTitularesActuales,
      horasConservadasEnOrigen: esTrasladoCompleto ? 0 : (doc?.horasContrato ?? sol.horasContratoActual),
      fuenteOrigen: doc ? inferirFuenteDocente(doc) : sol.fuenteActual,
      rbdOrigen: sol.rbdOrigen,
      porcentajePrioritariosOrigen: estOrig?.porcentajePrioritarios,
      comunaOrigen: sol.comunaOrigen || estOrig?.comuna,
      carril: carrilEngine,
      esTrasladoCompleto,
      prioridadMovilidad: {
        carril: carrilEngine,
        puntajeSalud: sol.puntajeSalud,
        puntajeLeyKarin: sol.puntajeLeyKarin,
        puntajeCuidadoDependientes: sol.puntajeCuidadoDependientes,
        puntajeDistanciaRural: sol.puntajeDistanciaRural,
        puntajeAntiguedad: sol.puntajeAntiguedad,
        horasRemanentes: sol.horasRemanentes
      }
    };

    if (!candidatosPorDocId.has(sol.docenteId)) {
      candidatosPorDocId.set(sol.docenteId, {
        solicitud: sol,
        solicitudId: sol.id,
        origenTipo: 'SOLICITUD',
        candidato: cand
      });
      candidatosDisponibles.push(cand);
    }
  }

  // Docentes con marca GDP de No Continuidad sin solicitud formalizada aún
  for (const doc of docentesTerritorio) {
    if (doc.esVacanteNn || docentesEnPropuestas.has(doc.id) || candidatosPorDocId.has(doc.id)) {
      continue;
    }
    const esNcGdp =
      esPropuestaNoContinuidad(doc.propuestaGdp) ||
      esPropuestaNoContinuidad(doc.situacionFinalGdp);
    if (!esNcGdp) continue;
    const estOrig = colegiosByRbd.get(doc.rbd);
    const desg = calcularDesgloseTitularContrata(doc);
    const solSintetica: SolicitudMovilidad = {
      id: `gdp_pend_${doc.id}`,
      periodo: doc.periodo ?? new Date().getFullYear(),
      carril: 'NO_CONTINUIDAD_TITULAR',
      docenteId: doc.id,
      runDocente: doc.run,
      nombreDocente: `${doc.nombres} ${doc.apellidos}`.trim(),
      rbdOrigen: doc.rbd,
      comunaOrigen: estOrig?.comuna,
      calidadJuridica: doc.calidadJuridica,
      horasContratoActual: doc.horasContrato,
      horasTitularesActuales: desg.horasTitulares,
      horasContrataActuales: desg.horasContrata,
      horasDisponiblesMover: doc.horasContrato,
      horasRemanentes: 0,
      asignaturaPrincipal: doc.asignaturaPrincipal,
      tituloMencion: doc.titulo,
      aplicaArticulo69: doc.aplicaArticulo69,
      fuenteActual: inferirFuenteDocente(doc),
      estadoFlujo: 'POSTULADO',
      puntajeSalud: 0,
      puntajeLeyKarin: 0,
      puntajeCuidadoDependientes: 0,
      puntajeDistanciaRural: 0,
      puntajeAntiguedad: 50,
      puntajePrioridadTotal: desg.horasTitulares > 0 ? 1050 : 500,
      creadoPor: 'GDP'
    };
    const cand: DocenteCandidatoCalce = {
      docenteId: doc.id,
      calidadJuridica: doc.calidadJuridica,
      asignaturaDocente: doc.asignaturaPrincipal || doc.funcionPrincipal,
      tituloMencion: doc.titulo,
      aplicaArticulo69: Boolean(doc.aplicaArticulo69),
      horasContratoActual: doc.horasContrato,
      horasTitularesActuales: desg.horasTitulares,
      horasConservadasEnOrigen: 0,
      fuenteOrigen: inferirFuenteDocente(doc),
      rbdOrigen: doc.rbd,
      porcentajePrioritariosOrigen: estOrig?.porcentajePrioritarios,
      comunaOrigen: estOrig?.comuna,
      carril: 'NO_CONTINUIDAD_TITULAR',
      esTrasladoCompleto: true,
      prioridadMovilidad: {
        carril: 'NO_CONTINUIDAD_TITULAR',
        puntajeAntiguedad: 50
      }
    };
    candidatosPorDocId.set(doc.id, {
      solicitud: solSintetica,
      solicitudId: undefined,
      origenTipo: 'GDP_PENDIENTE',
      candidato: cand
    });
    candidatosDisponibles.push(cand);
  }

  // Docentes con horas remanentes aún no presentes en el pool
  for (const rem of remanentes) {
    const doc = rem.docente;
    if (docentesEnPropuestas.has(doc.id) || candidatosPorDocId.has(doc.id)) continue;
    const estOrig = rem.establecimiento || colegiosByRbd.get(doc.rbd);
    const desg = calcularDesgloseTitularContrata(doc);
    const solSintetica: SolicitudMovilidad = {
      id: `rem_${doc.id}`,
      periodo: doc.periodo ?? new Date().getFullYear(),
      carril: 'HORAS_REMANENTES',
      docenteId: doc.id,
      runDocente: doc.run,
      nombreDocente: `${doc.nombres} ${doc.apellidos}`.trim(),
      rbdOrigen: doc.rbd,
      comunaOrigen: estOrig?.comuna,
      calidadJuridica: doc.calidadJuridica,
      horasContratoActual: doc.horasContrato,
      horasTitularesActuales: desg.horasTitulares,
      horasContrataActuales: desg.horasContrata,
      horasDisponiblesMover: rem.horasRemanentes,
      horasRemanentes: rem.horasRemanentes,
      asignaturaPrincipal: doc.asignaturaPrincipal,
      tituloMencion: doc.titulo,
      aplicaArticulo69: doc.aplicaArticulo69,
      fuenteActual: inferirFuenteDocente(doc),
      estadoFlujo: 'POSTULADO',
      puntajeSalud: 0,
      puntajeLeyKarin: 0,
      puntajeCuidadoDependientes: 0,
      puntajeDistanciaRural: 0,
      puntajeAntiguedad: 0,
      puntajePrioridadTotal: 100 + rem.horasRemanentes,
      creadoPor: 'SISTEMA'
    };
    const cand: DocenteCandidatoCalce = {
      docenteId: doc.id,
      calidadJuridica: doc.calidadJuridica,
      asignaturaDocente: doc.asignaturaPrincipal || doc.funcionPrincipal,
      tituloMencion: doc.titulo,
      aplicaArticulo69: Boolean(doc.aplicaArticulo69),
      horasContratoActual: doc.horasContrato,
      horasTitularesActuales: desg.horasTitulares,
      horasConservadasEnOrigen: doc.horasContrato,
      fuenteOrigen: inferirFuenteDocente(doc),
      rbdOrigen: doc.rbd,
      porcentajePrioritariosOrigen: estOrig?.porcentajePrioritarios,
      comunaOrigen: estOrig?.comuna,
      carril: 'HORAS_REMANENTES',
      esTrasladoCompleto: false,
      prioridadMovilidad: {
        carril: 'HORAS_REMANENTES',
        horasRemanentes: rem.horasRemanentes
      }
    };
    candidatosPorDocId.set(doc.id, {
      solicitud: solSintetica,
      solicitudId: undefined,
      origenTipo: 'REMANENTE',
      candidato: cand
    });
    candidatosDisponibles.push(cand);
  }

  const casos: CasoVacanteLaMesa[] = [];

  for (const vacante of vacantesNn) {
    const estDest = colegiosByRbd.get(vacante.rbd);
    const prop = propPorVacanteId.get(vacante.id);

    if (prop) {
      casos.push({
        vacante,
        establecimiento: estDest,
        estado: 'CUBIERTA',
        tipoPersonal: 'DOCENTE',
        propuesta: prop,
        candidatosSugeridos: []
      });
      continue;
    }

    const vacanteObj: VacanteObjetivoCalce = {
      vacanteId: vacante.id,
      rbdDestino: vacante.rbd,
      horasVacante: Number(vacante.horasContrato || 0),
      horasPedagogicasVacante: Number(vacante.horasAula || 0),
      asignaturaVacante: vacante.asignaturaPrincipal || vacante.apellidos,
      fuenteDestino: inferirFuenteVacante(vacante),
      porcentajePrioritariosDestino: estDest?.porcentajePrioritarios ?? 75,
      comunaDestino: estDest?.comuna,
      esVacanteCondicional:
        vacante.vacanteCondicional === true ||
        (vacante.tipoVacante === 'CONDICIONAL_EGRESO' && vacante.vacanteCondicional !== false)
    };

    const sugerencias = sugerirCalcesAutomaticos(candidatosDisponibles, vacanteObj, 40, 3);
    const candidatosSugeridos: CandidatoSugeridoMesa[] = [];

    for (const sug of sugerencias) {
      const ref = candidatosPorDocId.get(sug.candidato.docenteId);
      if (!ref) continue;
      candidatosSugeridos.push({
        solicitud: ref.solicitud,
        solicitudId: ref.solicitudId,
        estamentoPersonal: 'DOCENTE',
        origenTipo: ref.origenTipo,
        candidato: sug.candidato,
        evaluacion: sug.evaluacion,
        puntajePrioridad: sug.puntajePrioridad,
        explicacion: construirExplicacionHumanaCalce(sug.evaluacion, {
          horasContratoDocente: sug.candidato.horasContratoActual,
          horasVacante: vacanteObj.horasVacante,
          calidadJuridica: sug.candidato.calidadJuridica,
          comunaOrigen: sug.candidato.comunaOrigen,
          comunaDestino: vacanteObj.comunaDestino
        })
      });
    }

    casos.push({
      vacante,
      establecimiento: estDest,
      estado: 'ABIERTA',
      tipoPersonal: 'DOCENTE',
      candidatosSugeridos
    });
  }

  // Vacantes de Asistentes de la Educación (Ley 21.109)
  if (vacantesAsistentesNn.length > 0) {
    const solicitudesAst = solicitudes.filter(
      s =>
        s.carril === 'NO_CONTINUIDAD_ASISTENTE_INDEFINIDO' &&
        s.estadoFlujo !== 'CONSOLIDADO' &&
        s.estadoFlujo !== 'RESOLUCION_EMITIDA' &&
        s.estadoFlujo !== 'RECHAZADO' &&
        !docentesEnPropuestas.has(s.docenteId)
    );
    const poolAst: Array<{
      solicitud: SolicitudMovilidad;
      solicitudId?: string;
      origenTipo: OrigenCandidatoLaMesa;
      estamento: EstamentoAsistenteMotor;
      horasContrato: number;
      horasIndefinidas: number;
      rbdOrigen: string;
      comunaOrigen?: string;
    }> = [];
    const astIdsVistos = new Set<string>();

    for (const s of solicitudesAst) {
      if (astIdsVistos.has(s.docenteId)) continue;
      astIdsVistos.add(s.docenteId);
      const estOrig = colegiosByRbd.get(s.rbdOrigen);
      poolAst.push({
        solicitud: s,
        solicitudId: s.id,
        origenTipo: 'ASISTENTE_SOLICITUD',
        estamento: (s.categoriaAsistente || 'ADMINISTRATIVO') as EstamentoAsistenteMotor,
        horasContrato: s.horasContratoActual,
        horasIndefinidas: s.horasTitularesActuales,
        rbdOrigen: s.rbdOrigen,
        comunaOrigen: s.comunaOrigen || estOrig?.comuna
      });
    }

    for (const item of asistentesPendientes) {
      const a = item.asistente;
      if (docentesEnPropuestas.has(a.id) || astIdsVistos.has(a.id)) continue;
      astIdsVistos.add(a.id);
      const estOrig = item.establecimiento || colegiosByRbd.get(a.rbd);
      const solSintetica: SolicitudMovilidad = {
        id: `ast_pend_${a.id}`,
        periodo: a.periodo,
        carril: 'NO_CONTINUIDAD_ASISTENTE_INDEFINIDO',
        docenteId: a.id,
        runDocente: a.run,
        nombreDocente: `${a.nombres} ${a.apellidos}`.trim(),
        rbdOrigen: a.rbd,
        comunaOrigen: estOrig?.comuna,
        calidadJuridica: 'TITULAR',
        estamentoPersonal: 'ASISTENTE',
        categoriaAsistente: a.estamento,
        horasContratoActual: a.horasContrato,
        horasTitularesActuales: item.horasIndefinidas,
        horasContrataActuales: item.horasPlazoFijo,
        horasDisponiblesMover: a.horasContrato,
        horasRemanentes: 0,
        asignaturaPrincipal: a.cargoFuncion || a.estamento,
        fuenteActual: 'SUBVENCION_GENERAL',
        estadoFlujo: 'POSTULADO',
        puntajeSalud: 0,
        puntajeLeyKarin: 0,
        puntajeCuidadoDependientes: 0,
        puntajeDistanciaRural: 0,
        puntajeAntiguedad: 50,
        puntajePrioridadTotal: item.horasIndefinidas > 0 ? 950 : 400,
        creadoPor: 'GDP'
      };
      poolAst.push({
        solicitud: solSintetica,
        solicitudId: undefined,
        origenTipo: 'ASISTENTE_PENDIENTE',
        estamento: a.estamento as EstamentoAsistenteMotor,
        horasContrato: a.horasContrato,
        horasIndefinidas: item.horasIndefinidas,
        rbdOrigen: a.rbd,
        comunaOrigen: estOrig?.comuna
      });
    }

    for (const vacante of vacantesAsistentesNn) {
      const estDest = colegiosByRbd.get(vacante.rbd);
      const prop = propPorVacanteId.get(vacante.id);
      if (prop) {
        casos.push({
          vacante,
          establecimiento: estDest,
          estado: 'CUBIERTA',
          tipoPersonal: 'ASISTENTE',
          propuesta: prop,
          candidatosSugeridos: []
        });
        continue;
      }

      const estVac = (vacante.funcionPrincipal || 'ADMINISTRATIVO') as EstamentoAsistenteMotor;
      const evaluados: CandidatoSugeridoMesa[] = [];
      for (const a of poolAst) {
        const resAst = evaluarCalceAsistenteLey21109({
          asistenteId: a.solicitud.docenteId,
          calidadJuridica: 'INDEFINIDO',
          estamentoOrigen: a.estamento,
          cargoFuncionOrigen: a.solicitud.asignaturaPrincipal,
          horasContratoActual: a.horasContrato,
          horasIndefinidasActuales: a.horasIndefinidas,
          rbdOrigen: a.rbdOrigen,
          comunaOrigen: a.comunaOrigen,
          carril: 'NO_CONTINUIDAD_ASISTENTE_INDEFINIDO',
          esTrasladoCompleto: true,
          vacanteId: vacante.id,
          rbdDestino: vacante.rbd,
          estamentoVacante: estVac,
          cargoFuncionVacante: vacante.asignaturaPrincipal || vacante.cargoInstitucional,
          horasVacante: Number(vacante.horasContrato || 0),
          fuenteDestino: inferirFuenteVacante(vacante),
          comunaDestino: estDest?.comuna
        });
        if (resAst.indiceCompatibilidad < 40) continue;
        const semaforo: 'VERDE' | 'AMARILLO' | 'ROJO' = resAst.bloqueaConsolidacion
          ? 'ROJO'
          : resAst.alertasNormativas.length > 0 || resAst.indiceCompatibilidad < 75
          ? 'AMARILLO'
          : 'VERDE';
        const resumenPartes = [
          resAst.degradacionEstamento ? 'Degradación estamento' : 'Estamento compatible',
          resAst.distanciaKm === 0 ? 'Misma comuna' : `${resAst.distanciaKm} km`,
          `${a.horasContrato}h → ${vacante.horasContrato}h`
        ];
        if (semaforo === 'VERDE') resumenPartes.push('Cumple Ley 21.109');

        const evalCompat: ResultadoEvaluacionCalce = {
          docenteId: resAst.asistenteId,
          vacanteId: resAst.vacanteId,
          rbdDestino: resAst.rbdDestino,
          minutosTitularesOrigen: resAst.minutosIndefinidosOrigen,
          minutosContrataOrigen: resAst.minutosPlazoFijoOrigen,
          minutosAdicionalesEscenario: resAst.minutosAdicionalesEscenario,
          minutosOtros: resAst.minutosOtros,
          minutosConservadosOrigen: resAst.minutosConservadosOrigen,
          minutosVacante: resAst.minutosVacante,
          minutosTotalesMultiEscuela: resAst.minutosTotalesMultiEscuela,
          excedeTope44h: resAst.excedeTopeSemanal,
          regimenDestino: '65_35',
          horasPedagogicasMaximasDestino: 0,
          minutosLectivosMaximosDestino: 0,
          minutosRecreoDestino: 0,
          minutosNoLectivosDestino: 0,
          excedeTopeArt69: false,
          esSobreasignadoDestino: false,
          alertaMenoscaboArt42: resAst.alertaMenoscaboIndefinido,
          deficitMinutosTitulares: resAst.deficitMinutosIndefinidos,
          alertaMenoscaboEconomicoArt50: false,
          alertaCondicionesDificiles: false,
          requiereValidacionJuridicaMenoscabo: false,
          alertaHabilitacionSeremiDto352: false,
          requiereHomologacionTpHumana: false,
          alertaItineranciaRural: resAst.alertaItineranciaRural,
          alertaFinanciamientoSepPie: false,
          bloqueaConsolidacion: resAst.bloqueaConsolidacion,
          motivoBloqueo: resAst.motivoBloqueo,
          puntajeIdoneidad: resAst.puntajeEstamento,
          coincideEspecialidad: resAst.estamentoCompatible,
          distanciaKm: resAst.distanciaKm,
          puntajeProximidad: resAst.puntajeProximidad,
          indiceCompatibilidad: resAst.indiceCompatibilidad,
          alertasNormativas: resAst.alertasNormativas
        };

        evaluados.push({
          solicitud: a.solicitud,
          solicitudId: a.solicitudId,
          estamentoPersonal: 'ASISTENTE',
          origenTipo: a.origenTipo,
          candidato: {
            docenteId: a.solicitud.docenteId,
            calidadJuridica: 'TITULAR',
            horasContratoActual: a.horasContrato,
            horasTitularesActuales: a.horasIndefinidas,
            rbdOrigen: a.rbdOrigen,
            comunaOrigen: a.comunaOrigen,
            esTrasladoCompleto: true
          },
          evaluacion: evalCompat,
          puntajePrioridad: a.solicitud.puntajePrioridadTotal,
          explicacion: {
            semaforo,
            resumenCorto: resumenPartes.join(' · '),
            detallesTecnicos: [
              `Estamento: ${a.estamento} → ${estVac} · Compatibilidad: ${resAst.indiceCompatibilidad}%`,
              `Minutos totales: ${resAst.minutosTotalesMultiEscuela}/${resAst.topeMinutosSemanal} min`,
              ...(resAst.motivoBloqueo ? [`Bloqueo: ${resAst.motivoBloqueo}`] : []),
              ...resAst.alertasNormativas
            ]
          }
        });
      }

      evaluados.sort((x, y) => y.evaluacion.indiceCompatibilidad - x.evaluacion.indiceCompatibilidad);
      casos.push({
        vacante,
        establecimiento: estDest,
        estado: 'ABIERTA',
        tipoPersonal: 'ASISTENTE',
        candidatosSugeridos: evaluados.slice(0, 3)
      });
    }
  }

  casos.sort((a, b) => {
    if (a.estado !== b.estado) {
      return a.estado === 'ABIERTA' ? -1 : 1;
    }
    if (a.estado === 'ABIERTA') {
      const aTiene = a.candidatosSugeridos.length > 0;
      const bTiene = b.candidatosSugeridos.length > 0;
      if (aTiene !== bTiene) return aTiene ? -1 : 1;
      if (aTiene && bTiene) {
        return (
          b.candidatosSugeridos[0].evaluacion.indiceCompatibilidad -
          a.candidatosSugeridos[0].evaluacion.indiceCompatibilidad
        );
      }
    }
    return 0;
  });

  return casos;
}
