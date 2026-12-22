ALTER TABLE public.asistentes_educacion
  ADD COLUMN IF NOT EXISTS es_reemplazo BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS reemplazo_de_run TEXT;

CREATE INDEX IF NOT EXISTS idx_asistentes_es_reemplazo
  ON public.asistentes_educacion (periodo, es_reemplazo)
  WHERE es_reemplazo = true;
