import type { Docente, AsistenteEducacion } from '../../types';
import type {
  ClasificacionRegistroSaas,
  EstadoRunClasificacion,
  FinanciamientoCanonico,
  ResultadoClasificacionRun
} from '../../types/auditorConciliacionTypes';

const PLACEHOLDER_EXACTOS = new Set([
  '0',
  '00',
  '0000000',
  '00000000',
  '000000000',
  '11111111',
  '111111111',
  '11111111111',
  '123456',
  '1234567',
  '12345678',
  '123456789',
  '12344556679',
  '99999999',
  '999999999'
]);

const GLOSA_VACANTE_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: 'Por Proveer', regex: /\bpor\s+proveer\b/i },
  { label: 'Por Definir', regex: /\bpor\s+definir\b/i },
  { label: 'N/N', regex: /\bn\s*\/\s*n\b/i },
  { label: 'NN', regex: /(?:^|[\s,.;:()\-_/])n\.?\s*n\.?(?:$|[\s,.;:()\-_/])/i },
  { label: 'N.1, N.', regex: /\bn\.\s*1\s*,\s*n\.?/i },
  { label: 'Vacante', regex: /\bvacante\b/i },
  { label: 'Sin Asignar', regex: /\bsin\s+asignar\b/i },
  { label: 'Sin Nombre', regex: /\bsin\s+nombre\b/i }
];

/**
 * Calcula el dígito verificador Módulo 11 chileno para un cuerpo numérico.
 */
export function calcularDvModulo11(cuerpoStr: string): string {
  const digits = cuerpoStr.replace(/\D/g, '');
  if (!digits || !/^\d+$/.test(digits)) return '';
  const num = parseInt(digits, 10);
  if (!Number.isFinite(num) || num <= 0) return '';

  let suma = 0;
  let multiplicador = 2;
  for (let i = digits.length - 1; i >= 0; i--) {
    suma += parseInt(digits.charAt(i), 10) * multiplicador;
    multiplicador = multiplicador === 7 ? 2 : multiplicador + 1;
  }
  const resto = suma % 11;
  const dvNum = 11 - resto;
  if (dvNum === 11) return '0';
  if (dvNum === 10) return 'K';
  return String(dvNum);
}

/**
 * Limpia y clasifica un RUN chileno aplicando Módulo 11 y distinguiendo:
 * - VALIDO: cuerpo numérico + DV correcto según Módulo 11.
 * - SIN_DV: cuerpo de 7-8 dígitos válido en formato pero sin dígito verificador (ej. Liceo Campanario RBD 3941).
 * - PLACEHOLDER: vacío, texto genérico ("por proveer", "nn", "xxxxxx"), secuencias repetidas o ficticias.
 * - DV_INVALIDO: posee DV explícito pero no coincide con Módulo 11.
 */
