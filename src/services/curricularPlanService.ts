import {
  AsignacionHoraria,
  CursoSae,
  Docente,
  Establecimiento,
  PlanEstudioCurricular
} from '../types';
import {
  CATALOGO_PLAN_COMUN_ELECTIVO_3_4,
  CATALOGO_PROFUNDIZACION_HC_27,
  PLANES_MINEDUC,
  PlanEstudioNivel,
  AmbitoCurricular,
  obtenerPlanPorCurso,
  resolverCodigoYAmbitoAsignatura,
  esNivelParvulario,
  calcularDotacionParvulariaCurso,
  ResultadoDotacionParvulariaCurso
} from '@slep/mineduc-engine';
import {
  auditarCargaDocenteIntegral,
  calcularHorasFueraAulaDocente,
  esDocenteEducadoraParvulos
} from './auditoriaDocenteService';

export interface InfoPlanResuelto {
  asignaturas: { nombre: string; horas: number; caracter?: string }[];
  horasLibreDisposicion: number;
  esJec: boolean;
  talleresJecPredefinidos: { nombre: string; horas?: number }[];
  nombrePlan: string;
  categoria?: string;
  totalHorasPlan?: number;
  esPersonalizadoBd?: boolean;
}

export interface DisponibilidadAsignatura {
  nombre: string;
  horasPlan: number;
  horasAsignadas: number;
  horasDisponibles: number;
  estado: 'DISPONIBLE' | 'CUBIERTA' | 'EXCEDIDA';
  caracter?: string;
  horasCompensadasLibreDisposicion?: number;
}

/**
 * Detecta modalidad EPJA (Adultos D.S. N° 10/2022 y D.S. N° 452/2013).
 * Los cursos EPJA jamás poseen régimen JEC ni horas de Libre Disposición JEC.
 */
export function esCursoModalidadEpja(
  curso?: CursoSae | null,
  infoPlan?: { nombrePlan?: string; categoria?: string } | null
): boolean {
  if (!curso && !infoPlan) return false;
  if (infoPlan?.categoria === 'EPJA') return true;
  const txt = `${curso?.nivel || ''} ${infoPlan?.nombrePlan || ''}`
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  if (/\b(epja|adulto|adultos|tercera jornada|vespertin|nocturn)\b/i.test(txt)) return true;
  if (/\bnivel\s*[123]\b/i.test(txt) && !/\b(nt[12]|transicion|parvulo)\b/i.test(txt)) return true;
  if (txt.includes('formacion en oficios') || txt.includes('formacion en especialidades')) return true;
  return false;
}

/**
 * Detecta si el curso corresponde a 3° o 4° Año de Educación Media Regular (no EPJA).
 */
export function esCursoNivelMedio34(
  curso?: CursoSae | null,
  infoPlan?: { nombrePlan?: string; categoria?: string } | null
): boolean {
  if (!curso) return false;
  if (esCursoModalidadEpja(curso, infoPlan)) return false;
  if (/b[aá]sic[oa]|parvulari|k[ií]nder|transici[oó]n|nt[12]|sala\s*cuna/i.test(curso.nivel)) {
    return false;
  }
  return Boolean(
    /([34][°ºo]?\s*(medio|em|tp)|tercer[oa]?\s*(medio|em)|cuart[oa]?\s*(medio|em))/i.test(curso.nivel) ||
    (infoPlan?.nombrePlan && infoPlan.nombrePlan.toLowerCase().includes('medio') && /[34]/i.test(infoPlan.nombrePlan)) ||
    ((infoPlan?.categoria === 'MEDIA_HC' || infoPlan?.categoria === 'MEDIA_TP') && /[34]/i.test(infoPlan?.nombrePlan || ''))
  );
}

/**
 * Detecta si el curso corresponde a Educación Media Técnico-Profesional.
 */
export function esCursoModalidadTp(
  curso?: CursoSae | null,
  infoPlan?: { nombrePlan?: string; categoria?: string } | null,
  colegio?: Establecimiento | null
): boolean {
  if (!curso) return false;
  const esEpja = esCursoModalidadEpja(curso, infoPlan);
  return Boolean(
    /\btp\b/i.test(curso.nivel) ||
    /t[eé]cnico/i.test(curso.nivel) ||
    Boolean(curso.especialidadTp) ||
    infoPlan?.categoria === 'MEDIA_TP' ||
    (esEpja && /tp|t[eé]cnico|especialidad|oficio/i.test(`${curso.nivel} ${infoPlan?.nombrePlan || ''}`)) ||
    Boolean(colegio && /t[eé]cnico|industrial|comercial|polit[eé]cnico|agr[ií]cola/i.test(colegio.nombre) && /^[34]°?\s*medio/i.test(curso.nivel))
  );
}

/**
 * Detecta si un nombre corresponde a taller, reforzamiento, academia o libre disposición
 * (soportando singular y plural: taller / talleres, refuerzo / reforzamientos, etc.),
 * respetando las excepciones oficiales del currículum MINEDUC ("Taller de Literatura" y "Taller Laboral").
 */
export function esTextoTallerOLibreDisposicion(nombre: string): boolean {
  if (!nombre) return false;
  const n = nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const esOficialTaller = n.includes('taller de literatura') || n.includes('taller laboral');
  if (esOficialTaller) return false;
  return /\b(taller(?:es)?|reforzamientos?|refuerzos?|academias?|club(?:es)?|jec|libre\s+disposicion)\b/i.test(n);
}

/**
 * Single Source of Truth para resolver el Plan de Estudio efectivo de un curso,
 * priorizando el plan personalizado en BD (`curso.planEstudioId`), luego el motor MINEDUC.
 */
