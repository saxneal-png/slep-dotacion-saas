-- Elimina filas duplicadas abiertas en solicitudes_movimiento_dotacion
-- conservando la solicitud original más antigua por (periodo, rbd, funcionario_id, tipo_movimiento)
-- e impide futuros duplicados abiertos desde múltiples navegadores/sesiones.

WITH ranked AS (
  SELECT
    id,
    ROW_NUMBER() OVER (
      PARTITION BY periodo, rbd, funcionario_id, tipo_movimiento
      ORDER BY created_at ASC, id ASC
    ) AS rn
  FROM public.solicitudes_movimiento_dotacion
  WHERE estado_revision IN ('PENDIENTE', 'EN_REVISION_UATP', 'VISADO_UATP')
)
DELETE FROM public.solicitudes_movimiento_dotacion s
USING ranked r
WHERE s.id = r.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS uq_solicitudes_mov_abierta
ON public.solicitudes_movimiento_dotacion (periodo, rbd, funcionario_id, tipo_movimiento)
WHERE estado_revision IN ('PENDIENTE', 'EN_REVISION_UATP', 'VISADO_UATP');
