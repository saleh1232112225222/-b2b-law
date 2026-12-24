import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import express from 'express'
import http from 'http'

// Isolated in-memory PostgreSQL (PGlite). Never touches the real cloud database.
const db = new PGlite()
async function pgliteQuery(sql: string, params?: any[]) {
  const res = await db.query(sql, params)
  return { rows: res.rows, rowCount: res.rows.length, command: '', oid: 0, fields: res.fields as any }
}

import * as dbConn from '../db/connection'
vi.spyOn(dbConn, 'query').mockImplementation((sql: string, params?: any[]) => pgliteQuery(sql, params) as any)

import { generateToken } from '../middleware/auth'
import { reportsRouter } from '../routes/reports'
import { buildCloudSessionsReport } from '../services/sessionsReport'

const tenantA = '11111111-1111-4111-8111-111111111111'
const tenantB = '22222222-2222-4222-8222-222222222222'
const MONTHS: Record<string, number> = {
  '2025-06': 15,
  '2025-07': 15,
  '2025-08': 19,
  '2025-09': 22,
  '2025-10': 26,
  '2025-11': 23,
  '2025-12': 10
}
const FROM = '2025-06-01'
const TO = '2025-12-31'

async function setup() {
  await db.exec(`
    CREATE TABLE companies (id TEXT PRIMARY KEY, name TEXT NOT NULL, trial_expires_at TEXT DEFAULT '2030-01-01');
    CREATE TABLE users (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, username TEXT NOT NULL, full_name TEXT, role_key TEXT, employee_id TEXT);
    CREATE TABLE permissions (company_id TEXT NOT NULL, permission_key TEXT NOT NULL, permission_name TEXT NOT NULL, module_key TEXT NOT NULL, PRIMARY KEY (company_id, permission_key));
    CREATE TABLE role_permissions (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, role_key TEXT NOT NULL, permission_key TEXT NOT NULL, UNIQUE (company_id, role_key, permission_key));
    CREATE TABLE user_permissions (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, user_id TEXT NOT NULL, permission_key TEXT NOT NULL, is_allowed BOOLEAN NOT NULL DEFAULT TRUE, UNIQUE (company_id, user_id, permission_key));
    CREATE TABLE subscriptions (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, status TEXT DEFAULT 'active', current_period_end TIMESTAMPTZ, trial_end TIMESTAMPTZ, created_at TIMESTAMPTZ DEFAULT NOW());
    CREATE TABLE clients (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, name TEXT NOT NULL);
    CREATE TABLE cases (id TEXT PRIMARY KEY, company_id TEXT NOT NULL, case_number TEXT NOT NULL, client_id TEXT, opponent_name TEXT, court TEXT);
    -- Mirrors production types: date is DATE, is_archived is BOOLEAN
    CREATE TABLE sessions (
      id TEXT PRIMARY KEY, company_id TEXT NOT NULL, case_id TEXT NOT NULL, date DATE NOT NULL, date_hijri TEXT,
      time TEXT, court_room TEXT, status TEXT, notes TEXT, result TEXT, is_archived BOOLEAN DEFAULT false
    );
  `)
  await db.query(`INSERT INTO companies (id, name) VALUES ($1,'A'),($2,'B')`, [tenantA, tenantB])
  await db.query(
    `INSERT INTO users (id, company_id, username, full_name, role_key) VALUES ('ua',$1,'adminA','Admin A','admin')`,
    [tenantA]
  )
  await db.query(
    `INSERT INTO clients VALUES ('cl1',$1,'شركة الأفق'),('cl2',$1,'مؤسسة النماء'),('clB',$2,'عميل شركة باء')`,
    [tenantA, tenantB]
  )
  await db.query(
    `INSERT INTO cases VALUES
      ('c1',$1,'1001','cl1','خصم 1','المحكمة التجارية'),
      ('c2',$1,'1002','cl2','خصم 2','المحكمة العمالية'),
      ('c3',$1,'1003','cl1','خصم 3','المحكمة العامة'),
      ('c6',$1,'1006','cl2','خصم واحد','المحكمة العامة'),
      ('c7',$1,'1007',NULL,'خصم بلا موكل','المحكمة العامة'),
      ('cB',$2,'2001','clB','خصم باء','محكمة باء')`,
    [tenantA, tenantB]
  )
  const caseIds = ['c1', 'c2', 'c3']
  let n = 0
  const values: string[] = []
  const params: any[] = [tenantA]
  for (const [month, count] of Object.entries(MONTHS)) {
    for (let i = 0; i < count; i++) {
      const day = String((i % 28) + 1).padStart(2, '0')
      const time = i % 3 === 0 ? '09:00' : `1${i % 10}:00`
      params.push(`s${String(n).padStart(4, '0')}`, caseIds[n % 3], `${month}-${day}`, time)
      const b = params.length
      values.push(`($${b - 3}, $1, $${b - 2}, $${b - 1}::date, $${b}, 'قاعة', 'منتهية', 'ملاحظة', false)`)
      n++
    }
  }
  await db.query(
    `INSERT INTO sessions (id, company_id, case_id, date, time, court_room, status, notes, is_archived) VALUES ${values.join(',')}`,
    params
  )
  await db.query(
    `INSERT INTO sessions (id, company_id, case_id, date, time, court_room, status, notes, is_archived) VALUES
      ('s-c6',$1,'c6','2025-07-15','10:00','قاعة 6','منتهية','',false),
      ('s-c7a',$1,'c7','2025-09-03','11:00','قاعة 7','منتهية','',false),
      ('s-c7b',$1,'c7','2025-09-04','11:00','قاعة 7','منتهية','',false),
      ('s-arch',$1,'c1','2025-10-05','09:00','قاعة','منتهية','',true),
      ('s-before',$1,'c3','2025-05-31','09:00','قاعة','منتهية','',false),
      ('s-first',$1,'c3','2025-06-01','08:00','قاعة','منتهية','',false),
      ('s-last',$1,'c3','2025-12-31','23:00','قاعة','منتهية','',false),
      ('s-after',$1,'c3','2026-01-01','09:00','قاعة','منتهية','',false),
      ('s-tenantB',$2,'cB','2025-10-10','09:00','قاعة','منتهية','',false)`,
    [tenantA, tenantB]
  )
}

