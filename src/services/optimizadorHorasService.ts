import {
  AsignacionHoraria,
  CursoSae,
  Docente,
  Establecimiento
} from '../types';
import {
  esNivelParvulario,
  evaluarCompatibilidadEspecialidad
} from '@slep/mineduc-engine';
import {
  auditarCargaDocenteIntegral,
  AuditoriaIntegralDocenteResult,
  esAsignacionTrabajoColaborativo,
  esDocenteEducacionEspecialPie,
  esDocenteEducadoraParvulos,
  esExentoImprocedenciaPieEspecial,
  esTrabajoNoAulaPie,
  evaluarTopeTerritorialDocente,
  normalizarFuentesFinanciamientoDocente
} from './auditoriaDocenteService';

export interface OpcionesOptimizacionHoras {
  incluirPostulandoTitularidad?: boolean;
  incluirTalleresJec?: boolean;
  soloCoincidenciaAlta?: boolean;
}

export interface PropuestaReasignacionHoras {
  id: string;
  orden: number;
  asignacionId: string;
  asignacionActualizada: AsignacionHoraria;
  asignatura: string;
  cursoId: string;
  cursoNombre: string;
  horasPedagogicasAula: number;
  esTallerJec: boolean;
  esPie: boolean;
  esSep: boolean;
  donanteId: string;
  donanteNombre: string;
  donanteRun: string;
  donanteCalidad: string;
  donanteContratoActual: number;
  donanteComprometidasAntes: number;
  donanteComprometidasDespues: number;
  horasLiberadasDonante: number;
  liberaContratoContrataCompleto: boolean;
  receptorId: string;
  receptorNombre: string;
  receptorRun: string;
  receptorCalidad: string;
  receptorContratoActual: number;
  receptorLibresAntes: number;
  receptorLibresDespues: number;
  horasAbsorbidasReceptor: number;
  compatibilidadPuntaje: number;
  compatibilidadMotivo: string;
  requiereConfirmacionPedagogica: boolean;
  advertenciaTerritorial44h: boolean;
  score: number;
}

export interface AjusteContratoContrataSugerido {
  docenteId: string;
  docente: Docente;
  nombreCompleto: string;
  run: string;
  calidadJuridica: string;
  horasContratoActual: number;
  horasTitularPiso: number;
  horasContrataActual: number;
  horasComprometidasAntes: number;
  horasComprometidasDespues: number;
  horasContrataReducibles: number;
  nuevoContratoSugerido: number;
  liberaContratoCompleto: boolean;
  propuestaSubvGenContrata: number;
  propuestaSepContrata: number;
  propuestaPieContrata: number;
}

export interface HolguraNoAbsorbibleDetalle {
  docenteId: string;
  nombreCompleto: string;
  calidadJuridica: string;
  horasContrato: number;
  horasLibresRestantes: number;
  motivoPrincipal: string;
}

export interface ResumenOptimizacionHoras {
  totalPropuestas: number;
  holguraReceptoresAntes: number;
  holguraReceptoresDespues: number;
  horasAbsorbidasReceptores: number;
  horasContrataLiberadasPorReasignacion: number;
  horasContrataReduciblesTotal: number;
  contratosContrataLiberadosCompletos: number;
  horasContratoTotalEscuela: number;
  horasContrataAntes: number;
  horasContrataProyectado: number;
  porcentajeContrataActual: number;
  porcentajeContrataProyectado: number;
}

export interface PlanOptimizacionHorasResult {
  propuestas: PropuestaReasignacionHoras[];
  ajustesContratoSugeridos: AjusteContratoContrataSugerido[];
  holgurasNoAbsorbibles: HolguraNoAbsorbibleDetalle[];
  resumen: ResumenOptimizacionHoras;
}

const ESTAMENTOS_NO_AULA_EXCLUIDOS = new Set([
  'PROFESIONAL_PAE',
  'TECNICO_ESPECIAL',
  'ASISTENTE_AULA',
  'OTRA_ESTABLECIMIENTO'
]);

function esDocenteOperable(doc: Docente): boolean {
  if (doc.esVacanteNn) return false;
  if (ESTAMENTOS_NO_AULA_EXCLUIDOS.has(doc.estamento)) return false;
  return (Number(doc.horasContrato) || 0) > 0;
}