export function resolverPlanCurso(
  curso: CursoSae | null,
  planesDb: PlanEstudioCurricular[] = []
): InfoPlanResuelto {
  if (!curso) {
    return {
      asignaturas: [],
      horasLibreDisposicion: 0,
      esJec: false,
      talleresJecPredefinidos: [],
      nombrePlan: 'Sin curso',
      totalHorasPlan: 0
    };
  }

  const esNivelEpja = esCursoModalidadEpja(curso, null);
  const esJec = !esNivelEpja && curso.regimen === 'JEC';
  const talleresCurso = esNivelEpja ? [] : (curso.talleresJec || []);

  const planesAplicables = planesDb.filter(p => !p.rbd || p.rbd === curso.rbd);

  // 1. Plan de estudio personalizado asignado en BD (por ID o por coincidencia escuela + nivel + régimen)
  if (planesAplicables.length > 0) {
    const regimenObjetivo = esNivelEpja ? 'JEC' : curso.regimen;
    const planPorId = curso.planEstudioId
      ? (planesAplicables.find(p => p.id === curso.planEstudioId && p.rbd === curso.rbd) ||
         planesAplicables.find(p => p.id === curso.planEstudioId))
      : undefined;
    const planPorEscuelaNivel = !planPorId
      ? planesAplicables.find(
          p =>
            p.rbd === curso.rbd &&
            p.nivel.trim().toLowerCase() === curso.nivel.trim().toLowerCase() &&
            p.regimen === regimenObjetivo
        )
      : undefined;
    const planDb = planPorId || planPorEscuelaNivel;
    if (planDb && planDb.asignaturas && planDb.asignaturas.length > 0) {
      const esPlanEpja = esNivelEpja || planDb.categoria === 'EPJA' || esCursoModalidadEpja(curso, { nombrePlan: planDb.nivel, categoria: planDb.categoria });
      const esJecReal = !esPlanEpja && (planDb.regimen === 'JEC' || esJec);
      const librePlan = esPlanEpja ? 0 : (planDb.horasLibreDisposicion ?? (esJecReal ? 6 : 0));
      const sumaBase = planDb.asignaturas.reduce((s, a) => s + (Number(a.horasSemanales) || 0), 0);
      return {
        asignaturas: planDb.asignaturas.map(a => ({
          nombre: a.nombre,
          horas: Number(a.horasSemanales) || 2,
          caracter: a.caracter || 'Obligatoria'
        })),
        horasLibreDisposicion: librePlan,
        esJec: esJecReal,
        talleresJecPredefinidos: esPlanEpja ? [] : talleresCurso.map(t => ({ nombre: t.nombre, horas: t.horas })),
        nombrePlan: planDb.nivel,
        categoria: planDb.categoria,
        totalHorasPlan: planDb.totalHorasPlan || (sumaBase + librePlan),
        esPersonalizadoBd: true
      };
    }
  }

  // 2. Motor normativo oficial MINEDUC
  const planMineduc: PlanEstudioNivel | null = obtenerPlanPorCurso(
    curso.nivel,
    esNivelEpja ? 'No JEC' : curso.regimen,
    curso.especialidadTp
  );

  if (planMineduc && planMineduc.asignaturasBase && planMineduc.asignaturasBase.length > 0) {
    const esPlanEpja = esNivelEpja || planMineduc.categoria === 'EPJA' || esCursoModalidadEpja(curso, { nombrePlan: planMineduc.nivel, categoria: planMineduc.categoria });
    const esJecReal = !esPlanEpja && (planMineduc.regimen === 'JEC' || esJec);

    const asignaturasBase = planMineduc.asignaturasBase.map(a => ({
      nombre: a.nombre,
      horas: a.horasSugeridas,
      caracter: 'Obligatoria'
    }));

    // En 3° y 4° Medio TP Regular (no EPJA), incluir Plan Común Electivo (2 HA con cargo a Libre Disposición) si no está explícito
    const esMedio34 = !esPlanEpja && !/b[aá]sic[oa]|parvulari|k[ií]nder|transici[oó]n|nt[12]|sala\s*cuna/i.test(curso.nivel) && (
      /([34][°ºo]?\s*(medio|em|tp)|tercer[oa]?\s*(medio|em)|cuart[oa]?\s*(medio|em))/i.test(curso.nivel) ||
      ((planMineduc.categoria === 'MEDIA_HC' || planMineduc.categoria === 'MEDIA_TP') && /[34]/i.test(planMineduc.nivel))
    );
    const esModalidadTecnica = planMineduc.categoria === 'MEDIA_TP' || curso.nivel.toLowerCase().includes('tp') || Boolean(curso.especialidadTp);
    if (esMedio34 && esModalidadTecnica && !asignaturasBase.some(a => a.nombre.toLowerCase().includes('electivo'))) {
      asignaturasBase.push({
        nombre: 'Plan Común Electivo (Historia / Artes / Ed. Física / Religión)',
        horas: 2,
        caracter: 'Electiva en Libre Disposición'
      });
    }

    return {
      asignaturas: asignaturasBase,
      horasLibreDisposicion: esPlanEpja ? 0 : (planMineduc.horasLibreDisposicion ?? (esJecReal ? 6 : 0)),
      esJec: esJecReal,
      talleresJecPredefinidos: esPlanEpja ? [] : talleresCurso.map(t => ({ nombre: t.nombre, horas: t.horas })),
      nombrePlan: planMineduc.nivel,
      categoria: planMineduc.categoria,
      totalHorasPlan: planMineduc.totalHorasPlan,
      esPersonalizadoBd: false
    };
  }

  // 3. Fallback estándar
  const fallback = [
    { nombre: 'Lenguaje y Comunicación', horas: 6, caracter: 'Obligatoria' },
    { nombre: 'Matemática', horas: 6, caracter: 'Obligatoria' },
    { nombre: 'Ciencias Naturales', horas: 3, caracter: 'Obligatoria' },
    { nombre: 'Historia, Geografía y Ciencias Sociales', horas: 3, caracter: 'Obligatoria' },
    { nombre: 'Inglés', horas: 3, caracter: 'Obligatoria' },
    { nombre: 'Educación Física y Salud', horas: 3, caracter: 'Obligatoria' },
    { nombre: 'Artes Visuales', horas: 2, caracter: 'Obligatoria' },
    { nombre: 'Música', horas: 2, caracter: 'Obligatoria' },
    { nombre: 'Tecnología', horas: 1, caracter: 'Obligatoria' },
    { nombre: 'Orientación', horas: 1, caracter: 'Obligatoria' },
    { nombre: 'Religión', horas: 2, caracter: 'Opcional' }
  ];

  const libre = esJec ? 6 : 0;
  return {
    asignaturas: fallback,
    horasLibreDisposicion: libre,
    esJec,
    talleresJecPredefinidos: talleresCurso.map(t => ({ nombre: t.nombre, horas: t.horas })),
    nombrePlan: `${curso.nivel} (${esNivelEpja ? 'No JEC' : curso.regimen})`,
    totalHorasPlan: 32 + libre,
    esPersonalizadoBd: false
  };
}

/**
 * Convierte `InfoPlanResuelto` al formato `PlanEstudioNivel` para componentes de vista (ej. MallaPlanPanel).
 */
export function convertirInfoPlanANivelMineduc(infoPlan: InfoPlanResuelto, curso?: CursoSae | null): PlanEstudioNivel {
  const sumaBase = infoPlan.asignaturas.reduce((s, a) => s + a.horas, 0);
  const total = infoPlan.totalHorasPlan || (sumaBase + infoPlan.horasLibreDisposicion);
  return {
    nivel: infoPlan.nombrePlan,
    regimen: infoPlan.esJec ? 'JEC' : (curso?.regimen || 'No JEC'),
    horasObligatorias: Math.max(0, total - infoPlan.horasLibreDisposicion),
    horasLibreDisposicion: infoPlan.horasLibreDisposicion,
    totalHorasPlan: total,
    asignaturasBase: infoPlan.asignaturas.map(a => ({ nombre: a.nombre, horasSugeridas: a.horas })),
    categoria: infoPlan.categoria as PlanEstudioNivel['categoria']
  };
}

