import { Docente, Establecimiento } from '../../types';
import { esVacanteCargoDocente } from '../../services/movilidadTerritorialService';
import { ResumenAsignaturasVacante, inferirFuenteVacante } from './movilidadHelpers';

export type ModoAgrupacionVacantes =
  | 'NINGUNA'
  | 'ASIGNATURA_MODULO'
  | 'ASIGNATURA_COMUNA'
  | 'COMUNA'
  | 'ESTABLECIMIENTO'
  | 'FUENTE';

export interface GrupoVacantesBolsa {
  clave: string;
  titulo: string;
  subtitulo: string;
  vacantes: Docente[];
  totalHoras: number;
  totalEstablecimientos: number;
  comunas: string[];
  sugerenciaPaquete: {
    tipo: 'UNICA' | 'COMBINABLE_44H' | 'EXCEDE_44H';
    etiqueta: string;
    horasRestantes44: number;
    docentesEquivalentes: number;
  };
}

export interface EvaluacionPaqueteHoras {
  cantidad: number;
  totalHoras: number;
  horasDisponiblesHasta44: number;
  excede44h: boolean;
  establecimientosDistintos: number;
  comunasDistintas: string[];
  requiereItinerancia: boolean;
  fuentes: string[];
  textoResumen: string;
}

function normalizarClaveTexto(texto: string): string {
  return String(texto || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function tieneDiacriticos(texto: string): boolean {
  return /[\u0300-\u036f]/.test(texto.normalize('NFD'));
}

export function resolverAsignaturaOModuloVacante(
  v: Docente,
  resumen?: ResumenAsignaturasVacante
): string {
  if (v.id.startsWith('vac_ast_')) {
    const cargo = (v.cargoInstitucional || v.asignaturaPrincipal || v.apellidos || 'Asistente').trim();
    return `Asistente: ${cargo}`;
  }
  if (esVacanteCargoDocente(v)) {
    const cargo = (v.cargoInstitucional || v.asignaturaPrincipal || v.apellidos || 'Cargo').trim();
    return `Cargo: ${cargo}`;
  }
  const directa = resumen?.directas?.[0]?.asignatura?.trim();
  const deficit = resumen?.deficitEstablecimiento?.[0]?.asignatura?.trim();
  return (
    v.asignaturaPrincipal?.trim() ||
    directa ||
    deficit ||
    v.apellidos?.trim() ||
    'Sin asignatura'
  );
}

const ETIQUETA_FUENTE: Record<'SUBVENCION_GENERAL' | 'SEP' | 'PIE', string> = {
  SUBVENCION_GENERAL: 'Subvención General',
  SEP: 'SEP',
  PIE: 'PIE (Dto. 170)'
};

export function agruparVacantesBolsa(params: {
  vacantes: Docente[];
  modo: ModoAgrupacionVacantes;
  colegiosByRbd: Map<string, Establecimiento>;
  asignaturasPorCubrirPorVacante?: Map<string, ResumenAsignaturasVacante>;
}): GrupoVacantesBolsa[] {
  const { vacantes, modo, colegiosByRbd, asignaturasPorCubrirPorVacante } = params;
  if (modo === 'NINGUNA' || vacantes.length === 0) return [];

  const mapa = new Map<
    string,
    {
      titulo: string;
      subtitulo: string;
      vacantes: Docente[];
    }
  >();

  for (const v of vacantes) {
    const est = colegiosByRbd.get(v.rbd);
    const comuna = est?.comuna?.trim() || 'Sin comuna';
    const nombreEst = est?.nombre?.trim() || `RBD ${v.rbd}`;
    const resumen = asignaturasPorCubrirPorVacante?.get(v.id);
    const asigModulo = resolverAsignaturaOModuloVacante(v, resumen);
    const fuente = inferirFuenteVacante(v);

    let clave = '';
    let titulo = '';
    let subtitulo = '';

    if (modo === 'ASIGNATURA_MODULO') {
      clave = normalizarClaveTexto(asigModulo);
      titulo = asigModulo;
      subtitulo = 'Agrupado por asignatura / módulo';
    } else if (modo === 'ASIGNATURA_COMUNA') {
      clave = `${normalizarClaveTexto(asigModulo)}__${normalizarClaveTexto(comuna)}`;
      titulo = `${asigModulo} · ${comuna}`;
      subtitulo = `Comuna de ${comuna}`;
    } else if (modo === 'COMUNA') {
      clave = normalizarClaveTexto(comuna);
      titulo = comuna;
      subtitulo = 'Vacantes en la comuna';
    } else if (modo === 'ESTABLECIMIENTO') {
      clave = `rbd_${v.rbd}`;
      titulo = nombreEst;
      subtitulo = `RBD ${v.rbd} · ${comuna}`;
    } else {
      clave = fuente;
      titulo = ETIQUETA_FUENTE[fuente];
      subtitulo = 'Agrupado por fuente de financiamiento';
    }

    const existente = mapa.get(clave);
    if (!existente) {
      mapa.set(clave, { titulo, subtitulo, vacantes: [v] });
    } else {
      existente.vacantes.push(v);
      // Preservar etiqueta con tildes si la existente no las tenía
      if (
        (modo === 'ASIGNATURA_MODULO' || modo === 'COMUNA') &&
        !tieneDiacriticos(existente.titulo) &&
        tieneDiacriticos(titulo)
      ) {
        existente.titulo = titulo;
      }
    }
  }

  const grupos: GrupoVacantesBolsa[] = [];
  for (const [clave, g] of mapa.entries()) {
    const totalHoras = g.vacantes.reduce((s, item) => s + Number(item.horasContrato || 0), 0);
    const rbds = new Set(g.vacantes.map(item => item.rbd));
    const comunasSet = new Set<string>();
    for (const item of g.vacantes) {
      const com = colegiosByRbd.get(item.rbd)?.comuna?.trim();
      if (com) comunasSet.add(com);
    }
    const comunas = Array.from(comunasSet).sort((a, b) => a.localeCompare(b, 'es'));

    let sugerenciaPaquete: GrupoVacantesBolsa['sugerenciaPaquete'];
    if (g.vacantes.length === 1) {
      sugerenciaPaquete = {
        tipo: 'UNICA',
        etiqueta: `1 vacante · ${totalHoras}h`,
        horasRestantes44: Math.max(0, 44 - totalHoras),
        docentesEquivalentes: 1
      };
    } else if (totalHoras <= 44) {
      sugerenciaPaquete = {
        tipo: 'COMBINABLE_44H',
        etiqueta: `Paquete viable: ${totalHoras}h / 44h`,
        horasRestantes44: 44 - totalHoras,
        docentesEquivalentes: 1
      };
    } else {
      const docsEq = Math.ceil(totalHoras / 44);
      sugerenciaPaquete = {
        tipo: 'EXCEDE_44H',
        etiqueta: `${totalHoras}h ≈ ${docsEq} doc.`,
        horasRestantes44: 0,
        docentesEquivalentes: docsEq
      };
    }

    grupos.push({
      clave,
      titulo: g.titulo,
      subtitulo: g.subtitulo,
      vacantes: g.vacantes,
      totalHoras,
      totalEstablecimientos: rbds.size,
      comunas,
      sugerenciaPaquete
    });
  }

  grupos.sort((a, b) => {
    if (b.totalHoras !== a.totalHoras) return b.totalHoras - a.totalHoras;
    return a.titulo.localeCompare(b.titulo, 'es');
  });

  return grupos;
}

export function evaluarPaqueteHorasSeleccionado(
  vacantes: Docente[],
  colegiosByRbd: Map<string, Establecimiento>
): EvaluacionPaqueteHoras {
  const totalHoras = vacantes.reduce((s, v) => s + Number(v.horasContrato || 0), 0);
  const rbds = new Set(vacantes.map(v => v.rbd));
  const comunasSet = new Set<string>();
  const fuentesSet = new Set<string>();

  const lineas = vacantes.map(v => {
    const est = colegiosByRbd.get(v.rbd);
    const com = est?.comuna?.trim() || 'Sin comuna';
    comunasSet.add(com);
    const f = inferirFuenteVacante(v);
    fuentesSet.add(f === 'SUBVENCION_GENERAL' ? 'Subv. General' : f);
    const asig = resolverAsignaturaOModuloVacante(v);
    return `- ${asig} (${v.horasContrato}h, ${f === 'SUBVENCION_GENERAL' ? 'Subv. Gral' : f}) · ${est?.nombre || `RBD ${v.rbd}`} [${com}] (${v.run})`;
  });

  const comunasDistintas = Array.from(comunasSet).sort((a, b) => a.localeCompare(b, 'es'));
  const textoResumen =
    vacantes.length === 0
      ? ''
      : [
          `Paquete de Horas (${vacantes.length} vacante(s) · Total: ${totalHoras}h / 44h):`,
          ...lineas
        ].join('\n');

  return {
    cantidad: vacantes.length,
    totalHoras,
    horasDisponiblesHasta44: Math.max(0, 44 - totalHoras),
    excede44h: totalHoras > 44,
    establecimientosDistintos: rbds.size,
    comunasDistintas,
    requiereItinerancia: rbds.size > 1,
    fuentes: Array.from(fuentesSet),
    textoResumen
  };
}