function esCursoEnsenanzaMedia(curso: CursoSae | undefined): boolean {
  if (!curso) return false;
  const n = (curso.nivel || '').toLowerCase();
  if (/medio|3°\s*y\s*4°|\btp\b/.test(n)) return true;
  return curso.tipoModalidad === 'MEDIA_TP' || curso.tipoModalidad === 'EPJA_MEDIA_HC' || curso.tipoModalidad === 'EPJA_MEDIA_TP';
}

function obtenerFuentesDocente(doc: Docente) {
  return normalizarFuentesFinanciamientoDocente(
    Number(doc.horasContrato) || 0,
    doc.calidadJuridica,
    Number(doc.horasSubvencionGeneralTitular) || 0,
    Number(doc.horasSubvencionGeneralContrata) || 0,
    Number(doc.horasSepTitular) || 0,
    Number(doc.horasSepContrata) || 0,
    Number(doc.horasPieTitular) || 0,
    Number(doc.horasPieContrata) || 0
  );
}

function esAsignacionPie(asig: AsignacionHoraria, donante: Docente): boolean {
  if (asig.tipoApoyo === 'PIE' || asig.tipoApoyo === 'CO_DOCENCIA_PIE') return true;
  if (esDocenteEducacionEspecialPie(donante) && asig.tipoApoyo !== 'TALLER_SEP' && !asig.esTallerSep) {
    return true;
  }
  return false;
}

function esAsignacionSep(asig: AsignacionHoraria): boolean {
  return Boolean(
    asig.esTallerSep ||
      asig.tipoApoyo === 'TALLER_SEP' ||
      asig.tipoApoyo === 'CO_DOCENCIA_SEP' ||
      asig.tipoApoyo === 'REFUERZO_SEP'
  );
}

function obtenerPerfilReceptorTexto(doc: Docente): string {
  return [doc.titulo, doc.asignaturaPrincipal, doc.funcionPrincipal].filter(Boolean).join(' ').trim();
}

function verificarHabilitacionSeremi(doc: Docente, asignatura: string): boolean {
  if (!doc.requiereAutorizacionDocente) return true;
  const objetivo = [doc.habilitacionSeremiAsignatura, doc.titulo].filter(Boolean).join(' ').trim();
  if (!objetivo) return false;
  const compat = evaluarCompatibilidadEspecialidad(objetivo, asignatura);
  return compat.coincide;
}

function generarDesgloseContrataReducido(
  fuentes: ReturnType<typeof obtenerFuentesDocente>,
  horasContrataObjetivo: number
): { subvGen: number; sep: number; pie: number } {
  const obj = Math.max(0, Number(horasContrataObjetivo) || 0);
  const actualTotal = fuentes.subvGenContrata + fuentes.sepContrata + fuentes.pieContrata;
  if (obj <= 0 || actualTotal <= 0) {
    return { subvGen: 0, sep: 0, pie: 0 };
  }
  if (obj >= actualTotal) {
    return {
      subvGen: fuentes.subvGenContrata,
      sep: fuentes.sepContrata,
      pie: fuentes.pieContrata
    };
  }
  // Reducir primero Subvención General Contrata, luego SEP Contrata y por último PIE Contrata
  let restante = obj;
  const pie = Math.min(fuentes.pieContrata, restante);
  restante = Number((restante - pie).toFixed(2));
  const sep = Math.min(fuentes.sepContrata, restante);
  restante = Number((restante - sep).toFixed(2));
  const subvGen = Math.min(fuentes.subvGenContrata, restante);
  return {
    subvGen: Number(subvGen.toFixed(2)),
    sep: Number(sep.toFixed(2)),
    pie: Number(pie.toFixed(2))
  };
}

/**
 * Calcula un plan determinista de optimización y reasignación horaria intra-escuela:
 * traslada asignaciones de aula desde docentes con horas a Contrata/Reemplazo hacia docentes
 * Titulares (y opcionalmente Postulando a Titularidad) con holgura disponible, validando cada paso
 * mediante simulación completa con `auditarCargaDocenteIntegral`.
 */
