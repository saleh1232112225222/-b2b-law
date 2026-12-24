import {judgmentRows,summaryRows,caseMetrics,taskMetrics,employeeMetrics} from './reportMetrics'
import { classifyJudgmentOutcome, isOfficeLoss, OUTCOME_LABELS_AR, parseJudgmentStageAndFinality, summarizeJudgmentOutcomes, type JudgmentOutcome } from '../shared/judgmentOutcome'

// Responsible lawyer resolution for legal_engagements (aliases: e, emp, ru, uemp).
// responsible_lawyer_id may store employees.id or users.id; never silently shown as "unassigned" when an ID exists.
const LEGAL_LAWYER_NAME_SQL = `COALESCE(NULLIF(TRIM(emp.name), ''), NULLIF(TRIM(uemp.name), ''), NULLIF(TRIM(ru.full_name), ''), NULLIF(TRIM(ru.username), ''), CASE WHEN e.responsible_lawyer_id IS NOT NULL THEN 'معرّف محامٍ غير مطابق' ELSE 'غير معين' END)`
const LEGAL_LAWYER_KEY_SQL = `COALESCE(emp.id::text, uemp.id::text, 'user:' || ru.id::text, CASE WHEN e.responsible_lawyer_id IS NOT NULL THEN 'unmatched' ELSE 'unassigned' END)`
import { Router, Request, Response } from 'express'
import { query } from '../db/connection'
import { authMiddleware } from '../middleware/auth'
import {
  requirePermission,
  requireAnyPermission,
  getUserPermissions
} from '../middleware/permission'
import { getCompanyId } from '../middleware/tenant'
import { buildCloudSessionsReport } from '../services/sessionsReport'
import { buildAttendanceLetterDocxBuffer } from '../services/attendanceLetterDocx'
import {
  buildCanonicalCaseDossier,
  renderMasterCaseDossierHtml
} from '../services/caseDossierService'

async function readCaseMetrics(companyId:string,filters:any={}){
  const rows=await query(`SELECT c.id,c.final_outcome,c.status,c.failure_reason,c.registration_date,c.client_role,c.case_type,c.court,
    c.responsible_user_id,c.claimed_amount,c.awarded_amount,
    COALESCE(NULLIF(TRIM(u.full_name),''),u.username) AS lawyer_name,
    (SELECT MAX(j.judgment_date) FROM judgments j WHERE j.case_id=c.id AND j.company_id=c.company_id) AS judgment_date,
    (SELECT COUNT(*) FROM judgments j WHERE j.case_id=c.id AND j.company_id=c.company_id AND j.judgment_date=(SELECT MAX(jj.judgment_date) FROM judgments jj WHERE jj.case_id=c.id AND jj.company_id=c.company_id)
      AND TRIM(COALESCE(j.favor,''))='لصالح الموكل') AS supporting_wins,
    (SELECT COUNT(*) FROM judgments j WHERE j.case_id=c.id AND j.company_id=c.company_id AND j.judgment_date=(SELECT MAX(jj.judgment_date) FROM judgments jj WHERE jj.case_id=c.id AND jj.company_id=c.company_id)) AS latest_count
    FROM cases c LEFT JOIN users u ON u.id=c.responsible_user_id AND u.company_id=c.company_id WHERE c.company_id=$1`,[companyId])
  return caseMetrics(rows.rows,filters)
}

async function judgmentData(companyId:string,filters:any) {
      const {
        page = '1',
        pageSize = '50',
        caseId,
        clientId,
        lawyerId,
        favor,
        judgmentType,
        from,
        to,
        q
      } = filters

      const limit = Math.min(Math.max(parseInt(pageSize as string) || 50, 1), 500)
      const offset = (Math.max(parseInt(page as string) || 1, 1) - 1) * limit

      let whereSql = 'WHERE j.company_id = $1'
      const params: any[] = [companyId]
      let paramIndex = 2

      if (caseId) {
        whereSql += ` AND j.case_id = $${paramIndex++}`
        params.push(caseId)
      }
      if (clientId) {
        whereSql += ` AND c.client_id = $${paramIndex++}`
        params.push(clientId)
      }
      if (lawyerId) {
        whereSql += ` AND c.responsible_user_id = $${paramIndex++}`
        params.push(lawyerId)
      }
      if (favor) {
        whereSql += ` AND (j.favor = $${paramIndex} OR j.favor ILIKE $${paramIndex})`
        params.push(`%${favor}%`)
        paramIndex++
      }
      if (judgmentType) {
        whereSql += ` AND (j.type = $${paramIndex} OR j.judgment_type = $${paramIndex})`
        params.push(judgmentType)
        paramIndex++
      }
      if (from) {
        whereSql += ` AND j.judgment_date >= $${paramIndex++}`
        params.push(from)
      }
      if (to) {
        whereSql += ` AND j.judgment_date <= $${paramIndex++}`
        params.push(to)
      }
      if (q) {
        whereSql += ` AND (j.judgment_number ILIKE $${paramIndex} OR c.case_number ILIKE $${paramIndex} OR cl.name ILIKE $${paramIndex} OR c.court ILIKE $${paramIndex})`
        params.push(`%${q}%`)
        paramIndex++
      }

      const querySql = `
        SELECT
          j.*,
          COALESCE(j.type, j.judgment_type) as type,
          COALESCE(j.favor, 'غير محدد') as favor,
          c.case_number,
          c.case_type,
          c.court,
          c.client_role,
          c.opponent_name,
          cl.name as client_name
        FROM judgments j
        JOIN cases c ON j.case_id = c.id AND c.company_id = $1
        LEFT JOIN clients cl ON c.client_id = cl.id AND cl.company_id = $1
        ${whereSql}
        ORDER BY j.judgment_date DESC, j.created_at DESC, j.id DESC
      `
      const rowsRes = await query(querySql, params)
      const rawRows = rowsRes.rows

      const sanitizeDeedNumber = (val: any) => {
        if (!val) return { isRegistered: false, display: 'غير مسجل', raw: '' }
        const s = String(val).trim()
        if (
          !s ||
          s === '---' ||
          s === '-' ||
          s === 'غير مسجل' ||
          s === 'غير محدد' ||
          /^0+$/.test(s)
        ) {
          return { isRegistered: false, display: 'غير مسجل', raw: s }
        }
        return { isRegistered: true, display: s, raw: s }
      }

      for (const r of rawRows) {
        const deed = sanitizeDeedNumber(r.judgment_number)
        r.deed_info = deed
        r.display_judgment_number = deed.display
        r.is_deed_registered = deed.isRegistered
        const stageInfo = parseJudgmentStageAndFinality(r.type, r.judgment_type)
        r.normalized_stage = stageInfo.normalizedStage
        r.court_degree = stageInfo.courtDegree
        r.finality_status = stageInfo.finalityStatus
        r.finality_label = stageInfo.finalityLabelAr
        r.is_final_stage = stageInfo.isFinal
        r.outcome = classifyJudgmentOutcome(r.favor, r.client_role)
        r.outcome_label = OUTCOME_LABELS_AR[r.outcome as JudgmentOutcome]
        r.is_office_loss = isOfficeLoss(r.outcome as JudgmentOutcome)

        const plaintiffName =
          r.client_role === 'مدعى عليه'
            ? r.opponent_name || 'غير محدد'
            : r.client_name || 'غير محدد'
        const defendantName =
          r.client_role === 'مدعى عليه'
            ? r.client_name || 'غير محدد'
            : r.opponent_name || 'غير محدد'
        r.plaintiff_name = plaintiffName
        r.defendant_name = defendantName

        if (!r.objection_deadline) {
          r.display_objection_deadline = r.is_final_stage ? 'حكم قطعي / نهائي' : 'غير محدد'
        } else {
          r.display_objection_deadline = r.objection_deadline
        }
      }

      // Conservative Deduplication: group by (case_id, judgment_date, court_degree, finality_status)
      const groups = new Map<string, any[]>()
      for (const r of rawRows) {
        const gKey = `${r.case_id}__${r.judgment_date || ''}__${r.court_degree}__${r.finality_status}`
        if (!groups.has(gKey)) groups.set(gKey, [])
        groups.get(gKey)!.push(r)
      }

      const uniqueRows: any[] = []
      const excludedDuplicates: any[] = []

      for (const [_, gList] of groups.entries()) {
        if (gList.length === 1) {
          uniqueRows.push(gList[0])
        } else {
          gList.sort((a, b) => {
            if (a.is_deed_registered && !b.is_deed_registered) return -1
            if (!a.is_deed_registered && b.is_deed_registered) return 1
            const timeA = new Date(a.created_at || a.judgment_date || 0).getTime()
            const timeB = new Date(b.created_at || b.judgment_date || 0).getTime()
            return timeB - timeA
          })
          uniqueRows.push(gList[0])
          for (let i = 1; i < gList.length; i++) {
            excludedDuplicates.push({
              duplicateId: gList[i].id,
              primaryId: gList[0].id,
              caseNumber: gList[i].case_number,
              judgmentDate: gList[i].judgment_date,
              stage: gList[i].normalized_stage,
              reason: 'تطابق في القضية والتاريخ والمرحلة القضائية'
            })
          }
        }
      }

      uniqueRows.sort((a, b) => {
        const cmpDate = String(b.judgment_date || '').localeCompare(String(a.judgment_date || ''))
        if (cmpDate !== 0) return cmpDate
        return String(b.created_at || '').localeCompare(String(a.created_at || ''))
      })

      // KPIs
      const uniqueCaseIds = new Set(uniqueRows.map((r) => r.case_id))
      const preliminaryCount = uniqueRows.filter((r) => r.court_degree === 'ابتدائي').length
      const appealCount = uniqueRows.filter((r) => r.court_degree === 'استئناف').length
      const finalCount = uniqueRows.filter((r) => r.is_final_stage).length
      const otherStagesCount = uniqueRows.filter(
        (r) => r.court_degree !== 'ابتدائي' && r.court_degree !== 'استئناف' && !r.is_final_stage
      ).length
      const unregisteredDeedsCount = uniqueRows.filter((r) => !r.is_deed_registered).length

        // Office outcome indicators: strictly from FINAL judgments (each case counted once).
      // Non-final stages are NEVER mixed into headline outcome counters or rates.
      // Partial achievement is counted inside `against` (total loss) and exposed separately in `partial`.
      const outcomeSummary = summarizeJudgmentOutcomes(uniqueRows)
      const inFavor = outcomeSummary.finalCases.win
      const against = outcomeSummary.finalCases.loss
      const fullLoss = outcomeSummary.finalCases.fullLoss
      const settlement = outcomeSummary.finalCases.settlement
      const partial = outcomeSummary.finalCases.partial
      const unassigned = outcomeSummary.finalCases.undetermined
      const winRate = outcomeSummary.finalCases.achievedRate
      const lossRate = outcomeSummary.finalCases.notAchievedRate

      // Analytical summary: court & case type distributions
      const courtCounts: Record<string, number> = {}
      for (const r of uniqueRows) {
        const c = r.court || 'غير محدد'
        courtCounts[c] = (courtCounts[c] || 0) + 1
      }
      const byCourt = Object.entries(courtCounts)
        .map(([court, count]) => ({
          court,
          count,
          percentage: Math.round((count / (uniqueRows.length || 1)) * 100)
        }))
        .sort((a, b) => b.count - a.count)

      const caseTypeCounts: Record<string, number> = {}
      for (const r of uniqueRows) {
        const ct = r.case_type || 'أخرى'
        caseTypeCounts[ct] = (caseTypeCounts[ct] || 0) + 1
      }
      const byCaseType = Object.entries(caseTypeCounts)
        .map(([caseType, count]) => ({
          caseType,
          count,
          percentage: Math.round((count / (uniqueRows.length || 1)) * 100)
        }))
        .sort((a, b) => b.count - a.count)

      // Case Groups (by_case mode)
      const caseJudgmentMap = new Map<string, any[]>()
      for (const r of uniqueRows) {
        if (!caseJudgmentMap.has(r.case_id)) caseJudgmentMap.set(r.case_id, [])
        caseJudgmentMap.get(r.case_id)!.push(r)
      }

      const multiJudgmentCases: any[] = []
      const caseGroups: any[] = []

      for (const [cId, jList] of caseJudgmentMap.entries()) {
        jList.sort((a, b) =>
          String(a.judgment_date || '').localeCompare(String(b.judgment_date || ''))
        )
        const base = jList[0]
        const latest = jList[jList.length - 1]

        const caseObj = {
          case_id: cId,
          case_number: base.case_number,
          court: base.court,
          case_type: base.case_type,
          client_name: base.client_name,
          plaintiff_name: base.plaintiff_name,
          defendant_name: base.defendant_name,
          judgments_count: jList.length,
          latest_judgment_date: latest.judgment_date,
          latest_favor: latest.favor,
          latest_stage: latest.normalized_stage,
          is_multi_stage: jList.length > 1,
          timeline: jList.map((j) => ({
            id: j.id,
            stage: j.normalized_stage,
            court_degree: j.court_degree,
            finality_status: j.finality_status,
            finality_label: j.finality_label,
            raw_type: j.type,
            judgment_date: j.judgment_date,
            judgment_date_hijri: j.judgment_date_hijri,
            display_judgment_number: j.display_judgment_number,
            is_deed_registered: j.is_deed_registered,
            favor: j.favor,
            outcome: j.outcome,
            outcome_label: j.outcome_label,
            is_office_loss: j.is_office_loss,
            is_final_stage: j.is_final_stage,
            objection_deadline: j.display_objection_deadline,
            notes: j.notes
          }))
        }

        caseGroups.push(caseObj)
        if (jList.length > 1) {
          multiJudgmentCases.push({
            caseNumber: base.case_number,
            court: base.court,
            judgmentsCount: jList.length,
            stages: jList.map((j) => j.normalized_stage).join(' ← ')
          })
        }
      }

      caseGroups.sort((a, b) =>
        String(b.latest_judgment_date || '').localeCompare(String(a.latest_judgment_date || ''))
      )

      const viewMode = filters.viewMode === 'by_case' ? 'by_case' : 'by_judgment'
      let pagedRows: any[] = []
      let pagedCaseGroups: any[] = []
      let totalItems = 0

      if (viewMode === 'by_case') {
        totalItems = caseGroups.length
        pagedCaseGroups = caseGroups.slice(offset, offset + limit)
        pagedRows = pagedCaseGroups
      } else {
        totalItems = uniqueRows.length
        pagedRows = uniqueRows.slice(offset, offset + limit)
      }

      return {
        viewMode,
        rows: pagedRows,
        caseGroups: pagedCaseGroups,
        allUniqueRows: uniqueRows,
        allCaseGroups: caseGroups,
        pageInfo: {
          page: Math.max(parseInt(page as string) || 1, 1),
          pageSize: limit,
          totalRows: totalItems,
          uniqueJudgmentsTotal: uniqueRows.length,
          uniqueCasesTotal: uniqueCaseIds.size,
          rawRecordsTotal: rawRows.length
        },
        stats: {
          total: uniqueRows.length,
          rawTotal: rawRows.length,
          uniqueCases: uniqueCaseIds.size,
          preliminaryCount,
          appealCount,
          finalCount,
          otherStagesCount,
          excludedDuplicatesCount: excludedDuplicates.length,
          unregisteredDeedsCount,
          inFavor,
          against,
          fullLoss,
          settlement,
          partial,
          unassigned,
          winRate,
          lossRate,
          winRateBasis: 'final_cases',
          finalCasesOutcome: outcomeSummary.finalCases,
          finalJudgmentsOutcome: outcomeSummary.finalJudgments,
          nonFinalJudgmentsOutcome: outcomeSummary.nonFinalJudgments,
          unknownFinalityJudgmentsOutcome: outcomeSummary.unknownFinalityJudgments,
          allStagesOutcome: outcomeSummary.allJudgments,
          outcomeByStage: outcomeSummary.byStage,
          byCourt: byCourt.slice(0, 8)
        },
        analyticalSummary: {
          casesByCourt: byCourt,
          casesByType: byCaseType,
          stagesDistribution: {
            preliminary: preliminaryCount,
            appeal: appealCount,
            final: finalCount,
            other: otherStagesCount
          },
          multiJudgmentCasesCount: multiJudgmentCases.length,
          multiJudgmentCasesList: multiJudgmentCases,
          unregisteredDeedsCount,
          deedComplianceRate:
            uniqueRows.length > 0
              ? Math.round(((uniqueRows.length - unregisteredDeedsCount) / uniqueRows.length) * 100)
              : 100
        }
      }
}
export const reportsRouter = Router()

