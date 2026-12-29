import type { Establecimiento } from '../../types';
import { SLEP_VALLE_DIGUILLIN_SCHOOLS, resolveCanonicalRbd } from '../../data/slepSchoolsCatalog';

export interface SchoolMatchResult {
  rbdResuelto: string | null;
  nombreCatalogo: string | null;
  comuna: string | null;
  confianza: number;
  metodo: 'EXACTO' | 'ALIAS' | 'DIFUSO' | 'MANUAL' | 'PENDIENTE';
  candidatosSugeridos: { rbd: string; nombre: string; similitud: number }[];
}

/**
 * Diccionario explícito de aliases (normalizados) para nombres de centros de costo RR. HH.
 * que puedan variar respecto al catálogo oficial de RBD.
 */
export const SCHOOL_NAME_ALIASES: Record<string, string> = {
  'ESCUELA BASICA ARTURO MUTIZABAL SOTOMAYOR': '3672',
  'ESC BASICA ARTURO MUTIZABAL SOTOMAYOR': '3672',
  'ESCUELA BASICA REYES DE ESPANA': '3670',
  'ESCUELA BASICA ROSITA OHIGGINS RIQUELME': '3669',
  'LICEO LIBERTADOR BERNARDO OHIGGINS RIQUELME': '3657',
  'ESCUELA CASTILLITO ESPERANZA': '34612',
  'JARDIN CASTILLITO ESPERANZA': '34612',
  'SALA CUNA Y JARDIN INFANTIL RIOS DEL SUR 2': '36646'
};

const STOP_WORDS_SCHOOL = new Set([
  'ESCUELA',
  'ESC',
  'BASICA',
  'LICEO',
  'COLEGIO',
  'POLIVALENTE',
  'BICENTENARIO',
  'DE',
  'LA',
  'EL',
  'LOS',
  'LAS',
  'DEL',
  'Y',
  'EXCELENCIA'
]);

/**
 * Normaliza un nombre de establecimiento: mayúsculas, sin tildes, sin signos de puntuación,
 * expande abreviatura ESC. -> ESCUELA, colapsa espacios.
 */
