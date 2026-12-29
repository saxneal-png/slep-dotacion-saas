-- ==============================================================================
-- MIGRACIÓN PROPUESTA (NO EJECUTAR AUTOMÁTICAMENTE)
-- Módulo Auditor y Conciliador de Dotación (Excel RR. HH. vs. SaaS 2027)
-- Propósito: Persistir sesiones de auditoría y notas de revisión de brechas
--            sin tocar ninguna tabla productiva (docentes, asistentes_educacion,
--            establecimientos, asignaciones_horarias).
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.auditoria_conciliacion_sesiones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  periodo_saas INTEGER NOT NULL DEFAULT 2027,
  periodo_excel TEXT NOT NULL,
  nombre_archivo_excel TEXT NOT NULL,
  filas_excel_reales INTEGER NOT NULL DEFAULT 0,
  horas_excel_docentes NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  horas_saas_real_docentes NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  dif_neta_docentes NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  variacion_bruta_docentes NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  residuo_no_explicado NUMERIC(10,2) NOT NULL DEFAULT 0.00,
  creado_por_id TEXT REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  creado_por_nombre TEXT,
  resumen_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.auditoria_conciliacion_notas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sesion_id UUID NOT NULL REFERENCES public.auditoria_conciliacion_sesiones(id) ON DELETE CASCADE,
  clave_brecha TEXT NOT NULL, -- formato: RUN|RBD|FINANCIAMIENTO
  run_normalizado VARCHAR(15) NOT NULL,
  rbd VARCHAR(10),
  financiamiento TEXT,
  causa_raiz TEXT,
  estado_revision TEXT NOT NULL CHECK (
    estado_revision IN (
      'PENDIENTE',
      'EXPLICADA_VALIDA',
      'AJUSTAR_EXCEL_RRHH',
      'AJUSTAR_SAAS',
      'REVISAR_DIRECTOR_GDP'
    )
  ) DEFAULT 'PENDIENTE',
  nota TEXT NOT NULL DEFAULT '',
  actualizado_por_id TEXT REFERENCES public.usuarios_sistema(id) ON DELETE SET NULL,
  actualizado_por_nombre TEXT,
  actualizado_en TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now()),
  CONSTRAINT uq_auditoria_nota_sesion_clave UNIQUE (sesion_id, clave_brecha)
);

CREATE INDEX IF NOT EXISTS idx_aud_conc_notas_sesion
  ON public.auditoria_conciliacion_notas(sesion_id);

CREATE INDEX IF NOT EXISTS idx_aud_conc_notas_run
  ON public.auditoria_conciliacion_notas(run_normalizado);

CREATE INDEX IF NOT EXISTS idx_aud_conc_notas_rbd
  ON public.auditoria_conciliacion_notas(rbd);

ALTER TABLE public.auditoria_conciliacion_sesiones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.auditoria_conciliacion_notas ENABLE ROW LEVEL SECURITY;

-- Nota: Antes de aplicar en producción, ajustar las políticas RLS según los roles
-- de nivel central definidos en 20261113_auth_rls_hardening.sql.
DROP POLICY IF EXISTS "rls_aud_conc_sesiones_auth" ON public.auditoria_conciliacion_sesiones;
CREATE POLICY "rls_aud_conc_sesiones_auth"
  ON public.auditoria_conciliacion_sesiones
  FOR ALL TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');

DROP POLICY IF EXISTS "rls_aud_conc_notas_auth" ON public.auditoria_conciliacion_notas;
CREATE POLICY "rls_aud_conc_notas_auth"
  ON public.auditoria_conciliacion_notas
  FOR ALL TO authenticated
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');