export function esAsignaturaProfundizacionHc(nombre: string): boolean {
  if (!nombre) return false;
  const n = nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (n.includes('educacion fisica') || n.includes('ed. fisica') || n.includes('ed fisica') || n.includes('ed.fisica')) {
    return false;
  }
  if (esTextoTallerOLibreDisposicion(n)) {
    return false;
  }
  return CATALOGO_PROFUNDIZACION_HC_27.some(p => {
    const pn = p.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    return n === pn;
  });
}

export function esAsignaturaPlanComunElectivo(nombre: string): boolean {
  if (!nombre) return false;
  const n = nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  if (esTextoTallerOLibreDisposicion(n)) return false;
  if (n.includes('plan comun electivo') || n.includes('electivo comun')) return true;
  if (n.includes('electivo') && (n.includes('historia') || n.includes('artes') || n.includes('fisica') || n.includes('religion'))) return true;
  return false;
}

/**
 * Normalizador de nombres de asignaturas para conciliación de cobertura curricular.
 */
export function normalizarNombreAsignatura(nombre: string): string {
  if (!nombre) return '';
  let n = nombre.toLowerCase().trim();
  n = n.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  n = n.replace(/^idioma extranjero:\s*/i, '');
  n = n.replace(/\s+/g, ' ').trim();

  // Módulos TP u Oficios EPJA preservan identidad única
  if (
    /^m[oó]dulo\b/i.test(n) ||
    (n.includes('formacion diferenciada') && (n.includes('especializacion') || n.includes('oficio') || n.includes('tp') || n.includes('tecnico') || n.includes('especialidad')))
  ) {
    if (n.includes('formacion diferenciada') && (n.includes('especializacion') || n.includes('tp') || n.includes('tecnico') || n.includes('especialidad'))) {
      return 'formacion diferenciada con especializacion';
    }
    if (n.includes('formacion diferenciada') && n.includes('oficio')) {
      return 'formacion diferenciada en oficios';
    }
    return `modulo_${n.replace(/^m[oó]dulo\s*(menci[oó]n|com[uú]n)?\s*:?\s*/i, '').replace(/[^a-z0-9]/g, '_')}`;
  }

  // Formación Instrumental EPJA
  if (
    n.startsWith('formacion instrumental') ||
    n === 'pensamiento computacional' ||
    n === 'responsabilidad personal y social' ||
    n === 'emprendimiento y empleabilidad' ||
    n === 'educacion financiera'
  ) {
    return 'formacion instrumental';
  }

  // Talleres (singular y plural), reforzamientos, academias y Libre Disposición JAMÁS colisionan con troncales
  if (esTextoTallerOLibreDisposicion(n)) {
    return `taller_${n.replace(/[^a-z0-9]/g, '_')}`;
  }

  // 1. Educación Física y Salud
  if (
    n.includes('educacion fisica') ||
    n.includes('ed. fisica') ||
    n.includes('ed fisica') ||
    n.includes('ed.fisica') ||
    n.includes('educacion y salud') ||
    n.includes('deporte') ||
    n.includes('motricidad') ||
    (/\bsalud\b/i.test(n) && !n.includes('ciencias de la salud'))
  ) {
    return 'educacion fisica y salud';
  }

  // 1.1 Ámbitos y Núcleos de Educación Parvularia (Bases Curriculares Dto. 28/2019)
  if (
    n.includes('desarrollo personal') ||
    n.includes('personal y social') ||
    n.includes('identidad y autonomia') ||
    n.includes('convivencia y ciudadania') ||
    n.includes('corporalidad y movimiento')
  ) {
    return 'ambito desarrollo personal y social';
  }
  if (
    n.includes('comunicacion integral') ||
    n.includes('lenguaje verbal') ||
    n.includes('lenguajes artisticos')
  ) {
    return 'ambito comunicacion integral';
  }
  if (
    n.includes('interaccion y comprension') ||
    n.includes('comprension del entorno') ||
    n.includes('interaccion con el entorno') ||
    n.includes('exploracion del entorno natural') ||
    n.includes('comprension del entorno sociocultural') ||
    n.includes('pensamiento matematico')
  ) {
    return 'ambito interaccion y comprension del entorno';
  }
  if (
    n.includes('experiencias de aprendizaje') ||
    n.includes('aprendizaje integrad') ||
    n.includes('experiencias integradas') ||
    n.includes('juego libre guiado') ||
    n.includes('desarrollo integral')
  ) {
    return 'experiencias de aprendizaje integradas';
  }

  // 2. Plan Común Electivo (3° y 4° Medio)
  if (esAsignaturaPlanComunElectivo(n)) {
    return 'plan comun electivo';
  }

  // 3. Inglés
  if (n.includes('ingles')) return 'ingles';

  // 4. Lenguaje y Comunicación / Lengua y Literatura
  if (
    (n.includes('lengua') || n.includes('lenguaje') || /\bcomunicacion\b/i.test(n)) &&
    !n.includes('taller de literatura') && !n.includes('lectura y escritura') && !n.includes('argumentacion')
  ) {
    return 'lenguaje y comunicacion';
  }

  // 5. Matemática
  if (
    (/\b(mate|matematica|matematicas|algebra|geometria|calculo)\b/i.test(n)) &&
    !n.includes('limites') && !n.includes('probabilidades') && !n.includes('pensamiento computacional') && !n.includes('geometria 3d')
  ) {
    return 'matematica';
  }

  // 6. Historia, Geografía y Ciencias Sociales
  if (
    (n.includes('historia') || n.includes('geograf') || (n.includes('sociales') && !n.includes('ciencias naturales'))) &&
    !n.includes('comprension historica') && !n.includes('socioambientales') && !n.includes('economia y sociedad')
  ) {
    return 'historia, geografia y ciencias sociales';
  }

  // 7. Ciencias Naturales y sus ramas en Media (Biología, Física, Química)
  if (
    (
      n.includes('ciencias naturales') ||
      n.includes('naturales') ||
      n.includes('biolog') ||
      n.includes('quimic') ||
      /\b(fisica|ciencias fisicas)\b/i.test(n)
    ) &&
    !n.includes('celular y molecular') && !n.includes('ecosistemas') && !n.includes('ciencias de la salud') && !n.includes('ciudadan')
  ) {
    return 'ciencias naturales';
  }

  // Artes Visuales y/o Música (incluye planes que combinan "Artes Visuales y Música" o "Artes Visuales o Música")
  if (n.includes('artes visuales') && n.includes('musica')) return 'artes visuales y musica';
  if (n.includes('visual') || n.includes('plastica') || (n.includes('artes') && !n.includes('musical'))) return 'artes visuales';
  if (n.includes('musica') || n.includes('musical')) return 'musica';
  if (n.includes('tecno') || n.includes('tecnologia')) return 'tecnologia';
  if (n.includes('orienta')) return 'orientacion';
  if (n.includes('relig')) return 'religion';
  if (n.includes('filosof')) return 'filosofia';

  if (
    n.includes('ciencias para la ciudadania') ||
    n.includes('ciencia para la ciudadania') ||
    n.includes('ciencias ciudadania') ||
    (n.includes('cienc') && n.includes('ciudadan'))
  ) {
    return 'ciencias para la ciudadania';
  }

  if (
    n.includes('educacion ciudadana') ||
    n.includes('formacion ciudadana') ||
    n.includes('ed. ciudadana') ||
    n.includes('ed ciudadana') ||
    (n.includes('ciudadan') && !n.includes('cienc'))
  ) {
    return 'educacion ciudadana';
  }

  return n;
}

