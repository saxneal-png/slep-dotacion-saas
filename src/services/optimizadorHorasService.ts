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
  EvaluacionTopeTerritorialDocente,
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
  saneaExcesoTerritorialDonante: boolean;
  donanteHorasTotalesSlep?: number;
  donanteExceso44h?: number;
  donanteOtrasEscuelas?: { nombreColegio: string; horasContrato: number }[];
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
  excedeLimite44hAntes: boolean;
  excesoHorasAntes: number;
  horasTotalesSlepAntes: number;
  horasTotalesSlepProyectado: number;
  saneaExceso44h: boolean;
  otrasEscuelas: { nombreColegio: string; horasContrato: number }[];
}

export type TipoBloqueoHolgura =
  | 'EXCESO_44H'
  | 'SOBREASIGNADO_OTRA_ESCUELA'
  | 'ART_69_TERRITORIAL'
  | 'SIN_CALCE';

export interface HolguraNoAbsorbibleDetalle {
  docenteId: string;
  nombreCompleto: string;
  calidadJuridica: string;
  horasContrato: number;
  horasLibresRestantes: number;
  motivoPrincipal: string;
  tipoBloqueo: TipoBloqueoHolgura;
  otrasEscuelas?: { nombreColegio: string; horasContrato: number; esSobreasignadoLocal?: boolean }[];
  horasTotalesSlep?: number;
  excesoHorasSlep?: number;
  margenDisponibleEnSlep?: number;
}