reportsRouter.use(authMiddleware)

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function isValidUuid(val: any): boolean {
  if (typeof val !== 'string') return false
  return UUID_REGEX.test(val.trim())
}

reportsRouter.get(
  '/case',
  requireAnyPermission(['export_reports', 'view_cases']),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { caseId, from, to } = req.query
      if (!caseId || typeof caseId !== 'string') {
        res.status(400).json({ error: 'معرف القضية مطلوب' })
        return
      }
      if (!isValidUuid(caseId)) {
        res.status(400).json({ error: 'معرف القضية غير صالح: يجب أن يكون UUID صحيحاً' })
        return
      }

      const caseData = await query('SELECT * FROM cases WHERE id = $1 AND company_id = $2', [
        caseId,
        companyId
      ])
      if (caseData.rows.length === 0) {
        res.status(404).json({ error: 'القضية غير موجودة' })
        return
      }
      const caseRow = caseData.rows[0]

      // Financial access separation: view_cases alone must NOT reveal financial movements/KPIs
      const { userId, roleKey } = (req as any).auth || {}
      const userPerms = await getUserPermissions(companyId, userId || '', roleKey || '')
      const hasFinancialAccess =
        roleKey === 'admin' ||
        userPerms.includes('view_finances') ||
        userPerms.includes('export_reports')

      const appendDateRange = (
        sql: string,
        values: any[],
        column: string
      ): { sql: string; values: any[] } => {
        let filteredSql = sql
        if (from) {
          values.push(from)
          filteredSql += ` AND ${column} >= $${values.length}`
        }
        if (to) {
          values.push(to)
          filteredSql += ` AND ${column} <= $${values.length}`
        }
        return { sql: filteredSql, values }
      }

      const sessionsFilter = appendDateRange(
        'SELECT * FROM sessions WHERE case_id = $1 AND company_id = $2',
        [caseId, companyId],
        'date'
      )
      const tasksFilter = appendDateRange(
        'SELECT * FROM tasks_v2 WHERE case_id = $1 AND company_id = $2',
        [caseId, companyId],
        'created_at'
      )
      const financesFilter = appendDateRange(
        'SELECT * FROM finances WHERE case_id = $1 AND company_id = $2',
        [caseId, companyId],
        'date'
      )
      const documentsFilter = appendDateRange(
        'SELECT * FROM documents_v2 WHERE case_id = $1 AND company_id = $2',
        [caseId, companyId],
        'created_at'
      )
      const activityFilter = appendDateRange(
        `SELECT * FROM activity_logs
         WHERE company_id = $1
           AND (
             entity_id = $2
             OR (metadata_json IS NOT NULL AND metadata_json ~* ('"(case_id|caseId)"\\s*:\\s*"' || $2 || '"'))
           )`,
        [companyId, String(caseId)],
        'timestamp'
      )
      const judgmentsFilter = appendDateRange(
        'SELECT * FROM judgments WHERE case_id = $1 AND company_id = $2',
        [caseId, companyId],
        'judgment_date'
      )
      const memorandaFilter = appendDateRange(
        'SELECT * FROM memoranda WHERE case_id = $1 AND company_id = $2',
        [caseId, companyId],
        'memo_date'
      )

      const [sessions, tasks, finances, documents, activityLogs, judgments, memoranda, partiesRes] =
        await Promise.all([
          query(`${sessionsFilter.sql} ORDER BY date DESC`, sessionsFilter.values),
          query(`${tasksFilter.sql} ORDER BY created_at DESC`, tasksFilter.values),
          hasFinancialAccess
            ? query(`${financesFilter.sql} ORDER BY date DESC`, financesFilter.values)
            : Promise.resolve({ rows: [] }),
          query(`${documentsFilter.sql} ORDER BY created_at DESC`, documentsFilter.values),
          query(`${activityFilter.sql} ORDER BY timestamp DESC LIMIT 50`, activityFilter.values),
          query(`${judgmentsFilter.sql} ORDER BY judgment_date DESC`, judgmentsFilter.values),
          query(`${memorandaFilter.sql} ORDER BY memo_date DESC`, memorandaFilter.values),
          query('SELECT * FROM case_parties WHERE case_id = $1 AND company_id = $2', [
            caseId,
            companyId
          ])
        ])

      // Build timeline combining sessions, tasks, documents, judgments
      const timelineRows: any[] = []
      for (const s of sessions.rows) {
        timelineRows.push({
          at: s.date,
          type: 'جلسة',
          title: s.notes || s.result || s.type || s.session_type || 'جلسة قضائية',
          id: s.id
        })
      }
      for (const t of tasks.rows) {
        timelineRows.push({
          at: t.created_at,
          type: 'مهمة',
          title: t.title || t.task_title || 'مهمة',
          id: t.id
        })
      }
      for (const d of documents.rows) {
        timelineRows.push({
          at: d.created_at,
          type: 'مستند',
          title: d.title || d.name || d.file_name || 'مستند',
          id: d.id
        })
      }
      for (const j of judgments.rows) {
        timelineRows.push({
          at: j.judgment_date || j.created_at,
          type: 'حكم',
          title: `حكم قضائي: ${j.favor || j.type || 'صادر'}`,
          id: j.id
        })
      }
      timelineRows.sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())

      // Calculate KPIs accurately - do not allow expenses to fall through to income
      let totalIn: number | null = null
      let totalOut: number | null = null
      let balance: number | null = null

      if (hasFinancialAccess) {
        let inSum = 0
        let outSum = 0
        for (const f of finances.rows) {
          const type = String(f.type || '').toLowerCase()
          const isIncome =
            type.includes('income') ||
            type.includes('قبض') ||
            type.includes('إيراد') ||
            type.includes('revenue')
          const isExpense =
            type.includes('expense') || type.includes('صرف') || type.includes('مصروف')
          const val = parseFloat(f.total || f.amount || 0) || 0

          if (isIncome && !isExpense) {
            inSum += val
          } else if (isExpense && !isIncome) {
            outSum += val
          } else if (f.amount_in || f.amount_out) {
            inSum += parseFloat(f.amount_in || 0) || 0
            outSum += parseFloat(f.amount_out || 0) || 0
          }
        }
        totalIn = inSum
        totalOut = outSum
        balance = inSum - outSum
      }

      // Build parties (strictly bounded by company_id)
      const clientData = caseRow.client_id
        ? await query('SELECT cl.* FROM clients cl WHERE cl.id = $1 AND cl.company_id = $2', [
            caseRow.client_id,
            companyId
          ]).catch(() => ({ rows: [] }))
        : { rows: [] }

      let parties = partiesRes.rows.map((p: any) => ({
        id: p.id,
        name: p.name,
        party_type: p.party_type,
        role: p.role,
        id_number: p.id_number,
        phone: p.phone,
        nationality: p.nationality
      }))

      if (parties.length === 0 && clientData.rows.length > 0) {
        parties = [
          {
            id: clientData.rows[0].id,
            name: clientData.rows[0].name,
            party_type: 'client',
            role: 'موكل',
            id_number: clientData.rows[0].id_number,
            phone: clientData.rows[0].phone,
            nationality: clientData.rows[0].nationality
          }
        ]
      }

      const dossier = await buildCanonicalCaseDossier(
        companyId,
        caseId,
        hasFinancialAccess,
        from as string,
        to as string
      )

      res.json({
        dossier,
        case: {
          ...caseRow,
          client_name: clientData.rows[0]?.name || caseRow.client_name || '',
          parties
        },
        kpis: {
          sessionsTotal: sessions.rows.length,
          hasFinancialAccess,
          totalIn,
          totalOut,
          totalExpenses: totalOut,
          balance
        },
        timeline: {
          rows: timelineRows.slice(0, 50),
          pageInfo: { page: 1, pageSize: 50, totalRows: timelineRows.length }
        },
        sessions: {
          rows: sessions.rows.map((s: any) => ({
            id: s.id,
            date: s.date,
            time: s.time || '',
            court_room: s.court_room || '',
            status: s.status || 'مجدول',
            notes: s.notes || s.result || '',
            result: s.result || ''
          }))
        },
        judgments: {
          rows: judgments.rows.map((j: any) => ({
            id: j.id,
            type: j.type || j.judgment_type || 'حكم',
            judgment_type: j.judgment_type || j.type || 'حكم',
            judgment_date: j.judgment_date,
            created_at: j.created_at,
            favor: j.favor || 'غير محدد',
            objection_deadline: j.objection_deadline,
            notes: j.notes || ''
          }))
        },
        tasks: {
          rows: tasks.rows.map((t: any) => ({
            id: t.id,
            title: t.title || t.task_title || 'مهمة',
            due_date: t.due_date,
            priority: t.priority || 'متوسطة',
            status: t.status || 'pending'
          }))
        },
        memoranda: {
          rows: memoranda.rows.map((m: any) => ({
            id: m.id,
            memo_title: m.memo_title,
            memo_date: m.memo_date,
            memo_type: m.memo_type,
            memo_status: m.memo_status || 'مسودة'
          }))
        },
        activity: {
          rows: activityLogs.rows.slice(0, 50).map((a: any) => ({
            id: a.id,
            timestamp: a.timestamp,
            actor: a.actor || '',
            details: a.details || ''
          }))
        },
        executive: {
          lastAction: timelineRows[0]?.title || null,
          nextAction: sessions.rows.find((s: any) => new Date(s.date) > new Date())?.type || null,
          alerts: [],
          recommendations: [],
          counts: {
            sessionsNext7: sessions.rows.filter((s: any) => {
              const d = new Date(s.date)
              const n = new Date()
              const w = new Date()
              w.setDate(w.getDate() + 7)
              return d >= n && d <= w
            }).length,
            tasksOverdue: tasks.rows.filter(
              (t: any) =>
                t.due_date && new Date(t.due_date) < new Date() && t.status !== 'completed'
            ).length,
            tasksNext7: tasks.rows.filter((t: any) => {
              const d = new Date(t.due_date)
              const n = new Date()
              const w = new Date()
              w.setDate(w.getDate() + 7)
              return d >= n && d <= w
            }).length,
            unclosedPastSessions: sessions.rows.filter(
              (s: any) => new Date(s.date) < new Date() && s.status !== 'منتهية'
            ).length
          }
        }
      })
    } catch (err) {
      console.error('[REPORTS] Case report error:', err)
      res.status(500).json({ error: 'فشل إنشاء تقرير القضية' })
    }
  }
)

reportsRouter.get(
  '/sessions',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { from, to, q, caseId, status, page, pageSize, all } = req.query as Record<string, string>
      // Same contract as Desktop: rows + total + monthly chart from ONE filter set, before pagination
      const report = await buildCloudSessionsReport(companyId, {
        from,
        to,
        q,
        caseId,
        status,
        page,
        pageSize,
        all
      })
      res.json(report)
    } catch (err) {
      console.error('[REPORTS] Sessions report error:', err)
      res.status(500).json({ error: 'فشلت العملية' })
    }
  }
)