export function sonAsignaturasEquivalentes(asigA: string, asigB: string): boolean {
  if (!asigA || !asigB) return false;
  if (asigA.trim().toLowerCase() === asigB.trim().toLowerCase()) return true;

  const aNorm = asigA.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
  const bNorm = asigB.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

  const esModuloA = /^(m[oó]dulo|oficio|especialidad)\b/i.test(aNorm);
  const esModuloB = /^(m[oó]dulo|oficio|especialidad)\b/i.test(bNorm);
  const esBloqueGenericoTpA = aNorm.includes('formacion diferenciada') && (aNorm.includes('tecnico') || aNorm.includes('tp') || aNorm.includes('especialidad') || aNorm.includes('especializacion') || aNorm.includes('oficio'));
  const esBloqueGenericoTpB = bNorm.includes('formacion diferenciada') && (bNorm.includes('tecnico') || bNorm.includes('tp') || bNorm.includes('especialidad') || bNorm.includes('especializacion') || bNorm.includes('oficio'));

  if (esBloqueGenericoTpA || esBloqueGenericoTpB) {
    const otroNorm = esBloqueGenericoTpA ? normalizarNombreAsignatura(asigB) : normalizarNombreAsignatura(asigA);
    const troncalesNorm = new Set([
      'lenguaje y comunicacion',
      'matematica',
      'historia, geografia y ciencias sociales',
      'ciencias naturales',
      'ingles',
      'educacion fisica y salud',
      'artes visuales',
      'musica',
      'artes visuales y musica',
      'tecnologia',
      'orientacion',
      'religion',
      'filosofia',
      'ciencias para la ciudadania',
      'educacion ciudadana',
      'plan comun electivo',
      'formacion instrumental',
      'ambito desarrollo personal y social',
      'ambito comunicacion integral',
      'ambito interaccion y comprension del entorno',
      'experiencias de aprendizaje integradas'
    ]);
    if (!troncalesNorm.has(otroNorm) && !otroNorm.startsWith('taller_')) {
      return true;
    }
    return false;
  }

  if ((esModuloA && !esModuloB) || (esModuloB && !esModuloA)) {
    return false;
  }

  // Ciencias para la Ciudadanía vs Educación Ciudadana
  const esCienciasCiudadaniaA = aNorm.includes('cienc') && aNorm.includes('ciudadan');
  const esCienciasCiudadaniaB = bNorm.includes('cienc') && bNorm.includes('ciudadan');
  const esEdCiudadanaA = !esCienciasCiudadaniaA && aNorm.includes('ciudadan');
  const esEdCiudadanaB = !esCienciasCiudadaniaB && bNorm.includes('ciudadan');
  if ((esCienciasCiudadaniaA && esEdCiudadanaB) || (esEdCiudadanaA && esCienciasCiudadaniaB)) {
    return false;
  }

  // Talleres (singular/plural), refuerzos, academias o libre disposición JAMÁS equivalen a asignaturas regulares
  const esTallerA = esTextoTallerOLibreDisposicion(aNorm);
  const esTallerB = esTextoTallerOLibreDisposicion(bNorm);
  if ((esTallerA && !esTallerB) || (esTallerB && !esTallerA)) {
    return false;
  }

  // Formación Diferenciada HC (18 HA) equivale a cualquiera de las 27 asignaturas de profundización
  const esDiferenciadaA = aNorm.includes('formacion diferenciada') || aNorm.includes('diferenciado hc');
  const esDiferenciadaB = bNorm.includes('formacion diferenciada') || bNorm.includes('diferenciado hc');
  if (esDiferenciadaA && esAsignaturaProfundizacionHc(asigB)) return true;
  if (esDiferenciadaB && esAsignaturaProfundizacionHc(asigA)) return true;

  // Plan Común Electivo (2 HA)
  const esPlanComunA = aNorm.includes('plan comun electivo') || aNorm.includes('electivo comun');
  const esPlanComunB = bNorm.includes('plan comun electivo') || bNorm.includes('electivo comun');
  if (esPlanComunA && esAsignaturaPlanComunElectivo(asigB)) return true;
  if (esPlanComunB && esAsignaturaPlanComunElectivo(asigA)) return true;

  const normA = normalizarNombreAsignatura(asigA);
  const normB = normalizarNombreAsignatura(asigB);

  // Si el plan tiene el bloque combinado "Artes Visuales y Música" (o "Artes Visuales o Música"),
  // tanto "Artes Visuales" como "Música" cubren ese bloque
  if (
    (normA === 'artes visuales y musica' && (normB === 'artes visuales' || normB === 'musica')) ||
    (normB === 'artes visuales y musica' && (normA === 'artes visuales' || normA === 'musica'))
  ) {
    return true;
  }

  return normA === normB;
}

export function esAsignacionCoDocenciaOApoyo(a: AsignacionHoraria): boolean {
  return Boolean(
    a.esCoDocencia ||
    a.esAgrupacionFlexible ||
    a.tipoApoyo === 'CO_DOCENCIA' ||
    a.tipoApoyo === 'AGRUPACION_FLEXIBLE' ||
    a.tipoApoyo === 'REFUERZO_AULA' ||
    a.tipoApoyo === 'APOYO_DOCENTE' ||
    (a.tipoApoyo && /co-docencia|codocencia|refuerzo|agrupaci[oó]n|apoyo|decreto 170/i.test(a.tipoApoyo)) ||
    (a.asignatura && /co-docencia|codocencia|refuerzo aula|agrupaci[oó]n|apoyo pie/i.test(a.asignatura))
  );
}

/**
 * Determina de forma unificada si una asignación regular corresponde a Libre Disposición (JEC / 7°-8° No JEC).
 */
