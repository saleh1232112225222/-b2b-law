import { Router, Request, Response } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { query, getClient } from '../db/connection'
import { authMiddleware } from '../middleware/auth'
import { requirePermission } from '../middleware/permission'
import { getCompanyId, getUserId } from '../middleware/tenant'
import { up as ensureCaseFolderAndSessionMinutes } from '../db/migrations/caseFolderAndSessionMinutesMigration'

export const sessionMinutesRouter = Router()
sessionMinutesRouter.use(authMiddleware)

let schemaEnsured = false
async function ensureSchemaOnce() {
  if (schemaEnsured) return
  await ensureCaseFolderAndSessionMinutes(query)
  schemaEnsured = true
}

function sanitizeSegment(raw: unknown, fallback = ''): string {
  const s = String(raw || '')
    .split('')
    .filter((ch) => ch.charCodeAt(0) >= 32)
    .join('')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return s || fallback
}

function buildCaseFolderName(caseNumber: string, clientName?: string, opponentName?: string): string {
  const num = sanitizeSegment(caseNumber, 'بدون رقم')
  const client = sanitizeSegment(clientName || '')
  const opponent = sanitizeSegment(opponentName || '')
  const parties = client && opponent ? `${client} ضد ${opponent}` : client || opponent
  const full = parties ? `${num} - ${parties}` : num
  return full.length > 90 ? `${full.slice(0, 89)}…` : full
}

function addDaysIso(baseIso: string, days: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(baseIso || '').trim())
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date()
  d.setDate(d.getDate() + days)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function computeDueDate(
  sessionDate: string,
  deadlineMode?: string | null,
  deadlineDays?: number | null,
  explicitDueDate?: string | null
): string | null {
  const trimmed = String(explicitDueDate || '').trim()
  if (trimmed) return trimmed
  if (deadlineMode === 'days' && Number.isFinite(Number(deadlineDays)) && Number(deadlineDays) > 0) {
    return addDaysIso(sessionDate, Number(deadlineDays))
  }
  return null
}

function computePriority(dueDate: string | null): string {
  if (!dueDate) return 'متوسطة'
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dueDate)
  if (!m) return 'متوسطة'
  const due = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
  const now = new Date()
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
  return diffDays <= 3 ? 'عالية' : 'متوسطة'
}

function mapActionTypeToTaskType(actionType: string | null): string {
  switch (actionType) {
    case 'رد على مذكرة':
      return 'memo_reply'
    case 'إرفاق مستندات':
      return 'attach_documents'
    case 'إحضار الموكل':
      return 'bring_client'
    default:
      return 'session_requirement'
  }
}

async function logActivity(
  client: any,
  params: {
    companyId: string
    actionKey: string
    moduleKey: string
    details: string
    actor: string
    actorUserId: string
    metadata?: Record<string, any>
  }
) {
  try {
    await client.query(
      `INSERT INTO activity_logs (id, company_id, action_key, module_key, details, actor, actor_user_id, metadata_json, timestamp)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NOW())`,
      [
        uuidv4(),
        params.companyId,
        params.actionKey,
        params.moduleKey,
        params.details,
        params.actor,
        params.actorUserId || null,
        JSON.stringify(params.metadata || {})
      ]
    )
  } catch (err) {
    console.warn('[SessionMinutes] Activity log skipped:', (err as any)?.message)
  }
}