reportsRouter.get(
  '/financial-summary',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { from, to, type, caseId, page = '1', pageSize = '25' } = req.query
      const limit = parseInt(pageSize as string)
      const offset = (parseInt(page as string) - 1) * limit

      let whereSql = ' WHERE f.company_id = $1'
      const params: any[] = [companyId]
      let idx = 2

      if (from) {
        whereSql += ` AND f.date >= $${idx}`
        params.push(from)
        idx++
      }
      if (to) {
        whereSql += ` AND f.date <= $${idx}`
        params.push(to)
        idx++
      }
      if (type) {
        whereSql += ` AND f.type = $${idx}`
        params.push(type)
        idx++
      }
      if (caseId) {
        whereSql += ` AND f.case_id = $${idx}`
        params.push(caseId)
        idx++
      }

      // Calculate totals based on the filtered criteria (without limit/offset)
      const totalsSql = `
        SELECT 
          COALESCE(SUM(CASE WHEN f.type = 'income' THEN f.amount ELSE 0 END), 0) as total_in,
          COALESCE(SUM(CASE WHEN f.type = 'expense' THEN f.amount ELSE 0 END), 0) as total_out
        FROM finances f
        ${whereSql}
      `
      const totalsRes = await query(totalsSql, params)
      const totalIn = parseFloat(totalsRes.rows[0].total_in)
      const totalOut = parseFloat(totalsRes.rows[0].total_out)
      const balance = totalIn - totalOut

      // Count total rows
      const countSql = `SELECT COUNT(*) FROM finances f ${whereSql}`
      const countRes = await query(countSql, params)
      const totalRows = parseInt(countRes.rows[0].count)

      // Get detailed paginated rows
      const dataSql = `
        SELECT f.*, c.case_number, cl.name as client_name
        FROM finances f
        LEFT JOIN cases c ON f.case_id = c.id
        LEFT JOIN clients cl ON f.client_id = cl.id
        ${whereSql}
        ORDER BY f.date DESC, f.created_at DESC
        LIMIT $${idx} OFFSET $${idx + 1}
      `
      const dataRes = await query(dataSql, [...params, limit, offset])

      res.json({
        totals: {
          totalIn,
          totalOut,
          balance
        },
        rows: dataRes.rows,
        pageInfo: {
          page: parseInt(page as string),
          pageSize: limit,
          totalRows
        }
      })
    } catch (err) {
      console.error('[REPORTS] Financial summary error:', err)
      res.status(500).json({ error: 'فشلت العملية' })
    }
  }
)

reportsRouter.get(
  '/activity',
  requirePermission('view_activity_logs'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { from, to } = req.query
      let sql = 'SELECT * FROM activity_logs WHERE company_id = $1'
      const params: any[] = [companyId]
      let idx = 2
      if (from) {
        sql += ` AND timestamp >= $${idx++}`
        params.push(from)
      }
      if (to) {
        sql += ` AND timestamp <= $${idx++}`
        params.push(to)
      }
      sql += ' ORDER BY timestamp DESC LIMIT 200'
      const result = await query(sql, params)
      res.json(result.rows)
    } catch (err) {
      console.error('[REPORTS] Activity error:', err)
      res.status(500).json({ error: 'فشلت العملية' })
    }
  }
)

