import { describe, it, expect } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { up, down } from '../../../../cloud-server/src/db/migrations/caseFolderAndSessionMinutesMigration'
import {
  up as upRequests,
  down as downRequests
} from '../../../../cloud-server/src/db/migrations/caseRequestsMigration'

describe('PostgreSQL Migration: case_folders & case_session_minutes (Additive + Reversible)', () => {
  it('applies up() and down() cleanly without altering existing tables or rows', async () => {
    const pg = new PGlite()
    const exec = (sql: string, params?: any[]) => pg.query(sql, params)

    await pg.exec(`
      CREATE TABLE cases (id TEXT PRIMARY KEY, case_number TEXT NOT NULL);
      CREATE TABLE sessions (id TEXT PRIMARY KEY, case_id TEXT NOT NULL, date TEXT NOT NULL);
      INSERT INTO cases (id, case_number) VALUES ('case-4870579673', '4870579673');
      INSERT INTO sessions (id, case_id, date) VALUES ('sess-1', 'case-4870579673', '2026-12-25');
    `)

    await up(exec)
    // Idempotent re-run must not fail
    await up(exec)

    const tablesUp = await exec(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
    )
    const namesUp = tablesUp.rows.map((r: any) => r.tablename)
    expect(namesUp).toContain('case_folders')
    expect(namesUp).toContain('case_session_minutes')

    // Unique constraint on (company_id, case_number) prevents duplicate case folders
    await exec(
      `INSERT INTO case_folders (id, company_id, case_id, case_number, folder_name, folder_path)
       VALUES ('f1', 'c1', 'case-4870579673', '4870579673', '4870579673', 'OfficeVault/4870579673')`
    )
    await expect(
      exec(
        `INSERT INTO case_folders (id, company_id, case_id, case_number, folder_name, folder_path)
         VALUES ('f2', 'c1', 'case-4870579673', '4870579673', '4870579673 (1)', 'OfficeVault/4870579673 (1)')`
      )
    ).rejects.toThrow()

    // Unique constraint on (company_id, case_id, session_number) prevents duplicate session minutes
    await exec(
      `INSERT INTO case_session_minutes (
         id, company_id, case_id, session_number, session_date,
         required_action_type, required_actions, due_date, status
       ) VALUES ('m1', 'c1', 'case-4870579673', 1, '2026-12-25', 'رد على مذكرة', 'رد تفصيلي', '2026-12-30', 'PENDING')`
    )
    await expect(
      exec(
        `INSERT INTO case_session_minutes (
           id, company_id, case_id, session_number, session_date,
           required_actions, status
         ) VALUES ('m2', 'c1', 'case-4870579673', 1, '2026-12-26', 'تكرار', 'PENDING')`
      )
    ).rejects.toThrow()

    // Reversible down() drops only added tables and preserves existing cases & sessions
    await down(exec)
    const tablesDown = await exec(
      `SELECT tablename FROM pg_tables WHERE schemaname = 'public'`
    )
    const namesDown = tablesDown.rows.map((r: any) => r.tablename)
    expect(namesDown).not.toContain('case_folders')
    expect(namesDown).not.toContain('case_session_minutes')
    expect(namesDown).toContain('cases')
    expect(namesDown).toContain('sessions')

    const existingCase = await exec(`SELECT case_number FROM cases WHERE id = 'case-4870579673'`)
    expect((existingCase.rows[0] as any).case_number).toBe('4870579673')

    // Test case_requests migration (up + UNIQUE + CHECK constraints + reversible down)
    await upRequests(exec)
    await exec(
      `INSERT INTO case_requests (
         id, company_id, case_id, request_number, request_date, status,
         submitter_type, submitter_id, submitter_name, needs_response, response_provided, description
       ) VALUES ('r1','c1','case-4870579673','1','2026-12-25','NEW','CLIENT','cl-1','الموكل',TRUE,FALSE,'مذكرة رد')`
    )
    // Duplicate request_number rejected
    await expect(
      exec(
        `INSERT INTO case_requests (
           id, company_id, case_id, request_number, request_date, status,
           submitter_type, submitter_id, submitter_name, needs_response, response_provided, description
         ) VALUES ('r2','c1','case-4870579673','1','2026-12-26','NEW','CLIENT','cl-1','الموكل',FALSE,FALSE,'تكرار')`
      )
    ).rejects.toThrow()
    // CHECK: response_provided = TRUE without response_description rejected
    await expect(
      exec(
        `INSERT INTO case_requests (
           id, company_id, case_id, request_number, request_date, status,
           submitter_type, submitter_id, submitter_name, needs_response, response_provided, description
         ) VALUES ('r3','c1','case-4870579673','2','2026-12-26','NEW','CLIENT','cl-1','الموكل',TRUE,TRUE,'بدون وصف رد')`
      )
    ).rejects.toThrow()
    // CHECK: needs_response = FALSE with response_provided = TRUE rejected
    await expect(
      exec(
        `INSERT INTO case_requests (
           id, company_id, case_id, request_number, request_date, status,
           submitter_type, submitter_id, submitter_name, needs_response, response_provided, description, response_description
         ) VALUES ('r4','c1','case-4870579673','3','2026-12-26','NEW','CLIENT','cl-1','الموكل',FALSE,TRUE,'تناقض','وصف')`
      )
    ).rejects.toThrow()

    await downRequests(exec)
    const afterReqDown = await exec(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`)
    expect(afterReqDown.rows.map((r: any) => r.tablename)).not.toContain('case_requests')

    await pg.close()
  })
})