export function clasificarRun(runRawVal: unknown, dvRawVal?: unknown): ResultadoClasificacionRun {
  const runRaw = runRawVal === null || runRawVal === undefined ? '' : String(runRawVal).trim();
  const dvParam = dvRawVal === null || dvRawVal === undefined ? '' : String(dvRawVal).trim().toUpperCase();

  if (!runRaw && !dvParam) {
    return {
      runRaw,
      runNormalizado: '',
      cuerpo: '',
      dv: '',
      dvEsperado: '',
      estado: 'PLACEHOLDER',
      motivo: 'RUN vacío'
    };
  }

  // Caso 1: viene con dos columnas separadas (RUN cuerpo + DV) como en Excel RR. HH.
  if (dvRawVal !== undefined) {
    const cuerpoClean = runRaw.replace(/[^0-9]/g, '').replace(/^0+/, '');
    const dvClean = dvParam.replace(/[^0-9K]/g, '');

    if (!cuerpoClean) {
      return {
        runRaw: `${runRaw}${dvParam ? '-' + dvParam : ''}`,
        runNormalizado: runRaw.toUpperCase(),
        cuerpo: '',
        dv: dvClean,
        dvEsperado: '',
        estado: 'PLACEHOLDER',
        motivo: 'Sin dígitos en cuerpo de RUN'
      };
    }

    const combined = `${cuerpoClean}${dvClean}`;
    if (PLACEHOLDER_EXACTOS.has(combined) || PLACEHOLDER_EXACTOS.has(cuerpoClean) || /^(\d)\1+$/.test(cuerpoClean)) {
      return {
        runRaw: `${runRaw}-${dvParam}`,
        runNormalizado: `${cuerpoClean}-${dvClean || '?'}`,
        cuerpo: cuerpoClean,
        dv: dvClean,
        dvEsperado: calcularDvModulo11(cuerpoClean),
        estado: 'PLACEHOLDER',
        motivo: 'RUN ficticio o repetitivo'
      };
    }

    if (!dvClean) {
      if (cuerpoClean.length >= 6 && cuerpoClean.length <= 8) {
        return {
          runRaw,
          runNormalizado: cuerpoClean,
          cuerpo: cuerpoClean,
          dv: '',
          dvEsperado: calcularDvModulo11(cuerpoClean),
          estado: 'SIN_DV',
          motivo: 'Cuerpo de RUN válido pero columna DV vacía'
        };
      }
      return {
        runRaw,
        runNormalizado: cuerpoClean,
        cuerpo: cuerpoClean,
        dv: '',
        dvEsperado: '',
        estado: 'PLACEHOLDER',
        motivo: 'Longitud de RUN inválida y sin DV'
      };
    }

    const dvEsperado = calcularDvModulo11(cuerpoClean);
    const estado: EstadoRunClasificacion = dvClean === dvEsperado ? 'VALIDO' : 'DV_INVALIDO';
    return {
      runRaw: `${runRaw}-${dvParam}`,
      runNormalizado: `${cuerpoClean}-${dvClean}`,
      cuerpo: cuerpoClean,
      dv: dvClean,
      dvEsperado,
      estado,
      motivo: estado === 'VALIDO' ? 'Módulo 11 válido' : `DV recibido ${dvClean}, esperado ${dvEsperado}`
    };
  }

  // Caso 2: cadena única (SaaS: "12.345.678-k", "12345678", "POR PROVEER", "00000000-0", etc.)
  const upper = runRaw.toUpperCase().replace(/\./g, '').replace(/\s+/g, '').replace(/\//g, '');

  // Textos no numéricos / placeholders explícitos
  if (!upper || /^X+$/i.test(upper) || /^(NN|N\/N|S\/R|SR|PORPROVEER|PORDEFINIR|VACANTE|SINASIGNAR|S\/I)/.test(upper.replace(/[^A-Z/]/g, '')) && !/\d{6,}/.test(upper)) {
    return {
      runRaw,
      runNormalizado: upper,
      cuerpo: '',
      dv: '',
      dvEsperado: '',
      estado: 'PLACEHOLDER',
      motivo: 'Texto placeholder o sin RUN'
    };
  }

  // Si trae guion explícito: separar cuerpo y DV
  if (upper.includes('-')) {
    const parts = upper.split('-').filter(Boolean);
    if (parts.length >= 2) {
      const cuerpoRaw = parts[0].replace(/\D/g, '');
      const cuerpo = cuerpoRaw.replace(/^0+/, '');
      const dv = parts[parts.length - 1].replace(/[^0-9K]/g, '');
      const rawNoSep = `${cuerpoRaw}${dv}`;

      if (!cuerpo || PLACEHOLDER_EXACTOS.has(rawNoSep) || PLACEHOLDER_EXACTOS.has(cuerpo) || /^(\d)\1+$/.test(cuerpo)) {
        return {
          runRaw,
          runNormalizado: `${cuerpo || '0'}-${dv || ''}`,
          cuerpo,
          dv,
          dvEsperado: cuerpo ? calcularDvModulo11(cuerpo) : '',
          estado: 'PLACEHOLDER',
          motivo: 'RUN placeholder o secuencia ficticia'
        };
      }

      if (!dv) {
        return {
          runRaw,
          runNormalizado: cuerpo,
          cuerpo,
          dv: '',
          dvEsperado: calcularDvModulo11(cuerpo),
          estado: cuerpo.length >= 6 && cuerpo.length <= 8 ? 'SIN_DV' : 'PLACEHOLDER',
          motivo: 'Guion presente pero sin dígito verificador'
        };
      }

      if (cuerpo.length < 6 || cuerpo.length > 8 || dv.length !== 1) {
        return {
          runRaw,
          runNormalizado: `${cuerpo}-${dv}`,
          cuerpo,
          dv,
          dvEsperado: '',
          estado: 'PLACEHOLDER',
          motivo: 'Longitud de cuerpo o DV fuera de rango chileno'
        };
      }

      const dvEsperado = calcularDvModulo11(cuerpo);
      const estado: EstadoRunClasificacion = dv === dvEsperado ? 'VALIDO' : 'DV_INVALIDO';
      return {
        runRaw,
        runNormalizado: `${cuerpo}-${dv}`,
        cuerpo,
        dv,
        dvEsperado,
        estado,
        motivo: estado === 'VALIDO' ? 'Módulo 11 válido' : `DV recibido ${dv}, esperado ${dvEsperado}`
      };
    }
  }

  // Sin guion explícito: distinguir RUN concatenado (cuerpo+DV) vs cuerpo sin DV
  const alnum = upper.replace(/[^0-9K]/g, '');
  if (!alnum || !/^\d+K?$/.test(alnum)) {
    return {
      runRaw,
      runNormalizado: upper,
      cuerpo: '',
      dv: '',
      dvEsperado: '',
      estado: 'PLACEHOLDER',
      motivo: 'Formato alfanumérico no válido para RUN'
    };
  }

  const sinCeros = alnum.replace(/^0+/, '');
  if (!sinCeros || PLACEHOLDER_EXACTOS.has(alnum) || PLACEHOLDER_EXACTOS.has(sinCeros) || /^(\d)\1+$/.test(sinCeros)) {
    return {
      runRaw,
      runNormalizado: sinCeros || '0',
      cuerpo: sinCeros,
      dv: '',
      dvEsperado: '',
      estado: 'PLACEHOLDER',
      motivo: 'RUN placeholder o dígitos repetidos'
    };
  }

  // Si termina en K y tiene 7-9 caracteres: es RUN con DV='K' sin guion
  if (sinCeros.endsWith('K') && sinCeros.length >= 7 && sinCeros.length <= 9) {
    const cuerpo = sinCeros.slice(0, -1);
    const dvEsperado = calcularDvModulo11(cuerpo);
    const estado: EstadoRunClasificacion = dvEsperado === 'K' ? 'VALIDO' : 'DV_INVALIDO';
    return {
      runRaw,
      runNormalizado: `${cuerpo}-K`,
      cuerpo,
      dv: 'K',
      dvEsperado,
      estado,
      motivo: estado === 'VALIDO' ? 'Módulo 11 válido (sin guion)' : `DV recibido K, esperado ${dvEsperado}`
    };
  }

  // 9 dígitos: necesariamente cuerpo(8) + DV(1)
  if (sinCeros.length === 9) {
    const cuerpo = sinCeros.slice(0, 8);
    const dv = sinCeros.slice(8);
    const dvEsperado = calcularDvModulo11(cuerpo);
    const estado: EstadoRunClasificacion = dv === dvEsperado ? 'VALIDO' : 'DV_INVALIDO';
    return {
      runRaw,
      runNormalizado: `${cuerpo}-${dv}`,
      cuerpo,
      dv,
      dvEsperado,
      estado,
      motivo: estado === 'VALIDO' ? 'Módulo 11 válido (sin guion)' : `DV recibido ${dv}, esperado ${dvEsperado}`
    };
  }

  // 7 u 8 dígitos SIN guion:
  // Muchos registros chilenos cargados desde planillas sin DV tienen el cuerpo puro (ej: 12345678 ó 9876543).
  // Si al interpretar el último dígito como DV NO cuadra Módulo 11, clasificar como SIN_DV (no vacante ni error).
  if (sinCeros.length === 7 || sinCeros.length === 8) {
    const cuerpoTentativo = sinCeros.slice(0, -1);
    const dvTentativo = sinCeros.slice(-1);
    const dvEspTentativo = calcularDvModulo11(cuerpoTentativo);
    if (dvTentativo === dvEspTentativo) {
      // Para 8 dígitos sin guion (cuerpo de 7 dígitos, ej. 8845043-4) o 7 dígitos (cuerpo de 6, ej. 950123-4),
      // si el rango es plausible (>= 3.000.000 para cuerpo de 7-8) consideramos VALIDO;
      // si es cuerpo pequeño (< 1.000.000) podría ser ambiguo, pero Módulo 11 exacto favorece VALIDO.
      if (parseInt(cuerpoTentativo, 10) >= 1000000) {
        return {
          runRaw,
          runNormalizado: `${cuerpoTentativo}-${dvTentativo}`,
          cuerpo: cuerpoTentativo,
          dv: dvTentativo,
          dvEsperado: dvEspTentativo,
          estado: 'VALIDO',
          motivo: 'Módulo 11 válido (interpretado sin guion)'
        };
      }
    }
    return {
      runRaw,
      runNormalizado: sinCeros,
      cuerpo: sinCeros,
      dv: '',
      dvEsperado: calcularDvModulo11(sinCeros),
      estado: 'SIN_DV',
      motivo: `RUN de ${sinCeros.length} dígitos sin guion ni DV válido (posible falta de DV)`
    };
  }

  // 6 dígitos: casi siempre falta DV
  if (sinCeros.length === 6) {
    return {
      runRaw,
      runNormalizado: sinCeros,
      cuerpo: sinCeros,
      dv: '',
      dvEsperado: calcularDvModulo11(sinCeros),
      estado: 'SIN_DV',
      motivo: 'Cuerpo de 6 dígitos sin DV'
    };
  }

  return {
    runRaw,
    runNormalizado: sinCeros,
    cuerpo: sinCeros,
    dv: '',
    dvEsperado: '',
    estado: 'PLACEHOLDER',
    motivo: `Longitud inválida (${sinCeros.length} dígitos)`
  };
}

/**
 * Detecta glosas de vacante / cargo por proveer en nombre, apellido o RUN.
 */
export function detectarGlosaVacante(
  nombres?: string | null,
  apellidos?: string | null,
  run?: string | null
): { tieneGlosa: boolean; glosaDetectada: string | null } {
  const texto = [nombres || '', apellidos || '', run || ''].join(' ').trim();
  if (!texto) return { tieneGlosa: false, glosaDetectada: null };

  for (const p of GLOSA_VACANTE_PATTERNS) {
    if (p.regex.test(texto)) {
      return { tieneGlosa: true, glosaDetectada: p.label };
    }
  }
  return { tieneGlosa: false, glosaDetectada: null };
}

/**
 * Descompone las horas de un docente SaaS en categorías canónicas de financiamiento,
 * garantizando que la suma de financiamiento === horasContrato.
 */
export function descomponerFinanciamientoDocenteSaas(d: Docente): Record<FinanciamientoCanonico, number> {
  const gen = Number(d.horasSubvencionGeneralTitular || 0) + Number(d.horasSubvencionGeneralContrata || 0);
  const sep = Number(d.horasSepTitular || 0) + Number(d.horasSepContrata || 0);
  const pie = Number(d.horasPieTitular || 0) + Number(d.horasPieContrata || 0);
  const contrato = Number(d.horasContrato || 0);
  const suma = gen + sep + pie;

  if (suma <= 0 && contrato > 0) {
    return {
      SUBVENCION_GENERAL: contrato,
      PIE: 0,
      SEP: 0,
      SIN_MAPEAR: 0
    };
  }

  const diff = Math.round((contrato - suma) * 100) / 100;
  if (Math.abs(diff) > 0.01) {
    return {
      SUBVENCION_GENERAL: gen,
      PIE: pie,
      SEP: sep,
      SIN_MAPEAR: diff
    };
  }

  return {
    SUBVENCION_GENERAL: gen,
    PIE: pie,
    SEP: sep,
    SIN_MAPEAR: 0
  };
}

/**
 * Descompone las horas de un asistente SaaS en categorías canónicas de financiamiento.
 */
export function descomponerFinanciamientoAsistenteSaas(a: AsistenteEducacion): Record<FinanciamientoCanonico, number> {
  const gen = Number(a.horasSubvencionGeneralIndefinido || 0) + Number(a.horasSubvencionGeneralPlazoFijo || 0);
  const sep = Number(a.horasSepIndefinido || 0) + Number(a.horasSepPlazoFijo || 0);
  const pie = Number(a.horasPieIndefinido || 0) + Number(a.horasPiePlazoFijo || 0);
  const contrato = Number(a.horasContrato || 0);
  const suma = gen + sep + pie;

  if (suma <= 0 && contrato > 0) {
    return {
      SUBVENCION_GENERAL: contrato,
      PIE: 0,
      SEP: 0,
      SIN_MAPEAR: 0
    };
  }

  const diff = Math.round((contrato - suma) * 100) / 100;
  if (Math.abs(diff) > 0.01) {
    return {
      SUBVENCION_GENERAL: gen,
      PIE: pie,
      SEP: sep,
      SIN_MAPEAR: diff
    };
  }

  return {
    SUBVENCION_GENERAL: gen,
    PIE: pie,
    SEP: sep,
    SIN_MAPEAR: 0
  };
}

/**
 * Clasificación ortogonal en 3 ejes independientes para un registro SaaS (docente o asistente):
 * estado_run × es_vacante_nn × glosa_vacante_regex.
 * Segrega con máxima prioridad los casos híbridos críticos (RUN válido + flag/glosa vacante).
 */
export function clasificarRegistroSaas(
  registro: Docente | AsistenteEducacion,
  tabla: 'DOCENTE' | 'ASISTENTE'
): ClasificacionRegistroSaas {
  const activo = tabla === 'ASISTENTE' ? (registro as AsistenteEducacion).activo !== false : true;
  const esVacanteNn = Boolean(registro.esVacanteNn);
  const runInfo = clasificarRun(registro.run);
  const glosaInfo = detectarGlosaVacante(registro.nombres, registro.apellidos, registro.run);
  const nombreCompleto = `${registro.nombres || ''} ${registro.apellidos || ''}`.replace(/\s+/g, ' ').trim();
  const horasContrato = Number(registro.horasContrato || 0);

  const financiamientoDesglose =
    tabla === 'DOCENTE'
      ? descomponerFinanciamientoDocenteSaas(registro as Docente)
      : descomponerFinanciamientoAsistenteSaas(registro as AsistenteEducacion);

  const esHibridoCritico = runInfo.estado === 'VALIDO' && (esVacanteNn || glosaInfo.tieneGlosa);

  let categoria: ClasificacionRegistroSaas['categoria'];
  let esReal = false;
  let motivo = '';

  if (!activo) {
    categoria = 'INACTIVO';
    esReal = false;
    motivo = 'Registro marcado con activo = false';
  } else if (esHibridoCritico) {
    // Máxima prioridad: RUN válido + flag/glosa vacante
    categoria = 'HIBRIDO_RUN_VALIDO';
    esReal = false;
    motivo = `Híbrido crítico: RUN válido (${runInfo.runNormalizado}) con ${
      esVacanteNn ? 'es_vacante_nn=true' : ''
    }${esVacanteNn && glosaInfo.tieneGlosa ? ' y ' : ''}${
      glosaInfo.tieneGlosa ? `glosa "${glosaInfo.glosaDetectada}"` : ''
    }`;
  } else if (esVacanteNn) {
    categoria = 'VACANTE_CON_FLAG';
    esReal = false;
    motivo = `Vacante marcada con es_vacante_nn=true (${runInfo.estado})`;
  } else if (glosaInfo.tieneGlosa) {
    categoria = 'GLOSA_VACANTE_SIN_FLAG';
    esReal = false;
    motivo = `Glosa "${glosaInfo.glosaDetectada}" sin es_vacante_nn=true`;
  } else if (runInfo.estado === 'SIN_DV') {
    categoria = 'SIN_DV_REAL';
    esReal = true; // Se conserva como persona real con alerta de formato, NO como vacante
    motivo = `RUN sin dígito verificador (${runInfo.motivo}) — no clasificado como vacante`;
  } else if (runInfo.estado === 'DV_INVALIDO') {
    categoria = 'DV_INVALIDO_REAL';
    esReal = true;
    motivo = `RUN con DV inválido (${runInfo.motivo})`;
  } else if (runInfo.estado === 'PLACEHOLDER') {
    categoria = 'PLACEHOLDER_SIN_FLAG';
    esReal = false;
    motivo = `RUN placeholder sin flag ni glosa vacante (${runInfo.motivo})`;
  } else {
    categoria = 'REAL';
    esReal = true;
    motivo = 'Registro real con RUN Módulo 11 válido';
  }

  return {
    id: registro.id,
    rbd: String(registro.rbd || '').trim(),
    tabla,
    runRaw: registro.run || '',
    runNormalizado: runInfo.runNormalizado,
    nombreCompleto,
    horasContrato,
    estadoRun: runInfo.estado,
    esVacanteNn,
    tieneGlosaVacante: glosaInfo.tieneGlosa,
    glosaDetectada: glosaInfo.glosaDetectada,
    activo,
    categoria,
    esHibridoCritico,
    esReal,
    motivo,
    financiamientoDesglose,
    fechaTerminoContrato: registro.fechaTerminoContrato,
    calidadJuridica: tabla === 'DOCENTE' ? (registro as Docente).calidadJuridica : undefined,
    propuestaGdp: registro.propuestaGdp,
    registroOriginal: registro
  };
}
