ALTER TABLE public.task_audit_log ADD COLUMN IF NOT EXISTS legacy_actor_id text;
