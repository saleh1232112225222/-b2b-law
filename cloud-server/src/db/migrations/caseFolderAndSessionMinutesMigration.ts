/**
 * Additive & Reversible PostgreSQL Migration:
 *  1. `case_folders` with UNIQUE(company_id, case_number) & partial UNIQUE(company_id, case_id).
 *  2. `case_session_minutes` ("ضبط الجلسات") with UNIQUE(company_id, case_id, session_number),
 *     index on (company_id, case_id, session_number), PDF storage columns, deadlines, and linked task_id.
 *  3. Additive `sessions.minutes_status` column (DEFAULT 'PENDING').
 */
export type QueryExecutor = (sql: string, params?: any[]) => Promise<any>

export async function up(exec: QueryExecutor): Promise<void> {
  await exec(`
    CREATE TABLE IF NOT EXISTS case_folders (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      case_id TEXT,
      case_number TEXT NOT NULL,
      folder_name TEXT NOT NULL,
      folder_path TEXT NOT NULL,
      created_by TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `)

  await exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_case_folders_company_case_number
      ON case_folders (company_id, case_number)
  `)

  await exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_case_folders_company_case_id
      ON case_folders (company_id, case_id)
      WHERE case_id IS NOT NULL AND TRIM(case_id) <> ''
  `)

  await exec(`
    CREATE TABLE IF NOT EXISTS case_session_minutes (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      case_id TEXT NOT NULL,
      session_id TEXT,
      session_number INTEGER NOT NULL,
      session_date TEXT NOT NULL,
      required_action_type TEXT,
      required_actions TEXT NOT NULL,
      deadline_mode TEXT,
      deadline_days INTEGER,
      due_date TEXT,
      pdf_path TEXT,
      pdf_file_name TEXT,
      pdf_data_base64 TEXT,
      task_id TEXT,
      session_outcome TEXT,
      status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ISSUED', 'CLOSED')),
      issued_at TIMESTAMPTZ,
      closed_at TIMESTAMPTZ,
      issued_by TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    )
  `)

  // Additive column upgrades for existing deployments
  await exec(`ALTER TABLE case_session_minutes ADD COLUMN IF NOT EXISTS required_action_type TEXT`)
  await exec(`ALTER TABLE case_session_minutes ADD COLUMN IF NOT EXISTS deadline_mode TEXT`)
  await exec(`ALTER TABLE case_session_minutes ADD COLUMN IF NOT EXISTS deadline_days INTEGER`)
  await exec(`ALTER TABLE case_session_minutes ADD COLUMN IF NOT EXISTS due_date TEXT`)
  await exec(`ALTER TABLE case_session_minutes ADD COLUMN IF NOT EXISTS pdf_path TEXT`)
  await exec(`ALTER TABLE case_session_minutes ADD COLUMN IF NOT EXISTS pdf_file_name TEXT`)
  await exec(`ALTER TABLE case_session_minutes ADD COLUMN IF NOT EXISTS pdf_data_base64 TEXT`)
  await exec(`ALTER TABLE case_session_minutes ADD COLUMN IF NOT EXISTS task_id TEXT`)

  await exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_case_session_minutes_company_case_num
      ON case_session_minutes (company_id, case_id, session_number)
  `)

  await exec(`
    CREATE INDEX IF NOT EXISTS idx_case_session_minutes_company_case_id
      ON case_session_minutes (company_id, case_id)
  `)

  await exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_case_session_minutes_company_session_id
      ON case_session_minutes (company_id, session_id)
      WHERE session_id IS NOT NULL AND TRIM(session_id) <> ''
  `)

  await exec(`ALTER TABLE sessions ADD COLUMN IF NOT EXISTS minutes_status TEXT DEFAULT 'PENDING'`)

  // Additive PDF columns on judgments (if judgments table exists)
  await exec(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'judgments'
      ) THEN
        ALTER TABLE judgments ADD COLUMN IF NOT EXISTS pdf_path TEXT;
        ALTER TABLE judgments ADD COLUMN IF NOT EXISTS pdf_file_name TEXT;
        ALTER TABLE judgments ADD COLUMN IF NOT EXISTS pdf_data_base64 TEXT;
      END IF;
    END $$;
  `)
}

export async function down(exec: QueryExecutor): Promise<void> {
  await exec(`DROP INDEX IF EXISTS idx_case_session_minutes_company_session_id`)
  await exec(`DROP INDEX IF EXISTS idx_case_session_minutes_company_case_id`)
  await exec(`DROP INDEX IF EXISTS idx_case_session_minutes_company_case_num`)
  await exec(`DROP TABLE IF EXISTS case_session_minutes`)

  await exec(`DROP INDEX IF EXISTS idx_case_folders_company_case_id`)
  await exec(`DROP INDEX IF EXISTS idx_case_folders_company_case_number`)
  await exec(`DROP TABLE IF EXISTS case_folders`)
}