reportsRouter.post(
  '/export/csv',
  requirePermission('export_reports'),
  (req: Request, res: Response) => {
    const { filename, rows } = req.body
    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'لا توجد بيانات للتصدير' })
      return
    }
    const headers = Object.keys(rows[0])
    const outputFilename = String(filename || 'export')
      .trim()
      .replace(/[\r\n"\\/]/g, '_')
    const csvFilename = outputFilename.toLowerCase().endsWith('.csv')
      ? outputFilename
      : `${outputFilename}.csv`
    const csvRows = [
      headers.map((header) => `"${String(header).replace(/"/g, '""')}"`).join(','),
      ...rows.map((r: any) =>
        headers.map((h) => `"${String(r[h] ?? '').replace(/"/g, '""')}"`).join(',')
      )
    ]
    const csv = `\uFEFF${csvRows.join('\r\n')}`
    res.setHeader('Content-Type', 'text/csv; charset=utf-8')
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="report.csv"; filename*=UTF-8''${encodeURIComponent(csvFilename)}`
    )
    res.send(csv)
  }
)

reportsRouter.post(
  '/export/pdf',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { type, params } = req.body
      const html = await generateReportHtmlString(companyId, type, params, true)
      res.setHeader('Content-Type', 'text/html')
      res.setHeader('Content-Disposition', `inline; filename="report.html"`)
      res.send(html)
    } catch (err: any) {
      console.error('[REPORTS] export pdf error:', err)
      res.status(500).json({
        error: 'فشل تصدير التقرير',
        details: err?.message || String(err),
        stack: err?.stack
      })
    }
  }
)

reportsRouter.post(
  '/export/html',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { type, params } = req.body
      const html = await generateReportHtmlString(companyId, type, params, false)
      res.setHeader('Content-Type', 'text/html')
      res.setHeader('Content-Disposition', `attachment; filename="report.html"`)
      res.send(html)
    } catch (err: any) {
      console.error('[REPORTS] export html error:', err)
      res.status(500).json({
        error: 'فشل تصدير التقرير',
        details: err?.message || String(err),
        stack: err?.stack
      })
    }
  }
)

export async function generateReportHtmlString(
  companyId: string,
  type: string,
  params: any,
  isPdf: boolean
): Promise<string> {
  params = params && typeof params === 'object' ? params : {}
  let title = 'تقرير النظام'
  let headers: string[] = []
  let rows: any[][] = []
  let summary = ''

  if (type === 'contract') {
    const contractId = params.contractId
    const cRes = await query(`SELECT * FROM contracts WHERE id = $1 AND company_id = $2`, [
      contractId,
      companyId
    ])
    if (cRes.rows.length > 0) {
      const c = cRes.rows[0]
      title = c.title || 'عقد قانوني'
      summary = `مرجع العقد: ${c.contract_no || '—'} | تاريخ العقد: ${c.contract_date ? new Date(c.contract_date).toLocaleDateString('ar-SA') : '—'}`

      const textContent = c.text_content || 'نص العقد غير متوفر'

      const pRes = await query(
        `
        SELECT cp.id, cp.role_key, cp.role_label, cs.signature_status, cs.signature_payload_json, cl.name as client_name, u.full_name as user_name
        FROM contract_participants cp
        LEFT JOIN contract_signatures cs ON cs.participant_id = cp.id
        LEFT JOIN contract_parties p ON cp.party_id = p.id
        LEFT JOIN clients cl ON p.client_id = cl.id
        LEFT JOIN users u ON p.user_id = u.id
        WHERE cp.contract_id = $1 AND cp.company_id = $2
      `,
        [contractId, companyId]
      )

      const sigsHtml = pRes.rows
        .map((p) => {
          let imgTag = ''
          if (p.signature_payload_json) {
            try {
              const pay = JSON.parse(p.signature_payload_json)
              if (pay.image) {
                imgTag = `<img src="${pay.image}" style="max-height: 60px; max-width: 150px; display: block; margin-top: 5px; border: 1px dashed #ccc;" />`
              }
            } catch {}
          }
          const name = p.client_name || p.user_name || 'الطرف الآخر'
          return `
          <div style="width: 45%; margin-bottom: 20px; float: right; box-sizing: border-box; padding: 10px;">
            <strong>الاسم:</strong> ${name}<br/>
            <strong>الصفة:</strong> ${p.role_label || p.role_key}<br/>
            <strong>التوقيع:</strong> ${imgTag ? imgTag : '<span style="color:#e9a049;">(لم يوقع بعد)</span>'}
          </div>
        `
        })
        .join('')

      return `
        <!DOCTYPE html>
        <html dir="rtl" lang="ar">
        <head>
          <meta charset="utf-8">
          <title>${title}</title>
          <style>
            body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 50px; color: #333; direction: rtl; line-height: 1.8; }
            .header { text-align: center; margin-bottom: 40px; border-bottom: 2px solid #e9c349; padding-bottom: 20px; }
            .header h1 { color: #1e293b; margin: 0 0 10px 0; font-size: 26px; }
            .header p { color: #64748b; margin: 0; font-size: 14px; }
            .content-box { background-color: #fcfcfc; border: 1px solid #e2e8f0; padding: 30px; border-radius: 8px; font-size: 15px; text-align: justify; white-space: pre-wrap; margin-bottom: 40px; }
            .signatures-box { border-top: 2px solid #e2e8f0; padding-top: 20px; margin-top: 40px; }
            .signatures-box::after { content: ""; clear: both; display: table; }
            @media print {
              body { margin: 20px; }
            }
          </style>
        </head>
        <body>
          <div class="header">
            <h1>${title}</h1>
            <p>${summary}</p>
          </div>
          <div class="content-box">
            ${textContent}
          </div>
          <div class="signatures-box">
            <h3 style="margin-top:0; border-bottom:1px solid #ddd; padding-bottom:5px;">تواقيع أطراف العقد:</h3>
            ${sigsHtml}
          </div>
          <script>window.onload = () => { setTimeout(() => { window.print(); }, 500); }</script>
        </body>
        </html>
      `
    }
  }

  try {
    if (type === 'case-a4' || type === 'case') {
      const selectedCaseId = String(params.caseId || '').trim()
      if (!selectedCaseId) throw new Error('معرف القضية مطلوب لإنشاء تقرير القضية')

      const firmRes = await query('SELECT * FROM companies WHERE id = $1', [companyId]).catch(
        () => ({ rows: [] })
      )
      const firm = firmRes.rows[0] || {}
      const dossier = await buildCanonicalCaseDossier(companyId, selectedCaseId, true)
      return renderMasterCaseDossierHtml(dossier, isPdf, firm)
    } else if (type === 'financial') {
      title = 'التقرير المالي وحسابات المكتب'
      let sql = `SELECT f.date, f.amount, f.description, f.type, f.category, c.case_number,
                        COALESCE(cl.name, '') AS client_name
                 FROM finances f
                 LEFT JOIN cases c ON f.case_id = c.id
                 LEFT JOIN clients cl ON f.client_id = cl.id
                 WHERE f.company_id = $1`
      const queryParams: any[] = [companyId]
      let pIdx = 2
      if (params.caseId) {
        sql += ` AND f.case_id = $${pIdx++}`
        queryParams.push(params.caseId)
      }
      if (params.from) {
        sql += ` AND f.date >= $${pIdx++}`
        queryParams.push(params.from)
      }
      if (params.to) {
        sql += ` AND f.date <= $${pIdx++}`
        queryParams.push(params.to)
      }
      if (params.type) {
        sql += ` AND f.type = $${pIdx++}`
        queryParams.push(params.type)
      }
      sql += ' ORDER BY f.date DESC, f.created_at DESC'
      const result = await query(sql, queryParams)
      headers = ['التاريخ', 'المبلغ (ريال)', 'العملية', 'التصنيف', 'رقم القضية', 'الموكل', 'البيان']
      rows = result.rows.map((r: any) => [
        r.date ? new Date(r.date).toLocaleDateString('ar-SA') : '',
        Number(r.amount || 0).toLocaleString('ar-SA'),
        r.type === 'income' ? 'دخل' : r.type === 'expense' ? 'مصروف' : r.type || '',
        r.category || '-',
        r.case_number || '-',
        r.client_name || '-',
        r.description || ''
      ])
      const totalIn = result.rows.reduce(
        (sum: number, r: any) => sum + (r.type === 'income' ? Number(r.amount || 0) : 0),
        0
      )
      const totalOut = result.rows.reduce(
        (sum: number, r: any) => sum + (r.type === 'expense' ? Number(r.amount || 0) : 0),
        0
      )
      summary = `إجمالي المقبوضات: ${totalIn.toLocaleString('ar-SA')} ريال | إجمالي المصروفات: ${totalOut.toLocaleString('ar-SA')} ريال | صافي الرصيد: ${(totalIn - totalOut).toLocaleString('ar-SA')} ريال | عدد العمليات: ${result.rows.length}`
    } else if (type === 'activity_log' || type === 'activity') {
      title = 'تقرير سجل النشاطات والعمليات'
      let sql = `SELECT timestamp, actor, details, module_key, action_key
                 FROM activity_logs WHERE company_id = $1`
      const queryParams: any[] = [companyId]
      let pIdx = 2
      if (params.from) {
        sql += ` AND timestamp >= $${pIdx++}`
        queryParams.push(params.from)
      }
      if (params.to) {
        sql += ` AND timestamp <= $${pIdx++}`
        queryParams.push(params.to)
      }
      if (params.actor) {
        sql += ` AND actor = $${pIdx++}`
        queryParams.push(params.actor)
      }
      sql += ' ORDER BY timestamp DESC LIMIT 500'
      const result = await query(sql, queryParams)
      headers = ['الوقت والتاريخ', 'المستخدم/المنفذ', 'الوحدة', 'العملية', 'التفاصيل']
      rows = result.rows.map((r: any) => [
        r.timestamp ? new Date(r.timestamp).toLocaleString('ar-SA') : '',
        r.actor || 'النظام',
        r.module_key || '-',
        r.action_key || '-',
        r.details || ''
      ])
      summary = `عدد العمليات المطابقة للتصفية: ${result.rows.length}`
    } else if (type === 'users_permissions') {
      title = 'تقرير صلاحيات ومستخدمي النظام'
      const result = await query(
        `SELECT username, full_name, role_key, is_active, must_change_password
         FROM users WHERE company_id = $1 ORDER BY full_name, username`,
        [companyId]
      )
      headers = ['اسم المستخدم', 'الاسم الكامل', 'الدور/الصلاحية', 'الحالة', 'تغيير كلمة المرور']
      rows = result.rows.map((r: any) => [
        r.username || '',
        r.full_name || '',
        r.role_key || '',
        r.is_active ? 'نشط' : 'معطل',
        r.must_change_password ? 'مطلوب' : 'غير مطلوب'
      ])
      summary = `إجمالي عدد مستخدمي النظام: ${result.rows.length}`
    } else if (type === 'sessions') {
      title = 'تقرير جلسات الموكلين والمحاكم'
      // Same filters as the on-screen report (shared builder), all matching rows
      const report = await buildCloudSessionsReport(companyId, { ...(params || {}), all: true })
      headers = ['تاريخ الجلسة', 'الوقت', 'رقم القضية', 'الموكل', 'الحالة', 'النتيجة / الملاحظات']
      rows = report.rows.map((r: any) => [
        `${r.date || ''}${r.date_hijri ? ` / ${r.date_hijri} هـ` : ''}`,
        r.time || '',
        r.case_number || '-',
        r.client_name || '-',
        r.status || '-',
        r.result || r.notes || '-'
      ])
      summary = `إجمالي عدد الجلسات المطابقة للتصفية: ${report.pageInfo.totalRows}`
    } else if (type === 'evidence') {
      title = 'تقرير الأدلة والقرائن'
      let sql = `SELECT e.title, e.description, e.memo_type, e.memo_label, e.status,
                        e.evidence_date, c.case_number
                 FROM evidence e
                 LEFT JOIN cases c ON e.case_id = c.id
                 WHERE e.company_id = $1`
      const queryParams: any[] = [companyId]
      let pIdx = 2
      if (params.caseId) {
        sql += ` AND e.case_id = $${pIdx++}`
        queryParams.push(params.caseId)
      }
      if (params.from) {
        sql += ` AND e.evidence_date >= $${pIdx++}`
        queryParams.push(params.from)
      }
      if (params.to) {
        sql += ` AND e.evidence_date <= $${pIdx++}`
        queryParams.push(params.to)
      }
      sql += ' ORDER BY e.created_at DESC'
      const result = await query(sql, queryParams)
      headers = ['عنوان الدليل', 'التصنيف', 'التاريخ', 'الحالة', 'رقم القضية', 'الوصف']
      rows = result.rows.map((r: any) => [
        r.title || '',
        r.memo_label || r.memo_type || '-',
        r.evidence_date ? new Date(r.evidence_date).toLocaleDateString('ar-SA') : '-',
        r.status || '',
        r.case_number || '-',
        r.description || '-'
      ])
      summary = `إجمالي الأدلة المطابقة للتصفية: ${result.rows.length}`
    } else if (type === 'documents') {
      title = 'تقرير المستندات والوثائق'
      let sql = `SELECT d.name, d.file_type, d.link_type, d.linked_title, d.status,
                        d.created_at, c.case_number
                 FROM documents_v2 d
                 LEFT JOIN cases c ON d.case_id = c.id
                 WHERE d.company_id = $1`
      const queryParams: any[] = [companyId]
      let pIdx = 2
      if (params.linkType) {
        sql += ` AND d.link_type = $${pIdx++}`
        queryParams.push(params.linkType)
      }
      if (params.parentId) {
        const parentColumn =
          params.linkType === 'task'
            ? 'task_id'
            : params.linkType === 'session'
              ? 'session_id'
              : 'case_id'
        sql += ` AND d.${parentColumn} = $${pIdx++}`
        queryParams.push(params.parentId)
      }
      if (params.from) {
        sql += ` AND d.created_at >= $${pIdx++}`
        queryParams.push(params.from)
      }
      if (params.to) {
        sql += ` AND d.created_at <= $${pIdx++}`
        queryParams.push(params.to)
      }
      sql += ' ORDER BY d.created_at DESC'
      const result = await query(sql, queryParams)
      headers = [
        'اسم المستند',
        'نوع الملف',
        'نوع الارتباط',
        'المرجع',
        'رقم القضية',
        'الحالة',
        'تاريخ الإضافة'
      ]
      rows = result.rows.map((r: any) => [
        r.name || '',
        r.file_type || '-',
        r.link_type || '-',
        r.linked_title || '-',
        r.case_number || '-',
        r.status || '-',
        r.created_at ? new Date(r.created_at).toLocaleDateString('ar-SA') : '-'
      ])
      summary = `إجمالي المستندات المطابقة للتصفية: ${result.rows.length}`
    } else if (type === 'memoranda' || type === 'memoranda_list') {
      const memorandumId = type === 'memoranda' ? String(params.id || '').trim() : ''
      if (type === 'memoranda' && !memorandumId) throw new Error('معرف المذكرة مطلوب')
      title = type === 'memoranda' ? 'تقرير مذكرة قانونية' : 'تقرير المذكرات القانونية'
      let sql = `SELECT m.memo_title, m.memo_summary, m.memo_date, m.memo_type,
                        m.memo_label, m.memo_status, m.najiz_number, c.case_number,
                        COALESCE(cl.name, '') AS client_name
                 FROM memoranda m
                 LEFT JOIN cases c ON m.case_id = c.id
                 LEFT JOIN clients cl ON c.client_id = cl.id
                 WHERE m.company_id = $1`
      const queryParams: any[] = [companyId]
      let pIdx = 2
      if (memorandumId) {
        sql += ` AND m.id = $${pIdx++}`
        queryParams.push(memorandumId)
      }
      if (params.caseId) {
        sql += ` AND m.case_id = $${pIdx++}`
        queryParams.push(params.caseId)
      }
      if (params.from) {
        sql += ` AND COALESCE(m.memo_date, m.created_at::date) >= $${pIdx++}`
        queryParams.push(params.from)
      }
      if (params.to) {
        sql += ` AND COALESCE(m.memo_date, m.created_at::date) <= $${pIdx++}`
        queryParams.push(params.to)
      }
      if (params.q) {
        sql += ` AND (m.memo_title ILIKE $${pIdx} OR COALESCE(m.memo_summary, '') ILIKE $${pIdx})`
        queryParams.push(`%${params.q}%`)
        pIdx++
      }
      sql += ' ORDER BY m.created_at DESC'
      const result = await query(sql, queryParams)
      headers = ['عنوان المذكرة', 'النوع', 'التاريخ', 'الحالة', 'رقم القضية', 'الموكل', 'الملخص']
      rows = result.rows.map((r: any) => [
        r.memo_title || '',
        r.memo_label || r.memo_type || '-',
        r.memo_date ? new Date(r.memo_date).toLocaleDateString('ar-SA') : '-',
        r.memo_status || '-',
        r.case_number || '-',
        r.client_name || '-',
        r.memo_summary || '-'
      ])
      summary = `${type === 'memoranda' ? 'المذكرة المحددة' : 'إجمالي المذكرات المطابقة للتصفية'}: ${result.rows.length}`
    } else if (type === 'judgments') {
      title='الأحكام والقرارات القضائية'
      headers=['البيان','المحكمة أو المؤشر','المرحلة أو العدد','التاريخ','النتيجة','الصك','الاعتراض']
      rows=judgmentRows(await judgmentData(companyId,params))
    } else if(type==='case-success' || type==='operations_advanced'){
      title=type==='case-success'?'نسب النجاح والخسارة':'تقرير الأداء والإنتاجية'
      headers=['المؤشر','القيمة']
      const {stats}=await readCaseMetrics(companyId,type==='case-success'?params:{})
      const tasks=type==='case-success'?undefined:taskMetrics((await query('SELECT status,is_archived FROM tasks_v2 WHERE company_id=$1',[companyId])).rows)
      rows=summaryRows(stats,tasks)
    } else if (type === 'operations') {
      title='التقرير التشغيلي اليومي'
      const result = await query(
        `SELECT
           (SELECT COUNT(*) FROM cases WHERE company_id = $1) AS total_cases,
           (SELECT COUNT(*) FROM sessions WHERE company_id = $1) AS total_sessions,
           (SELECT COUNT(*) FROM tasks_v2 WHERE company_id = $1) AS total_tasks,
           (SELECT COUNT(*) FROM clients WHERE company_id = $1) AS total_clients`,
        [companyId]
      )
      const stats = result.rows[0] || {}
      headers = ['المؤشر', 'القيمة']
      rows = [
        ['إجمالي القضايا', stats.total_cases || 0],
        ['إجمالي الجلسات', stats.total_sessions || 0],
        ['إجمالي المهام', stats.total_tasks || 0],
        ['إجمالي الموكلين', stats.total_clients || 0]
      ]
      summary = 'ملخص مؤشرات التشغيل المرتبطة ببيانات المكتب الحالية'
    } else if (type === 'court-cases' || type === 'court_cases' || type === 'cases') {
      title = 'تقرير قضايا المحكمة والملفات القانونية'
      let sql = `SELECT c.id, c.case_number, COALESCE(cl.name, '') as client_name, c.court, c.circuit, c.status, c.subject
                 FROM cases c
                 LEFT JOIN clients cl ON c.client_id = cl.id
                 WHERE c.company_id = $1`
      const queryParams: any[] = [companyId]
      let pIdx = 2

      if (params?.caseId && String(params.caseId).trim()) {
        sql += ` AND c.id = $${pIdx++}`
        queryParams.push(String(params.caseId).trim())
      }
      if (params?.court && String(params.court).trim()) {
        sql += ` AND (c.court ILIKE $${pIdx} OR c.circuit ILIKE $${pIdx})`
        queryParams.push(`%${String(params.court).trim()}%`)
        pIdx++
      }
      if (params?.from && String(params.from).trim()) {
        sql += ` AND c.registration_date >= $${pIdx++}`
        queryParams.push(String(params.from).trim())
      }
      if (params?.to && String(params.to).trim()) {
        sql += ` AND c.registration_date <= $${pIdx++}`
        queryParams.push(String(params.to).trim())
      }

      sql += ` ORDER BY c.created_at DESC`
      const result = await query(sql, queryParams)

      headers = [
        'رقم القضية',
        'الموكل',
        'المحكمة / الدائرة',
        'الحالة',
        'الموضوع',
        'ملاحظات التقرير'
      ]
      rows = result.rows.map((r: any) => [
        r.case_number || '',
        r.client_name || '',
        `${r.court || ''} ${r.circuit ? ' / ' + r.circuit : ''}`,
        r.status || '',
        r.subject || '',
        params?.notes && params.notes[r.id] ? params.notes[r.id] : '-'
      ])
      summary = `إجمالي عدد القضايا في التقرير: ${result.rows.length}`
    } else {
      throw new Error(`نوع التقرير غير مدعوم: ${type || 'غير محدد'}`)
    }
  } catch (err: any) {
    console.error(`[REPORTS] Error building report ${type}:`, err?.message || err)
    title = 'تعذر إنشاء التقرير المطلوب'
    headers = ['الحالة', 'الرسالة']
    rows = [['فشل استخراج بيانات التقرير', err?.message || '']]
  }

  const tableHeaders = headers
    .map(
      (h) =>
        `<th style="border: 1px solid #e2e8f0; padding: 12px; background-color: #f1f5f9; color: #1e293b; font-weight: bold; text-align: right;">${h}</th>`
    )
    .join('')
  const tableRows = rows
    .map((row) => {
      const cells = row
        .map(
          (cell) =>
            `<td style="border: 1px solid #e2e8f0; padding: 12px; text-align: right;">${String(cell ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')}</td>`
        )
        .join('')
      return `<tr>${cells}</tr>`
    })
    .join('')

  return `
    <!DOCTYPE html>
    <html dir="rtl" lang="ar">
    <head>
      <meta charset="utf-8">
      <title>${title}</title>
      <style>
        body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; margin: 40px; color: #333; direction: rtl; }
        .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #e9c349; padding-bottom: 20px; }
        .header h1 { color: #1e293b; margin: 0 0 10px 0; font-size: 24px; }
        .header p { color: #64748b; margin: 0; font-size: 14px; }
        .summary { background-color: #f8fafc; border-right: 4px solid #e9c349; padding: 15px; margin-bottom: 30px; border-radius: 4px; font-size: 14px; line-height: 1.6; font-weight: bold; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px; }
        th, td { border: 1px solid #e2e8f0; padding: 10px; text-align: right; }
        th { background-color: #f1f5f9; color: #1e293b; font-weight: bold; }
        tr:nth-child(even) { background-color: #f8fafc; }
        @media print {
          body { margin: 20px; }
          .no-print { display: none; }
        }
      </style>
    </head>
    <body>
      <div class="header">
        <h1>${title}</h1>
        <p>برنامج B2B LAWYER PRO - تقرير تم إنشاؤه في ${new Date().toLocaleDateString('ar-SA')}</p>
      </div>
      ${summary ? `<div class="summary">${summary}</div>` : ''}
      <table>
        <thead>
          <tr>${tableHeaders}</tr>
        </thead>
        <tbody>
          ${tableRows}
        </tbody>
      </table>
      ${isPdf ? '<script>window.onload = () => { setTimeout(() => { window.print(); }, 500); }</script>' : ''}
    </body>
    </html>
  `
}

reportsRouter.get(
  '/users',
  requirePermission('manage_users'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const result = await query(
        'SELECT id, username, full_name, role_key, is_active, employee_id FROM users WHERE company_id = $1',
        [companyId]
      )
      res.json(result.rows)
    } catch (err) {
      res.status(500).json({ error: 'فشلت العملية' })
    }
  }
)

reportsRouter.get(
  '/clients',
  requirePermission('view_clients'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const result = await query(
        'SELECT id, name, id_number, phone FROM clients WHERE company_id = $1 ORDER BY name',
        [companyId]
      )
      res.json(result.rows)
    } catch (err) {
      res.status(500).json({ error: 'فشلت العملية' })
    }
  }
)

reportsRouter.get(
  '/operations-summary',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const [cases, sessions, tasks, clients] = await Promise.all([
        query('SELECT COUNT(*) FROM cases WHERE company_id = $1', [companyId]),
        query('SELECT COUNT(*) FROM sessions WHERE company_id = $1', [companyId]),
        query('SELECT COUNT(*) FROM tasks_v2 WHERE company_id = $1', [companyId]),
        query('SELECT COUNT(*) FROM clients WHERE company_id = $1', [companyId])
      ])
      res.json({
        totalCases: parseInt(cases.rows[0].count),
        totalSessions: parseInt(sessions.rows[0].count),
        totalTasks: parseInt(tasks.rows[0].count),
        totalClients: parseInt(clients.rows[0].count)
      })
    } catch (err) {
      res.status(500).json({ error: 'فشلت العملية' })
    }
  }
)

reportsRouter.get(
  '/operations',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)

      const memoRows=(await query('SELECT memo_status FROM memoranda WHERE company_id=$1 AND NOT COALESCE(is_archived,false)',[companyId])).rows
      const submitted=memoRows.filter((m:any)=>m.memo_status && m.memo_status!=='مسودة').length
      const {stats}=await readCaseMetrics(companyId)
      const tasks=(await query('SELECT responsible_user_id,status,is_archived FROM tasks_v2 WHERE company_id=$1',[companyId])).rows

      // 3. Finances stats
      const incomeRes = await query(
        "SELECT COALESCE(SUM(amount), 0) as total FROM finances WHERE company_id = $1 AND type = 'income'",
        [companyId]
      )
      const engagementFinRes = await query(
        'SELECT COALESCE(SUM(financial_compensation), 0) as revenue, COALESCE(SUM(paid_amount), 0) as paid FROM legal_engagements WHERE company_id = $1 AND deleted_at IS NULL',
        [companyId]
      )

      const income = parseFloat(incomeRes.rows[0].total) || 0
      const revenue = parseFloat(engagementFinRes.rows[0].revenue) || 0
      const paid = parseFloat(engagementFinRes.rows[0].paid) || 0
      const collectionRate = revenue > 0 ? Math.round((paid / revenue) * 100) : null

      // 4. Enforcement stats
      const enforcementTotalRes = await query(
        'SELECT COUNT(*) FROM enforcement_files WHERE company_id = $1',
        [companyId]
      )
      const enforcementCollectedRes = await query(
        'SELECT COALESCE(SUM(collected_amount), 0) as total FROM enforcement_files WHERE company_id = $1',
        [companyId]
      )

      const enforcementTotal = parseInt(enforcementTotalRes.rows[0].count) || 0
      const enforcementCollected = parseFloat(enforcementCollectedRes.rows[0].total) || 0

      const employees=(await query(`SELECT e.id,e.name,e.job_title AS title,u.id AS user_id
        FROM employees e LEFT JOIN users u ON u.employee_id=e.id AND u.company_id=e.company_id
        WHERE e.company_id=$1 AND e.status='active'`,[companyId])).rows
      const employeesList=Array.from(new Set(employees.map((e:any)=>e.id))).map(id=>{
        const users=employees.filter((e:any)=>e.id===id)
        const userIds=new Set(users.map((e:any)=>e.user_id).filter(Boolean))
        return {id,name:users[0].name,title:users[0].title,...employeeMetrics(tasks.filter((t:any)=>userIds.has(t.responsible_user_id)))}
      }).sort((a,b)=>b.score-a.score)
      res.json({
        cases: {
        total: stats.totalCases,active:stats.pendingCases,closed:stats.closedCases,
        won:stats.fullWinCases+stats.dismissedCases,lost:stats.lostCases,
        winRate:stats.successRate,lossRate:stats.lossRate,partial:stats.partialWinCases,settled:stats.settledCases
      },
      tasks:taskMetrics(tasks),
      memoranda:{submitted,drafts:memoRows.length-submitted},
              finances: {
          collectionRate,
          income
        },
        enforcement: {
          total: enforcementTotal,
          collected: enforcementCollected
        },
        employees: employeesList
      })
    } catch (err) {
      console.error('[REPORTS] operations error:', err)
      res.status(500).json({ error: 'فشل جلب تقرير الأداء والعمليات' })
    }
  }
)