export interface ResumenOptimizacionHoras {
  totalPropuestas: number;
  holguraReceptoresAntes: number;
  holguraReceptoresDespues: number;
  horasAbsorbidasReceptores: number;
  holguraBloqueadaTerritorial: number;
  docentesBloqueadosTerritorialCount: number;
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
  todasLasAsignaciones?: AsignacionHoraria[];
  todosLosCursos?: CursoSae[];
  opciones?: OpcionesOptimizacionHoras;
}): PlanOptimizacionHorasResult {
  const {
    colegio,
    cursos,
    docentes,
    asignaciones,
    todosLosDocentes = [],
    todosLosColegios = [],
    todasLasAsignaciones,
    todosLosCursos = [],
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
  const evalTerrPorDoc = new Map<string, EvaluacionTopeTerritorialDocente>();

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
        todosLosColegios,
        todasLasAsignaciones,
        todosLosCursos
      });
      evalTerrPorDoc.set(doc.id, evalTerr);
    }
  }

  const calidadesReceptorPermitidas = new Set<string>(
    incluirPostulando ? ['TITULAR', 'POSTULANDO_A_TITULARIDAD'] : ['TITULAR']
  );

  // Separar receptores legalmente habilitados vs bloqueados por exceso >44h o sobreasignación en otra escuela
  const receptores: Docente[] = [];
  const receptoresBloqueadosTerritorial: Docente[] = [];
  for (const d of docentes) {
    if (!esDocenteOperable(d)) continue;
    if (!calidadesReceptorPermitidas.has((d.calidadJuridica || '').toUpperCase())) continue;
    const au = auditInicial.get(d.id);
    if (!au || au.horasLibresDocente <= 0 || au.estaSobreasignado) continue;
    const evalTerr = evalTerrPorDoc.get(d.id);
    if (evalTerr && (evalTerr.excedeLimite44h || evalTerr.tieneSobreasignacionEnOtraEscuela)) {
      receptoresBloqueadosTerritorial.push(d);
      continue;
    }
    receptores.push(d);
  }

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
          // Tope Artículo 69 multi-escuela (máx. 32 HA sumando todos los establecimientos SLEP)
          const evalTerrR = evalTerrPorDoc.get(receptor.id);
          if (receptor.aplicaArticulo69 || evalTerrR?.tieneArticulo69EnOtraEscuela) {
            const haTotalesSlep = (evalTerrR?.haDocenciaEfectivaOtrasEscuelas || 0) + postR.haDocenciaEfectiva;
            if (haTotalesSlep > 32) {
              continue;
            }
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

          const evalTerrD = evalTerrPorDoc.get(donante.id);
          const saneaExcesoTerritorialDonante = Boolean(
            evalTerrD?.excedeLimite44h && evalTerrD.excesoHoras > 0
          );

          const calRec = (receptor.calidadJuridica || '').toUpperCase();
          const score =
            (saneaExcesoTerritorialDonante ? 35 : 0) +
            (liberaContratoCompleto ? 40 : 0) +
            compatPuntaje * 0.4 +
            (calRec === 'TITULAR' ? 15 : 8) +
            horasLiberadasDonante * 2 +
            (yaImparteMismaAsignatura ? 10 : 0);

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

    const evalTerrD = evalTerrPorDoc.get(donante.id);
    const evalTerrR = evalTerrPorDoc.get(receptor.id);
    const saneaExcesoTerritorialDonante = Boolean(
      evalTerrD?.excedeLimite44h && evalTerrD.excesoHoras > 0
    );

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
      advertenciaTerritorial44h: Boolean(evalTerrR?.excedeLimite44h || evalTerrR?.tieneSobreasignacionEnOtraEscuela),
      saneaExcesoTerritorialDonante,
      donanteHorasTotalesSlep: evalTerrD?.horasTotalesSlep,
      donanteExceso44h: evalTerrD?.excesoHoras,
      donanteOtrasEscuelas: evalTerrD?.otrasEscuelas.map(o => ({
        nombreColegio: o.nombreColegio,
        horasContrato: o.horasContrato
      })),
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
    const evalTerrD = evalTerrPorDoc.get(donante.id);
    const horasOtras = evalTerrD?.horasOtrasEscuelas || 0;
    const horasTotalesSlepAntes = evalTerrD?.horasTotalesSlep ?? hContrato;
    const horasTotalesSlepProyectado = Number((nuevoContratoSugerido + horasOtras).toFixed(2));
    const excedeLimite44hAntes = Boolean(evalTerrD?.excedeLimite44h);
    const excesoHorasAntes = evalTerrD?.excesoHoras || 0;
    const saneaExceso44h = excedeLimite44hAntes && horasTotalesSlepProyectado <= 44;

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
      propuestaPieContrata: desgloseContrata.pie,
      excedeLimite44hAntes,
      excesoHorasAntes,
      horasTotalesSlepAntes,
      horasTotalesSlepProyectado,
      saneaExceso44h,
      otrasEscuelas: (evalTerrD?.otrasEscuelas || []).map(o => ({
        nombreColegio: o.nombreColegio,
        horasContrato: o.horasContrato
      }))
    });
  }

  ajustesContratoSugeridos.sort((a, b) => {
    if (a.saneaExceso44h !== b.saneaExceso44h) {
      return a.saneaExceso44h ? -1 : 1;
    }
    if (a.excedeLimite44hAntes !== b.excedeLimite44hAntes) {
      return a.excedeLimite44hAntes ? -1 : 1;
    }
    if (a.liberaContratoCompleto !== b.liberaContratoCompleto) {
      return a.liberaContratoCompleto ? -1 : 1;
    }
    return b.horasContrataReducibles - a.horasContrataReducibles;
  });

  // Calcular holguras bloqueadas territorialmente (>44h o sobreasignación en otra escuela) y holguras sin calce
  const holgurasNoAbsorbibles: HolguraNoAbsorbibleDetalle[] = [];
  let minHolguraBloqueadaTerritorial = 0;

  for (const r of receptoresBloqueadosTerritorial) {
    const au = auditInicial.get(r.id)!;
    const evalTerr = evalTerrPorDoc.get(r.id)!;
    minHolguraBloqueadaTerritorial += Math.round(au.horasLibresDocente * 60);

    const esExceso = evalTerr.excedeLimite44h;
    const tipoBloqueo: TipoBloqueoHolgura = esExceso ? 'EXCESO_44H' : 'SOBREASIGNADO_OTRA_ESCUELA';
    const motivoPrincipal = esExceso
      ? `Bloqueado por tope legal SLEP: suma ${evalTerr.horasTotalesSlep}h (+${evalTerr.excesoHoras}h sobre 44h)`
      : `Bloqueado por sobreasignación normativa en otro establecimiento SLEP`;

    holgurasNoAbsorbibles.push({
      docenteId: r.id,
      nombreCompleto: `${r.nombres} ${r.apellidos}`.trim(),
      calidadJuridica: r.calidadJuridica,
      horasContrato: Number(r.horasContrato) || 0,
      horasLibresRestantes: au.horasLibresDocente,
      motivoPrincipal,
      tipoBloqueo,
      otrasEscuelas: evalTerr.otrasEscuelas.map(o => ({
        nombreColegio: o.nombreColegio,
        horasContrato: o.horasContrato,
        esSobreasignadoLocal: o.esSobreasignadoLocal
      })),
      horasTotalesSlep: evalTerr.horasTotalesSlep,
      excesoHorasSlep: evalTerr.excesoHoras,
      margenDisponibleEnSlep: evalTerr.margenDisponibleEnSlep
    });
  }

  for (const r of receptores) {
    const postR = auditActual.get(r.id)!;
    if (postR.horasLibresDocente <= 0) continue;

    const evalTerr = evalTerrPorDoc.get(r.id);
    let motivoPrincipal = 'Sin asignaciones compatibles en docentes a Contrata';
    let tipoBloqueo: TipoBloqueoHolgura = 'SIN_CALCE';

    if (
      (r.aplicaArticulo69 || evalTerr?.tieneArticulo69EnOtraEscuela) &&
      (evalTerr?.haDocenciaEfectivaOtrasEscuelas || 0) + postR.haDocenciaEfectiva >= 30
    ) {
      tipoBloqueo = (evalTerr?.haDocenciaEfectivaOtrasEscuelas || 0) > 0 ? 'ART_69_TERRITORIAL' : 'SIN_CALCE';
      motivoPrincipal =
        (evalTerr?.haDocenciaEfectivaOtrasEscuelas || 0) > 0
          ? `Tope Artículo 69 multi-escuela cercano o alcanzado (${(evalTerr?.haDocenciaEfectivaOtrasEscuelas || 0) + postR.haDocenciaEfectiva} / 32 HA)`
          : 'Tope Artículo 69 cercano o alcanzado (máx. 32 HA lectivas)';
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
      motivoPrincipal,
      tipoBloqueo,
      otrasEscuelas: evalTerr?.esMultiEscuela
        ? evalTerr.otrasEscuelas.map(o => ({
            nombreColegio: o.nombreColegio,
            horasContrato: o.horasContrato,
            esSobreasignadoLocal: o.esSobreasignadoLocal
          }))
        : undefined,
      horasTotalesSlep: evalTerr?.esMultiEscuela ? evalTerr.horasTotalesSlep : undefined,
      excesoHorasSlep: evalTerr?.esMultiEscuela ? evalTerr.excesoHoras : undefined,
      margenDisponibleEnSlep: evalTerr?.esMultiEscuela ? evalTerr.margenDisponibleEnSlep : undefined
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
      holguraBloqueadaTerritorial: Number((minHolguraBloqueadaTerritorial / 60).toFixed(2)),
      docentesBloqueadosTerritorialCount: receptoresBloqueadosTerritorial.length,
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
