-- ============================================================
-- PATCH — promessas (prazo opcional num hábito).
-- `schema.sql` já contém isto; rode este arquivo no SQL editor do Supabase
-- num banco que já existe. Idempotente.
-- ============================================================

set lock_timeout = '8s';

alter table public.habits add column if not exists promise jsonb;  -- { start: "YYYY-MM-DD", days }; null = sem promessa
