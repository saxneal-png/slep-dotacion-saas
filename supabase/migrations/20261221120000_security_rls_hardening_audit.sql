-- =============================================================================
-- Migración: Hardening de Seguridad SQL / RLS y Auditoría de Privilegios
-- Fecha: 2026-12-21
-- Propósito (idempotente):
--   1. Revocar SELECT sobre columnas sensibles (password_hash, salt, gemini_api_key)
--      en public.usuarios_sistema para anon/authenticated y re-otorgar SELECT
--      únicamente sobre columnas no sensibles existentes a authenticated.
--   2. Restringir public.admin_sync_user_credentials exclusivamente a
--      public.is_slep_admin(), impidiendo modificar cuentas super_usuario si
--      quien llama no posee rol super_usuario.
--   3. Revocar EXECUTE a PUBLIC/anon sobre verify_and_sync_auth_user,
--      get_login_challenge y resolve_login_profile, y endurecer
--      verify_and_sync_auth_user para exigir auth.uid() IS NOT NULL, propiedad
--      de la cuenta y verificación server-side.
--   4. Corregir public.is_pausa_uatp_activa_para_mi() para leer
--      COALESCE(cg.ui_config_json->'rolesAfectados', cg.ui_config_json->'rolesPausados'),
--      alineándola con authService.ts.
-- =============================================================================

-- 1. Restricción de SELECT por columnas en public.usuarios_sistema
DO $$
DECLARE
  v_sensitive_cols TEXT;
  v_public_cols    TEXT;
BEGIN
  IF to_regclass('public.usuarios_sistema') IS NULL THEN
    RAISE NOTICE 'public.usuarios_sistema no existe; se omite el hardening de columnas.';
    RETURN;
  END IF;

  -- Revocar SELECT a nivel de tabla (y privilegios de columna previos) para PUBLIC, anon y authenticated
  REVOKE SELECT ON TABLE public.usuarios_sistema FROM PUBLIC, anon, authenticated;

  -- Revocación explícita adicional sobre columnas sensibles si existen
  SELECT string_agg(format('%I', c.column_name), ', ' ORDER BY c.ordinal_position)
  INTO v_sensitive_cols
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'usuarios_sistema'
    AND c.column_name IN ('password_hash', 'salt', 'gemini_api_key');

  IF v_sensitive_cols IS NOT NULL THEN
    EXECUTE format(
      'REVOKE SELECT (%s) ON TABLE public.usuarios_sistema FROM PUBLIC, anon, authenticated',
      v_sensitive_cols
    );
  END IF;

  -- Re-otorgar SELECT únicamente sobre columnas no sensibles existentes al rol authenticated
  -- (la política RLS rls_select_usuarios_sistema continúa aplicando a nivel de fila)
  SELECT string_agg(format('%I', c.column_name), ', ' ORDER BY c.ordinal_position)
  INTO v_public_cols
  FROM information_schema.columns c
  WHERE c.table_schema = 'public'
    AND c.table_name = 'usuarios_sistema'
    AND c.column_name NOT IN ('password_hash', 'salt', 'gemini_api_key');

  IF v_public_cols IS NOT NULL THEN
    EXECUTE format(
      'GRANT SELECT (%s) ON TABLE public.usuarios_sistema TO authenticated',
      v_public_cols
    );
  END IF;
END $$;