// ─── Task 1: Prevent Duplicate Case Folder Creation (Transaction + Advisory Lock) ───
sessionMinutesRouter.post(
  '/case-folder',
  requirePermission('create_cases'),
  async (req: Request, res: Response) => {
    await ensureSchemaOnce()
    const companyId = getCompanyId(req)
    const userId = getUserId(req)
    const actor = req.auth?.username || 'web-user'
    const caseId = String(req.body?.caseId || '').trim() || null
    const caseNumber = String(req.body?.caseNumber || '').trim()
    const clientName = String(req.body?.clientName || '').trim()
    const opponentName = String(req.body?.opponentName || '').trim()

    if (!caseNumber) {
      return res.status(400).json({ error: 'رقم القضية مطلوب لإنشاء المجلد.' })
    }

    const client = await getClient()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `case_folder:${companyId}:${caseNumber}`
      ])

      const existingRes = await client.query(
        `SELECT * FROM case_folders
         WHERE company_id = $1 AND (case_number = $2 OR ($3::text IS NOT NULL AND case_id = $3))
         LIMIT 1`,
        [companyId, caseNumber, caseId]
      )

      if (existingRes.rows.length > 0) {
        const row = existingRes.rows[0]
        await client.query('COMMIT')
        return res.json({
          path: row.folder_path,
          name: row.folder_name,
          existed: true,
          message: 'المجلد موجود مسبقاً — تم فتح الملف الحالي'
        })
      }

      // Legacy fallback: check cases.folder_link
      const caseRes = await client.query(
        `SELECT id, folder_link FROM cases
         WHERE company_id = $1 AND (case_number = $2 OR ($3::text IS NOT NULL AND id::text = $3))
         LIMIT 1`,
        [companyId, caseNumber, caseId]
      )
      const caseRow = caseRes.rows[0]
      if (caseRow?.folder_link && String(caseRow.folder_link).trim()) {
        const existingPath = String(caseRow.folder_link).trim()
        const folderName = existingPath.split(/[\\/]/).pop() || buildCaseFolderName(caseNumber, clientName, opponentName)
        await client.query(
          `INSERT INTO case_folders (id, company_id, case_id, case_number, folder_name, folder_path, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7)
           ON CONFLICT (company_id, case_number) DO NOTHING`,
          [uuidv4(), companyId, String(caseRow.id), caseNumber, folderName, existingPath, actor]
        )
        await client.query('COMMIT')
        return res.json({
          path: existingPath,
          name: folderName,
          existed: true,
          message: 'المجلد موجود مسبقاً — تم فتح الملف الحالي'
        })
      }

      const folderName = buildCaseFolderName(caseNumber, clientName, opponentName)
      const folderPath = `OfficeVault/${folderName}`
      const resolvedCaseId = caseId || (caseRow?.id ? String(caseRow.id) : null)

      await client.query(
        `INSERT INTO case_folders (id, company_id, case_id, case_number, folder_name, folder_path, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [uuidv4(), companyId, resolvedCaseId, caseNumber, folderName, folderPath, actor]
      )

      if (resolvedCaseId) {
        await client.query(
          `UPDATE cases SET folder_link = $1, updated_at = NOW() WHERE id::text = $2 AND company_id = $3`,
          [folderPath, resolvedCaseId, companyId]
        )
      }

      await logActivity(client, {
        companyId,
        actionKey: 'case_folder:create',
        moduleKey: 'cases',
        details: `إنشاء مجلد القضية رقم ${caseNumber}: ${folderName}`,
        actor,
        actorUserId: userId,
        metadata: { caseId: resolvedCaseId, caseNumber, folderPath }
      })

      await client.query('COMMIT')
      return res.json({
        path: folderPath,
        name: folderName,
        existed: false,
        message: 'تم إنشاء مجلد القضية بنجاح'
      })
    } catch (err: any) {
      await client.query('ROLLBACK')
      console.error('[CaseFolder] Error:', err)
      return res.status(500).json({ error: err?.message || 'فشل إنشاء مجلد القضية' })
    } finally {
      client.release()
    }
  }
)

// ─── Task 2: List Session Minutes sorted by session_number ──────────────────
sessionMinutesRouter.get(
  '/by-case/:caseId',
  requirePermission('view_sessions'),
  async (req: Request, res: Response) => {
    try {
      await ensureSchemaOnce()
      const companyId = getCompanyId(req)
      const caseId = String(req.params.caseId || '').trim()
      const result = await query(
        `SELECT id, company_id, case_id, session_id, session_number, session_date,
                required_action_type, required_actions, deadline_mode, deadline_days,
                due_date, pdf_path, pdf_file_name,
                (pdf_data_base64 IS NOT NULL AND LENGTH(pdf_data_base64) > 0) AS has_pdf,
                task_id, session_outcome, status, issued_at, closed_at, issued_by,
                created_at, updated_at
         FROM case_session_minutes
         WHERE company_id = $1 AND case_id = $2
         ORDER BY session_number ASC, session_date ASC, created_at ASC`,
        [companyId, caseId]
      )
      res.json(result.rows)
    } catch (err: any) {
      console.error('[SessionMinutes] list error:', err)
      res.status(500).json({ error: 'فشل جلب ضبط الجلسات' })
    }
  }
)

// ─── Read PDF Base64 for Split-Screen Preview ───────────────────────────────
sessionMinutesRouter.get(
  '/:minuteId/pdf',
  requirePermission('view_sessions'),
  async (req: Request, res: Response) => {
    try {
      await ensureSchemaOnce()
      const companyId = getCompanyId(req)
      const minuteId = String(req.params.minuteId || '').trim()
      const result = await query(
        `SELECT pdf_data_base64, pdf_file_name, pdf_path
         FROM case_session_minutes
         WHERE id = $1 AND company_id = $2
         LIMIT 1`,
        [minuteId, companyId]
      )
      const row = result.rows[0]
      if (!row || !row.pdf_data_base64) {
        return res.json(null)
      }
      return res.json({
        base64: row.pdf_data_base64,
        fileName: row.pdf_file_name || 'ضبط_الجلسة.pdf',
        pdfPath: row.pdf_path || null
      })
    } catch (err: any) {
      console.error('[SessionMinutes] pdf read error:', err)
      return res.status(500).json({ error: 'تعذر تحميل ملف PDF لضبط الجلسة' })
    }
  }
)

// ─── Create Session Minute + Save PDF in Case Folder + Auto-Create Task ─────
sessionMinutesRouter.post(
  '/',
  requirePermission('edit_sessions'),
  async (req: Request, res: Response) => {
    await ensureSchemaOnce()
    const companyId = getCompanyId(req)
    const userId = getUserId(req)
    const actor = req.auth?.username || 'web-user'

    const caseId = String(req.body?.caseId || '').trim()
    const sessionId = req.body?.sessionId ? String(req.body.sessionId).trim() : null
    const sessionNumber = Number(req.body?.sessionNumber)
    const sessionDate = String(req.body?.sessionDate || '').trim()
    const requiredActionType = req.body?.requiredActionType
      ? String(req.body.requiredActionType).trim()
      : null
    const rawRequired = String(req.body?.requiredActions || '').trim()
    const requiredActions = rawRequired || requiredActionType || ''
    const deadlineMode = req.body?.deadlineMode ? String(req.body.deadlineMode).trim() : null
    const deadlineDays =
      req.body?.deadlineDays !== undefined &&
      req.body?.deadlineDays !== null &&
      String(req.body.deadlineDays) !== ''
        ? Number(req.body.deadlineDays)
        : null
    const dueDate = computeDueDate(sessionDate, deadlineMode, deadlineDays, req.body?.dueDate)
    const sessionOutcome =
      req.body?.sessionOutcome !== undefined && req.body?.sessionOutcome !== null
        ? String(req.body.sessionOutcome).trim() || null
        : null
    const pdfBase64 = req.body?.pdfBase64 ? String(req.body.pdfBase64).trim() : null
    const pdfFileName = req.body?.pdfFileName ? String(req.body.pdfFileName).trim() : null
    const createTask = req.body?.createTask !== false

    if (!caseId) return res.status(400).json({ error: 'معرّف القضية مطلوب.' })
    if (!Number.isInteger(sessionNumber) || sessionNumber <= 0) {
      return res.status(400).json({ error: 'رقم الجلسة إلزامي ويجب أن يكون رقماً صحيحاً موجباً.' })
    }
    if (!sessionDate) return res.status(400).json({ error: 'تاريخ الجلسة إلزامي.' })
    if (!requiredActions) return res.status(400).json({ error: 'المطلوب في الجلسة إلزامي.' })

    const client = await getClient()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `session_minute:${companyId}:${caseId}:${sessionNumber}`
      ])

      const dup = await client.query(
        `SELECT id FROM case_session_minutes WHERE company_id = $1 AND case_id = $2 AND session_number = $3`,
        [companyId, caseId, sessionNumber]
      )
      if (dup.rows.length > 0) {
        await client.query('ROLLBACK')
        return res
          .status(409)
          .json({ error: `رقم الجلسة (${sessionNumber}) مسجّل مسبقاً في ضبط هذه القضية.` })
      }

      // Resolve virtual/real case folder path for PDF
      let pdfPath: string | null = null
      let finalPdfName = pdfFileName
      if (pdfBase64) {
        const folderRes = await client.query(
          `SELECT folder_path FROM case_folders WHERE company_id = $1 AND case_id = $2 LIMIT 1`,
          [companyId, caseId]
        )
        const caseRes = await client.query(
          `SELECT case_number, folder_link FROM cases WHERE id::text = $1 AND company_id = $2 LIMIT 1`,
          [caseId, companyId]
        )
        const baseFolder =
          folderRes.rows[0]?.folder_path ||
          caseRes.rows[0]?.folder_link ||
          `OfficeVault/${sanitizeSegment(caseRes.rows[0]?.case_number || caseId)}`
        finalPdfName = finalPdfName || `ضبط الجلسة ${sessionNumber} - ${sessionDate}.pdf`
        pdfPath = `${baseFolder}/${finalPdfName}`
      }

      const minuteId = uuidv4()
      await client.query(
        `INSERT INTO case_session_minutes (
          id, company_id, case_id, session_id, session_number, session_date,
          required_action_type, required_actions, deadline_mode, deadline_days, due_date,
          pdf_path, pdf_file_name, pdf_data_base64, session_outcome, status
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'PENDING')`,
        [
          minuteId,
          companyId,
          caseId,
          sessionId,
          sessionNumber,
          sessionDate,
          requiredActionType,
          requiredActions,
          deadlineMode,
          deadlineDays,
          dueDate,
          pdfPath,
          finalPdfName,
          pdfBase64,
          sessionOutcome
        ]
      )

      // Auto-create linked task in tasks_v2 without duplication
      let taskId: string | null = null
      if (createTask && (requiredActionType || requiredActions)) {
        const caseRowRes = await client.query(
          `SELECT case_number, client_id FROM cases WHERE id::text = $1 AND company_id = $2 LIMIT 1`,
          [caseId, companyId]
        )
        const caseRow = caseRowRes.rows[0]
        const actionLabel = requiredActionType || 'مطلوب جلسة'
        const caseSuffix = caseRow?.case_number ? ` — قضية ${caseRow.case_number}` : ''
        const title = `${actionLabel} (الجلسة ${sessionNumber}${caseSuffix})`
        const description = `المطلوب في الجلسة رقم ${sessionNumber} بتاريخ ${sessionDate}:\n${requiredActions}`
        const effectiveDue = dueDate || sessionDate
        const priority = computePriority(effectiveDue)
        taskId = uuidv4()

        try {
          await client.query(
            `INSERT INTO tasks_v2 (
              id, company_id, case_id, client_id, link_type, owner_type,
              title, description, due_date, status, priority,
              task_type, source_type, source_id, is_archived, created_at, updated_at
            ) VALUES ($1,$2,$3,$4,'case','client',$5,$6,$7,'in_progress',$8,$9,'session_minute',$10,FALSE,NOW(),NOW())`,
            [
              taskId,
              companyId,
              caseId,
              caseRow?.client_id || null,
              title,
              description,
              effectiveDue,
              priority,
              mapActionTypeToTaskType(requiredActionType),
              minuteId
            ]
          )
          await client.query(`UPDATE case_session_minutes SET task_id = $1 WHERE id = $2`, [
            taskId,
            minuteId
          ])
        } catch (taskErr: any) {
          console.warn('[SessionMinutes] Linked task creation warning:', taskErr?.message)
          taskId = null
        }
      }

      if (sessionId) {
        await client.query(
          `UPDATE sessions SET minutes_status = 'PENDING' WHERE id::text = $1 AND company_id = $2`,
          [sessionId, companyId]
        )
      }

      await logActivity(client, {
        companyId,
        actionKey: 'session_minutes:status_change',
        moduleKey: 'sessions',
        details: `تغيير حالة ضبط الجلسة رقم ${sessionNumber} من جديد إلى PENDING`,
        actor,
        actorUserId: userId,
        metadata: { minuteId, caseId, sessionNumber, fromStatus: null, toStatus: 'PENDING' }
      })

      const savedRes = await client.query(
        `SELECT id, company_id, case_id, session_id, session_number, session_date,
                required_action_type, required_actions, deadline_mode, deadline_days,
                due_date, pdf_path, pdf_file_name,
                (pdf_data_base64 IS NOT NULL AND LENGTH(pdf_data_base64) > 0) AS has_pdf,
                task_id, session_outcome, status, issued_at, closed_at, issued_by,
                created_at, updated_at
         FROM case_session_minutes WHERE id = $1`,
        [minuteId]
      )
      await client.query('COMMIT')
      return res.json(savedRes.rows[0])
    } catch (err: any) {
      await client.query('ROLLBACK')
      console.error('[SessionMinutes] create error:', err)
      return res.status(500).json({ error: err?.message || 'فشل حفظ ضبط الجلسة' })
    } finally {
      client.release()
    }
  }
)

// ─── Edit Saved Session Minute + Sync Linked Task ───────────────────────────
sessionMinutesRouter.put(
  '/:minuteId',
  requirePermission('edit_sessions'),
  async (req: Request, res: Response) => {
    await ensureSchemaOnce()
    const companyId = getCompanyId(req)
    const userId = getUserId(req)
    const actor = req.auth?.username || 'web-user'
    const minuteId = String(req.params.minuteId || '').trim()

    const client = await getClient()
    try {
      await client.query('BEGIN')
      const curRes = await client.query(
        `SELECT * FROM case_session_minutes WHERE id = $1 AND company_id = $2 FOR UPDATE`,
        [minuteId, companyId]
      )
      const existing = curRes.rows[0]
      if (!existing) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'سجل ضبط الجلسة غير موجود.' })
      }

      const sessionNumber =
        req.body?.sessionNumber !== undefined ? Number(req.body.sessionNumber) : existing.session_number
      const sessionDate =
        req.body?.sessionDate !== undefined ? String(req.body.sessionDate).trim() : existing.session_date
      const requiredActionType =
        req.body?.requiredActionType !== undefined
          ? req.body.requiredActionType
            ? String(req.body.requiredActionType).trim()
            : null
          : existing.required_action_type
      const rawReq =
        req.body?.requiredActions !== undefined
          ? String(req.body.requiredActions || '').trim()
          : existing.required_actions
      const requiredActions = rawReq || requiredActionType || ''
      const deadlineMode =
        req.body?.deadlineMode !== undefined
          ? req.body.deadlineMode
            ? String(req.body.deadlineMode).trim()
            : null
          : existing.deadline_mode
      const deadlineDays =
        req.body?.deadlineDays !== undefined
          ? req.body.deadlineDays !== null && String(req.body.deadlineDays) !== ''
            ? Number(req.body.deadlineDays)
            : null
          : existing.deadline_days
      const dueDate =
        req.body?.dueDate !== undefined
          ? computeDueDate(sessionDate, deadlineMode, deadlineDays, req.body.dueDate)
          : existing.due_date
      const sessionOutcome =
        req.body?.sessionOutcome !== undefined
          ? req.body.sessionOutcome !== null
            ? String(req.body.sessionOutcome).trim() || null
            : null
          : existing.session_outcome

      if (!Number.isInteger(sessionNumber) || sessionNumber <= 0) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'رقم الجلسة إلزامي ويجب أن يكون رقماً صحيحاً موجباً.' })
      }
      if (!sessionDate) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'تاريخ الجلسة إلزامي.' })
      }
      if (!requiredActions) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'المطلوب في الجلسة إلزامي.' })
      }
      if (existing.status === 'CLOSED' && !sessionOutcome) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'حقل «ما جرى في الجلسة» إلزامي للسجل المغلق.' })
      }

      if (sessionNumber !== existing.session_number) {
        const dup = await client.query(
          `SELECT id FROM case_session_minutes
           WHERE company_id = $1 AND case_id = $2 AND session_number = $3 AND id <> $4`,
          [companyId, existing.case_id, sessionNumber, minuteId]
        )
        if (dup.rows.length > 0) {
          await client.query('ROLLBACK')
          return res
            .status(409)
            .json({ error: `رقم الجلسة (${sessionNumber}) مسجّل مسبقاً في ضبط هذه القضية.` })
        }
      }

      let pdfPath = existing.pdf_path
      let pdfFileName = existing.pdf_file_name
      let pdfDataBase64 = existing.pdf_data_base64

      if (req.body?.clearPdf) {
        pdfPath = null
        pdfFileName = null
        pdfDataBase64 = null
      } else if (req.body?.pdfBase64) {
        pdfDataBase64 = String(req.body.pdfBase64).trim()
        pdfFileName =
          String(req.body?.pdfFileName || '').trim() || `ضبط الجلسة ${sessionNumber} - ${sessionDate}.pdf`
        const folderRes = await client.query(
          `SELECT folder_path FROM case_folders WHERE company_id = $1 AND case_id = $2 LIMIT 1`,
          [companyId, existing.case_id]
        )
        const baseFolder = folderRes.rows[0]?.folder_path || `OfficeVault/${existing.case_id}`
        pdfPath = `${baseFolder}/${pdfFileName}`
      }

      await client.query(
        `UPDATE case_session_minutes
         SET session_number = $1,
             session_date = $2,
             required_action_type = $3,
             required_actions = $4,
             deadline_mode = $5,
             deadline_days = $6,
             due_date = $7,
             pdf_path = $8,
             pdf_file_name = $9,
             pdf_data_base64 = $10,
             session_outcome = $11,
             updated_at = NOW()
         WHERE id = $12`,
        [
          sessionNumber,
          sessionDate,
          requiredActionType,
          requiredActions,
          deadlineMode,
          deadlineDays,
          dueDate,
          pdfPath,
          pdfFileName,
          pdfDataBase64,
          sessionOutcome,
          minuteId
        ]
      )

      // Sync existing linked task without duplication
      if (existing.task_id) {
        const caseRowRes = await client.query(
          `SELECT case_number FROM cases WHERE id::text = $1 AND company_id = $2 LIMIT 1`,
          [existing.case_id, companyId]
        )
        const actionLabel = requiredActionType || 'مطلوب جلسة'
        const caseSuffix = caseRowRes.rows[0]?.case_number
          ? ` — قضية ${caseRowRes.rows[0].case_number}`
          : ''
        const effectiveDue = dueDate || sessionDate
        try {
          await client.query(
            `UPDATE tasks_v2
             SET title = $1, description = $2, due_date = $3, priority = $4, task_type = $5, updated_at = NOW()
             WHERE id::text = $6 AND company_id = $7`,
            [
              `${actionLabel} (الجلسة ${sessionNumber}${caseSuffix})`,
              `المطلوب في الجلسة رقم ${sessionNumber} بتاريخ ${sessionDate}:\n${requiredActions}`,
              effectiveDue,
              computePriority(effectiveDue),
              mapActionTypeToTaskType(requiredActionType),
              existing.task_id,
              companyId
            ]
          )
        } catch (taskErr: any) {
          console.warn('[SessionMinutes] Sync linked task warning:', taskErr?.message)
        }
      }

      await logActivity(client, {
        companyId,
        actionKey: 'session_minutes:update',
        moduleKey: 'sessions',
        details: `تعديل بيانات ضبط الجلسة رقم ${sessionNumber} بتاريخ ${sessionDate}`,
        actor,
        actorUserId: userId,
        metadata: { minuteId, caseId: existing.case_id, sessionNumber, dueDate }
      })

      const updatedRes = await client.query(
        `SELECT id, company_id, case_id, session_id, session_number, session_date,
                required_action_type, required_actions, deadline_mode, deadline_days,
                due_date, pdf_path, pdf_file_name,
                (pdf_data_base64 IS NOT NULL AND LENGTH(pdf_data_base64) > 0) AS has_pdf,
                task_id, session_outcome, status, issued_at, closed_at, issued_by,
                created_at, updated_at
         FROM case_session_minutes WHERE id = $1`,
        [minuteId]
      )
      await client.query('COMMIT')
      return res.json(updatedRes.rows[0])
    } catch (err: any) {
      await client.query('ROLLBACK')
      console.error('[SessionMinutes] update error:', err)
      return res.status(500).json({ error: err?.message || 'فشل تعديل ضبط الجلسة' })
    } finally {
      client.release()
    }
  }
)

// ─── Task 3: Idempotent Immediate Issuance ("إصدار الضبط الآن") ─────────────
sessionMinutesRouter.post(
  '/issue-immediately',
  requirePermission('edit_sessions'),
  async (req: Request, res: Response) => {
    await ensureSchemaOnce()
    const companyId = getCompanyId(req)
    const userId = getUserId(req)
    const actor = req.auth?.username || 'web-user'

    const minuteId = req.body?.minuteId ? String(req.body.minuteId).trim() : null
    const sessionId = req.body?.sessionId ? String(req.body.sessionId).trim() : null
    let caseId = req.body?.caseId ? String(req.body.caseId).trim() : ''
    let sessionNumber = Number(req.body?.sessionNumber || 0)
    let sessionDate = String(req.body?.sessionDate || '').trim()
    let sessionOutcome = String(req.body?.sessionOutcome || '').trim()
    let requiredActions = String(req.body?.requiredActions || '').trim()

    const client = await getClient()
    try {
      await client.query('BEGIN')
      const lockKey = `issue_minute:${companyId}:${minuteId || sessionId || `${caseId}:${sessionNumber}`}`
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [lockKey])

      let existing: any = null
      if (minuteId) {
        const r = await client.query(
          `SELECT * FROM case_session_minutes WHERE id = $1 AND company_id = $2 FOR UPDATE`,
          [minuteId, companyId]
        )
        existing = r.rows[0] || null
      }
      if (!existing && sessionId) {
        const r = await client.query(
          `SELECT * FROM case_session_minutes WHERE session_id = $1 AND company_id = $2 FOR UPDATE`,
          [sessionId, companyId]
        )
        existing = r.rows[0] || null
      }
      if (!existing && caseId && sessionNumber > 0) {
        const r = await client.query(
          `SELECT * FROM case_session_minutes WHERE company_id = $1 AND case_id = $2 AND session_number = $3 FOR UPDATE`,
          [companyId, caseId, sessionNumber]
        )
        existing = r.rows[0] || null
      }

      if (!existing) {
        if (sessionId) {
          const sRes = await client.query(
            `SELECT id, case_id, date, result, notes FROM sessions WHERE id::text = $1 AND company_id = $2 LIMIT 1`,
            [sessionId, companyId]
          )
          const sRow = sRes.rows[0]
          if (sRow) {
            caseId = caseId || String(sRow.case_id)
            sessionDate = sessionDate || String(sRow.date || '').slice(0, 10)
            sessionOutcome = sessionOutcome || String(sRow.result || sRow.notes || '').trim()
            if (!sessionNumber) {
              const cnt = await client.query(
                `SELECT COUNT(*) AS pos FROM sessions
                 WHERE company_id = $1 AND case_id = $2 AND COALESCE(is_archived, FALSE) = FALSE
                   AND (date < $3 OR (date = $3 AND id::text <= $4))`,
                [companyId, caseId, sRow.date, String(sRow.id)]
              )
              sessionNumber = Number(cnt.rows[0]?.pos || 1)
            }
          }
        }
        if (!caseId) {
          await client.query('ROLLBACK')
          return res.status(400).json({ error: 'تعذر تحديد القضية لإصدار الضبط.' })
        }
        if (!sessionNumber || sessionNumber <= 0) sessionNumber = 1
        if (!sessionDate) sessionDate = new Date().toISOString().slice(0, 10)
        if (!requiredActions) requiredActions = 'متابعة مجريات الجلسة وفق المحضر'

        const newId = uuidv4()
        await client.query(
          `INSERT INTO case_session_minutes (
            id, company_id, case_id, session_id, session_number, session_date,
            required_actions, session_outcome, status, issued_at, issued_by
          ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'ISSUED',NOW(),$9)`,
          [
            newId,
            companyId,
            caseId,
            sessionId,
            sessionNumber,
            sessionDate,
            requiredActions,
            sessionOutcome || null,
            actor
          ]
        )
        if (sessionId) {
          await client.query(
            `UPDATE sessions SET minutes_status = 'ISSUED' WHERE id::text = $1 AND company_id = $2`,
            [sessionId, companyId]
          )
        }
        await logActivity(client, {
          companyId,
          actionKey: 'session_minutes:status_change',
          moduleKey: 'sessions',
          details: `تغيير حالة ضبط الجلسة رقم ${sessionNumber} من PENDING إلى ISSUED — إصدار فوري`,
          actor,
          actorUserId: userId,
          metadata: { minuteId: newId, caseId, sessionNumber, fromStatus: 'PENDING', toStatus: 'ISSUED' }
        })
        const createdRes = await client.query(
          `SELECT id, company_id, case_id, session_id, session_number, session_date,
                  required_action_type, required_actions, deadline_mode, deadline_days,
                  due_date, pdf_path, pdf_file_name,
                  (pdf_data_base64 IS NOT NULL AND LENGTH(pdf_data_base64) > 0) AS has_pdf,
                  task_id, session_outcome, status, issued_at, closed_at, issued_by,
                  created_at, updated_at
           FROM case_session_minutes WHERE id = $1`,
          [newId]
        )
        await client.query('COMMIT')
        return res.json({ minute: createdRes.rows[0], alreadyIssued: false })
      }

      // Idempotency guard
      if (existing.status === 'ISSUED' || existing.status === 'CLOSED') {
        await client.query('COMMIT')
        return res.json({ minute: existing, alreadyIssued: true })
      }

      await client.query(
        `UPDATE case_session_minutes
         SET status = 'ISSUED',
             issued_at = NOW(),
             issued_by = $1,
             session_outcome = COALESCE(NULLIF($2, ''), session_outcome),
             required_actions = COALESCE(NULLIF($3, ''), required_actions),
             updated_at = NOW()
         WHERE id = $4`,
        [actor, sessionOutcome, requiredActions, existing.id]
      )

      if (existing.session_id) {
        await client.query(
          `UPDATE sessions SET minutes_status = 'ISSUED' WHERE id::text = $1 AND company_id = $2`,
          [existing.session_id, companyId]
        )
      }

      await logActivity(client, {
        companyId,
        actionKey: 'session_minutes:status_change',
        moduleKey: 'sessions',
        details: `تغيير حالة ضبط الجلسة رقم ${existing.session_number} من ${existing.status} إلى ISSUED — إصدار فوري`,
        actor,
        actorUserId: userId,
        metadata: {
          minuteId: existing.id,
          caseId: existing.case_id,
          sessionNumber: existing.session_number,
          fromStatus: existing.status,
          toStatus: 'ISSUED'
        }
      })

      const updatedRes = await client.query(
        `SELECT id, company_id, case_id, session_id, session_number, session_date,
                required_action_type, required_actions, deadline_mode, deadline_days,
                due_date, pdf_path, pdf_file_name,
                (pdf_data_base64 IS NOT NULL AND LENGTH(pdf_data_base64) > 0) AS has_pdf,
                task_id, session_outcome, status, issued_at, closed_at, issued_by,
                created_at, updated_at
         FROM case_session_minutes WHERE id = $1`,
        [existing.id]
      )
      await client.query('COMMIT')
      return res.json({ minute: updatedRes.rows[0], alreadyIssued: false })
    } catch (err: any) {
      await client.query('ROLLBACK')
      console.error('[SessionMinutes] issueImmediately error:', err)
      return res.status(500).json({ error: err?.message || 'فشل إصدار ضبط الجلسة' })
    } finally {
      client.release()
    }
  }
)

// ─── Close Session Minute (Outcome Mandatory) ───────────────────────────────
sessionMinutesRouter.post(
  '/:minuteId/close',
  requirePermission('edit_sessions'),
  async (req: Request, res: Response) => {
    await ensureSchemaOnce()
    const companyId = getCompanyId(req)
    const userId = getUserId(req)
    const actor = req.auth?.username || 'web-user'
    const minuteId = String(req.params.minuteId || '').trim()
    const sessionOutcome = String(req.body?.sessionOutcome || '').trim()

    if (!sessionOutcome) {
      return res.status(400).json({ error: 'حقل «ما جرى في الجلسة» إلزامي عند إغلاق الضبط.' })
    }

    const client = await getClient()
    try {
      await client.query('BEGIN')
      const curRes = await client.query(
        `SELECT * FROM case_session_minutes WHERE id = $1 AND company_id = $2 FOR UPDATE`,
        [minuteId, companyId]
      )
      const existing = curRes.rows[0]
      if (!existing) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'سجل ضبط الجلسة غير موجود.' })
      }
      if (existing.status === 'CLOSED') {
        await client.query('COMMIT')
        return res.json(existing)
      }

      await client.query(
        `UPDATE case_session_minutes
         SET status = 'CLOSED', session_outcome = $1, closed_at = NOW(), updated_at = NOW()
         WHERE id = $2`,
        [sessionOutcome, minuteId]
      )
      if (existing.session_id) {
        await client.query(
          `UPDATE sessions SET minutes_status = 'CLOSED' WHERE id::text = $1 AND company_id = $2`,
          [existing.session_id, companyId]
        )
      }

      await logActivity(client, {
        companyId,
        actionKey: 'session_minutes:status_change',
        moduleKey: 'sessions',
        details: `تغيير حالة ضبط الجلسة رقم ${existing.session_number} من ${existing.status} إلى CLOSED`,
        actor,
        actorUserId: userId,
        metadata: {
          minuteId,
          caseId: existing.case_id,
          sessionNumber: existing.session_number,
          fromStatus: existing.status,
          toStatus: 'CLOSED'
        }
      })

      const closedRes = await client.query(
        `SELECT id, company_id, case_id, session_id, session_number, session_date,
                required_action_type, required_actions, deadline_mode, deadline_days,
                due_date, pdf_path, pdf_file_name,
                (pdf_data_base64 IS NOT NULL AND LENGTH(pdf_data_base64) > 0) AS has_pdf,
                task_id, session_outcome, status, issued_at, closed_at, issued_by,
                created_at, updated_at
         FROM case_session_minutes WHERE id = $1`,
        [minuteId]
      )
      await client.query('COMMIT')
      return res.json(closedRes.rows[0])
    } catch (err: any) {
      await client.query('ROLLBACK')
      console.error('[SessionMinutes] close error:', err)
      return res.status(500).json({ error: err?.message || 'فشل إغلاق ضبط الجلسة' })
    } finally {
      client.release()
    }
  }
)

// ─── Judgment PDF Attachment Read / Save (Additive) ─────────────────────────
sessionMinutesRouter.get(
  '/judgment-pdf/:judgmentId',
  requirePermission('view_judgments'),
  async (req: Request, res: Response) => {
    try {
      await ensureSchemaOnce()
      const result = await query(
        `SELECT pdf_data_base64, pdf_file_name, pdf_path
         FROM judgments
         WHERE id::text = $1 AND company_id::text = $2
         LIMIT 1`,
        [String(req.params.judgmentId || '').trim(), getCompanyId(req)]
      )
      const row = result.rows[0]
      if (!row || !row.pdf_data_base64) return res.json(null)
      return res.json({
        base64: row.pdf_data_base64,
        fileName: row.pdf_file_name || 'صك_الحكم.pdf',
        pdfPath: row.pdf_path || null
      })
    } catch (err: any) {
      console.error('[JudgmentPDF] read error:', err)
      return res.status(500).json({ error: 'تعذر تحميل صك الحكم (PDF)' })
    }
  }
)

sessionMinutesRouter.put(
  '/judgment-pdf/:judgmentId',
  requirePermission('edit_judgments'),
  async (req: Request, res: Response) => {
    try {
      await ensureSchemaOnce()
      const companyId = getCompanyId(req)
      const judgmentId = String(req.params.judgmentId || '').trim()
      const clearPdf = Boolean(req.body?.clearPdf)
      const pdfBase64 = req.body?.pdfBase64 ? String(req.body.pdfBase64).trim() : null
      const pdfFileName = req.body?.pdfFileName
        ? String(req.body.pdfFileName).trim()
        : 'صك_الحكم.pdf'
      const pdfPath = clearPdf ? null : pdfBase64 ? `OfficeVault/judgments/${pdfFileName}` : null

      await query(
        `UPDATE judgments
         SET pdf_path = $1, pdf_file_name = $2, pdf_data_base64 = $3, updated_at = NOW()
         WHERE id::text = $4 AND company_id::text = $5`,
        [pdfPath, clearPdf ? null : pdfFileName, clearPdf ? null : pdfBase64, judgmentId, companyId]
      )
      return res.json({ saved: true, pdfPath, pdfFileName: clearPdf ? null : pdfFileName })
    } catch (err: any) {
      console.error('[JudgmentPDF] save error:', err)
      return res.status(500).json({ error: 'فشل حفظ صك الحكم (PDF)' })
    }
  }
)