reportsRouter.get(
  '/users-permissions',
  requirePermission('manage_users'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const users = await query(
        'SELECT id, username, full_name, role_key, is_active, must_change_password FROM users WHERE company_id = $1',
        [companyId]
      )
      const permissions = await query(
        'SELECT permission_key, permission_name, module_key FROM permissions WHERE company_id = $1',
        [companyId]
      )
      res.json({
        users: users.rows,
        permissions: permissions.rows
      })
    } catch (err) {
      console.error('[REPORTS] users-permissions error:', err)
      res.status(500).json({ error: 'فشلت العملية' })
    }
  }
)

reportsRouter.get(
  '/dashboard',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const [caseCount, sessionCount, taskCount, clientCount, recentCases, todaySessions] =
        await Promise.all([
          query("SELECT COUNT(*) FROM cases WHERE company_id = $1 AND status != 'منتهية'", [
            companyId
          ]),
          query('SELECT COUNT(*) FROM sessions WHERE company_id = $1 AND date >= CURRENT_DATE', [
            companyId
          ]),
          query(
            "SELECT COUNT(*) FROM tasks_v2 WHERE company_id = $1 AND status NOT IN ('completed','closed','cancelled')",
            [companyId]
          ),
          query('SELECT COUNT(*) FROM clients WHERE company_id = $1', [companyId]),
          query('SELECT * FROM cases WHERE company_id = $1 ORDER BY created_at DESC LIMIT 10', [
            companyId
          ]),
          query(
            'SELECT s.*, c.case_number FROM sessions s LEFT JOIN cases c ON c.id = s.case_id WHERE s.company_id = $1 AND s.date = CURRENT_DATE ORDER BY s.time',
            [companyId]
          )
        ])
      res.json({
        openCases: parseInt(caseCount.rows[0].count),
        todaySessionsCount: parseInt(sessionCount.rows[0].count),
        pendingTasks: parseInt(taskCount.rows[0].count),
        totalClients: parseInt(clientCount.rows[0].count),
        recentCases: recentCases.rows,
        todaySessions: todaySessions.rows
      })
    } catch (err) {
      res.status(500).json({ error: 'فشلت العملية' })
    }
  }
)

reportsRouter.get(
  '/cases',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const result = await query(
        `SELECT c.*, cl.name as client_name 
       FROM cases c 
       LEFT JOIN clients cl ON c.client_id = cl.id 
       WHERE c.company_id = $1 AND c.is_archived = FALSE 
       ORDER BY c.created_at DESC`,
        [companyId]
      )
      res.json(result.rows)
    } catch (err) {
      console.error('[REPORTS] listCases error:', err)
      res.status(500).json({ error: 'فشل عرض القضايا' })
    }
  }
)

reportsRouter.get(
  '/user-activity',
  requirePermission('view_activity_logs'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { from, to, actor, page = '1', pageSize = '500' } = req.query
      const limit = parseInt(pageSize as string)
      const offset = (parseInt(page as string) - 1) * limit

      let countSql = 'SELECT COUNT(*) FROM activity_logs WHERE company_id = $1'
      let sql = 'SELECT * FROM activity_logs WHERE company_id = $1'
      const params: any[] = [companyId]
      let idx = 2
      if (from) {
        countSql += ` AND timestamp >= $${idx}`
        sql += ` AND timestamp >= $${idx}`
        params.push(from)
        idx++
      }
      if (to) {
        countSql += ` AND timestamp <= $${idx}`
        sql += ` AND timestamp <= $${idx}`
        params.push(to)
        idx++
      }
      if (actor) {
        countSql += ` AND (actor = $${idx} OR created_by = $${idx})`
        sql += ` AND (actor = $${idx} OR created_by = $${idx})`
        params.push(actor)
        idx++
      }
      sql += ` ORDER BY timestamp DESC LIMIT $${idx} OFFSET $${idx + 1}`

      const countRes = await query(countSql, params)
      const totalRows = parseInt(countRes.rows[0].count)

      const dataRes = await query(sql, [...params, limit, offset])
      res.json({
        rows: dataRes.rows,
        pageInfo: {
          page: parseInt(page as string),
          pageSize: limit,
          totalRows
        }
      })
    } catch (err) {
      console.error('[REPORTS] user-activity error:', err)
      res.status(500).json({ error: 'فشل جلب نشاط المستخدم' })
    }
  }
)

reportsRouter.get(
  '/evidence',
  requirePermission('view_documents'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { from, to, caseId, page = '1', pageSize = '25' } = req.query
      const limit = parseInt(pageSize as string)
      const offset = (parseInt(page as string) - 1) * limit

      let countSql = 'SELECT COUNT(*) FROM evidence WHERE company_id = $1'
      let sql = 'SELECT * FROM evidence WHERE company_id = $1'
      const params: any[] = [companyId]
      let idx = 2
      if (from) {
        countSql += ` AND evidence_date >= $${idx}`
        sql += ` AND evidence_date >= $${idx}`
        params.push(from)
        idx++
      }
      if (to) {
        countSql += ` AND evidence_date <= $${idx}`
        sql += ` AND evidence_date <= $${idx}`
        params.push(to)
        idx++
      }
      if (caseId) {
        countSql += ` AND case_id = $${idx}`
        sql += ` AND case_id = $${idx}`
        params.push(caseId)
        idx++
      }
      sql += ` ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`

      const countRes = await query(countSql, params)
      const totalRows = parseInt(countRes.rows[0].count)

      const dataRes = await query(sql, [...params, limit, offset])
      res.json({
        rows: dataRes.rows,
        pageInfo: {
          page: parseInt(page as string),
          pageSize: limit,
          totalRows
        }
      })
    } catch (err) {
      console.error('[REPORTS] evidence report error:', err)
      res.status(500).json({ error: 'فشل جلب تقرير الأدلة' })
    }
  }
)

reportsRouter.get(
  '/memoranda',
  requirePermission('view_documents'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { from, to, caseId, q, status = 'active', page = '1', pageSize = '25' } = req.query
      const limit = parseInt(pageSize as string)
      const offset = (parseInt(page as string) - 1) * limit

      const isArchived = status === 'archived'
      let countSql = `SELECT COUNT(*) FROM memoranda
                      WHERE company_id = $1
                        AND COALESCE((to_jsonb(memoranda) ->> 'is_archived')::boolean, false) = $2`
      let sql = `SELECT * FROM memoranda
                 WHERE company_id = $1
                   AND COALESCE((to_jsonb(memoranda) ->> 'is_archived')::boolean, false) = $2`
      const params: any[] = [companyId, isArchived]
      let idx = 3
      if (from) {
        countSql += ` AND (memo_date >= $${idx} OR created_at >= $${idx})`
        sql += ` AND (memo_date >= $${idx} OR created_at >= $${idx})`
        params.push(from)
        idx++
      }
      if (to) {
        countSql += ` AND (memo_date <= $${idx} OR created_at <= $${idx})`
        sql += ` AND (memo_date <= $${idx} OR created_at <= $${idx})`
        params.push(to)
        idx++
      }
      if (caseId) {
        countSql += ` AND case_id = $${idx}`
        sql += ` AND case_id = $${idx}`
        params.push(caseId)
        idx++
      }
      if (q) {
        countSql += ` AND (memo_title ILIKE $${idx} OR memo_summary ILIKE $${idx} OR memo_text ILIKE $${idx})`
        sql += ` AND (memo_title ILIKE $${idx} OR memo_summary ILIKE $${idx} OR memo_text ILIKE $${idx})`
        params.push(`%${q}%`)
        idx++
      }
      sql += ` ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`

      const countRes = await query(countSql, params)
      const totalRows = parseInt(countRes.rows[0].count)

      const dataRes = await query(sql, [...params, limit, offset])
      res.json({
        rows: dataRes.rows,
        pageInfo: {
          page: parseInt(page as string),
          pageSize: limit,
          totalRows
        }
      })
    } catch (err) {
      console.error('[REPORTS] memoranda report error:', err)
      res.status(500).json({ error: 'فشل جلب تقريرالمذكرات' })
    }
  }
)

reportsRouter.get(
  '/memoranda/:id',
  requirePermission('view_documents'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const result = await query(
        `SELECT m.*, c.case_number, cl.name as client_name, cl.id as client_id
       FROM memoranda m
       LEFT JOIN cases c ON m.case_id = c.id
       LEFT JOIN clients cl ON c.client_id = cl.id
       WHERE m.id = $1 AND m.company_id = $2`,
        [req.params.id, companyId]
      )
      if (result.rows.length === 0) {
        res.status(404).json({ error: 'المذكرة غير موجودة' })
        return
      }
      res.json(result.rows[0])
    } catch (err) {
      console.error('[REPORTS] memorandum detail error:', err)
      res.status(500).json({ error: 'فشل جلب تفاصيل المذكرة' })
    }
  }
)

reportsRouter.get(
  '/documents',
  requirePermission('view_documents'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { linkType, parentId, from, to, page = '1', pageSize = '25' } = req.query
      const limit = parseInt(pageSize as string)
      const offset = (parseInt(page as string) - 1) * limit

      let countSql = 'SELECT COUNT(*) FROM documents_v2 WHERE company_id = $1'
      let sql = 'SELECT * FROM documents_v2 WHERE company_id = $1'
      const params: any[] = [companyId]
      let idx = 2
      if (linkType) {
        countSql += ` AND link_type = $${idx}`
        sql += ` AND link_type = $${idx}`
        params.push(linkType)
        idx++
      }
      if (parentId) {
        if (linkType === 'case') {
          countSql += ` AND case_id = $${idx}`
          sql += ` AND case_id = $${idx}`
          params.push(parentId)
          idx++
        } else if (linkType === 'task') {
          countSql += ` AND task_id = $${idx}`
          sql += ` AND task_id = $${idx}`
          params.push(parentId)
          idx++
        } else if (linkType === 'session') {
          countSql += ` AND session_id = $${idx}`
          sql += ` AND session_id = $${idx}`
          params.push(parentId)
          idx++
        }
      }
      if (from) {
        countSql += ` AND created_at >= $${idx}`
        sql += ` AND created_at >= $${idx}`
        params.push(from)
        idx++
      }
      if (to) {
        countSql += ` AND created_at <= $${idx}`
        sql += ` AND created_at <= $${idx}`
        params.push(to)
        idx++
      }
      sql += ` ORDER BY created_at DESC LIMIT $${idx} OFFSET $${idx + 1}`

      const countRes = await query(countSql, params)
      const totalRows = parseInt(countRes.rows[0].count)

      const dataRes = await query(sql, [...params, limit, offset])
      res.json({
        rows: dataRes.rows,
        pageInfo: {
          page: parseInt(page as string),
          pageSize: limit,
          totalRows
        }
      })
    } catch (err) {
      console.error('[REPORTS] documents report error:', err)
      res.status(500).json({ error: 'فشل جلب تقرير المستندات' })
    }
  }
)