-- 2. Restringir public.admin_sync_user_credentials exclusivamente a super_usuario (is_slep_admin)
-- Firma verificada en 20261118120000_auth_sync_and_password_reset_fix.sql:
--   admin_sync_user_credentials(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) RETURNS UUID
CREATE OR REPLACE FUNCTION public.admin_sync_user_credentials(
  p_user_id TEXT,
  p_email TEXT,
  p_password_plain TEXT DEFAULT NULL,
  p_password_hash TEXT DEFAULT NULL,
  p_salt TEXT DEFAULT NULL,
  p_debe_cambiar_password BOOLEAN DEFAULT FALSE
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_uid   UUID := auth.uid();
  v_caller_role  TEXT;
  v_target_email TEXT;
  v_uid          UUID;
BEGIN
  IF v_caller_uid IS NULL OR NOT public.is_slep_admin() THEN
    RAISE EXCEPTION 'Permiso denegado: solo super_usuario puede sincronizar credenciales.';
  END IF;

  SELECT u.role INTO v_caller_role
  FROM public.usuarios_sistema u
  WHERE u.auth_uid = v_caller_uid
    AND u.activo = TRUE
  LIMIT 1;

  v_target_email := NULLIF(lower(trim(COALESCE(p_email, ''))), '');
  IF v_target_email IS NULL AND NULLIF(trim(COALESCE(p_user_id, '')), '') IS NOT NULL THEN
    SELECT lower(trim(u.email)) INTO v_target_email
    FROM public.usuarios_sistema u
    WHERE u.id = p_user_id
    LIMIT 1;
  END IF;

  -- Protección explícita: nadie sin rol super_usuario puede modificar una cuenta super_usuario
  IF EXISTS (
    SELECT 1
    FROM public.usuarios_sistema u
    WHERE u.role = 'super_usuario'
      AND (
        (NULLIF(trim(COALESCE(p_user_id, '')), '') IS NOT NULL AND u.id = p_user_id)
        OR (v_target_email IS NOT NULL AND lower(trim(u.email)) = v_target_email)
      )
  ) AND COALESCE(v_caller_role, '') <> 'super_usuario' THEN
    RAISE EXCEPTION 'Permiso denegado: no está permitido modificar cuentas con rol super_usuario.';
  END IF;

  UPDATE public.usuarios_sistema
  SET password_hash = COALESCE(NULLIF(p_password_hash, ''), password_hash),
      salt = COALESCE(NULLIF(p_salt, ''), salt),
      debe_cambiar_password = COALESCE(p_debe_cambiar_password, debe_cambiar_password),
      updated_at = timezone('utc'::text, now())
  WHERE (NULLIF(trim(COALESCE(p_user_id, '')), '') IS NOT NULL AND id = p_user_id)
     OR (v_target_email IS NOT NULL AND lower(trim(email)) = v_target_email);

  IF v_target_email IS NOT NULL THEN
    v_uid := public.internal_upsert_auth_user(v_target_email, p_password_plain);
  END IF;

  RETURN v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_sync_user_credentials(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_sync_user_credentials(TEXT, TEXT, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;

-- 3. Endurecer public.verify_and_sync_auth_user(TEXT, TEXT, TEXT)
-- Firma verificada en 20261118120000_auth_sync_and_password_reset_fix.sql:
--   verify_and_sync_auth_user(TEXT, TEXT, TEXT) RETURNS BOOLEAN
CREATE OR REPLACE FUNCTION public.verify_and_sync_auth_user(
  p_login TEXT,
  p_password_plain TEXT,
  p_candidate_hash TEXT DEFAULT NULL
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_caller_uid UUID := auth.uid();
  v_auth_email TEXT;
  v_auth_pwd   TEXT;
  v_user       RECORD;
  v_matched    BOOLEAN := FALSE;
BEGIN
  -- Requiere sesión autenticada
  IF v_caller_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  IF p_login IS NULL OR trim(p_login) = '' OR p_password_plain IS NULL OR p_password_plain = '' THEN
    RETURN FALSE;
  END IF;

  -- Obtener datos del usuario autenticado real en auth.users
  SELECT a.email, a.encrypted_password
  INTO v_auth_email, v_auth_pwd
  FROM auth.users a
  WHERE a.id = v_caller_uid
    AND a.deleted_at IS NULL
  LIMIT 1;

  IF v_auth_email IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT u.id, u.email, u.auth_uid, u.password_hash, u.salt, u.activo
  INTO v_user
  FROM public.usuarios_sistema u
  WHERE lower(trim(u.email)) = lower(trim(p_login))
     OR lower(trim(u.username)) = lower(trim(p_login))
     OR split_part(lower(trim(u.email)), '@', 1) = lower(trim(p_login))
  LIMIT 1;

  IF NOT FOUND
     OR v_user.activo IS FALSE
     OR v_user.password_hash IS NULL
     OR v_user.password_hash = '' THEN
    RETURN FALSE;
  END IF;

  -- Prohibir operar sobre la cuenta de otro usuario
  IF v_user.auth_uid IS NULL
     OR v_user.auth_uid <> v_caller_uid
     OR lower(trim(v_user.email)) <> lower(trim(v_auth_email)) THEN
    RETURN FALSE;
  END IF;

  -- Verificación server-side contra el hash almacenado
  IF v_user.password_hash LIKE 'pbkdf2_sha256$%' THEN
    v_matched := (
      p_candidate_hash IS NOT NULL
      AND p_candidate_hash <> ''
      AND v_user.password_hash = p_candidate_hash
    );
  ELSE
    v_matched := (
      v_user.salt IS NOT NULL
      AND v_user.salt <> ''
      AND v_user.password_hash = encode(extensions.digest(p_password_plain || v_user.salt, 'sha256'), 'hex')
    );
  END IF;

  -- No sobrescribir encrypted_password en auth.users sin validar la clave actual en servidor
  IF NOT v_matched
     OR v_auth_pwd IS NULL
     OR v_auth_pwd <> extensions.crypt(p_password_plain, v_auth_pwd) THEN
    RETURN FALSE;
  END IF;

  PERFORM public.internal_upsert_auth_user(v_user.email, NULL);
  RETURN TRUE;
END;
$$;

-- Revocar EXECUTE a PUBLIC y anon sobre RPCs sensibles de autenticación
DO $$
BEGIN
  IF to_regprocedure('public.verify_and_sync_auth_user(text, text, text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.verify_and_sync_auth_user(TEXT, TEXT, TEXT) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.verify_and_sync_auth_user(TEXT, TEXT, TEXT) TO authenticated;
  END IF;

  IF to_regprocedure('public.get_login_challenge(text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.get_login_challenge(TEXT) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.get_login_challenge(TEXT) TO authenticated;
  END IF;

  IF to_regprocedure('public.resolve_login_profile(text)') IS NOT NULL THEN
    REVOKE ALL ON FUNCTION public.resolve_login_profile(TEXT) FROM PUBLIC;
    GRANT EXECUTE ON FUNCTION public.resolve_login_profile(TEXT) TO anon, authenticated;
  END IF;
END $$;

-- 4. Corregir public.is_pausa_uatp_activa_para_mi()
-- Lee COALESCE(rolesAfectados, rolesPausados) para alinearse con authService.ts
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
  );
$$;