describe('Cloud sessions report — same contract as Desktop (PGlite, >50 rows)', () => {
  let server: http.Server
  let baseUrl: string
  let token: string

  beforeAll(async () => {
    await setup()
    token = generateToken({ companyId: tenantA, userId: 'ua', username: 'adminA', roleKey: 'admin' })
    const app = express()
    app.use(express.json())
    app.use('/reports', reportsRouter)
    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        baseUrl = `http://127.0.0.1:${(server.address() as any).port}`
        resolve()
      })
    })
  })

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  const get = async (qs: Record<string, any>) => {
    const url = new URL(`${baseUrl}/reports/sessions`)
    Object.entries(qs).forEach(([k, v]) => v !== undefined && url.searchParams.set(k, String(v)))
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } })
    expect(res.status).toBe(200)
    return res.json() as Promise<any>
  }

  it('GET /reports/sessions: total = sum(monthly) = union of pages = source; tenant isolated', async () => {
    const first = await get({ from: FROM, to: TO, page: 1, pageSize: 50 })
    const source = (
      await db.query(
        `SELECT id, LEFT(date::text,7) m FROM sessions WHERE company_id=$1 AND NOT is_archived AND date BETWEEN $2 AND $3`,
        [tenantA, FROM, TO]
      )
    ).rows as any[]
    expect(source.length).toBe(130 + 1 + 2 + 2)
    expect(first.pageInfo.totalRows).toBe(source.length)
    expect(first.summary.monthlyTotal).toBe(source.length)
    expect(first.pageInfo.totalPages).toBe(Math.ceil(source.length / 50))

    const all = [...first.rows]
    for (let p = 2; p <= first.pageInfo.totalPages; p++) {
      const page = await get({ from: FROM, to: TO, page: p, pageSize: 50 })
      expect(page.monthly).toEqual(first.monthly) // chart does not depend on the page
      all.push(...page.rows)
    }
    const ids = all.map((r: any) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(new Set(ids)).toEqual(new Set(source.map((s) => s.id)))
    expect(ids).not.toContain('s-tenantB')
    expect(ids).not.toContain('s-arch')

    const expected: Record<string, number> = {}
    for (const s of source) expected[s.m] = (expected[s.m] || 0) + 1
    expect(Object.fromEntries(first.monthly.map((m: any) => [m.month, m.count]))).toEqual(expected)

    // Dates are returned as plain YYYY-MM-DD (no timezone shift)
    expect(first.rows.every((r: any) => /^\d{4}-\d{2}-\d{2}$/.test(r.date))).toBe(true)
    // Names are joined (previously missing on the cloud route)
    expect(first.rows.some((r: any) => r.client_name && r.court_name && r.opponent_name)).toBe(true)
  })

  it('boundaries, out-of-range vs no results, cases without client, ordinal and search', async () => {
    const svc = (p: any) => buildCloudSessionsReport(tenantA, p)
    const all = await svc({ from: FROM, to: TO, all: true })
    const ids = new Set(all.rows.map((r: any) => r.id))
    expect(ids.has('s-first') && ids.has('s-last')).toBe(true)
    expect(ids.has('s-before') || ids.has('s-after')).toBe(false)

    const stale = await svc({ from: FROM, to: TO, caseId: 'c6', page: 2, pageSize: 50 })
    expect(stale.pageInfo).toMatchObject({ totalRows: 1, totalPages: 1, outOfRange: true })
    expect(stale.rows).toEqual([])
    const none = await svc({ from: '2030-01-01', to: '2030-12-31', page: 3 })
    expect(none.pageInfo).toMatchObject({ totalRows: 0, outOfRange: false })

    const c7 = await svc({ caseId: 'c7', all: true })
    expect(c7.pageInfo.totalRows).toBe(2)
    expect(all.summary.withoutClient).toBe(2)

    const c1All = (await svc({ caseId: 'c1', all: true })).rows
    const byId = new Map(c1All.map((r: any) => [r.id, r.session_ordinal]))
    const ordinals = c1All.map((r: any) => r.session_ordinal).sort((a: number, b: number) => a - b)
    expect(ordinals).toEqual(Array.from({ length: c1All.length }, (_, i) => i + 1))
    const narrow = (await svc({ caseId: 'c1', from: '2025-11-01', to: '2025-11-30', all: true })).rows
    for (const r of narrow) expect(r.session_ordinal).toBe(byId.get(r.id))

    const searched = await svc({ q: 'مؤسسه', from: FROM, to: TO, all: true })
    expect(searched.rows.length).toBeGreaterThan(0)
    expect(searched.rows.every((r: any) => r.client_name === 'مؤسسة النماء')).toBe(true)
    expect(searched.summary.monthlyTotal).toBe(searched.pageInfo.totalRows)
    expect(searched.rows.length).toBe(searched.pageInfo.totalRows)
  })
})