export function esAsignacionLibreDisposicionJec(
  a: AsignacionHoraria,
  curso: CursoSae | null,
  infoPlan: InfoPlanResuelto
): boolean {
  if (!curso) return false;
  if (esCursoModalidadEpja(curso, infoPlan)) return false;
  if (a.esTallerSep || a.esTrabajoColaborativo || esAsignacionCoDocenciaOApoyo(a)) return false;

  const tieneCupoLibre = infoPlan.esJec || (infoPlan.horasLibreDisposicion || 0) > 0;
  if (!tieneCupoLibre) return false;

  if (a.ambitoCurricular === 'LIBRE_DISPOSICION_JEC') return true;
  if (
    a.ambitoCurricular === 'DIFERENCIADA_HC' ||
    a.ambitoCurricular === 'DIFERENCIADA_TP' ||
    a.ambitoCurricular === 'DIFERENCIADA_ART' ||
    a.ambitoCurricular === 'PLAN_COMUN_ELECTIVO' ||
    a.ambitoCurricular === 'PLAN_COMUN' ||
    a.ambitoCurricular === 'ADICIONAL_EXTRA' ||
    a.ambitoCurricular === 'PERSONALIZADA'
  ) {
    return false;
  }

  const infoCanonica = resolverCodigoYAmbitoAsignatura(a.asignatura, {
    nivelCurso: curso.nivel,
    esJec: a.esTallerJec,
    esTallerSep: a.esTallerSep,
    esTrabajoColaborativo: a.esTrabajoColaborativo,
    esDiferenciadoCompartido: a.esDiferenciadoCompartido
  });

  if (infoCanonica.ambito === 'LIBRE_DISPOSICION_JEC') return true;
  if (
    infoCanonica.ambito === 'DIFERENCIADA_HC' ||
    infoCanonica.ambito === 'DIFERENCIADA_TP' ||
    infoCanonica.ambito === 'PLAN_COMUN_ELECTIVO' ||
    infoCanonica.ambito === 'PLAN_COMUN'
  ) {
    return false;
  }

  const esOficial =
    /taller de literatura|taller laboral/i.test(a.asignatura) ||
    esAsignaturaProfundizacionHc(a.asignatura) ||
    /^m[oó]dulo\b/i.test(a.asignatura);
  if (!esOficial && (a.esTallerJec || esTextoTallerOLibreDisposicion(a.asignatura))) {
    return true;
  }

  const coincideConBase = infoPlan.asignaturas.some(asigPlan => sonAsignaturasEquivalentes(a.asignatura, asigPlan.nombre));
  return !coincideConBase;
}

export const AMBITOS_CURRICULARES_META: Record<
  AmbitoCurricular,
  { label: string; shortLabel: string; badgeClass: string }
> = {
  PLAN_COMUN: {
    label: 'Plan Común',
    shortLabel: 'Plan Común',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200'
  },
  PLAN_COMUN_ELECTIVO: {
    label: 'Plan Común Electivo',
    shortLabel: 'Electivo Común',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200'
  },
  DIFERENCIADA_HC: {
    label: 'Plan Diferenciado HC',
    shortLabel: 'Diferenciado HC',
    badgeClass: 'bg-violet-50 text-violet-800 border-violet-200'
  },
  DIFERENCIADA_TP: {
    label: 'Plan Diferenciado TP',
    shortLabel: 'Diferenciado TP',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200'
  },
  DIFERENCIADA_ART: {
    label: 'Plan Diferenciado Artístico',
    shortLabel: 'Diferenciado Art.',
    badgeClass: 'bg-pink-50 text-pink-800 border-pink-200'
  },
  LIBRE_DISPOSICION_JEC: {
    label: '⚡ Libre Disposición JEC',
    shortLabel: 'Libre Disp. JEC',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200'
  },
  ADICIONAL_EXTRA: {
    label: 'Adicional / Extra',
    shortLabel: 'Adicional',
    badgeClass: 'bg-indigo-50 text-indigo-800 border-indigo-200'
  },
  PERSONALIZADA: {
    label: 'Personalizada',
    shortLabel: 'Personalizada',
    badgeClass: 'bg-orange-50 text-orange-800 border-orange-200'
  }
};

/**
 * Determina el ámbito curricular real de una asignación del curso (Plan Común,
 * Plan Común Electivo, Plan Diferenciado HC/TP/Artístico, Libre Disposición JEC, etc.),
 * corrigiendo automáticamente registros históricos sin ámbito o mal clasificados como PLAN_COMUN.
 */
export function resolverAmbitoAsignacionCurso(
  a: AsignacionHoraria,
  curso: CursoSae | null,
  infoPlan?: InfoPlanResuelto | null
): AmbitoCurricular {
  if (a.esTallerSep || a.esTrabajoColaborativo || a.ambitoCurricular === 'ADICIONAL_EXTRA') {
    return 'ADICIONAL_EXTRA';
  }
  if (
    a.ambitoCurricular === 'LIBRE_DISPOSICION_JEC' ||
    (infoPlan && esAsignacionLibreDisposicionJec(a, curso, infoPlan))
  ) {
    return 'LIBRE_DISPOSICION_JEC';
  }
  if (
    a.ambitoCurricular === 'PLAN_COMUN_ELECTIVO' ||
    a.ambitoCurricular === 'DIFERENCIADA_HC' ||
    a.ambitoCurricular === 'DIFERENCIADA_TP' ||
    a.ambitoCurricular === 'DIFERENCIADA_ART' ||
    a.ambitoCurricular === 'PERSONALIZADA'
  ) {
    return a.ambitoCurricular;
  }

  if (a.ambitoCurricular === 'PLAN_COMUN' && a.codigoAsignatura?.startsWith('PC-EXPLICITO-')) {
    return 'PLAN_COMUN';
  }

  const res = resolverCodigoYAmbitoAsignatura(a.asignatura, {
    nivelCurso: curso?.nivel,
    esJec: Boolean(a.esTallerJec),
    esDiferenciadoCompartido: a.esDiferenciadoCompartido
  });
  if (res.esOficial && res.ambito !== 'PLAN_COMUN') {
    return res.ambito;
  }

  if (a.ambitoCurricular) return a.ambitoCurricular;
  if (
    res.ambito === 'PERSONALIZADA' &&
    infoPlan?.asignaturas.some(x => x.nombre.trim().toLowerCase() === (a.asignatura || '').trim().toLowerCase())
  ) {
    return 'PLAN_COMUN';
  }
  return res.ambito;
}

/**
 * Calcula la disponibilidad y cobertura de asignaturas y Libre Disposición de un curso.
 */