export function normalizarNombreEstablecimiento(raw: string): string {
  if (!raw) return '';
  return raw
    .toUpperCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\bESC\.\s*/g, 'ESCUELA ')
    .replace(/\bESC\s+/g, 'ESCUELA ')
    .replace(/[^A-Z0-9 ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenizarSignificativos(norm: string): string[] {
  const tokens = norm.split(' ').filter(Boolean);
  const sig = tokens.filter(t => !STOP_WORDS_SCHOOL.has(t));
  return sig.length > 0 ? sig : tokens;
}

/**
 * Similitud de Dice sobre bigramas de caracteres (0 a 1).
 */
function diceBigramas(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (a.length < 2 || b.length < 2) return 0;

  const bigramsA = new Map<string, number>();
  for (let i = 0; i < a.length - 1; i++) {
    const bg = a.slice(i, i + 2);
    bigramsA.set(bg, (bigramsA.get(bg) || 0) + 1);
  }
  let inter = 0;
  for (let i = 0; i < b.length - 1; i++) {
    const bg = b.slice(i, i + 2);
    const count = bigramsA.get(bg) || 0;
    if (count > 0) {
      inter++;
      bigramsA.set(bg, count - 1);
    }
  }
  return (2 * inter) / (a.length - 1 + (b.length - 1));
}

function similitudColegios(normA: string, normB: string): number {
  if (normA === normB) return 1;
  const diceFull = diceBigramas(normA, normB);
  const tokA = new Set(tokenizarSignificativos(normA));
  const tokB = new Set(tokenizarSignificativos(normB));
  if (tokA.size === 0 || tokB.size === 0) return diceFull;

  let overlap = 0;
  for (const t of tokA) {
    if (tokB.has(t)) overlap++;
  }
  const diceTok = (2 * overlap) / (tokA.size + tokB.size);
  return Math.round((diceFull * 0.45 + diceTok * 0.55) * 1000) / 1000;
}

export interface CatalogoEscuelaIndexado {
  porRbd: Map<string, { rbd: string; nombre: string; comuna: string; tipo: string; norm: string }>;
  porNombreNorm: Map<string, { rbd: string; nombre: string; comuna: string; tipo: string; norm: string }>;
  lista: { rbd: string; nombre: string; comuna: string; tipo: string; norm: string }[];
}

export function construirIndiceEstablecimientos(establecimientos: Establecimiento[]): CatalogoEscuelaIndexado {
  const porRbd = new Map<string, { rbd: string; nombre: string; comuna: string; tipo: string; norm: string }>();
  const porNombreNorm = new Map<string, { rbd: string; nombre: string; comuna: string; tipo: string; norm: string }>();

  // Base desde catálogo oficial
  for (const c of SLEP_VALLE_DIGUILLIN_SCHOOLS) {
    const rbd = resolveCanonicalRbd(c.rbd);
    const entry = {
      rbd,
      nombre: c.nombre,
      comuna: c.comuna,
      tipo: c.tipo,
      norm: normalizarNombreEstablecimiento(c.nombre)
    };
    porRbd.set(rbd, entry);
    porNombreNorm.set(entry.norm, entry);
  }

  // Sobreescribir / enriquecer con establecimientos vivos de Supabase
  for (const est of establecimientos) {
    const rbd = resolveCanonicalRbd(est.rbd);
    if (!rbd) continue;
    const prev = porRbd.get(rbd);
    const entry = {
      rbd,
      nombre: est.nombre || prev?.nombre || rbd,
      comuna: est.comuna || prev?.comuna || '',
      tipo: est.tipo || prev?.tipo || 'ESCUELA',
      norm: normalizarNombreEstablecimiento(est.nombre || prev?.nombre || '')
    };
    porRbd.set(rbd, entry);
    if (entry.norm) porNombreNorm.set(entry.norm, entry);
  }

  return {
    porRbd,
    porNombreNorm,
    lista: Array.from(porRbd.values())
  };
}

/**
 * Resuelve un nombre de centro de costo de Excel hacia un RBD del catálogo.
 * Umbral conservador para coincidencia difusa: >= 0.88 con margen >= 0.06 sobre el 2do candidato.
 */
export function resolverNombreColegio(
  centroCostoRaw: string,
  indice: CatalogoEscuelaIndexado,
  manualOverrides?: Record<string, string>
): SchoolMatchResult {
  const raw = (centroCostoRaw || '').trim();
  const norm = normalizarNombreEstablecimiento(raw);

  if (!raw || norm === 'SIN ASIGNAR' || norm === 'NA' || norm === 'NN') {
    return {
      rbdResuelto: null,
      nombreCatalogo: null,
      comuna: null,
      confianza: 0,
      metodo: 'PENDIENTE',
      candidatosSugeridos: []
    };
  }

  // 1. Mapeo manual explícito
  if (manualOverrides) {
    const manualRbd = manualOverrides[raw] || manualOverrides[norm];
    if (manualRbd) {
      const target = indice.porRbd.get(resolveCanonicalRbd(manualRbd));
      if (target) {
        return {
          rbdResuelto: target.rbd,
          nombreCatalogo: target.nombre,
          comuna: target.comuna,
          confianza: 1,
          metodo: 'MANUAL',
          candidatosSugeridos: [{ rbd: target.rbd, nombre: target.nombre, similitud: 1 }]
        };
      }
    }
  }

  // 2. Coincidencia exacta normalizada
  const exact = indice.porNombreNorm.get(norm);
  if (exact) {
    return {
      rbdResuelto: exact.rbd,
      nombreCatalogo: exact.nombre,
      comuna: exact.comuna,
      confianza: 1,
      metodo: 'EXACTO',
      candidatosSugeridos: [{ rbd: exact.rbd, nombre: exact.nombre, similitud: 1 }]
    };
  }

  // 3. Alias explícito
  const aliasRbd = SCHOOL_NAME_ALIASES[norm];
  if (aliasRbd) {
    const target = indice.porRbd.get(resolveCanonicalRbd(aliasRbd));
    if (target) {
      return {
        rbdResuelto: target.rbd,
        nombreCatalogo: target.nombre,
        comuna: target.comuna,
        confianza: 0.99,
        metodo: 'ALIAS',
        candidatosSugeridos: [{ rbd: target.rbd, nombre: target.nombre, similitud: 0.99 }]
      };
    }
  }

  // 4. Coincidencia difusa conservadora
  const scored = indice.lista
    .map(item => ({
      rbd: item.rbd,
      nombre: item.nombre,
      comuna: item.comuna,
      similitud: similitudColegios(norm, item.norm)
    }))
    .sort((a, b) => b.similitud - a.similitud)
    .slice(0, 3);

  const top = scored[0];
  const second = scored[1];
  const margen = second ? top.similitud - second.similitud : 1;

  if (top && top.similitud >= 0.88 && margen >= 0.06) {
    return {
      rbdResuelto: top.rbd,
      nombreCatalogo: top.nombre,
      comuna: top.comuna,
      confianza: top.similitud,
      metodo: 'DIFUSO',
      candidatosSugeridos: scored.map(({ rbd, nombre, similitud }) => ({ rbd, nombre, similitud }))
    };
  }

  return {
    rbdResuelto: null,
    nombreCatalogo: null,
    comuna: null,
    confianza: top ? top.similitud : 0,
    metodo: 'PENDIENTE',
    candidatosSugeridos: scored.map(({ rbd, nombre, similitud }) => ({ rbd, nombre, similitud }))
  };
}
