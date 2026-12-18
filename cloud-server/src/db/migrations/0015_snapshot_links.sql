ALTER TABLE IF EXISTS public.expense_categories ADD COLUMN IF NOT EXISTS key text;
ALTER TABLE public.session_client_reports
  ADD COLUMN IF NOT EXISTS legacy_approved_by text,
  ADD COLUMN IF NOT EXISTS legacy_sent_by text,
  ADD COLUMN IF NOT EXISTS legacy_reviewed_by text;

-- Some older deployments retained the original clients FK from 0000.
-- Repair only the single-column defendant link, never the client link.
DO $$
DECLARE wrong record;
BEGIN
  FOR wrong IN
    SELECT c.conname FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attname='defendant_id'
    WHERE c.conrelid='public.case_parties'::regclass AND c.contype='f'
      AND c.conkey=ARRAY[a.attnum] AND c.confrelid='public.clients'::regclass
  LOOP
    EXECUTE format('ALTER TABLE public.case_parties DROP CONSTRAINT %I', wrong.conname);
  END LOOP;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_attribute a ON a.attrelid=c.conrelid AND a.attname='defendant_id'
    JOIN pg_attribute b ON b.attrelid=c.confrelid AND b.attname='id'
    WHERE c.conrelid='public.case_parties'::regclass AND c.contype='f'
      AND c.conkey=ARRAY[a.attnum] AND c.confkey=ARRAY[b.attnum]
      AND c.confrelid='public.defendants'::regclass
  ) THEN
    ALTER TABLE public.case_parties ADD CONSTRAINT case_parties_defendant_id_defendants_id_fk
      FOREIGN KEY (defendant_id) REFERENCES public.defendants(id) ON DELETE SET NULL;
  END IF;
END $$;