export function calcularDisponibilidadCurso(
  curso: CursoSae | null,
  infoPlan: InfoPlanResuelto,
  asignacionesColegio: AsignacionHoraria[]
): {
  disponibles: DisponibilidadAsignatura[];
  cubiertas: DisponibilidadAsignatura[];
  todas: DisponibilidadAsignatura[];
  horasLibreDisponibles: number;
  horasLibrePlan: number;
  horasLibreAsignadas: number;
  horasCoDocenciaApoyoCurso: number;
} {
  if (!curso) {
    return {
      disponibles: [],
      cubiertas: [],
      todas: [],
      horasLibreDisponibles: 0,
      horasLibrePlan: 0,
      horasLibreAsignadas: 0,
      horasCoDocenciaApoyoCurso: 0
    };
  }

  const perteneceACurso = (a: AsignacionHoraria) =>
    a.cursoId === curso.id || Boolean(a.cursosCompartidosIds && a.cursosCompartidosIds.includes(curso.id));

  const asigsCurso = asignacionesColegio.filter(
    a => perteneceACurso(a) && !esAsignacionCoDocenciaOApoyo(a) && !a.esTallerSep && !a.esTrabajoColaborativo
  );

  const horasCoDocenciaApoyoCurso = asignacionesColegio
    .filter(a => perteneceACurso(a) && esAsignacionCoDocenciaOApoyo(a))
    .reduce((s, a) => s + (a.horasPedagogicasAula || 0), 0);

  const esCursoEpja = esCursoModalidadEpja(curso, infoPlan);
  const horasLibrePlan = esCursoEpja ? 0 : (infoPlan.horasLibreDisposicion ?? (infoPlan.esJec ? 6 : 0));

  // Talleres y asignaciones explícitas de Libre Disposición
  const asigsLibres = esCursoEpja
    ? []
    : asigsCurso.filter(a => esAsignacionLibreDisposicionJec(a, curso, infoPlan));
  const idsLibres = new Set(asigsLibres.map(a => a.id));

  const horasTalleresJecAsignadas = asigsLibres.reduce((s, a) => s + (a.horasPedagogicasAula || 0), 0);

  // Saldo Libre Disposición disponible después de talleres dedicados
  let saldoLibreDisponible = Math.max(0, horasLibrePlan - horasTalleresJecAsignadas);
  let totalCompensadoLibre = 0;

  const todas: DisponibilidadAsignatura[] = infoPlan.asignaturas.map(asigPlan => {
    const esAsigPlanTallerOficial =
      /taller de literatura|taller laboral/i.test(asigPlan.nombre) ||
      esAsignaturaProfundizacionHc(asigPlan.nombre);

    const horasAsig = asigsCurso
      .filter(a => {
        if (idsLibres.has(a.id)) return false;
        if (!esCursoEpja && esTextoTallerOLibreDisposicion(a.asignatura) && !esAsigPlanTallerOficial) return false;
        return sonAsignaturasEquivalentes(a.asignatura, asigPlan.nombre);
      })
      .reduce((s, a) => s + (a.horasPedagogicasAula || 0), 0);

    const horasDisp = Math.max(0, Math.round((asigPlan.horas - horasAsig) * 100) / 100);
    const horasExceso = Math.max(0, Math.round((horasAsig - asigPlan.horas) * 100) / 100);

    let horasCompensadas = 0;
    if (!esCursoEpja && (infoPlan.esJec || horasLibrePlan > 0) && horasExceso > 0 && saldoLibreDisponible > 0) {
      horasCompensadas = Math.min(horasExceso, saldoLibreDisponible);
      saldoLibreDisponible = Math.max(0, Math.round((saldoLibreDisponible - horasCompensadas) * 100) / 100);
      totalCompensadoLibre = Math.round((totalCompensadoLibre + horasCompensadas) * 100) / 100;
    }

    const excesoNoCubierto = horasExceso - horasCompensadas;
    const estado: 'DISPONIBLE' | 'CUBIERTA' | 'EXCEDIDA' =
      horasAsig < asigPlan.horas
        ? 'DISPONIBLE'
        : (excesoNoCubierto > 0.01 ? 'EXCEDIDA' : 'CUBIERTA');

    return {
      nombre: asigPlan.nombre,
      horasPlan: asigPlan.horas,
      horasAsignadas: horasAsig,
      horasDisponibles: horasDisp,
      estado,
      caracter: asigPlan.caracter,
      horasCompensadasLibreDisposicion: horasCompensadas
    };
  });

  const disponibles = todas.filter(a => a.estado === 'DISPONIBLE');
  const cubiertas = todas.filter(a => a.estado !== 'DISPONIBLE');

  const horasLibreAsignadas = Math.round((horasTalleresJecAsignadas + totalCompensadoLibre) * 100) / 100;
  const horasLibreDisponibles = Math.max(0, Math.round((horasLibrePlan - horasLibreAsignadas) * 100) / 100);

  return {
    disponibles,
    cubiertas,
    todas,
    horasLibreDisponibles,
    horasLibrePlan,
    horasLibreAsignadas,
    horasCoDocenciaApoyoCurso
  };
}

/**
 * Calcula saldo rápido del docente separado por fuente de financiamiento (Subv. General, SEP, PIE)
 * para mostrar alertas preventivas antes de guardar una asignación horaria.
 */
export function calcularSaldoDocentePorFuente(
  docente: Docente,
  asignacionesColegio: AsignacionHoraria[],
  porcentajePrioritarios: number = 0,
  cursos: CursoSae[] = []
): {
  contratoTotal: number;
  contratoSubvGen: number;
  contratoSep: number;
  contratoPie: number;
  horasParaAulaTotal: number;
  saldoJornadaContrato: number;
  esDocentePiePuro: boolean;
  esDocenteSepPuro: boolean;
  isEducadoraParvulo: boolean;
  subvGenAsignado: number;
  sepAsignado: number;
  sepDisponible: number;
  pieAsignado: number;
  pieDisponible: number;
} {
  const docenteAsigs = asignacionesColegio.filter(a => a.docenteId === docente.id);
  const coDocenteAsigs = asignacionesColegio.filter(
    a => a.coDocenteId === docente.id && a.tieneCoDocente
  );
  const cursosMap = new Map(cursos.map(c => [c.id, c]));
  const integral = auditarCargaDocenteIntegral(
    docente,
    docenteAsigs,
    coDocenteAsigs,
    cursosMap,
    porcentajePrioritarios
  );

  const contratoSubvGen =
    Number(docente.horasSubvencionGeneralTitular || 0) +
    Number(docente.horasSubvencionGeneralContrata || 0);
  const contratoSep = Number(docente.horasSepTitular || 0) + Number(docente.horasSepContrata || 0);
  const contratoPie = Number(docente.horasPieTitular || 0) + Number(docente.horasPieContrata || 0);

  const esDocentePiePuro =
    docente.estamento === 'DOCENTE_DIFERENCIAL' ||
    (contratoPie > 0 && contratoSubvGen === 0 && contratoSep === 0);
  const esDocenteSepPuro = contratoSep > 0 && contratoSubvGen === 0 && contratoPie === 0;

  return {
    contratoTotal: Number(docente.horasContrato || 0),
    contratoSubvGen,
    contratoSep,
    contratoPie,
    horasParaAulaTotal: integral.horasParaDocenciaAula,
    saldoJornadaContrato: integral.saldoHoras,
    esDocentePiePuro,
    esDocenteSepPuro,
    isEducadoraParvulo: integral.isEducadoraParvulo,
    subvGenAsignado: integral.reqSubvGenDoc,
    sepAsignado: integral.reqSepDoc,
    sepDisponible: integral.horasSepSinAsignar,
    pieAsignado: integral.pieAsignadasDoc,
    pieDisponible: integral.horasPieSinAsignar
  };
}

export interface EstadoParvularioCursoResuelto {
  resultado: ResultadoDotacionParvulariaCurso;
  titularDocente: Docente | null;
}

