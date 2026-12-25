import type { QueryExecutor } from './caseFolderAndSessionMinutesMigration'

/**
 * Additive & Reversible PostgreSQL Migration for "الطلبات والمذكرات" (`case_requests`):
 * - Creates `case_requests` with UNIQUE(company_id, case_id, request_number),
 *   INDEX(company_id, case_id, request_date), idempotency index, and strict CHECK constraints.
 * - Never touches `case_folders`, `case_session_minutes`, `cases`, or `sessions`.
 */
export async function up(exec: QueryExecutor): Promise<void> {
  await exec(`
    CREATE TABLE IF NOT EXISTS case_requests (
      id TEXT PRIMARY KEY,
      company_id TEXT NOT NULL,
      case_id TEXT NOT NULL,
      request_number TEXT NOT NULL,
      request_number_int INTEGER,
      najiz_request_number TEXT,
      request_date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW', 'ACCEPTED', 'REJECTED')),
      submitter_type TEXT NOT NULL CHECK (submitter_type IN ('CLIENT', 'OPPONENT')),
      submitter_id TEXT NOT NULL,
      submitter_name TEXT NOT NULL,
      needs_response BOOLEAN NOT NULL DEFAULT FALSE,
      response_provided BOOLEAN NOT NULL DEFAULT FALSE,
      response_due_date TEXT,
      task_id TEXT,
      description TEXT NOT NULL,
      response_description TEXT,
      notes TEXT,
      pdf_path TEXT,
      pdf_file_name TEXT,
      pdf_data_base64 TEXT,
      idempotency_key TEXT,
      created_by TEXT,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW(),
      CHECK (response_provided = FALSE OR (response_description IS NOT NULL AND TRIM(response_description) <> '')),
      CHECK (needs_response = TRUE OR response_provided = FALSE)
    )
  `)

  await exec(`ALTER TABLE case_requests ADD COLUMN IF NOT EXISTS najiz_request_number TEXT`)
  await exec(`ALTER TABLE case_requests ADD COLUMN IF NOT EXISTS response_due_date TEXT`)
  await exec(`ALTER TABLE case_requests ADD COLUMN IF NOT EXISTS task_id TEXT`)

  await exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_case_requests_company_case_num
      ON case_requests (company_id, case_id, request_number)
  `)

  await exec(`
    CREATE INDEX IF NOT EXISTS idx_case_requests_company_case_date
      ON case_requests (company_id, case_id, request_date)
  `)

  await exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_case_requests_company_idempotency
      ON case_requests (company_id, case_id, idempotency_key)
      WHERE idempotency_key IS NOT NULL AND TRIM(idempotency_key) <> ''
  `)
}

export async function down(exec: QueryExecutor): Promise<void> {
  await exec(`DROP INDEX IF EXISTS idx_case_requests_company_idempotency`)
  await exec(`DROP INDEX IF EXISTS idx_case_requests_company_case_date`)
  await exec(`DROP INDEX IF EXISTS idx_case_requests_company_case_num`)
  await exec(`DROP TABLE IF EXISTS case_requests`)
}
