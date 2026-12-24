import { query } from '../db/connection'

/**
 * Cloud sessions report (تقرير الجلسات) — same contract and semantics as the Desktop
 * SessionsReportService:
 *  - Total, monthly chart and rows share ONE WHERE clause and are computed before pagination.
 *  - Stable ordering (date, time, id) for pagination.
 *  - `outOfRange` distinguishes a page past the end from "no results".
 *  - `session_ordinal` = position within the case's full non-archived history.
 *  - `all: true` returns every matching row (exports).
 *  - Tenant isolated by company_id on every joined table. Read-only.
 */

export interface CloudSessionsReportParams {
  from?: string
  to?: string
  q?: string
  caseId?: string
  status?: string
  page?: number | string
  pageSize?: number | string
  all?: boolean | string
}

export const CLOUD_SESSIONS_MAX_PAGE_SIZE = 500

export const normalizeArabicSearch = (value: string): string =>
  value.trim().replace(/[أإآ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')

const normCol = (col: string) => `translate(COALESCE(${col}::text, ''), 'أإآةى', 'اااهي')`

const FROM_SQL = `
  FROM sessions s
  LEFT JOIN cases c ON c.id = s.case_id AND c.company_id = s.company_id
  LEFT JOIN clients cl ON cl.id = c.client_id AND cl.company_id = s.company_id
`

const toInt = (v: unknown, fallback: number) => {
  const n = parseInt(String(v ?? ''), 10)
  return Number.isFinite(n) ? n : fallback
}

export function buildCloudSessionsWhere(companyId: string, params: CloudSessionsReportParams) {
  const values: any[] = [companyId]
  let idx = 2
  const archived = params.status === 'archived'
  let where = `WHERE s.company_id = $1 AND COALESCE(s.is_archived, false) = ${archived ? 'true' : 'false'}`

  if (params.caseId) {
    where += ` AND s.case_id::text = $${idx++}`
    values.push(String(params.caseId))
  }
  if (params.status && params.status !== 'archived' && params.status !== 'الكل') {
    where += ` AND s.status = $${idx++}`
    values.push(params.status)
  }
  if (params.from) {
    where += ` AND LEFT(s.date::text, 10) >= $${idx++}`
    values.push(String(params.from).slice(0, 10))
  }
  if (params.to) {
    where += ` AND LEFT(s.date::text, 10) <= $${idx++}`
    values.push(String(params.to).slice(0, 10))
  }
  if (params.q && String(params.q).trim()) {
    const p = `$${idx++}`
    values.push(`%${normalizeArabicSearch(String(params.q))}%`)
    where += ` AND (
      ${normCol('s.court_room')} ILIKE ${p} OR
      ${normCol('s.notes')} ILIKE ${p} OR
      ${normCol('c.case_number')} ILIKE ${p} OR
      ${normCol('cl.name')} ILIKE ${p} OR
      ${normCol('c.opponent_name')} ILIKE ${p} OR
      ${normCol('c.court')} ILIKE ${p}
    )`
  }
  return { where, values, nextIdx: idx }
}

const ORDINAL_SQL = `
  CASE WHEN COALESCE(s.is_archived, false) = false THEN (
    SELECT COUNT(*)::int FROM sessions s2
    WHERE s2.company_id = s.company_id
      AND s2.case_id = s.case_id
      AND COALESCE(s2.is_archived, false) = false
      AND (
        s2.date < s.date
        OR (s2.date = s.date AND COALESCE(s2.time, '') < COALESCE(s.time, ''))
        OR (s2.date = s.date AND COALESCE(s2.time, '') = COALESCE(s.time, '') AND s2.id::text <= s.id::text)
      )
  ) ELSE NULL END
`

export async function buildCloudSessionsReport(companyId: string, params: CloudSessionsReportParams = {}) {
  const { where, values, nextIdx } = buildCloudSessionsWhere(companyId, params)

  const aggRes = await query(
    `SELECT COUNT(*)::int AS total,
            COALESCE(SUM(CASE WHEN cl.id IS NULL THEN 1 ELSE 0 END), 0)::int AS without_client,
            COALESCE(SUM(CASE WHEN c.id IS NULL THEN 1 ELSE 0 END), 0)::int AS without_case
     ${FROM_SQL} ${where}`,
    values
  )
  const agg = aggRes.rows[0] || {}
  const totalRows = Number(agg.total || 0)

  const monthlyRes = await query(
    `SELECT COALESCE(NULLIF(LEFT(s.date::text, 7), ''), 'غير معروف') AS month, COUNT(*)::int AS count
     ${FROM_SQL} ${where}
     GROUP BY 1
     ORDER BY 1`,
    values
  )
  const monthly = monthlyRes.rows.map((m: any) => ({ month: String(m.month), count: Number(m.count) }))
  const monthlyTotal = monthly.reduce((sum: number, m: any) => sum + m.count, 0)

  const all = params.all === true || String(params.all) === 'true'
  const pageSize = all
    ? Math.max(1, totalRows)
    : Math.max(1, Math.min(CLOUD_SESSIONS_MAX_PAGE_SIZE, toInt(params.pageSize, 50)))
  const page = all ? 1 : Math.max(1, toInt(params.page, 1))
  const totalPages = Math.max(1, Math.ceil(totalRows / pageSize))
  const outOfRange = totalRows > 0 && page > totalPages
  const offset = (page - 1) * pageSize

  let rows: any[] = []
  if (!outOfRange) {
    const rowsRes = await query(
      `SELECT
         s.*,
         LEFT(s.date::text, 10) AS date,
         c.case_number,
         cl.name AS client_name,
         c.opponent_name AS opponent_name,
         c.court AS court_name,
         s.court_room AS court_room_label,
         ${ORDINAL_SQL} AS session_ordinal
       ${FROM_SQL}
       ${where}
       ORDER BY s.date DESC, s.time DESC NULLS LAST, s.id DESC
       LIMIT $${nextIdx} OFFSET $${nextIdx + 1}`,
      [...values, pageSize, offset]
    )
    rows = rowsRes.rows
  }

  return {
    rows,
    pageInfo: { page, pageSize, totalRows, totalPages, outOfRange },
    monthly,
    summary: {
      totalRows,
      monthlyTotal,
      withoutClient: Number(agg.without_client || 0),
      withoutCase: Number(agg.without_case || 0)
    },
    filters: {
      from: params.from || '',
      to: params.to || '',
      status: params.status || '',
      q: params.q || '',
      caseId: params.caseId || ''
    }
  }
}