/**
 * Calcula con rigor normativo DTO 306/2007 y Dto. 315/2010 el estado de permanencia,
 * cobertura titular + 2da educadora y déficit en minutos cronológicos de cada curso parvulario.
 */
export function calcularEstadoCursosParvularios(
  cursos: CursoSae[],
  docentes: Docente[],
  asignacionesColegio: AsignacionHoraria[],
  porcentajePrioritarios: number = 0,
  regimenColegio?: '65_35' | '60_40'
): Map<string, EstadoParvularioCursoResuelto> {
  const result = new Map<string, EstadoParvularioCursoResuelto>();
  const educadoras = docentes.filter(d => esDocenteEducadoraParvulos(d));
  const educadoraIds = new Set(educadoras.map(e => e.id));

  for (const curso of cursos) {
    if (!esNivelParvulario(curso.nivel)) continue;

    // En Parvularia (DTO 306), la permanencia es cubierta exclusivamente por Educadoras de Párvulos
    // (incluyendo asignaciones compartidas), excluyendo apoyos PIE, Trabajo Colaborativo y Talleres SEP.
    const asigsCurso = asignacionesColegio.filter(a => {
      if (a.cursoId !== curso.id && !a.cursosCompartidosIds?.includes(curso.id)) return false;
      if (
        a.esTrabajoColaborativo ||
        a.tipoApoyo === 'TRABAJO_COLABORATIVO' ||
        a.esTallerSep ||
        a.tipoApoyo === 'TALLER_SEP' ||
        a.tipoApoyo === 'PIE_AULA_COMUN' ||
        a.tipoApoyo === 'PIE_AULA_RECURSOS' ||
        Boolean(a.horasCronologicasPie && a.horasCronologicasPie > 0) ||
        /pie|decreto 170/i.test(`${a.asignatura} ${a.tipoApoyo || ''}`)
      ) {
        return false;
      }
      return educadoraIds.has(a.docenteId);
    });

    const horasPorDocente = new Map<string, number>();
    for (const a of asigsCurso) {
      if (a.esTrabajoColaborativo) continue;
      horasPorDocente.set(
        a.docenteId,
        (horasPorDocente.get(a.docenteId) || 0) + (a.horasPedagogicasAula || 0)
      );
    }

    let titular: Docente | null = null;
    if (horasPorDocente.size > 0) {
      const topDocId = Array.from(horasPorDocente.entries()).sort((a, b) => b[1] - a[1])[0][0];
      titular = educadoras.find(d => d.id === topDocId) || docentes.find(d => d.id === topDocId) || null;
    }
    if (!titular && educadoras.length === 1) {
      titular = educadoras[0];
    }

    let horasTitular = 0;
    let horasSegunda = 0;
    for (const a of asigsCurso) {
      if (a.esTrabajoColaborativo) continue;
      const hrs = a.horasPedagogicasAula || 0;
      if (titular && a.docenteId === titular.id && !a.esCoDocenciaParvularia) {
        horasTitular += hrs;
      } else if (titular && a.docenteId === titular.id && horasTitular === 0 && !a.esCoDocencia) {
        horasTitular += hrs;
      } else {
        horasSegunda += hrs;
      }
    }

    let inputTitular: {
      horasContrato: number;
      horasNoAulaDeducibles: number;
      horasContratoDisponiblesAula: number;
      aplicaArticulo69?: boolean;
    } | null = null;

    if (titular) {
      const asigsTit = asignacionesColegio.filter(a => a.docenteId === titular!.id);
      const desgloseTit = calcularHorasFueraAulaDocente(titular, asigsTit, porcentajePrioritarios);
      inputTitular = {
        horasContrato: Number(titular.horasContrato) || 0,
        horasNoAulaDeducibles: desgloseTit.horasExentasTotales,
        horasContratoDisponiblesAula: desgloseTit.horasParaDocenciaAula,
        aplicaArticulo69: Boolean(titular.aplicaArticulo69)
      };
    }

    const res = calcularDotacionParvulariaCurso(
      {
        id: curso.id,
        nivel: curso.nivel,
        letra: curso.letra,
        regimen: curso.regimen,
        matriculaProyectada: curso.matriculaProyectada,
        esCombinado: curso.esCombinado,
        regimenProporcion: curso.regimenProporcion || regimenColegio
      },
      porcentajePrioritarios,
      inputTitular,
      {
        horasAsignadasTitular: horasTitular,
        horasAsignadasSegundaEducadora: horasSegunda
      }
    );

    result.set(curso.id, { resultado: res, titularDocente: titular });
  }

  return result;
}

export interface CursoDisponibilidadDocente {
  curso: CursoSae;
  infoPlan: InfoPlanResuelto;
  disponibilidad: ReturnType<typeof calcularDisponibilidadCurso>;
  esParvulario: boolean;
  estadoParvulario?: EstadoParvularioCursoResuelto | null;
  esEpja: boolean;
  esMedio34: boolean;
  esTp: boolean;
  horasAsignadasDocenteEnCurso: number;
  totalHorasFaltantesPlan: number;
  tieneAfinidad: boolean;
  estadoCobertura: 'CUBIERTO' | 'PARCIAL' | 'SIN_ASIGNAR';
}

export interface ResumenImpactoAsignacion {
  saldoAntes: number;
  saldoDespues: number;
  contratoCalculadoAntes: number;
  contratoCalculadoDespues: number;
  porcentajeLectivoDespues: number;
  porcentajeLimite: number;
  excedeContrato: boolean;
  excedeLectivo: boolean;
  isEducadoraParvulo: boolean;
  advertencia: string | null;
}

/**
 * Obtiene las asignaturas que dicta habitualmente o declara como principales un docente.
 */
export function obtenerMateriasAfinesDocente(
  docente: Docente,
  asignacionesColegio: AsignacionHoraria[]
): string[] {
  const set = new Set<string>();
  const addClean = (val?: string) => {
    if (!val) return;
    const clean = val.trim();
    if (clean) set.add(clean);
  };
  addClean(docente.asignaturaPrincipal);
  asignacionesColegio
    .filter(a => a.docenteId === docente.id && !a.esTrabajoColaborativo)
    .forEach(a => addClean(a.asignatura));
  return Array.from(set);
}

/**
 * Calcula en una sola pasada la disponibilidad curricular de TODOS los cursos del establecimiento
 * contextualizada para un docente específico (afinidad, carga actual en el curso, modalidades).
 */