reportsRouter.get(
  '/sessions-list',
  requirePermission('view_sessions'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { caseId } = req.query
      let sql = 'SELECT * FROM sessions WHERE company_id = $1'
      const params: any[] = [companyId]
      if (caseId) {
        sql += ' AND case_id = $2'
        params.push(caseId)
      }
      sql += ' ORDER BY date DESC, time DESC'
      const result = await query(sql, params)
      res.json(result.rows)
    } catch (err) {
      console.error('[REPORTS] sessions-list error:', err)
      res.status(500).json({ error: 'فشل جلب قائمة الجلسات' })
    }
  }
)

reportsRouter.get(
  '/tasks-list',
  requirePermission('view_tasks'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { caseId } = req.query
      let sql = 'SELECT * FROM tasks_v2 WHERE company_id = $1'
      const params: any[] = [companyId]
      if (caseId) {
        sql += ' AND case_id = $2'
        params.push(caseId)
      }
      sql += ' ORDER BY created_at DESC'
      const result = await query(sql, params)
      res.json(result.rows)
    } catch (err) {
      console.error('[REPORTS] tasks-list error:', err)
      res.status(500).json({ error: 'فشل جلب قائمة المهام' })
    }
  }
)

reportsRouter.get(
  '/legal-services',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const {
        clientId,
        caseId,
        lawyerId,
        fromDate,
        toDate,
        groupBy,
        category_id,
        status_id,
        priority_id,
        q,
        page = '1',
        pageSize = '500'
      } = req.query

      const limit = parseInt(pageSize as string)
      const offset = (parseInt(page as string) - 1) * limit

      // Build WHERE clause
      let whereSql = ' WHERE e.company_id = $1 AND e.deleted_at IS NULL'
      const params: any[] = [companyId]
      let paramIndex = 2

      if (clientId) {
        whereSql += ` AND e.client_id = $${paramIndex++}`
        params.push(clientId)
      }
      if (caseId) {
        whereSql += ` AND e.case_id = $${paramIndex++}`
        params.push(caseId)
      }
      if (lawyerId) {
        // responsible_lawyer_id may hold employees.id or users.id; match both via users.employee_id
        whereSql += ` AND (e.responsible_lawyer_id = $${paramIndex} OR e.responsible_lawyer_id IN (SELECT u2.id FROM users u2 WHERE u2.employee_id = $${paramIndex} AND u2.company_id = $1) OR e.responsible_lawyer_id IN (SELECT u3.employee_id FROM users u3 WHERE u3.id = $${paramIndex} AND u3.company_id = $1 AND u3.employee_id IS NOT NULL))`
        params.push(lawyerId)
        paramIndex++
      }
      if (fromDate) {
        whereSql += ` AND e.start_date >= $${paramIndex++}`
        params.push(fromDate)
      }
      if (toDate) {
        whereSql += ` AND e.start_date <= $${paramIndex++}`
        params.push(toDate)
      }
      if (category_id && category_id !== 'الكل') {
        whereSql += ` AND e.category_id = $${paramIndex++}`
        params.push(category_id)
      }
      if (status_id && status_id !== 'الكل') {
        whereSql += ` AND e.status_id = $${paramIndex++}`
        params.push(status_id)
      }
      if (priority_id && priority_id !== 'الكل') {
        whereSql += ` AND e.priority_id = $${paramIndex++}`
        params.push(priority_id)
      }
      if (q) {
        whereSql += ` AND (e.engagement_number ILIKE $${paramIndex} OR e.description ILIKE $${paramIndex} OR e.purpose ILIKE $${paramIndex})`
        params.push(`%${q}%`)
        paramIndex++
      }

      const joinSql = `
        FROM legal_engagements e
        LEFT JOIN legal_service_categories c ON e.category_id = c.id
        LEFT JOIN legal_service_types t ON e.engagement_type_id = t.id
        LEFT JOIN legal_service_statuses s ON e.status_id = s.id
        LEFT JOIN legal_service_priorities p ON e.priority_id = p.id
        LEFT JOIN clients cl ON e.client_id = cl.id
        LEFT JOIN employees emp ON e.responsible_lawyer_id = emp.id
        LEFT JOIN users ru ON e.responsible_lawyer_id = ru.id
        LEFT JOIN employees uemp ON ru.employee_id = uemp.id
        LEFT JOIN cases ca ON e.case_id = ca.id
        LEFT JOIN invoices inv ON e.invoice_id = inv.id
      `
      const lawyerNameSql = LEGAL_LAWYER_NAME_SQL
      const lawyerKeySql = LEGAL_LAWYER_KEY_SQL

      // Get total count
      const countResult = await query(`SELECT COUNT(*) ${joinSql} ${whereSql}`, params)
      const totalRows = parseInt(countResult.rows[0].count)

      // Get grouped data if groupBy is specified
      let groupResult = null
      if (groupBy) {
        let groupSelect: string
        let groupField: string
        switch (groupBy) {
          case 'lawyer':
            groupSelect = `${lawyerNameSql} as group_name, ${lawyerKeySql} as group_id`
            groupField = `${lawyerKeySql}, ${lawyerNameSql}`
            break
          case 'client':
            groupSelect = `cl.name as group_name, cl.id as group_id`
            groupField = `cl.name`
            break
          case 'category':
            groupSelect = `c.name_ar as group_name, c.id as group_id`
            groupField = `c.name_ar`
            break
          case 'case':
            groupSelect = `COALESCE(ca.case_number, 'بدون قضية') as group_name, ca.id as group_id`
            groupField = `ca.case_number`
            break
          case 'month':
            groupSelect = `TO_CHAR(e.start_date, 'YYYY-MM') as group_name, TO_CHAR(e.start_date, 'YYYY-MM') as group_id`
            groupField = `TO_CHAR(e.start_date, 'YYYY-MM')`
            break
          case 'year':
            groupSelect = `TO_CHAR(e.start_date, 'YYYY') as group_name, TO_CHAR(e.start_date, 'YYYY') as group_id`
            groupField = `TO_CHAR(e.start_date, 'YYYY')`
            break
          default:
            groupSelect = 'NULL as group_name, NULL as group_id'
            groupField = 'NULL'
        }

        const groupSql = `
          SELECT ${groupSelect},
            COUNT(*) as service_count,
            COALESCE(SUM(e.financial_compensation), 0) as total_compensation,
            COALESCE(SUM(e.paid_amount), 0) as total_paid,
            COALESCE(SUM(e.remaining_amount), 0) as total_remaining,
            COALESCE(SUM(e.tax), 0) as total_tax
          ${joinSql} ${whereSql}
          GROUP BY ${groupField}
          ORDER BY service_count DESC
        `
        groupResult = await query(groupSql, params)
      }

      // Get paginated detailed data
      const selectSql = `
        SELECT e.*,
          c.name_ar as category_name,
          t.name_ar as service_type_name,
          s.status_name_ar as status_name,
          s.color as status_color,
          p.priority_name_ar as priority_name,
          p.color as priority_color,
          cl.name as client_name,
          COALESCE(emp.name, 'غير معين') as responsible_name_legacy,
          ${lawyerNameSql} as responsible_name,
          ca.case_number as linked_case_number,
          inv.invoice_number
      `

      const dataSql = `${selectSql} ${joinSql} ${whereSql} ORDER BY e.created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`
      const dataResult = await query(dataSql, [...params, limit, offset])

      // Status distribution for charts
      const statusDistSql = `
        SELECT s.status_name_ar, s.color, COUNT(*) as count
        ${joinSql} ${whereSql}
        GROUP BY s.status_name_ar, s.color
        ORDER BY count DESC
      `
      const statusDist = await query(statusDistSql, params)

      // Category distribution for charts
      const catDistSql = `
        SELECT c.name_ar, COUNT(*) as count,
          COALESCE(SUM(e.financial_compensation), 0) as total_amount
        ${joinSql} ${whereSql}
        GROUP BY c.name_ar
        ORDER BY count DESC
      `
      const catDist = await query(catDistSql, params)

      // Lawyer distribution for charts
      const lawyerDistSql = `
        SELECT ${lawyerNameSql} as name, ${lawyerKeySql} as lawyer_key, COUNT(*) as count,
          COALESCE(SUM(e.financial_compensation), 0) as total_amount,
          COALESCE(SUM(e.paid_amount), 0) as total_paid
        ${joinSql} ${whereSql}
        GROUP BY ${lawyerKeySql}, ${lawyerNameSql}
        ORDER BY count DESC
      `
      const lawyerDist = await query(lawyerDistSql, params)

      // Summary stats from ALL matching rows (not just paginated page)
      const summarySql = `
        SELECT
          COUNT(*) as total_services,
          COALESCE(SUM(e.financial_compensation), 0) as total_revenue,
          COALESCE(SUM(e.paid_amount), 0) as total_paid,
          COALESCE(SUM(e.remaining_amount), 0) as total_remaining,
          COUNT(*) FILTER (WHERE e.status_id = 'status_completed') as completed_count,
          COUNT(*) FILTER (WHERE e.status_id = 'status_in_progress') as in_progress_count
        ${joinSql} ${whereSql}
      `
      const summaryResult = await query(summarySql, params)
      const s = summaryResult.rows[0]

      const totalServices = parseInt(s.total_services)
      const totalRevenue = parseFloat(s.total_revenue)
      const totalPaid = parseFloat(s.total_paid)
      const totalRemaining = parseFloat(s.total_remaining)
      const completedCount = parseInt(s.completed_count)
      const inProgressCount = parseInt(s.in_progress_count)

      res.json({
        services: dataResult.rows,
        pageInfo: {
          page: parseInt(page as string),
          pageSize: limit,
          totalRows
        },
        summary: {
          totalServices,
          totalRevenue,
          totalPaid,
          totalRemaining,
          completedCount,
          inProgressCount
        },
        distributions: {
          byStatus: statusDist.rows,
          byCategory: catDist.rows,
          byLawyer: lawyerDist.rows
        },
        groups: groupResult ? groupResult.rows : null
      })
    } catch (err) {
      console.error('[REPORTS] legal-services error:', err)
      res.status(500).json({ error: 'فشل جلب تقرير الخدمات القانونية' })
    }
  }
)

// Export legal services report as CSV
// Quick stats summary for dashboard KPI
reportsRouter.get(
  '/legal-services/stats',
  requirePermission('view_legal_services'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)

      const totalResult = await query(
        `
        SELECT
          COUNT(*) as total_services,
          COALESCE(SUM(financial_compensation), 0) as total_compensation,
          COALESCE(SUM(paid_amount), 0) as total_paid,
          COALESCE(SUM(remaining_amount), 0) as total_remaining,
          COUNT(*) FILTER (WHERE status_id = 'status_completed') as completed_count,
          COUNT(*) FILTER (WHERE status_id = 'status_in_progress') as in_progress_count,
          COUNT(*) FILTER (WHERE status_id = 'status_pending') as pending_count
        FROM legal_engagements
        WHERE company_id = $1 AND deleted_at IS NULL
      `,
        [companyId]
      )

      const monthlyResult = await query(
        `
        SELECT
          TO_CHAR(start_date, 'YYYY-MM') as month,
          COUNT(*) as count,
          COALESCE(SUM(financial_compensation), 0) as total_amount
        FROM legal_engagements
        WHERE company_id = $1 AND deleted_at IS NULL AND start_date IS NOT NULL
        GROUP BY TO_CHAR(start_date, 'YYYY-MM')
        ORDER BY month DESC
        LIMIT 12
      `,
        [companyId]
      )

      res.json({
        totals: totalResult.rows[0],
        monthly: monthlyResult.rows
      })
    } catch (err) {
      console.error('[REPORTS] legal-services stats error:', err)
      res.status(500).json({ error: 'فشل جلب إحصائيات الخدمات القانونية' })
    }
  }
)

