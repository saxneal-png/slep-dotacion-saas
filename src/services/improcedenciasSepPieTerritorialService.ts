import {
  Establecimiento,
  CursoSae,
  Docente,
  AsignacionHoraria
} from '../types';
import {
  auditarCargaDocenteIntegral,
  esAsignacionTrabajoColaborativo,
  esExentoImprocedenciaPieEspecial
} from './auditoriaDocenteService';

export type FuenteImprocedenciaSepPie = 'SEP' | 'PIE' | 'SEP_Y_PIE';

export interface CasoImprocedenciaDocente {
  docenteId: string;
  rbd: string;
  establecimientoNombre: string;
  comuna: string;
  run: string;
  nombreDocente: string;
  estamento: string;
  calidadJuridica: string;
  horasContrato: number;
  horasSubvGenContrato: number;
  horasSepContrato: number;
  horasPieContrato: number;
  haPlanEstudioTitular: number;
  reqSubvGenHoras: number;
  horasImprocedentes: number;
  fuenteAfectada: FuenteImprocedenciaSepPie;
  cursosAfectados: string[];
}

export interface ResumenImprocedenciaColegio {
  rbd: string;
  nombre: string;
  comuna: string;
  totalDocentesEvaluados: number;
  docentesImprocedentesCount: number;
  horasImprocedentesTotal: number;
  horasImprocedentesSep: number;
  horasImprocedentesPie: number;
  horasImprocedentesMixto: number;
  casos: CasoImprocedenciaDocente[];
}

export interface ResumenImprocedenciasTerritorio {
  colegios: ResumenImprocedenciaColegio[];
  casos: CasoImprocedenciaDocente[];
  totales: {
    totalColegiosEvaluados: number;
    totalColegiosConImprocedencia: number;
    totalDocentesImprocedentes: number;
    totalHorasImprocedentes: number;
    casosSoloSep: number;
    casosSoloPie: number;
    casosMixtoSepPie: number;
    horasSoloSep: number;
    horasSoloPie: number;
    horasMixtoSepPie: number;
  };
}

function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function esAsigCurricularTitular(a: AsignacionHoraria): boolean {
  const esCoDoc = Boolean(
    a.esCoDocencia ||
      a.esCoDocenciaParvularia ||
      a.esAgrupacionFlexible ||
      a.tipoApoyo === 'CO_DOCENCIA' ||
      a.tipoApoyo === 'AGRUPACION_FLEXIBLE' ||
      a.tipoApoyo === 'REFUERZO_AULA' ||
      a.tipoApoyo === 'APOYO_DOCENTE' ||
      (a.tipoApoyo && /co-?docencia|aula\s+de\s+recurso|apoyo\s+pie|decreto\s*170/i.test(a.tipoApoyo)) ||
      (a.asignatura && /apoyo\s+pie\s*-?\s*co-?docencia|aula\s+de\s+recursos/i.test(a.asignatura))
  );
  const esTallerSep = Boolean(a.esTallerSep || a.tipoApoyo === 'TALLER_SEP');
  return !esCoDoc && !esTallerSep && !esAsignacionTrabajoColaborativo(a);
}

/**
 * Audita a nivel territorial los casos de improcedencia financiera SEP/PIE:
 * docentes con carga curricular regular (Plan de Estudio / JEC) que supera sus horas
 * de Subvención General contratadas y termina siendo cubierta con fondos SEP o PIE.
 */
