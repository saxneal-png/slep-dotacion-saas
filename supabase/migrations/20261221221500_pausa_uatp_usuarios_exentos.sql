-- =============================================================================
-- Migración: Soporte de usuariosExentos en pausa_revision_interna (UATP)
-- Fecha: 2026-12-21
-- Objetivo:
--   1. Actualizar public.is_pausa_uatp_activa_para_mi() para que retorne FALSE
--      cuando u.id esté incluido en COALESCE(cg.ui_config_json->'usuariosExentos', '[]'::jsonb),
--      manteniendo COALESCE(rolesAfectados, rolesPausados) y el resto intacto.
--   2. No se modifican las políticas RLS ni se levanta la pausa global.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.is_pausa_uatp_activa_para_mi()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.usuarios_sistema u
    JOIN public.configuracion_general cg ON cg.id = 'pausa_revision_interna'
    WHERE u.auth_uid = (SELECT auth.uid())
      AND u.activo = TRUE
      AND u.role IN ('director_establecimiento', 'jefe_utp_establecimiento', 'director_colegio', 'director')
      AND COALESCE((cg.ui_config_json->>'activa')::boolean, false) = true
      AND (
        COALESCE(cg.ui_config_json->'rolesAfectados', cg.ui_config_json->'rolesPausados') IS NULL
        OR COALESCE(cg.ui_config_json->'rolesAfectados', cg.ui_config_json->'rolesPausados') ? u.role
      )
      AND NOT (
        COALESCE(cg.ui_config_json->'usuariosExentos', '[]'::jsonb) ? u.id
      )
  );
$$;