export function calcularMapaDisponibilidadDocentePorCursos(
  docente: Docente,
  cursos: CursoSae[],
  asignacionesColegio: AsignacionHoraria[],
  planesDb: PlanEstudioCurricular[] = [],
  colegio?: Establecimiento | null,
  docentesColegio: Docente[] = []
): CursoDisponibilidadDocente[] {
  const materiasAfines = obtenerMateriasAfinesDocente(docente, asignacionesColegio);
  const esEducadoraDoc = esDocenteEducadoraParvulos(docente);
  const docentesEval = docentesColegio.length > 0 ? docentesColegio : [docente];
  const mapaParv = calcularEstadoCursosParvularios(
    cursos,
    docentesEval,
    asignacionesColegio,
    colegio?.porcentajePrioritarios || 0,
    colegio?.regimenProporcion
  );

  return cursos.map(curso => {
    const infoPlan = resolverPlanCurso(curso, planesDb);
    const disponibilidad = calcularDisponibilidadCurso(curso, infoPlan, asignacionesColegio);
    const esParvulario = esNivelParvulario(curso.nivel);
    const estadoParvulario = esParvulario ? mapaParv.get(curso.id) || null : null;
    const esEpja = esCursoModalidadEpja(curso, infoPlan);
    const esMedio34 = esCursoNivelMedio34(curso, infoPlan);
    const esTp = esCursoModalidadTp(curso, infoPlan, colegio);

    const horasAsignadasDocenteEnCurso = asignacionesColegio
      .filter(
        a =>
          (a.docenteId === docente.id || (a.coDocenteId === docente.id && a.tieneCoDocente)) &&
          (a.cursoId === curso.id || Boolean(a.cursosCompartidosIds?.includes(curso.id)))
      )
      .reduce((s, a) => s + (a.horasPedagogicasAula || a.horasCronologicasPie || 0), 0);

    const faltantesOblig = disponibilidad.disponibles.reduce((s, a) => s + a.horasDisponibles, 0);
    const faltantesParvHoras = estadoParvulario
      ? Math.round((estadoParvulario.resultado.minutosDeficitRestante / 60) * 100) / 100
      : 0;
    const totalHorasFaltantesPlan = esParvulario && estadoParvulario
      ? faltantesParvHoras
      : Math.round((faltantesOblig + disponibilidad.horasLibreDisponibles) * 100) / 100;

    const tieneAfinidad = esParvulario
      ? esEducadoraDoc
      : disponibilidad.disponibles.some(disp =>
          materiasAfines.some(m => sonAsignaturasEquivalentes(disp.nombre, m))
        );

    const horasCubiertas = esParvulario && estadoParvulario
      ? estadoParvulario.resultado.minutosCubiertosTotales
      : disponibilidad.todas.reduce((s, a) => s + a.horasAsignadas, 0) + disponibilidad.horasLibreAsignadas;
    const estadoCobertura: 'CUBIERTO' | 'PARCIAL' | 'SIN_ASIGNAR' =
      totalHorasFaltantesPlan <= 0.01
        ? 'CUBIERTO'
        : horasCubiertas > 0
        ? 'PARCIAL'
        : 'SIN_ASIGNAR';

    return {
      curso,
      infoPlan,
      disponibilidad,
      esParvulario,
      estadoParvulario,
      esEpja,
      esMedio34,
      esTp,
      horasAsignadasDocenteEnCurso,
      totalHorasFaltantesPlan,
      tieneAfinidad,
      estadoCobertura
    };
  });
}

/**
 * Simula el impacto normativo Ley 20.903 (y DTO 306 en Parvularia) antes de asignar un nuevo bloque horario.
 * Delega 100% en auditarCargaDocenteIntegral para garantizar paridad exacta entre todas las vistas.
 */
export function simularImpactoAsignacion(
  docente: Docente,
  asignacionesColegio: AsignacionHoraria[],
  curso: CursoSae | null,
  horasPedagogicasNueva: number,
  porcentajePrioritariosColegio: number = 0,
  opciones: {
    esTallerSep?: boolean;
    esTrabajoColaborativo?: boolean;
    esCoDocencia?: boolean;
    esCoDocenciaParvularia?: boolean;
    cursosColegio?: CursoSae[];
  } = {}
): ResumenImpactoAsignacion {
  const cursosMap = new Map<string, CursoSae>();
  (opciones.cursosColegio || []).forEach(c => cursosMap.set(c.id, c));
  if (curso) cursosMap.set(curso.id, curso);

  const docenteAsigs = asignacionesColegio.filter(a => a.docenteId === docente.id);
  const coDocenteAsigs = asignacionesColegio.filter(
    a => a.coDocenteId === docente.id && a.tieneCoDocente
  );

  const antes = auditarCargaDocenteIntegral(
    docente,
    docenteAsigs,
    coDocenteAsigs,
    cursosMap,
    porcentajePrioritariosColegio
  );

  const asigSimulada: AsignacionHoraria = {
    id: '__sim__',
    rbd: docente.rbd,
    periodo: 2027,
    cursoId: curso ? curso.id : 'TRANSVERSAL',
    docenteId: docente.id,
    asignatura: opciones.esTrabajoColaborativo
      ? 'Trabajo Colaborativo PIE'
      : opciones.esTallerSep
      ? 'Taller SEP'
      : 'Simulación',
    horasPedagogicasAula: Number(horasPedagogicasNueva) || 0,
    horasCronologicasPie: opciones.esTrabajoColaborativo ? Number(horasPedagogicasNueva) || 0 : undefined,
    esTallerSep: Boolean(opciones.esTallerSep),
    esTrabajoColaborativo: Boolean(opciones.esTrabajoColaborativo),
    esCoDocencia: Boolean(opciones.esCoDocencia),
    esCoDocenciaParvularia: Boolean(opciones.esCoDocenciaParvularia),
    esProporcionDocente: Boolean(curso) && !opciones.esTallerSep && !opciones.esTrabajoColaborativo
  };

  const despues = auditarCargaDocenteIntegral(
    docente,
    [...docenteAsigs, asigSimulada],
    coDocenteAsigs,
    cursosMap,
    porcentajePrioritariosColegio
  );

  const excedeContrato = docente.horasContrato > 0 && despues.saldoHoras < -0.05;
  const excedeLectivo = despues.esInfractorExcesoLectivo;

  let advertencia: string | null = null;
  if (excedeContrato) {
    advertencia = `Sobreasignaría el contrato en ${Math.abs(despues.saldoHoras)} hrs (${despues.horasComprometidasDocente}h req. vs ${docente.horasContrato}h).`;
  } else if (excedeLectivo) {
    advertencia = `Superaría el límite lectivo (${despues.auditDoc.porcentajeLectivoReal}% > ${despues.auditDoc.porcentajeLimitePonderado}%).`;
  }

  return {
    saldoAntes: antes.saldoHoras,
    saldoDespues: despues.saldoHoras,
    contratoCalculadoAntes: antes.horasComprometidasDocente,
    contratoCalculadoDespues: despues.horasComprometidasDocente,
    porcentajeLectivoDespues: despues.auditDoc.porcentajeLectivoReal,
    porcentajeLimite: despues.auditDoc.porcentajeLimitePonderado,
    excedeContrato,
    excedeLectivo,
    isEducadoraParvulo: despues.isEducadoraParvulo,
    advertencia
  };
}

export { PLANES_MINEDUC, CATALOGO_PROFUNDIZACION_HC_27, CATALOGO_PLAN_COMUN_ELECTIVO_3_4 };