reportsRouter.post(
  '/legal-services/export',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { format, clientId, caseId, lawyerId, fromDate, toDate, category_id, status_id } =
        req.body

      let sql = `
        SELECT e.engagement_number, e.description, e.purpose,
          c.name_ar as category_name,
          t.name_ar as service_type_name,
          s.status_name_ar as status_name,
          p.priority_name_ar as priority_name,
          cl.name as client_name,
          COALESCE(emp.name, 'غير معين') as responsible_name_legacy,
          ${LEGAL_LAWYER_NAME_SQL} as responsible_name,
          ca.case_number as linked_case_number,
          inv.invoice_number,
          e.financial_compensation, e.tax, e.paid_amount, e.remaining_amount,
          e.start_date, e.expected_end_date, e.completion_date,
          e.payment_method
        FROM legal_engagements e
        LEFT JOIN legal_service_categories c ON e.category_id = c.id
        LEFT JOIN legal_service_types t ON e.engagement_type_id = t.id
        LEFT JOIN legal_service_statuses s ON e.status_id = s.id
        LEFT JOIN legal_service_priorities p ON e.priority_id = p.id
        LEFT JOIN clients cl ON e.client_id = cl.id
        LEFT JOIN employees emp ON e.responsible_lawyer_id = emp.id
        LEFT JOIN users ru ON e.responsible_lawyer_id = ru.id
        LEFT JOIN employees uemp ON ru.employee_id = uemp.id
        LEFT JOIN cases ca ON e.case_id = ca.id
        LEFT JOIN invoices inv ON e.invoice_id = inv.id
        WHERE e.company_id = $1 AND e.deleted_at IS NULL
      `
      const params: any[] = [companyId]
      let paramIndex = 2

      if (clientId) {
        sql += ` AND e.client_id = $${paramIndex++}`
        params.push(clientId)
      }
      if (caseId) {
        sql += ` AND e.case_id = $${paramIndex++}`
        params.push(caseId)
      }
      if (lawyerId) {
        sql += ` AND e.responsible_lawyer_id = $${paramIndex++}`
        params.push(lawyerId)
      }
      if (fromDate) {
        sql += ` AND e.start_date >= $${paramIndex++}`
        params.push(fromDate)
      }
      if (toDate) {
        sql += ` AND e.start_date <= $${paramIndex++}`
        params.push(toDate)
      }
      if (category_id && category_id !== 'الكل') {
        sql += ` AND e.category_id = $${paramIndex++}`
        params.push(category_id)
      }
      if (status_id && status_id !== 'الكل') {
        sql += ` AND e.status_id = $${paramIndex++}`
        params.push(status_id)
      }

      sql += ' ORDER BY e.created_at DESC'

      const result = await query(sql, params)

      if (format === 'csv') {
        const headers = [
          'رقم الخدمة',
          'الوصف',
          'الغرض',
          'التصنيف',
          'نوع الخدمة',
          'الحالة',
          'الأولوية',
          'العميل',
          'المسؤول',
          'رقم القضية',
          'رقم الفاتورة',
          'المقابل المالي',
          'الضريبة',
          'المدفوع',
          'المتبقي',
          'تاريخ البداية',
          'تاريخ الانتهاء المتوقع',
          'تاريخ الإنجاز',
          'طريقة الدفع'
        ]

        const csvRows = [
          headers.join(','),
          ...result.rows.map((r: any) =>
            [
              r.engagement_number,
              r.description || '',
              r.purpose || '',
              r.category_name || '',
              r.service_type_name || '',
              r.status_name || '',
              r.priority_name || '',
              r.client_name || '',
              r.responsible_name || '',
              r.linked_case_number || '',
              r.invoice_number || '',
              r.financial_compensation || 0,
              r.tax || 0,
              r.paid_amount || 0,
              r.remaining_amount || 0,
              r.start_date || '',
              r.expected_end_date || '',
              r.completion_date || '',
              r.payment_method || ''
            ]
              .map((v) => `"${String(v).replace(/"/g, '""')}"`)
              .join(',')
          )
        ]

        const csv = '\uFEFF' + csvRows.join('\n')
        res.setHeader('Content-Type', 'text/csv; charset=utf-8')
        res.setHeader('Content-Disposition', `attachment; filename="legal-services-report.csv"`)
        res.send(csv)
      } else {
        res.status(400).json({ error: 'الصيغة المطلوبة غير مدعومة. استخدم csv' })
      }
    } catch (err) {
      console.error('[REPORTS] legal-services export error:', err)
      res.status(500).json({ error: 'فشل تصدير تقرير الخدمات القانونية' })
    }
  }
)

reportsRouter.post(
  '/attendance-letter/docx',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const payload = req.body || {}
      const buffer = buildAttendanceLetterDocxBuffer(payload)
      res.setHeader(
        'Content-Type',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      )
      res.setHeader('Content-Disposition', 'attachment; filename="attendance-letter.docx"')
      res.send(buffer)
    } catch (err) {
      console.error('[REPORTS] Attendance letter docx export error:', err)
      res.status(500).json({ error: 'فشل إنشاء ملف Word لخطاب مشهد الحضور' })
    }
  }
)

reportsRouter.post(
  '/preview',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { type, params } = req.body
      const html = await generateReportHtmlString(companyId, type, params || {}, false)
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.send(html)
    } catch (err) {
      console.error('[REPORTS] preview error:', err)
      res.status(500).json({ error: 'فشل جلب معاينة التقرير' })
    }
  }
)

// ============================================================
// Case Success Metrics & Judicial Performance Statistics
// ============================================================

reportsRouter.get(
  '/case-success-stats',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      res.json((await readCaseMetrics(getCompanyId(req),req.query)).stats)
    } catch (err) {
      console.error('[REPORTS] case-success-stats error:', err)
      res.status(500).json({ error: 'فشل جلب إحصائيات نجاح القضايا' })
    }
  }
)

reportsRouter.get(
  '/case-success-breakdown',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      res.json((await readCaseMetrics(getCompanyId(req),req.query)).breakdown)
    } catch (err) {
      console.error('[REPORTS] case-success-breakdown error:', err)
      res.status(500).json({ error: 'فشل جلب تفاصيل نجاح القضايا' })
    }
  }
)

reportsRouter.get(
  '/case-failure-analysis',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      res.json((await readCaseMetrics(getCompanyId(req),req.query)).failure)
    } catch (err) {
      console.error('[REPORTS] case-failure-analysis error:', err)
      res.status(500).json({ error: 'فشل جلب تحليل أسباب الإخفاق' })
    }
  }
)

// ═══════════════════════════════════════════════════════════════
// 1. تقرير الأحكام والقرارات القضائية (Judgments Report)
// ═══════════════════════════════════════════════════════════════
reportsRouter.get(
  '/judgments',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      res.json(await judgmentData(companyId,req.query))
    } catch (err) {
      console.error('[REPORTS] judgments error:', err)
      res.status(500).json({ error: 'فشل جلب تقرير الأحكام القضائية' })
    }
  }
)

reportsRouter.get(
  '/judgments/stats',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const statsSql = `
        SELECT
          COUNT(*) as total_judgments,
          COUNT(*) FILTER (WHERE j.favor ILIKE '%لصالحنا%' OR j.favor ILIKE '%لصالح الموكل%' OR j.favor ILIKE '%كلي%' OR j.favor ILIKE '%جزئي%') as favorable_judgments,
          COUNT(*) FILTER (WHERE j.favor ILIKE '%ضدنا%' OR j.favor ILIKE '%ضد الموكل%' OR j.favor ILIKE '%لصالح الخصم%') as unfavorable_judgments,
          COUNT(*) FILTER (WHERE (j.is_executable IS TRUE OR (j.is_executable)::text IN ('1', 'true', 't'))) as executable_judgments
        FROM judgments j
        WHERE j.company_id = $1
      `
      const statsRes = await query(statsSql, [companyId])
      const rawStats = statsRes.rows[0] || {}

      res.json({
        totalJudgments: parseInt(rawStats.total_judgments || '0', 10),
        favorableJudgments: parseInt(rawStats.favorable_judgments || '0', 10),
        unfavorableJudgments: parseInt(rawStats.unfavorable_judgments || '0', 10),
        executableJudgments: parseInt(rawStats.executable_judgments || '0', 10)
      })
    } catch (err) {
      console.error('[REPORTS] judgments stats error:', err)
      res.status(500).json({ error: 'فشل جلب إحصائيات الأحكام' })
    }
  }
)

// ═══════════════════════════════════════════════════════════════
// 2. كشف حساب الموكل الموحد (Unified Account Statement)
// ═══════════════════════════════════════════════════════════════
reportsRouter.get(
  ['/client-financial/:clientId', '/client-financial'],
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const clientId = (req.params.clientId || req.query.clientId || req.query.client_id) as string
      if (!clientId || typeof clientId !== 'string') {
        res.status(400).json({ error: 'معرف العميل مطلوب' })
        return
      }
      if (!isValidUuid(clientId)) {
        res.status(400).json({ error: 'معرف العميل غير صالح: يجب أن يكون UUID صحيحاً' })
        return
      }

      // 1. Fetch client basic info (strictly scoped by company_id)
      const clientRes = await query('SELECT * FROM clients WHERE id = $1 AND company_id = $2', [
        clientId,
        companyId
      ])

      if (clientRes.rows.length === 0) {
        res.status(404).json({ error: 'العميل غير موجود' })
        return
      }
      const client = clientRes.rows[0]

      // 2. Fetch cases (initially paid_amount is 0, will be accurately computed from tied collections below)
      const casesRes = await query(
        `SELECT c.id, c.case_number, c.case_type, c.status,
          COALESCE(c.contract_amount, 0) as total_fee,
          c.opponent_name,
          COALESCE(c.case_type, 'عامة') as case_type_name,
          COALESCE(c.status, 'قيد النظر') as status_name,
          0 as paid_amount,
          COALESCE(c.contract_amount, 0) as remaining
         FROM cases c
         WHERE c.client_id = $1 AND c.company_id = $2 AND (c.is_archived IS NULL OR c.is_archived = false)
         ORDER BY c.created_at DESC`,
        [clientId, companyId]
      )

      // 3. Fetch services / legal_engagements (exclude soft-deleted, enforce company_id on all joins)
      const servicesRes = await query(
        `SELECT e.id, e.case_id, e.engagement_number,
          COALESCE(e.financial_compensation, 0) as financial_compensation,
          COALESCE(e.tax, 0) as tax,
          (COALESCE(e.financial_compensation, 0) + COALESCE(e.tax, 0) + COALESCE(e.late_fee_amount, 0)) as total_amount,
          COALESCE(e.paid_amount, 0) as paid_amount,
          GREATEST(COALESCE(e.financial_compensation, 0) + COALESCE(e.tax, 0) + COALESCE(e.late_fee_amount, 0) - COALESCE(e.paid_amount, 0), 0) as remaining_amount,
          e.finance_status,
          e.start_date,
          e.payment_method,
          e.description,
          COALESCE(e.installment_count, 1) as installment_count,
          cat.name_ar as category_name,
          t.name_ar as service_type_name,
          emp.name as responsible_name
         FROM legal_engagements e
         LEFT JOIN legal_service_types t ON e.engagement_type_id = t.id
         LEFT JOIN legal_service_categories cat ON e.category_id = cat.id
         LEFT JOIN employees emp ON e.responsible_lawyer_id = emp.id AND emp.company_id = $2
         WHERE e.client_id = $1 AND e.company_id = $2 AND e.deleted_at IS NULL
         ORDER BY e.created_at DESC`,
        [clientId, companyId]
      )

      // 4. Fetch payments from BOTH payment_history AND finances with row-level deduplication
      const [paymentHistoryRes, financesPaymentsRes] = await Promise.all([
        query(
          `SELECT ph.id, COALESCE(ph.amount, 0) as amount, COALESCE(ph.payment_method, 'تحويل بنكي') as payment_method,
            ph.received_at as payment_date, ph.voucher_id, ph.notes,
            e.engagement_number, e.id as engagement_id, e.case_id,
            t.name_ar as service_type_name,
            v.voucher_number
           FROM payment_history ph
           JOIN legal_engagements e ON ph.legal_engagement_id = e.id AND e.company_id = $2 AND e.deleted_at IS NULL
           LEFT JOIN legal_service_types t ON e.engagement_type_id = t.id
           LEFT JOIN vouchers v ON ph.voucher_id = v.id AND v.company_id = $2
           WHERE e.client_id = $1 AND ph.company_id = $2
           ORDER BY ph.received_at DESC`,
          [clientId, companyId]
        ),
        query(
          `SELECT f.id, COALESCE(f.total, f.amount, 0) as amount,
            COALESCE(f.payment_method, 'نقدي') as payment_method,
            f.date as payment_date,
            f.reference_id as voucher_id,
            v.voucher_number,
            f.description as notes,
            e.engagement_number,
            e.id as engagement_id,
            COALESCE(f.case_id, e.case_id) as case_id,
            t.name_ar as service_type_name
           FROM finances f
           LEFT JOIN legal_engagements e ON f.legal_engagement_id = e.id AND e.company_id = $2 AND e.deleted_at IS NULL
           LEFT JOIN legal_service_types t ON e.engagement_type_id = t.id
           LEFT JOIN vouchers v ON (f.reference_id = v.id::text OR f.reference_id = v.voucher_number) AND v.company_id = $2
           WHERE (f.client_id = $1 OR e.client_id = $1 OR f.case_id IN (SELECT id FROM cases WHERE client_id = $1 AND company_id = $2))
             AND f.company_id = $2
             AND (f.type ILIKE '%income%' OR f.type ILIKE '%قبض%' OR f.type ILIKE '%إيراد%' OR f.type ILIKE '%revenue%')
           ORDER BY f.date DESC`,
          [clientId, companyId]
        )
      ])

      const knownVoucherIds = new Set<string>()
      const knownVoucherNumbers = new Set<string>()
      const knownEngagementSignatures = new Set<string>()
      const payments: any[] = []

      for (const ph of paymentHistoryRes.rows) {
        payments.push({
          id: ph.id,
          amount: Number(ph.amount || 0),
          payment_method: ph.payment_method || 'تحويل بنكي',
          payment_date: ph.payment_date,
          voucher_id: ph.voucher_id,
          voucher_number: ph.voucher_number,
          notes: ph.notes,
          engagement_number: ph.engagement_number,
          engagement_id: ph.engagement_id,
          case_id: ph.case_id,
          service_type_name: ph.service_type_name,
          source: 'payment_history'
        })
        if (ph.voucher_id) knownVoucherIds.add(String(ph.voucher_id))
        if (ph.id) knownVoucherIds.add(String(ph.id))
        if (ph.voucher_number) knownVoucherNumbers.add(String(ph.voucher_number))
        if (ph.engagement_id && ph.amount) {
          const dateStr = ph.payment_date ? String(ph.payment_date).substring(0, 10) : ''
          knownEngagementSignatures.add(`${ph.engagement_id}_${Number(ph.amount)}_${dateStr}`)
        }
      }

      for (const f of financesPaymentsRes.rows) {
        const refId = f.voucher_id ? String(f.voucher_id) : ''
        const vNum = f.voucher_number ? String(f.voucher_number) : ''
        const dateStr = f.payment_date ? String(f.payment_date).substring(0, 10) : ''
        const sig = `${f.engagement_id || ''}_${Number(f.amount)}_${dateStr}`

        const isDup =
          (refId && (knownVoucherIds.has(refId) || knownVoucherNumbers.has(refId))) ||
          (vNum && (knownVoucherNumbers.has(vNum) || knownVoucherIds.has(vNum))) ||
          (f.engagement_id && knownEngagementSignatures.has(sig))

        if (!isDup) {
          payments.push({
            id: f.id,
            amount: Number(f.amount || 0),
            payment_method: f.payment_method || 'نقدي',
            payment_date: f.payment_date,
            voucher_id: f.voucher_id,
            voucher_number: f.voucher_number,
            notes: f.notes,
            engagement_number: f.engagement_number,
            engagement_id: f.engagement_id,
            case_id: f.case_id,
            service_type_name: f.service_type_name,
            source: 'finances'
          })
        }
      }

      payments.sort(
        (a, b) => new Date(b.payment_date || 0).getTime() - new Date(a.payment_date || 0).getTime()
      )

      // Calculate each case's paid_amount and remaining from all collections
      for (const c of casesRes.rows) {
        const casePayments = payments.filter(
          (p: any) => p.case_id && String(p.case_id) === String(c.id)
        )
        const cPaid = casePayments.reduce((acc: number, p: any) => acc + Number(p.amount || 0), 0)
        c.paid_amount = cPaid
        c.remaining = Math.max(0, Number(c.total_fee || 0) - cPaid)
      }

      // 5. Fetch invoices
      const invoicesRes = await query(
        `SELECT i.id, i.invoice_number, i.date,
          COALESCE(i.subtotal, i.total, 0) as amount,
          COALESCE(i.tax_amount, 0) as vat_amount,
          COALESCE(i.total, 0) as total_amount,
          COALESCE(i.status, 'draft') as status,
          COALESCE(i.notes, '') as description
         FROM invoices i
         WHERE i.client_id = $1 AND i.company_id = $2
         ORDER BY i.date DESC`,
        [clientId, companyId]
      )

      // 6. Fetch vouchers
      const vouchersRes = await query(
        `SELECT v.id, v.voucher_number, v.date, v.type,
          COALESCE(v.amount, 0) as amount,
          COALESCE(v.notes, '') as description
         FROM vouchers v
         WHERE v.client_id = $1 AND v.company_id = $2
         ORDER BY v.date DESC`,
        [clientId, companyId]
      )

      // 7. Fetch installment schedules
      const schedulesRes = await query(
        `SELECT ps.id, ps.installment_number, ps.title,
          COALESCE(ps.amount, 0) as amount,
          ps.due_date,
          COALESCE(ps.paid_amount, 0) as paid_amount,
          COALESCE(ps.status, 'pending') as status,
          e.engagement_number
         FROM payment_schedules ps
         JOIN legal_engagements e ON ps.legal_engagement_id = e.id
         WHERE e.client_id = $1 AND ps.company_id = $2 AND e.deleted_at IS NULL
         ORDER BY ps.due_date ASC`,
        [clientId, companyId]
      )

      // 8. First deal date
      const firstDealDate =
        casesRes.rows[casesRes.rows.length - 1]?.created_at ||
        servicesRes.rows[servicesRes.rows.length - 1]?.start_date ||
        client.created_at

      // 9. Summary calculation
      const totalServicesAmount = servicesRes.rows.reduce(
        (sum: number, s: any) => sum + Number(s.total_amount || 0),
        0
      )
      const totalServicesPaid = servicesRes.rows.reduce(
        (sum: number, s: any) => sum + Number(s.paid_amount || 0),
        0
      )
      const totalServicesRemaining = servicesRes.rows.reduce(
        (sum: number, s: any) => sum + Number(s.remaining_amount || 0),
        0
      )
      const totalPayments = payments.reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0)
      const pendingInstallments = schedulesRes.rows.filter(
        (s: any) => s.status === 'pending'
      ).length
      const overdueInstallments = schedulesRes.rows.filter(
        (s: any) =>
          s.status === 'overdue' ||
          (s.status !== 'paid' && s.due_date && new Date(s.due_date) < new Date())
      ).length

      const summary = {
        total_cases: casesRes.rows.length,
        total_services: servicesRes.rows.length,
        total_services_amount: totalServicesAmount,
        total_services_paid: totalServicesPaid,
        total_services_remaining: totalServicesRemaining,
        total_payments: totalPayments,
        total_invoices: invoicesRes.rows.length,
        total_vouchers: vouchersRes.rows.length,
        pending_installments: pendingInstallments,
        overdue_installments: overdueInstallments
      }

      res.json({
        client,
        first_deal_date: firstDealDate,
        cases: casesRes.rows,
        services: servicesRes.rows,
        payments,
        invoices: invoicesRes.rows,
        vouchers: vouchersRes.rows,
        installment_schedules: schedulesRes.rows,
        summary
      })
    } catch (err) {
      console.error('[REPORTS] client-financial error:', err)
      res.status(500).json({ error: 'فشل جلب كشف حساب الموكل الموحد' })
    }
  }
)