export function calcularImprocedenciasSepPieTerritorio(params: {
  colegios: Establecimiento[];
  cursos: CursoSae[];
  docentes: Docente[];
  asignaciones: AsignacionHoraria[];
}): ResumenImprocedenciasTerritorio {
  const { colegios, cursos, docentes, asignaciones } = params;

  const colegiosResultado: ResumenImprocedenciaColegio[] = [];
  const todosLosCasos: CasoImprocedenciaDocente[] = [];

  let totalColegiosConImprocedencia = 0;
  let totalDocentesImprocedentes = 0;
  let totalHorasImprocedentes = 0;
  let casosSoloSep = 0;
  let casosSoloPie = 0;
  let casosMixtoSepPie = 0;
  let horasSoloSep = 0;
  let horasSoloPie = 0;
  let horasMixtoSepPie = 0;

  for (const col of colegios) {
    const cursosCol = cursos.filter(c => c.rbd === col.rbd);
    const cursosMap = new Map(cursosCol.map(c => [c.id, c]));
    const docentesCol = docentes.filter(d => d.rbd === col.rbd);
    const asigsCol = asignaciones.filter(a => a.rbd === col.rbd);

    const casosCol: CasoImprocedenciaDocente[] = [];
    let horasImpCol = 0;
    let horasSepCol = 0;
    let horasPieCol = 0;
    let horasMixCol = 0;

    for (const doc of docentesCol) {
      const docenteAsigs = asigsCol.filter(a => a.docenteId === doc.id);
      const coDocenteAsigs = asigsCol.filter(a => a.coDocenteId === doc.id && a.tieneCoDocente);
      const audit = auditarCargaDocenteIntegral(
        doc,
        docenteAsigs,
        coDocenteAsigs,
        cursosMap,
        Number(col.porcentajePrioritarios || 0)
      );

      if (!audit.esImprocedenteFinanciamientoSepPie || audit.deficitSubvencionGeneral <= 0) {
        continue;
      }

      const hSubvGen =
        (Number(doc.horasSubvencionGeneralTitular) || 0) + (Number(doc.horasSubvencionGeneralContrata) || 0);
      const hSep = (Number(doc.horasSepTitular) || 0) + (Number(doc.horasSepContrata) || 0);
      const hPie = (Number(doc.horasPieTitular) || 0) + (Number(doc.horasPieContrata) || 0);

      const fuenteAfectada: FuenteImprocedenciaSepPie =
        hSep > 0 && hPie > 0 ? 'SEP_Y_PIE' : hSep > 0 ? 'SEP' : 'PIE';

      const cursosAfectados = docenteAsigs
        .filter(a => esAsigCurricularTitular(a) && !esExentoImprocedenciaPieEspecial(doc, cursosMap.get(a.cursoId)))
        .map(a => {
          const c = cursosMap.get(a.cursoId);
          const cursoLabel = c ? `${c.nivel} ${c.letra}` : 'General';
          return `${cursoLabel} (${a.asignatura} · ${Number(a.horasPedagogicasAula || 0)} HA)`;
        });

      const horasImp = round2(audit.deficitSubvencionGeneral);
      const caso: CasoImprocedenciaDocente = {
        docenteId: doc.id,
        rbd: col.rbd,
        establecimientoNombre: col.nombre,
        comuna: col.comuna,
        run: doc.run,
        nombreDocente: `${doc.nombres} ${doc.apellidos}`.trim(),
        estamento: doc.estamento || 'DOCENTE_AULA',
        calidadJuridica: doc.calidadJuridica || 'CONTRATA',
        horasContrato: Number(doc.horasContrato || 0),
        horasSubvGenContrato: round2(hSubvGen),
        horasSepContrato: round2(hSep),
        horasPieContrato: round2(hPie),
        haPlanEstudioTitular: round2(audit.pedCurricularTitular),
        reqSubvGenHoras: round2(audit.reqSubvGenDoc),
        horasImprocedentes: horasImp,
        fuenteAfectada,
        cursosAfectados
      };

      casosCol.push(caso);
      todosLosCasos.push(caso);

      horasImpCol = round2(horasImpCol + horasImp);
      if (fuenteAfectada === 'SEP') {
        horasSepCol = round2(horasSepCol + horasImp);
        casosSoloSep++;
        horasSoloSep = round2(horasSoloSep + horasImp);
      } else if (fuenteAfectada === 'PIE') {
        horasPieCol = round2(horasPieCol + horasImp);
        casosSoloPie++;
        horasSoloPie = round2(horasSoloPie + horasImp);
      } else {
        horasMixCol = round2(horasMixCol + horasImp);
        casosMixtoSepPie++;
        horasMixtoSepPie = round2(horasMixtoSepPie + horasImp);
      }
    }

    if (casosCol.length > 0) {
      totalColegiosConImprocedencia++;
      totalDocentesImprocedentes += casosCol.length;
      totalHorasImprocedentes = round2(totalHorasImprocedentes + horasImpCol);
    }

    casosCol.sort((a, b) => b.horasImprocedentes - a.horasImprocedentes);

    colegiosResultado.push({
      rbd: col.rbd,
      nombre: col.nombre,
      comuna: col.comuna,
      totalDocentesEvaluados: docentesCol.length,
      docentesImprocedentesCount: casosCol.length,
      horasImprocedentesTotal: horasImpCol,
      horasImprocedentesSep: horasSepCol,
      horasImprocedentesPie: horasPieCol,
      horasImprocedentesMixto: horasMixCol,
      casos: casosCol
    });
  }

  colegiosResultado.sort((a, b) => {
    if (b.horasImprocedentesTotal !== a.horasImprocedentesTotal) {
      return b.horasImprocedentesTotal - a.horasImprocedentesTotal;
    }
    return a.nombre.localeCompare(b.nombre);
  });

  todosLosCasos.sort((a, b) => b.horasImprocedentes - a.horasImprocedentes);

  return {
    colegios: colegiosResultado,
    casos: todosLosCasos,
    totales: {
      totalColegiosEvaluados: colegiosResultado.length,
      totalColegiosConImprocedencia,
      totalDocentesImprocedentes,
      totalHorasImprocedentes,
      casosSoloSep,
      casosSoloPie,
      casosMixtoSepPie,
      horasSoloSep,
      horasSoloPie,
      horasMixtoSepPie
    }
  };
}