export function calcularPlanOptimizacionHoras(params: {
  colegio: Establecimiento;
  cursos: CursoSae[];
  docentes: Docente[];
  asignaciones: AsignacionHoraria[];
  todosLosDocentes?: Docente[];
  todosLosColegios?: Establecimiento[];
  opciones?: OpcionesOptimizacionHoras;
}): PlanOptimizacionHorasResult {
  const {
    colegio,
    cursos,
    docentes,
    asignaciones,
    todosLosDocentes = [],
    todosLosColegios = [],
    opciones = {}
  } = params;

  const incluirPostulando = opciones.incluirPostulandoTitularidad !== false;
  const incluirTalleresJec = Boolean(opciones.incluirTalleresJec);
  const soloCoincidenciaAlta = Boolean(opciones.soloCoincidenciaAlta);

  const cursosMap = new Map<string, CursoSae>(cursos.map(c => [c.id, c]));
  const docMap = new Map<string, Docente>(docentes.map(d => [d.id, d]));

  // Estado mutable de asignaciones simuladas por docente
  const asigsPorDoc = new Map<string, AsignacionHoraria[]>();
  const coAsigsPorDoc = new Map<string, AsignacionHoraria[]>();
  for (const d of docentes) {
    asigsPorDoc.set(d.id, []);
    coAsigsPorDoc.set(d.id, []);
  }
  for (const a of asignaciones) {
    if (a.docenteId && asigsPorDoc.has(a.docenteId)) {
      asigsPorDoc.get(a.docenteId)!.push(a);
    }
    if (a.coDocenteId && a.tieneCoDocente && coAsigsPorDoc.has(a.coDocenteId)) {
      coAsigsPorDoc.get(a.coDocenteId)!.push(a);
    }
  }

  const auditarDoc = (doc: Docente): AuditoriaIntegralDocenteResult => {
    return auditarCargaDocenteIntegral(
      doc,
      asigsPorDoc.get(doc.id) || [],
      coAsigsPorDoc.get(doc.id) || [],
      cursosMap,
      colegio.porcentajePrioritarios
    );
  };

  // Auditorías iniciales y fuentes normalizadas
  const auditInicial = new Map<string, AuditoriaIntegralDocenteResult>();
  const auditActual = new Map<string, AuditoriaIntegralDocenteResult>();
  const fuentesPorDoc = new Map<string, ReturnType<typeof obtenerFuentesDocente>>();
  const alertaTerritorial44hPorDoc = new Map<string, boolean>();

  for (const doc of docentes) {
    const aInit = auditarDoc(doc);
    auditInicial.set(doc.id, aInit);
    auditActual.set(doc.id, aInit);
    fuentesPorDoc.set(doc.id, obtenerFuentesDocente(doc));

    if (todosLosDocentes.length > 0) {
      const evalTerr = evaluarTopeTerritorialDocente({
        run: doc.run,
        rbdActual: doc.rbd,
        horasContratoActual: Number(doc.horasContrato) || 0,
        todosLosDocentes,
        todosLosColegios
      });
      alertaTerritorial44hPorDoc.set(
        doc.id,
        evalTerr.excedeLimite44h || evalTerr.tieneSobreasignacionEnOtraEscuela
      );
    } else {
      alertaTerritorial44hPorDoc.set(doc.id, false);
    }
  }

  const calidadesReceptorPermitidas = new Set<string>(
    incluirPostulando ? ['TITULAR', 'POSTULANDO_A_TITULARIDAD'] : ['TITULAR']
  );

  const receptores = docentes.filter(d => {
    if (!esDocenteOperable(d)) return false;
    if (!calidadesReceptorPermitidas.has((d.calidadJuridica || '').toUpperCase())) return false;
    const au = auditInicial.get(d.id);
    return Boolean(au && au.horasLibresDocente > 0 && !au.estaSobreasignado);
  });

  const donantes = docentes.filter(d => {
    if (!esDocenteOperable(d)) return false;
    const f = fuentesPorDoc.get(d.id);
    if (!f) return false;
    const contrataTotal = f.subvGenContrata + f.sepContrata + f.pieContrata;
    const cal = (d.calidadJuridica || '').toUpperCase();
    return contrataTotal > 0 && (cal === 'CONTRATA' || cal === 'REEMPLAZANTE' || contrataTotal > 0);
  });

  const propuestas: PropuestaReasignacionHoras[] = [];
  const asignacionesMovidas = new Set<string>();

  // Bucle greedy con re-auditoría en cada paso para garantizar cero colisiones ni sobreasignaciones
  let orden = 1;
  while (true) {
    let mejorCandidato: {
      asig: AsignacionHoraria;
      donante: Docente;
      receptor: Docente;
      preD: AuditoriaIntegralDocenteResult;
      postD: AuditoriaIntegralDocenteResult;
      preR: AuditoriaIntegralDocenteResult;
      postR: AuditoriaIntegralDocenteResult;
      horasLiberadasDonante: number;
      horasAbsorbidasReceptor: number;
      liberaContratoCompleto: boolean;
      compatPuntaje: number;
      compatMotivo: string;
      requiereConfirmacionPedagogica: boolean;
      score: number;
      esPie: boolean;
      esSep: boolean;
    } | null = null;

    for (const donante of donantes) {
      const preD = auditActual.get(donante.id)!;
      const fD = fuentesPorDoc.get(donante.id)!;
      const titularPisoD = fD.subvGenTitular + fD.sepTitular + fD.pieTitular;

      // Si el donante mixto ya no tiene margen por encima de su piso titular, no ceder más
      if (preD.horasComprometidasDocente <= titularPisoD) continue;

      const asigsD = asigsPorDoc.get(donante.id) || [];
      for (const asig of asigsD) {
        if (asignacionesMovidas.has(asig.id)) continue;
        const ha = Number(asig.horasPedagogicasAula) || 0;
        if (ha <= 0) continue;
        if (esTrabajoNoAulaPie(asig) || esAsignacionTrabajoColaborativo(asig)) continue;
        if (asig.tieneCoDocente || asig.esDiferenciadoCompartido) continue;
        if (asig.esTallerJec && !incluirTalleresJec) continue;

        const curso = cursosMap.get(asig.cursoId);
        const esCursoParv = Boolean((curso && esNivelParvulario(curso.nivel)) || asig.esCoDocenciaParvularia);
        const esCursoMedia = esCursoEnsenanzaMedia(curso);
        const asigEsPie = esAsignacionPie(asig, donante);
        const asigEsSep = esAsignacionSep(asig);

        for (const receptor of receptores) {
          if (receptor.id === donante.id) continue;
          if (asig.coDocenteId && asig.coDocenteId === receptor.id) continue;

          const preR = auditActual.get(receptor.id)!;
          if (preR.horasLibresDocente <= 0 || preR.estaSobreasignado) continue;

          // Aislamiento de perfiles especializados (DTO 306 Parvularia y PIE)
          const recEsParv = esDocenteEducadoraParvulos(receptor);
          if (esCursoParv && !recEsParv) continue;
          if (!esCursoParv && recEsParv) continue;

          const recEsPie = esDocenteEducacionEspecialPie(receptor);
          if (asigEsPie && !recEsPie) continue;
          if (!asigEsPie && !asigEsSep && recEsPie && !esExentoImprocedenciaPieEspecial(receptor, curso)) {
            continue;
          }

          // Habilitación SEREMI Dto. 352
          if (!verificarHabilitacionSeremi(receptor, asig.asignatura || '')) continue;

          // Compatibilidad de especialidad / asignatura
          let compatPuntaje = 0;
          let compatMotivo = '';
          let requiereConfirmacionPedagogica = false;

          if (asig.esTallerJec) {
            const perfilRec = obtenerPerfilReceptorTexto(receptor);
            const compatTaller = evaluarCompatibilidadEspecialidad(perfilRec, asig.asignatura || '');
            if (compatTaller.coincide && !compatTaller.requiereHomologacionTp) {
              compatPuntaje = compatTaller.puntaje;
              compatMotivo = compatTaller.motivo;
            } else if (!esCursoMedia && !soloCoincidenciaAlta) {
              compatPuntaje = 60;
              compatMotivo = 'Taller JEC / Libre Disposición (confirmación pedagógica)';
              requiereConfirmacionPedagogica = true;
            } else {
              continue;
            }
          } else {
            const perfilRec = obtenerPerfilReceptorTexto(receptor);
            const objetivoAsig = curso?.especialidadTp
              ? `${asig.asignatura || ''} ${curso.especialidadTp}`
              : asig.asignatura || '';
            const compat = evaluarCompatibilidadEspecialidad(perfilRec, objetivoAsig);
            if (!compat.coincide || compat.requiereHomologacionTp) continue;
            if (esCursoMedia && compat.puntaje < 75) continue;
            if (soloCoincidenciaAlta && compat.puntaje < 75) continue;
            compatPuntaje = compat.puntaje;
            compatMotivo = compat.motivo;
          }

          // Simulación post-movimiento en Receptor
          const asigsRSimuladas = [
            ...(asigsPorDoc.get(receptor.id) || []),
            { ...asig, docenteId: receptor.id }
          ];
          const postR = auditarCargaDocenteIntegral(
            receptor,
            asigsRSimuladas,
            coAsigsPorDoc.get(receptor.id) || [],
            cursosMap,
            colegio.porcentajePrioritarios
          );

          if (postR.estaSobreasignado || postR.esInfractorExcesoLectivo || postR.saldoHoras < 0) {
            continue;
          }
          if (
            postR.esImprocedenteFinanciamientoSepPie &&
            postR.deficitSubvencionGeneral > preR.deficitSubvencionGeneral
          ) {
            continue;
          }
          const horasAbsorbidasReceptor = Number(
            (postR.horasComprometidasDocente - preR.horasComprometidasDocente).toFixed(2)
          );
          if (horasAbsorbidasReceptor <= 0) continue;

          // Simulación post-movimiento en Donante
          const asigsDSimuladas = asigsD.filter(x => x.id !== asig.id);
          const postD = auditarCargaDocenteIntegral(
            donante,
            asigsDSimuladas,
            coAsigsPorDoc.get(donante.id) || [],
            cursosMap,
            colegio.porcentajePrioritarios
          );

          if (postD.horasComprometidasDocente < titularPisoD) continue;
          const horasLiberadasDonante = Number(
            (preD.horasComprometidasDocente - postD.horasComprometidasDocente).toFixed(2)
          );
          if (horasLiberadasDonante <= 0) continue;

          const liberaContratoCompleto =
            titularPisoD === 0 && postD.horasComprometidasDocente === 0;

          const yaImparteMismaAsignatura = (asigsPorDoc.get(receptor.id) || []).some(
            x =>
              (x.asignatura || '').trim().toLowerCase() ===
              (asig.asignatura || '').trim().toLowerCase()
          );

          const calRec = (receptor.calidadJuridica || '').toUpperCase();
          const score =
            (liberaContratoCompleto ? 40 : 0) +
            compatPuntaje * 0.4 +
            (calRec === 'TITULAR' ? 15 : 8) +
            horasLiberadasDonante * 2 +
            (yaImparteMismaAsignatura ? 10 : 0) -
            (alertaTerritorial44hPorDoc.get(receptor.id) ? 5 : 0);

          if (!mejorCandidato || score > mejorCandidato.score) {
            mejorCandidato = {
              asig,
              donante,
              receptor,
              preD,
              postD,
              preR,
              postR,
              horasLiberadasDonante,
              horasAbsorbidasReceptor,
              liberaContratoCompleto,
              compatPuntaje,
              compatMotivo,
              requiereConfirmacionPedagogica,
              score,
              esPie: asigEsPie,
              esSep: asigEsSep
            };
          }
        }
      }
    }

    if (!mejorCandidato) break;

    const {
      asig,
      donante,
      receptor,
      preD,
      postD,
      preR,
      postR,
      horasLiberadasDonante,
      horasAbsorbidasReceptor,
      liberaContratoCompleto,
      compatPuntaje,
      compatMotivo,
      requiereConfirmacionPedagogica,
      score,
      esPie,
      esSep
    } = mejorCandidato;

    const asignacionActualizada: AsignacionHoraria = {
      ...asig,
      docenteId: receptor.id
    };

    // Aplicar al estado simulado en memoria
    asignacionesMovidas.add(asig.id);
    asigsPorDoc.set(
      donante.id,
      (asigsPorDoc.get(donante.id) || []).filter(x => x.id !== asig.id)
    );
    asigsPorDoc.set(receptor.id, [
      ...(asigsPorDoc.get(receptor.id) || []),
      asignacionActualizada
    ]);
    auditActual.set(donante.id, postD);
    auditActual.set(receptor.id, postR);

    const curso = cursosMap.get(asig.cursoId);
    const cursoNombre = curso
      ? `${curso.nivel} ${curso.letra || ''}`.trim()
      : asig.cursoId || 'Sin curso';

    propuestas.push({
      id: `opt-${orden}-${asig.id}`,
      orden,
      asignacionId: asig.id,
      asignacionActualizada,
      asignatura: asig.asignatura || 'Asignatura',
      cursoId: asig.cursoId,
      cursoNombre,
      horasPedagogicasAula: Number(asig.horasPedagogicasAula) || 0,
      esTallerJec: Boolean(asig.esTallerJec),
      esPie,
      esSep,
      donanteId: donante.id,
      donanteNombre: `${donante.nombres} ${donante.apellidos}`.trim(),
      donanteRun: donante.run,
      donanteCalidad: donante.calidadJuridica,
      donanteContratoActual: Number(donante.horasContrato) || 0,
      donanteComprometidasAntes: preD.horasComprometidasDocente,
      donanteComprometidasDespues: postD.horasComprometidasDocente,
      horasLiberadasDonante,
      liberaContratoContrataCompleto: liberaContratoCompleto,
      receptorId: receptor.id,
      receptorNombre: `${receptor.nombres} ${receptor.apellidos}`.trim(),
      receptorRun: receptor.run,
      receptorCalidad: receptor.calidadJuridica,
      receptorContratoActual: Number(receptor.horasContrato) || 0,
      receptorLibresAntes: preR.horasLibresDocente,
      receptorLibresDespues: postR.horasLibresDocente,
      horasAbsorbidasReceptor,
      compatibilidadPuntaje: compatPuntaje,
      compatibilidadMotivo: compatMotivo,
      requiereConfirmacionPedagogica,
      advertenciaTerritorial44h: Boolean(alertaTerritorial44hPorDoc.get(receptor.id)),
      score: Math.round(score * 10) / 10
    });

    orden++;
  }

  // Calcular ajustes sugeridos de contratos Contrata (considerando tanto horas ya ociosas como las liberadas)
  const ajustesContratoSugeridos: AjusteContratoContrataSugerido[] = [];
  for (const donante of donantes) {
    const f = fuentesPorDoc.get(donante.id)!;
    const hContrato = Number(donante.horasContrato) || 0;
    const titularPiso = Number((f.subvGenTitular + f.sepTitular + f.pieTitular).toFixed(2));
    const contrataActual = Number((f.subvGenContrata + f.sepContrata + f.pieContrata).toFixed(2));
    const preD = auditInicial.get(donante.id)!;
    const postD = auditActual.get(donante.id)!;

    const comprometidasNecesarias = Math.max(titularPiso, postD.horasComprometidasDocente);
    const nuevoContratoSugerido = Math.min(hContrato, Math.ceil(comprometidasNecesarias));
    const horasContrataReducibles = Math.max(0, Number((hContrato - nuevoContratoSugerido).toFixed(2)));

    if (horasContrataReducibles <= 0) continue;

    const nuevaContrataObjetivo = Math.max(0, Number((nuevoContratoSugerido - titularPiso).toFixed(2)));
    const desgloseContrata = generarDesgloseContrataReducido(f, nuevaContrataObjetivo);

    ajustesContratoSugeridos.push({
      docenteId: donante.id,
      docente: donante,
      nombreCompleto: `${donante.nombres} ${donante.apellidos}`.trim(),
      run: donante.run,
      calidadJuridica: donante.calidadJuridica,
      horasContratoActual: hContrato,
      horasTitularPiso: titularPiso,
      horasContrataActual: contrataActual,
      horasComprometidasAntes: preD.horasComprometidasDocente,
      horasComprometidasDespues: postD.horasComprometidasDocente,
      horasContrataReducibles,
      nuevoContratoSugerido,
      liberaContratoCompleto: titularPiso === 0 && nuevoContratoSugerido === 0,
      propuestaSubvGenContrata: desgloseContrata.subvGen,
      propuestaSepContrata: desgloseContrata.sep,
      propuestaPieContrata: desgloseContrata.pie
    });
  }

  ajustesContratoSugeridos.sort((a, b) => {
    if (a.liberaContratoCompleto !== b.liberaContratoCompleto) {
      return a.liberaContratoCompleto ? -1 : 1;
    }
    return b.horasContrataReducibles - a.horasContrataReducibles;
  });

  // Calcular holguras restantes de receptores y su motivo
  const holgurasNoAbsorbibles: HolguraNoAbsorbibleDetalle[] = [];
  for (const r of receptores) {
    const postR = auditActual.get(r.id)!;
    if (postR.horasLibresDocente <= 0) continue;

    let motivoPrincipal = 'Sin asignaciones compatibles en docentes a Contrata';
    if (r.aplicaArticulo69 && postR.haDocenciaEfectiva >= 30) {
      motivoPrincipal = 'Tope Artículo 69 cercano o alcanzado (máx. 32 HA lectivas)';
    } else if (postR.horasSubvGenSinAsignar <= 0 && (postR.horasSepSinAsignar > 0 || postR.horasPieSinAsignar > 0)) {
      motivoPrincipal = 'Holgura financiada solo por SEP o PIE (no puede absorber Plan Común)';
    } else if (esDocenteEducadoraParvulos(r)) {
      motivoPrincipal = 'Perfil Educación Parvularia (DTO 306) sin cursos parvularios disponibles en Contrata';
    } else if (esDocenteEducacionEspecialPie(r)) {
      motivoPrincipal = 'Perfil Educación Diferencial / PIE sin horas PIE disponibles en Contrata';
    }

    holgurasNoAbsorbibles.push({
      docenteId: r.id,
      nombreCompleto: `${r.nombres} ${r.apellidos}`.trim(),
      calidadJuridica: r.calidadJuridica,
      horasContrato: Number(r.horasContrato) || 0,
      horasLibresRestantes: postR.horasLibresDocente,
      motivoPrincipal
    });
  }

  // Resumen global Antes vs Después (en minutos enteros para evitar error decimal)
  let minHolguraAntes = 0;
  let minHolguraDespues = 0;
  for (const r of receptores) {
    minHolguraAntes += Math.round((auditInicial.get(r.id)?.horasLibresDocente || 0) * 60);
    minHolguraDespues += Math.round((auditActual.get(r.id)?.horasLibresDocente || 0) * 60);
  }
  const minAbsorbidos = Math.max(0, minHolguraAntes - minHolguraDespues);

  let minLiberadosReasig = 0;
  for (const p of propuestas) {
    minLiberadosReasig += Math.round(p.horasLiberadasDonante * 60);
  }

  const horasContratoTotalEscuela = docentes.reduce((s, d) => s + (Number(d.horasContrato) || 0), 0);
  const horasContrataAntes = docentes.reduce((s, d) => {
    const f = fuentesPorDoc.get(d.id);
    if (!f) return s;
    const cal = (d.calidadJuridica || '').toUpperCase();
    const esCalContrata = cal === 'CONTRATA' || cal === 'REEMPLAZANTE';
    return s + (esCalContrata ? Number(d.horasContrato) || 0 : f.subvGenContrata + f.sepContrata + f.pieContrata);
  }, 0);

  const horasContrataReduciblesTotal = ajustesContratoSugeridos.reduce(
    (s, a) => s + a.horasContrataReducibles,
    0
  );
  const horasContrataProyectado = Math.max(0, Number((horasContrataAntes - horasContrataReduciblesTotal).toFixed(2)));
  const horasContratoProyectado = Math.max(0, Number((horasContratoTotalEscuela - horasContrataReduciblesTotal).toFixed(2)));

  const porcentajeContrataActual =
    horasContratoTotalEscuela > 0
      ? Math.round((horasContrataAntes / horasContratoTotalEscuela) * 1000) / 10
      : 0;
  const porcentajeContrataProyectado =
    horasContratoProyectado > 0
      ? Math.round((horasContrataProyectado / horasContratoProyectado) * 1000) / 10
      : 0;

  return {
    propuestas,
    ajustesContratoSugeridos,
    holgurasNoAbsorbibles,
    resumen: {
      totalPropuestas: propuestas.length,
      holguraReceptoresAntes: Number((minHolguraAntes / 60).toFixed(2)),
      holguraReceptoresDespues: Number((minHolguraDespues / 60).toFixed(2)),
      horasAbsorbidasReceptores: Number((minAbsorbidos / 60).toFixed(2)),
      horasContrataLiberadasPorReasignacion: Number((minLiberadosReasig / 60).toFixed(2)),
      horasContrataReduciblesTotal: Number(horasContrataReduciblesTotal.toFixed(2)),
      contratosContrataLiberadosCompletos: ajustesContratoSugeridos.filter(a => a.liberaContratoCompleto).length,
      horasContratoTotalEscuela,
      horasContrataAntes: Number(horasContrataAntes.toFixed(2)),
      horasContrataProyectado,
      porcentajeContrataActual,
      porcentajeContrataProyectado
    }
  };
}
