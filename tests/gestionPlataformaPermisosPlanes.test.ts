import { describe, it, expect, beforeAll } from 'vitest';
import {
  normalizarPermisos,
  PERMISOS_POR_DEFECTO,
  ROLES_PUEDEN_CREAR_CURSOS,
  ROLES_PUEDEN_EDITAR_ASIGNATURAS_PLAN,
  puedeEditarAsignaturasPlanCurso
} from '../src/security/permissionCatalog';
import { RolesPermisosService } from '../src/services/rolesPermisosService';
import {
  guardarPlanEstudioColegio,
  listarPlanesEstudioColegio,
  listarPlanesEstudio,
  eliminarPlanEstudioColegio
} from '../src/database/repositories/planesEstudioRepo';
import { resolverPlanCurso } from '../src/services/curricularPlanService';
import { getDb } from '../src/database/dbCore';
import { CursoSae } from '../src/types';

describe('Gestión de Plataforma: Permisos de Creación de Cursos y Planes por Establecimiento', () => {
  beforeAll(async () => {
    const db = await getDb();
    db.run(
      `INSERT OR IGNORE INTO establecimientos (id, rbd, nombre, comuna, regimen, porcentaje_prioritarios) VALUES (?, ?, ?, ?, ?, ?)`,
      ['est-11111', '11111', 'Escuela Uno', 'Bulnes', 'JEC', 65]
    );
    db.run(
      `INSERT OR IGNORE INTO establecimientos (id, rbd, nombre, comuna, regimen, porcentaje_prioritarios) VALUES (?, ?, ?, ?, ?, ?)`,
      ['est-22222', '22222', 'Escuela Dos', 'Chillán', 'JEC', 50]
    );
  });

  it('restringe curriculum.crear exclusivamente a asesor_uatp, coordinador_uatp y super_usuario', () => {
    expect(ROLES_PUEDEN_CREAR_CURSOS).toEqual(['super_usuario', 'coordinador_uatp', 'asesor_uatp']);

    expect(RolesPermisosService.tienePermiso('super_usuario', 'curriculum.crear')).toBe(true);
    expect(RolesPermisosService.tienePermiso('coordinador_uatp', 'curriculum.crear')).toBe(true);
    expect(RolesPermisosService.tienePermiso('asesor_uatp', 'curriculum.crear')).toBe(true);

    expect(RolesPermisosService.tienePermiso('director_establecimiento', 'curriculum.crear')).toBe(false);
    expect(RolesPermisosService.tienePermiso('jefe_utp_establecimiento', 'curriculum.crear')).toBe(false);
    expect(RolesPermisosService.tienePermiso('subdirector_uatp', 'curriculum.crear')).toBe(false);

    // Incluso si se intenta forzar curriculum.crear mediante normalizarPermisos, debe ser bloqueado
    expect(
      normalizarPermisos('director_establecimiento', [...PERMISOS_POR_DEFECTO.director_establecimiento, 'curriculum.crear'])
    ).not.toContain('curriculum.crear');
    expect(
      normalizarPermisos('jefe_utp_establecimiento', [...PERMISOS_POR_DEFECTO.jefe_utp_establecimiento, 'curriculum.crear'])
    ).not.toContain('curriculum.crear');
  });

  it('almacena planes personalizados exclusivamente para la escuela sin alterar la base general MINEDUC', async () => {
    const globalesAntes = await listarPlanesEstudio();
    const idsGlobalesAntes = new Set(globalesAntes.map(p => p.id));

    const planGuardado = await guardarPlanEstudioColegio('11111', {
      id: '',
      nivel: '1° Básico',
      regimen: 'JEC',
      categoria: 'BASICA',
      totalHorasSemanalesObligatorias: 34,
      horasLibreDisposicion: 6,
      totalHorasPlan: 40,
      asignaturas: [
        { id: 'a1', nombre: 'Lenguaje y Comunicación', horasSemanales: 8, caracter: 'Obligatoria' },
        { id: 'a2', nombre: 'Taller de Robótica Escolar', horasSemanales: 2, caracter: 'Electiva' }
      ],
      esPersonalizado: true
    });

    expect(planGuardado.rbd).toBe('11111');
    expect(planGuardado.id).toContain('colegio_11111_');

    // La base global MINEDUC no fue modificada ni contaminada
    const globalesDespues = await listarPlanesEstudio();
    expect(globalesDespues.map(p => p.id)).toEqual(Array.from(idsGlobalesAntes));
    expect(globalesDespues.some(p => p.id === planGuardado.id)).toBe(false);

    // Escuela 11111 ve su personalización, Escuela 22222 NO
    const planes11111 = await listarPlanesEstudio(undefined, '11111');
    const planes22222 = await listarPlanesEstudio(undefined, '22222');
    expect(planes11111.some(p => p.id === planGuardado.id)).toBe(true);
    expect(planes22222.some(p => p.id === planGuardado.id)).toBe(false);
    expect((await listarPlanesEstudioColegio('22222')).length).toBe(0);

    // Resolución curricular aislada por RBD
    const cursoEscuela1: CursoSae = {
      id: 'c1',
      rbd: '11111',
      periodo: 2027,
      nivel: '1° Básico',
      letra: 'A',
      regimen: 'JEC',
      cupoSae: 30,
      matriculaProyectada: 28,
      alumnosNeet: 0,
      alumnosNeep: 0,
      esCombinado: false,
      planEstudioId: planGuardado.id
    };
    const cursoEscuela2: CursoSae = {
      ...cursoEscuela1,
      id: 'c2',
      rbd: '22222',
      planEstudioId: undefined
    };

    const info1 = resolverPlanCurso(cursoEscuela1, planes11111);
    const info2 = resolverPlanCurso(cursoEscuela2, planes22222);

    expect(info1.esPersonalizadoBd).toBe(true);
    expect(info1.asignaturas.some(a => a.nombre === 'Taller de Robótica Escolar')).toBe(true);
    expect(info2.esPersonalizadoBd).toBe(false);
    expect(info2.asignaturas.some(a => a.nombre === 'Taller de Robótica Escolar')).toBe(false);

    // Restauración limpia
    await eliminarPlanEstudioColegio('11111', planGuardado.id);
    expect((await listarPlanesEstudioColegio('11111')).length).toBe(0);
  });

  it('restringe agregar, editar y eliminar asignaturas de planes de curso exclusivamente a super_usuario, asesor_uatp y director_establecimiento (incluyendo doble rol)', () => {
    expect(ROLES_PUEDEN_EDITAR_ASIGNATURAS_PLAN).toEqual([
      'super_usuario',
      'asesor_uatp',
      'director_establecimiento'
    ]);

    expect(puedeEditarAsignaturasPlanCurso('super_usuario')).toBe(true);
    expect(puedeEditarAsignaturasPlanCurso('asesor_uatp')).toBe(true);
    expect(puedeEditarAsignaturasPlanCurso('director_establecimiento')).toBe(true);
    expect(puedeEditarAsignaturasPlanCurso('jefe_utp_establecimiento', ['jefe_utp_establecimiento', 'director_establecimiento'])).toBe(true);
    expect(puedeEditarAsignaturasPlanCurso('coordinador_uatp', ['coordinador_uatp', 'asesor_uatp'])).toBe(true);

    expect(puedeEditarAsignaturasPlanCurso('jefe_utp_establecimiento')).toBe(false);
    expect(puedeEditarAsignaturasPlanCurso('coordinador_uatp')).toBe(false);
    expect(puedeEditarAsignaturasPlanCurso('subdirector_uatp')).toBe(false);
    expect(puedeEditarAsignaturasPlanCurso('gdp_validador')).toBe(false);
    expect(puedeEditarAsignaturasPlanCurso(null)).toBe(false);
  });

  it('soporta ciclo completo agregar, editar (nombre, horas decimales y carácter) y eliminar asignaturas por establecimiento sin contaminar el catálogo MINEDUC', async () => {
    const globalesAntes = await listarPlanesEstudio();
    const idsGlobalesAntes = new Set(globalesAntes.map(p => p.id));

    // 1. Agregar asignaturas iniciales
    const planInicial = await guardarPlanEstudioColegio('11111', {
      id: '',
      nivel: '2° Básico',
      regimen: 'JEC',
      categoria: 'BASICA',
      totalHorasSemanalesObligatorias: 12,
      horasLibreDisposicion: 6,
      totalHorasPlan: 18,
      asignaturas: [
        { id: 'a1', nombre: 'Lenguaje y Comunicación', horasSemanales: 8, caracter: 'Obligatoria' },
        { id: 'a2', nombre: 'Matemática', horasSemanales: 4, caracter: 'Obligatoria' }
      ],
      esPersonalizado: true
    });
    expect(planInicial.totalHorasPlan).toBe(18);

    // 2. Agregar nueva asignatura con horas decimales
    const conAgregada = await guardarPlanEstudioColegio('11111', {
      ...planInicial,
      asignaturas: [
        ...planInicial.asignaturas,
        { id: 'a3', nombre: 'Taller de Ciencias', horasSemanales: 1.5, caracter: 'Electiva' }
      ],
      totalHorasSemanalesObligatorias: 13.5,
      totalHorasPlan: 19.5
    });
    expect(conAgregada.asignaturas.length).toBe(3);
    expect(conAgregada.totalHorasPlan).toBe(19.5);

    // 3. Editar nombre, horas y carácter
    const editada = await guardarPlanEstudioColegio('11111', {
      ...conAgregada,
      asignaturas: conAgregada.asignaturas.map(a =>
        a.id === 'a3'
          ? { ...a, nombre: 'Laboratorio Científico', horasSemanales: 2.5, caracter: 'Opcional' as const }
          : a
      ),
      totalHorasSemanalesObligatorias: 14.5,
      totalHorasPlan: 20.5
    });
    expect(editada.totalHorasPlan).toBe(20.5);

    const cursoTest: CursoSae = {
      id: 'c-2b-11111',
      rbd: '11111',
      periodo: 2027,
      nivel: '2° Básico',
      letra: 'A',
      regimen: 'JEC',
      cupoSae: 30,
      matriculaProyectada: 25,
      alumnosNeet: 0,
      alumnosNeep: 0,
      esCombinado: false,
      planEstudioId: editada.id
    };
    const planes11111 = await listarPlanesEstudio(undefined, '11111');
    const resueltoEditado = resolverPlanCurso(cursoTest, planes11111);
    const asigLab = resueltoEditado.asignaturas.find(a => a.nombre === 'Laboratorio Científico');
    expect(asigLab).toBeDefined();
    expect(asigLab?.horas).toBe(2.5);
    expect(asigLab?.caracter).toBe('Opcional');

    // 4. Eliminar una asignatura y verificar que totalHorasPlan baja exactamente
    const trasEliminar = await guardarPlanEstudioColegio('11111', {
      ...editada,
      asignaturas: editada.asignaturas.filter(a => a.id !== 'a2'),
      totalHorasSemanalesObligatorias: 10.5,
      totalHorasPlan: 16.5
    });
    expect(trasEliminar.asignaturas.length).toBe(2);
    expect(trasEliminar.totalHorasPlan).toBe(16.5);

    const resueltoPostEliminar = resolverPlanCurso(cursoTest, await listarPlanesEstudio(undefined, '11111'));
    expect(resueltoPostEliminar.asignaturas.some(a => a.nombre === 'Matemática')).toBe(false);
    expect(resueltoPostEliminar.totalHorasPlan).toBe(16.5);

    // 5. Aislamiento total respecto a base global y otros RBD
    const globalesDespues = await listarPlanesEstudio();
    expect(globalesDespues.map(p => p.id)).toEqual(Array.from(idsGlobalesAntes));
    expect((await listarPlanesEstudioColegio('22222')).length).toBe(0);

    // Limpieza
    await eliminarPlanEstudioColegio('11111', trasEliminar.id);
    expect((await listarPlanesEstudioColegio('11111')).length).toBe(0);
  });
});
