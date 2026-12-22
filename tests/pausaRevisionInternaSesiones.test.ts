import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import {
  AuthService,
  hashPassword,
  ROLES_EXENTOS_PAUSA,
  ROLES_PAUSABLES_ESTAMENTO,
  STORAGE_PAUSA_KEY
} from '../src/services/authService';
import { DIRECTORES_TERRITORIO } from '../src/data/directoresTerritorio';
import { UsuarioSistema, AuthSession } from '../src/types/authTypes';

describe('Control de Sesiones Masivo y Pausa por Revisión Interna UATP', () => {
  const store: Record<string, string> = {};

  beforeAll(() => {
    (globalThis as any).localStorage = {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => { store[k] = String(v); },
      removeItem: (k: string) => { delete store[k]; },
      clear: () => {
        for (const k of Object.keys(store)) delete store[k];
      },
      key: (i: number) => Object.keys(store)[i] ?? null,
      length: 0
    };
  });

  beforeEach(async () => {
    localStorage.clear();
    // Inicializar usuarios semilla y directores
    await AuthService.getUsuarios();
  });

  it('clasifica estrictamente los roles protegidos (UATP y Super Usuario) y los pausables (Estamentos Escolares)', () => {
    const protegidos = AuthService.getRolesExentosPausa();
    expect(protegidos).toContain('super_usuario');
    expect(protegidos).toContain('coordinador_uatp');
    expect(protegidos).toContain('asesor_uatp');
    expect(protegidos).toContain('subdirector_uatp');

    const pausables = AuthService.getRolesPausables();
    expect(pausables).toContain('director_establecimiento');
    expect(pausables).toContain('jefe_utp_establecimiento');
    // Ningún rol protegido puede ser considerado pausable
    for (const prot of protegidos) {
      expect(pausables).not.toContain(prot);
    }
  });

  it('calcula el resumen de estamentos en tiempo real indicando cuentas activas, inactivas y protección', async () => {
    const resumen = await AuthService.getResumenEstamentos();
    expect(resumen.length).toBeGreaterThanOrEqual(6);

    const dirResumen = resumen.find(r => r.rol === 'director_establecimiento');
    expect(dirResumen).toBeDefined();
    expect(dirResumen?.total).toBe(131);
    expect(dirResumen?.activos).toBe(131);
    expect(dirResumen?.inactivos).toBe(0);
    expect(dirResumen?.esProtegido).toBe(false);

    const superResumen = resumen.find(r => r.rol === 'super_usuario');
    expect(superResumen).toBeDefined();
    expect(superResumen?.activos).toBeGreaterThanOrEqual(1);
    expect(superResumen?.esProtegido).toBe(true);
  });

  it('rechaza pausar si solo se especifican roles exentos protegidos', async () => {
    await expect(
      AuthService.pausarAccesoMasivo(['asesor_uatp', 'coordinador_uatp', 'super_usuario'])
    ).rejects.toThrow(/protegidos por diseño/i);
  });

  it('pausa masivamente las sesiones y cuentas de directores para revisión interna sin tocar al equipo UATP', async () => {
    // Agregar un asesor de prueba para verificar que no se afecte
    await AuthService.guardarUsuario({
      id: 'user-asesor-prueba-uatp',
      username: 'asesor.prueba@slepvallediguillin.cl',
      email: 'asesor.prueba@slepvallediguillin.cl',
      nombreCompleto: 'Asesor UATP Prueba',
      role: 'asesor_uatp',
      cargo: 'Asesor UATP',
      passwordHash: 'hash',
      salt: 'salt',
      activo: true
    });

    const resultado = await AuthService.pausarAccesoMasivo(
      ['director_establecimiento'],
      'Auditoría técnica de asignaciones y sobrecupos 2027',
      'Super Administrador'
    );

    expect(resultado.totalAfectados).toBe(131);
    expect(resultado.rolesAfectados).toEqual(['director_establecimiento']);

    // Verificar usuarios actualizados
    const usuarios = await AuthService.getUsuarios();
    const directores = usuarios.filter(u => u.role === 'director_establecimiento');
    expect(directores.every(d => d.activo === false)).toBe(true);

    // Asesor UATP y Super Usuario deben permanecer activos
    const asesor = usuarios.find(u => u.id === 'user-asesor-prueba-uatp');
    expect(asesor?.activo).toBe(true);

    const superUser = usuarios.find(u => u.role === 'super_usuario');
    expect(superUser?.activo).toBe(true);

    // Estado de la pausa guardado
    const estadoPausa = AuthService.getEstadoPausaRevision();
    expect(estadoPausa?.activa).toBe(true);
    expect(estadoPausa?.rolesAfectados).toContain('director_establecimiento');
    expect(estadoPausa?.motivo).toContain('Auditoría técnica');
  });

  it('bloquea el login de un director pausado entregando un mensaje explicativo de Revisión Interna', async () => {
    await AuthService.pausarAccesoMasivo(['director_establecimiento'], 'Revisión territorial');

    const primerDirector = DIRECTORES_TERRITORIO[0];
    await expect(
      AuthService.login(primerDirector.email, '123456')
    ).rejects.toThrow(/Acceso pausado por Revisión Interna UATP/i);
  });

  it('invalida sesiones activas de directores mediante verificarSesionValida pero preserva asesores', async () => {
    await AuthService.pausarAccesoMasivo(['director_establecimiento']);

    const sesionDirector: AuthSession = {
      usuario: {
        id: `user-dir-${DIRECTORES_TERRITORIO[0].rbd}`,
        username: DIRECTORES_TERRITORIO[0].email,
        email: DIRECTORES_TERRITORIO[0].email,
        nombreCompleto: DIRECTORES_TERRITORIO[0].director,
        role: 'director_establecimiento',
        cargo: 'Director',
        activo: false
      },
      token: 'tok-123',
      iniciadoEn: new Date().toISOString()
    };

    const valDirector = AuthService.verificarSesionValida(sesionDirector);
    expect(valDirector.valida).toBe(false);
    expect(valDirector.motivo).toContain('Sesión pausada');

    const sesionSuper: AuthSession = {
      usuario: {
        id: 'user-saxneal-superadmin',
        username: 'saxneal@gmail.com',
        email: 'saxneal@gmail.com',
        nombreCompleto: 'Super Administrador',
        role: 'super_usuario',
        cargo: 'Super Usuario',
        activo: true
      },
      token: 'tok-admin',
      iniciadoEn: new Date().toISOString()
    };

    const valSuper = AuthService.verificarSesionValida(sesionSuper);
    expect(valSuper.valida).toBe(true);
  });

  it('reactiva masivamente el acceso a los directores restableciendo el inicio de sesión', async () => {
    await AuthService.pausarAccesoMasivo(['director_establecimiento']);

    // Ahora reactivamos
    const resReactivacion = await AuthService.reactivarAccesoMasivo(['director_establecimiento']);
    expect(resReactivacion.totalReactivados).toBe(131);

    const usuarios = await AuthService.getUsuarios();
    const directores = usuarios.filter(u => u.role === 'director_establecimiento');
    expect(directores.every(d => d.activo === true)).toBe(true);

    const pausa = AuthService.getEstadoPausaRevision();
    expect(pausa).toBeNull();

    // Ahora el login del director funciona
    const primerDirector = DIRECTORES_TERRITORIO[0];
    const session = await AuthService.login(primerDirector.email, '123456');
    expect(session.usuario.email).toBe(primerDirector.email);
    expect(session.usuario.activo).toBe(true);
  });

  it('acumula múltiples estamentos pausados secuencialmente y permite reactivar solo uno manteniendo el otro en pausa', async () => {
    await AuthService.guardarUsuario({
      id: 'user-utp-prueba-1',
      username: 'utp.prueba@slepvallediguillin.cl',
      email: 'utp.prueba@slepvallediguillin.cl',
      nombreCompleto: 'Jefe UTP Prueba',
      role: 'jefe_utp_establecimiento',
      cargo: 'Jefe UTP',
      rbdAsignado: DIRECTORES_TERRITORIO[0].rbd,
      passwordHash: 'hash',
      salt: 'salt',
      activo: true
    });

    await AuthService.pausarAccesoMasivo(['director_establecimiento'], 'Etapa 1');
    await AuthService.pausarAccesoMasivo(['jefe_utp_establecimiento'], 'Etapa 2');

    let pausa = AuthService.getEstadoPausaRevision();
    expect(pausa?.activa).toBe(true);
    expect(pausa?.rolesAfectados).toContain('director_establecimiento');
    expect(pausa?.rolesAfectados).toContain('jefe_utp_establecimiento');

    // Reactivar solo directores
    await AuthService.reactivarAccesoMasivo(['director_establecimiento']);
    pausa = AuthService.getEstadoPausaRevision();
    expect(pausa?.activa).toBe(true);
    expect(pausa?.rolesAfectados).not.toContain('director_establecimiento');
    expect(pausa?.rolesAfectados).toContain('jefe_utp_establecimiento');

    // Reactivar jefes UTP limpia la pausa
    await AuthService.reactivarAccesoMasivo(['jefe_utp_establecimiento']);
    expect(AuthService.getEstadoPausaRevision()).toBeNull();
  });

  it('mantiene válidas las sesiones de asesor_uatp y coordinador_uatp durante pausa total escolar', async () => {
    await AuthService.pausarAccesoMasivo(['director_establecimiento', 'jefe_utp_establecimiento']);

    const sesionAsesor: AuthSession = {
      usuario: {
        id: 'user-asesor-uatp-1',
        username: 'asesor@slepvallediguillin.cl',
        email: 'asesor@slepvallediguillin.cl',
        nombreCompleto: 'Asesor UATP',
        role: 'asesor_uatp',
        cargo: 'Asesor UATP',
        activo: true
      },
      token: 'tok-asesor',
      iniciadoEn: new Date().toISOString()
    };

    const sesionCoord: AuthSession = {
      usuario: {
        id: 'user-coord-uatp-1',
        username: 'coordinador@slepvallediguillin.cl',
        email: 'coordinador@slepvallediguillin.cl',
        nombreCompleto: 'Coordinador UATP',
        role: 'coordinador_uatp',
        cargo: 'Coordinador UATP',
        activo: true
      },
      token: 'tok-coord',
      iniciadoEn: new Date().toISOString()
    };

    expect(AuthService.verificarSesionValida(sesionAsesor).valida).toBe(true);
    expect(AuthService.verificarSesionValida(sesionCoord).valida).toBe(true);
  });

  it('permite exención individual de un director con toggleEstadoUsuario durante pausa activa sin desbloquear a los demás', async () => {
    await AuthService.pausarAccesoMasivo(['director_establecimiento'], 'Revisión interna UATP');

    const directorExento = DIRECTORES_TERRITORIO[0];
    const otroDirector = DIRECTORES_TERRITORIO[1];
    const idExento = `user-dir-${directorExento.rbd}`;

    // Activar individualmente al primer director
    await AuthService.toggleEstadoUsuario(idExento, true);

    const pausaTrasActivar = AuthService.getEstadoPausaRevision() as { usuariosExentos?: string[] } | null;
    expect(pausaTrasActivar?.usuariosExentos).toContain(idExento);

    // El director exento puede iniciar sesión y mantener sesión válida
    const sesionExento = await AuthService.login(directorExento.email, '123456');
    expect(sesionExento.usuario.id).toBe(idExento);
    expect(AuthService.verificarSesionValida(sesionExento).valida).toBe(true);

    // Los demás directores siguen bloqueados
    await expect(
      AuthService.login(otroDirector.email, '123456')
    ).rejects.toThrow(/Acceso pausado por Revisión Interna UATP/i);

    // Desactivar nuevamente al director lo remueve de usuariosExentos y vuelve a bloquearlo
    await AuthService.toggleEstadoUsuario(idExento, false);

    const pausaTrasDesactivar = AuthService.getEstadoPausaRevision() as { usuariosExentos?: string[] } | null;
    expect(pausaTrasDesactivar?.usuariosExentos || []).not.toContain(idExento);
    expect(AuthService.verificarSesionValida(sesionExento).valida).toBe(false);
    await expect(
      AuthService.login(directorExento.email, '123456')
    ).rejects.toThrow(/Acceso pausado por Revisión Interna UATP/i);
  });
});
