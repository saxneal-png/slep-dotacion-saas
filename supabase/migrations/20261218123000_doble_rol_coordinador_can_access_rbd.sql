-- =============================================================================
-- Migración: Soporte completo de doble rol (coordinador_uatp / asesor_uatp)
-- en public.can_access_rbd y rls_select_usuarios_sistema
-- Fecha: 2026-12-18
-- =============================================================================

CREATE OR REPLACE FUNCTION public.can_access_rbd(target_rbd TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios_sistema u
    WHERE u.auth_uid = (SELECT auth.uid())
      AND u.activo = TRUE
      AND (
        u.role IN ('super_usuario', 'subdirector_uatp', 'gdp_validador', 'admin', 'auditor', 'visualizador')
        OR (
          u.role NOT IN ('director_establecimiento', 'jefe_utp_establecimiento', 'director_colegio', 'director')
          AND jsonb_typeof(u.roles_adicionales_json) = 'array'
          AND u.roles_adicionales_json ?| ARRAY['super_usuario', 'subdirector_uatp', 'gdp_validador']
        )
        OR (
          u.role IN ('director_establecimiento', 'jefe_utp_establecimiento', 'director_colegio', 'director')
          AND u.rbd_asignado = target_rbd
        )
        OR (
          (
            u.role IN ('asesor_uatp', 'asesor')
            OR (
              u.role NOT IN ('director_establecimiento', 'jefe_utp_establecimiento', 'director_colegio', 'director')
              AND jsonb_typeof(u.roles_adicionales_json) = 'array'
              AND u.roles_adicionales_json ? 'asesor_uatp'
            )
          )
          AND (
            (jsonb_typeof(u.cartera_rbds_json) = 'array' AND u.cartera_rbds_json ? target_rbd)
            OR EXISTS (
              SELECT 1 FROM public.asesor_cartera ac
              WHERE ac.usuario_id = u.id AND ac.rbd = target_rbd
            )
          )
        )
        OR (
          (
            u.role = 'coordinador_uatp'
            OR (
              u.role NOT IN ('director_establecimiento', 'jefe_utp_establecimiento', 'director_colegio', 'director')
              AND jsonb_typeof(u.roles_adicionales_json) = 'array'
              AND u.roles_adicionales_json ? 'coordinador_uatp'
            )
          )
          AND (
            (jsonb_typeof(u.cartera_rbds_json) = 'array' AND u.cartera_rbds_json ? target_rbd)
            OR EXISTS (
              SELECT 1 FROM public.asesor_cartera ac
              WHERE ac.usuario_id = u.id AND ac.rbd = target_rbd
            )
            OR EXISTS (
              SELECT 1 FROM public.usuarios_sistema sup
              WHERE (
                jsonb_typeof(u.asesores_supervisados_json) = 'array' AND u.asesores_supervisados_json ? sup.id
              )
              AND (
                (jsonb_typeof(sup.cartera_rbds_json) = 'array' AND sup.cartera_rbds_json ? target_rbd)
                OR EXISTS (SELECT 1 FROM public.asesor_cartera ac2 WHERE ac2.usuario_id = sup.id AND ac2.rbd = target_rbd)
              )
            )
          )
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.can_read_usuarios_sistema()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios_sistema me
    WHERE me.auth_uid = (SELECT auth.uid())
      AND me.activo = TRUE
      AND (
        me.role IN ('super_usuario', 'subdirector_uatp', 'coordinador_uatp', 'gdp_validador', 'admin')
        OR (
          me.role NOT IN ('director_establecimiento', 'jefe_utp_establecimiento', 'director_colegio', 'director')
          AND jsonb_typeof(me.roles_adicionales_json) = 'array'
          AND me.roles_adicionales_json ?| ARRAY['super_usuario', 'subdirector_uatp', 'coordinador_uatp', 'gdp_validador']
        )
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_read_usuarios_sistema() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_read_usuarios_sistema() TO authenticated;

DROP POLICY IF EXISTS "rls_select_usuarios_sistema" ON public.usuarios_sistema;
CREATE POLICY "rls_select_usuarios_sistema" ON public.usuarios_sistema
  FOR SELECT TO authenticated
  USING (
    auth_uid = (SELECT auth.uid())
    OR public.can_read_usuarios_sistema()
  );