// ═══════════════════════════════════════════════════════════════
// 3. تقرير ميزانية وأعمال الشركاء (Partners Budget Report)
// ═══════════════════════════════════════════════════════════════
reportsRouter.get(
  '/partner-budget',
  requirePermission('export_reports'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)

      if (req.query.month !== undefined) {
        const m = Number(req.query.month)
        if (!Number.isInteger(m) || m < 1 || m > 12) {
          res.status(400).json({ error: 'الشهر غير صالح: يجب أن يكون عدداً صحيحاً بين 1 و 12' })
          return
        }
      }
      if (req.query.year !== undefined) {
        const y = Number(req.query.year)
        if (!Number.isInteger(y) || y < 1900 || y > 2100) {
          res.status(400).json({ error: 'السنة غير صالحة: يجب أن تكون سنة صحيحة بين 1900 و 2100' })
          return
        }
      }

      const now = new Date()
      const month = parseInt((req.query.month as string) || String(now.getMonth() + 1), 10)
      const year = parseInt((req.query.year as string) || String(now.getFullYear()), 10)

      const startDate = `${year}-${String(month).padStart(2, '0')}-01`
      const nextMonth = month === 12 ? 1 : month + 1
      const nextYear = month === 12 ? year + 1 : year
      const endDate = `${nextYear}-${String(nextMonth).padStart(2, '0')}-01`

      // 1. Canonical Actual Income (Finances + non-overlapping Vouchers, strictly scoped by company_id)
      const incomeRes = await query(
        `SELECT COALESCE(SUM(amount), 0) as total_income FROM (
           SELECT COALESCE(total, amount, 0) as amount
           FROM finances
           WHERE company_id = $1
             AND (type ILIKE '%income%' OR type ILIKE '%قبض%' OR type ILIKE '%ايراد%' OR type ILIKE '%revenue%')
             AND date >= $2 AND date < $3
           UNION ALL
           SELECT v.amount
           FROM vouchers v
           WHERE v.company_id = $1
             AND (v.type ILIKE '%قبض%' OR v.type ILIKE '%receipt%')
             AND v.date >= $2 AND v.date < $3
             AND NOT EXISTS (
               SELECT 1 FROM finances f
               WHERE f.company_id = $1
                 AND (f.reference_id = v.id::text OR f.id::text = v.linked_transaction_id)
             )
         ) all_income`,
        [companyId, startDate, endDate]
      )
      const income = Number(incomeRes.rows[0]?.total_income || 0)

      // 2. Planned Budget
      const budgetRes = await query(
        `SELECT 
          COALESCE(SUM(b.budgeted_amount), 0) as total_budgeted
         FROM office_budgets b
         WHERE b.company_id = $1 AND b.month = $2 AND b.year = $3`,
        [companyId, month, year]
      )
      const budgeted = Number(budgetRes.rows[0]?.total_budgeted || 0)

      // 3. Categories Stats & Canonical Expenses (Derived from the EXACT SAME source so sum(categories) strictly equals expense)
      const catStatsRes = await query(
        `WITH combined_expenses AS (
           SELECT
             COALESCE(NULLIF(TRIM(e.category), ''), 'مصروفات عامة') as category,
             e.amount
           FROM office_expenses e
           WHERE e.company_id = $1 AND e.expense_date >= $2 AND e.expense_date < $3
           UNION ALL
           SELECT
             COALESCE(NULLIF(TRIM(f.category), ''), 'مصروفات تشغيلية') as category,
             COALESCE(f.total, f.amount, 0) as amount
           FROM finances f
           WHERE f.company_id = $1
             AND (f.type ILIKE '%expense%' OR f.type ILIKE '%صرف%' OR f.type ILIKE '%مصروف%')
             AND f.date >= $2 AND f.date < $3
             AND NOT EXISTS (
               SELECT 1 FROM office_expenses e
               WHERE e.company_id = $1
                 AND (e.id::text = f.reference_id OR e.receipt_number = f.reference_id)
             )
         ),
         all_categories AS (
           SELECT DISTINCT category FROM combined_expenses
           UNION
           SELECT DISTINCT category FROM office_budgets WHERE company_id = $1 AND month = $4 AND year = $5
         ),
         actual_by_cat AS (
           SELECT category, SUM(amount) as actual_amount
           FROM combined_expenses
           GROUP BY category
         )
         SELECT
           c.category as category_id,
           c.category as category_name,
           COALESCE(b.budgeted_amount, 0) as budget_limit,
           COALESCE(a.actual_amount, 0) as actual_amount
         FROM all_categories c
         LEFT JOIN actual_by_cat a ON a.category = c.category
         LEFT JOIN office_budgets b ON b.category = c.category AND b.company_id = $1 AND b.month = $4 AND b.year = $5
         ORDER BY actual_amount DESC, c.category ASC`,
        [companyId, startDate, endDate, month, year]
      )

      const categoriesStats = catStatsRes.rows.map((r: any) => {
        const actual = Number(r.actual_amount || 0)
        const limit = Number(r.budget_limit || 0)
        const percent = limit > 0 ? Math.round((actual / limit) * 100) : actual > 0 ? 100 : 0
        return {
          category_id: r.category_id,
          category_name: r.category_name,
          actual_amount: actual,
          budget_limit: limit,
          percent
        }
      })

      // Total expense is mathematically identical to the sum of all category actual amounts
      const expense = categoriesStats.reduce((sum: number, c: any) => sum + c.actual_amount, 0)

      // 4. Partner Contributions & Works (Strictly from partners and partner_contributions tables)
      const partnersRes = await query(
        `SELECT
           p.id as partner_id,
           p.name as lawyer_name,
           p.role,
           p.share_percentage,
           COALESCE(eng.works_count, 0) + COALESCE(contrib.contrib_count, 0) as works_count,
           COALESCE(eng.total_contracts_amount, 0) as total_contracts_amount,
           COALESCE(eng.collected_amount, 0) + COALESCE(contrib.total_contrib, 0) as collected_amount
         FROM partners p
         LEFT JOIN (
           SELECT
             e.responsible_lawyer_id,
             COUNT(e.id) as works_count,
             SUM(COALESCE(e.financial_compensation, 0) + COALESCE(e.tax, 0) + COALESCE(e.late_fee_amount, 0)) as total_contracts_amount,
             SUM(COALESCE(e.paid_amount, 0)) as collected_amount
           FROM legal_engagements e
           WHERE e.company_id = $1
             AND e.start_date >= $2 AND e.start_date < $3
             AND e.deleted_at IS NULL
             AND e.responsible_lawyer_id IS NOT NULL
           GROUP BY e.responsible_lawyer_id
         ) eng ON p.employee_id IS NOT NULL AND eng.responsible_lawyer_id = p.employee_id
         LEFT JOIN (
           SELECT
             pc.partner_id,
             COUNT(pc.id) as contrib_count,
             SUM(COALESCE(pc.amount, 0)) as total_contrib
           FROM partner_contributions pc
           WHERE pc.company_id = $1
             AND pc.contribution_date >= $2 AND pc.contribution_date < $3
           GROUP BY pc.partner_id
         ) contrib ON contrib.partner_id = p.id
         WHERE p.company_id = $1 AND (p.is_active = true OR p.is_active IS NULL)
         ORDER BY p.name ASC`,
        [companyId, startDate, endDate]
      )

      const totalCollected = partnersRes.rows.reduce(
        (s: number, r: any) => s + Number(r.collected_amount || 0),
        0
      )

      const lawyer_contributions = partnersRes.rows.map((r: any) => {
        const collected = Number(r.collected_amount || 0)
        const percent =
          totalCollected > 0
            ? Math.round((collected / totalCollected) * 100)
            : Math.round(Number(r.share_percentage || 0))
        return {
          lawyer_name: r.lawyer_name,
          works_count: parseInt(r.works_count, 10) || 0,
          total_contracts_amount: Number(r.total_contracts_amount || 0),
          collected_amount: collected,
          contribution_percentage: percent
        }
      })

      res.json({
        income,
        expense,
        budgeted,
        budget: budgeted,
        categoriesStats,
        lawyer_contributions
      })
    } catch (err) {
      console.error('[REPORTS] partner-budget error:', err)
      res.status(500).json({ error: 'فشل جلب تقرير ميزانية وأعمال الشركاء' })
    }
  }
)
