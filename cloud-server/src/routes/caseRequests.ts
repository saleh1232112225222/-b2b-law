import { Router, Request, Response } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { query, getClient } from '../db/connection'
import { authMiddleware } from '../middleware/auth'
import { requirePermission } from '../middleware/permission'
import { getCompanyId, getUserId } from '../middleware/tenant'
import { up as ensureCaseRequestsSchema } from '../db/migrations/caseRequestsMigration'

export const caseRequestsRouter = Router()
caseRequestsRouter.use(authMiddleware)

let schemaEnsured = false
async function ensureSchemaOnce() {
  if (schemaEnsured) return
  await ensureCaseRequestsSchema(query)
  schemaEnsured = true
}

type CaseRequestStatus = 'NEW' | 'ACCEPTED' | 'REJECTED'
const VALID_STATUSES: CaseRequestStatus[] = ['NEW', 'ACCEPTED', 'REJECTED']

function parseNumericOrder(raw: string): number | null {
  const m = /(\d+)/.exec(String(raw || ''))
  return m ? Number(m[1]) : null
}

function isValidIsoDate(raw: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw)
  if (!m) return false
  const y = Number(m[1])
  const mo = Number(m[2])
  const d = Number(m[3])
  const dt = new Date(y, mo - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d
}

async function resolveCaseSubmittersPg(
  exec: (sql: string, params?: any[]) => Promise<any>,
  companyId: string,
  caseId: string
): Promise<Array<{ type: 'CLIENT' | 'OPPONENT'; id: string; name: string; label: string }>> {
  const caseRes = await exec(
    `SELECT c.id, c.client_id, c.opponent_name, cl.name AS client_name
     FROM cases c
     LEFT JOIN clients cl ON c.client_id = cl.id
     WHERE c.id::text = $1 AND c.company_id::text = $2
     LIMIT 1`,
    [caseId, companyId]
  )
  const row = caseRes.rows[0]
  if (!row) return []

  const options: Array<{ type: 'CLIENT' | 'OPPONENT'; id: string; name: string; label: string }> = []
  const clientName = String(row.client_name || '').trim()
  const clientId = String(row.client_id || '').trim() || `client:${caseId}`
  if (clientName || row.client_id) {
    options.push({
      type: 'CLIENT',
      id: clientId,
      name: clientName || 'الموكل',
      label: `الموكل — ${clientName || 'الموكل'}`
    })
  }

  let opponentName = String(row.opponent_name || '').trim()
  let opponentId = `opponent:${caseId}`
  if (!opponentName) {
    try {
      const partyRes = await exec(
        `SELECT id, name FROM case_parties
         WHERE case_id::text = $1 AND company_id::text = $2
           AND (role ILIKE '%خصم%' OR role ILIKE '%مدعى عليه%')
         LIMIT 1`,
        [caseId, companyId]
      )
      if (partyRes.rows[0]?.name) {
        opponentName = String(partyRes.rows[0].name).trim()
        opponentId = String(partyRes.rows[0].id)
      }
    } catch {}
  }

  if (opponentName) {
    options.push({
      type: 'OPPONENT',
      id: opponentId,
      name: opponentName,
      label: `الخصم — ${opponentName}`
    })
  }

  return options
}

async function logActivity(
  client: any,
  params: {
    companyId: string
    actionKey: string
    details: string
    actor: string
    actorUserId: string
    metadata?: Record<string, any>
  }
) {
  try {
    await client.query(
      `INSERT INTO activity_logs (id, company_id, action_key, module_key, details, actor, actor_user_id, metadata_json, timestamp)
       VALUES ($1, $2, $3, 'cases', $4, $5, $6, $7, NOW())`,
      [
        uuidv4(),
        params.companyId,
        params.actionKey,
        params.details,
        params.actor,
        params.actorUserId || null,
        JSON.stringify(params.metadata || {})
      ]
    )
  } catch (err: any) {
    console.warn('[CaseRequests] Activity log skipped:', err?.message)
  }
}

caseRequestsRouter.get(
  '/submitters/:caseId',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      await ensureSchemaOnce()
      const options = await resolveCaseSubmittersPg(
        query,
        getCompanyId(req),
        String(req.params.caseId || '').trim()
      )
      res.json(options)
    } catch (err: any) {
      console.error('[CaseRequests] submitters error:', err)
      res.status(500).json({ error: 'فشل جلب أطراف القضية' })
    }
  }
)

caseRequestsRouter.get(
  '/by-case/:caseId',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      await ensureSchemaOnce()
      const companyId = getCompanyId(req)
      const caseId = String(req.params.caseId || '').trim()
      const dir = String(req.query.sortOrder || 'desc').toLowerCase() === 'asc' ? 'ASC' : 'DESC'
      const result = await query(
        `SELECT id, company_id, case_id, request_number, request_number_int, najiz_request_number, request_date,
                status, submitter_type, submitter_id, submitter_name,
                needs_response, response_provided, response_due_date, task_id, description, response_description,
                notes, pdf_path, pdf_file_name,
                (pdf_data_base64 IS NOT NULL AND LENGTH(pdf_data_base64) > 0) AS has_pdf,
                created_by, created_at, updated_at
         FROM case_requests
         WHERE company_id = $1 AND case_id = $2
         ORDER BY request_date ${dir}, COALESCE(request_number_int, 0) ASC, request_number ASC, created_at ASC`,
        [companyId, caseId]
      )
      res.json(result.rows)
    } catch (err: any) {
      console.error('[CaseRequests] list error:', err)
      res.status(500).json({ error: 'فشل جلب الطلبات والمذكرات' })
    }
  }
)

caseRequestsRouter.get(
  '/:requestId/pdf',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      await ensureSchemaOnce()
      const result = await query(
        `SELECT pdf_data_base64, pdf_file_name, pdf_path
         FROM case_requests
         WHERE id = $1 AND company_id = $2
         LIMIT 1`,
        [String(req.params.requestId || '').trim(), getCompanyId(req)]
      )
      const row = result.rows[0]
      if (!row || !row.pdf_data_base64) return res.json(null)
      return res.json({
        base64: row.pdf_data_base64,
        fileName: row.pdf_file_name || 'طلب_ومذكرة.pdf',
        pdfPath: row.pdf_path || null
      })
    } catch (err: any) {
      console.error('[CaseRequests] pdf read error:', err)
      return res.status(500).json({ error: 'تعذر تحميل ملف PDF' })
    }
  }
)

caseRequestsRouter.post(
  '/',
  requirePermission('edit_cases'),
  async (req: Request, res: Response) => {
    await ensureSchemaOnce()
    const companyId = getCompanyId(req)
    const userId = getUserId(req)
    const actor = req.auth?.username || 'web-user'

    const caseId = String(req.body?.caseId || '').trim()
    const requestNumber = String(req.body?.requestNumber ?? '').trim()
    const requestDate = String(req.body?.requestDate ?? '').trim()
    const status = String(req.body?.status || 'NEW').trim() as CaseRequestStatus
    const submitterType = String(req.body?.submitterType || '').trim() as 'CLIENT' | 'OPPONENT'
    const submitterId = req.body?.submitterId ? String(req.body.submitterId).trim() : ''
    const needsResponse = Boolean(req.body?.needsResponse)
    const responseProvided = Boolean(req.body?.responseProvided)
    const description = String(req.body?.description ?? '').trim()
    const responseDescription =
      req.body?.responseDescription !== undefined && req.body?.responseDescription !== null
        ? String(req.body.responseDescription).trim() || null
        : null
    const notes =
      req.body?.notes !== undefined && req.body?.notes !== null
        ? String(req.body.notes).trim() || null
        : null
    const pdfBase64 = req.body?.pdfBase64 ? String(req.body.pdfBase64).trim() : null
    const pdfFileName = req.body?.pdfFileName ? String(req.body.pdfFileName).trim() : null
    const idempotencyKey = req.body?.idempotencyKey
      ? String(req.body.idempotencyKey).trim() || null
      : null

    if (!caseId) return res.status(400).json({ error: 'معرّف القضية مطلوب.' })
    if (!requestNumber) return res.status(400).json({ error: 'رقم المذكرة/الطلب إلزامي.' })
    if (!requestDate || !isValidIsoDate(requestDate)) {
      return res.status(400).json({ error: 'تاريخ المذكرة/الطلب إلزامي وبصيغة صحيحة (YYYY-MM-DD).' })
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'حالة الطلب غير صالحة.' })
    }
    if (!description) return res.status(400).json({ error: 'الوصف التفصيلي إلزامي.' })
    if (!needsResponse && responseProvided) {
      return res
        .status(400)
        .json({ error: 'لا يمكن تحديد «تم الرد» عندما يكون «هل تحتاج رد؟» = لا.' })
    }
    if (responseProvided && !responseDescription) {
      return res.status(400).json({ error: 'حقل «وصف الرد» إلزامي عند تحديد «تم الرد = نعم».' })
    }

    const client = await getClient()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
        `case_request:${companyId}:${caseId}:${requestNumber}`
      ])

      const submitters = await resolveCaseSubmittersPg(
        (sql, params) => client.query(sql, params),
        companyId,
        caseId
      )
      const matched = submitters.find(
        (s) => s.type === submitterType && (!submitterId || s.id === submitterId)
      )
      if (!matched) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'مقدم الطلب المحدد غير موجود ضمن أطراف القضية.' })
      }

      if (idempotencyKey) {
        const existingIdem = await client.query(
          `SELECT id, company_id, case_id, request_number, request_number_int, request_date,
                  status, submitter_type, submitter_id, submitter_name,
                  needs_response, response_provided, description, response_description,
                  notes, pdf_path, pdf_file_name,
                  (pdf_data_base64 IS NOT NULL AND LENGTH(pdf_data_base64) > 0) AS has_pdf,
                  created_by, created_at, updated_at
           FROM case_requests
           WHERE company_id = $1 AND case_id = $2 AND idempotency_key = $3
           LIMIT 1`,
          [companyId, caseId, idempotencyKey]
        )
        if (existingIdem.rows.length > 0) {
          await client.query('COMMIT')
          return res.json(existingIdem.rows[0])
        }
      }

      const dup = await client.query(
        `SELECT id FROM case_requests WHERE company_id = $1 AND case_id = $2 AND request_number = $3`,
        [companyId, caseId, requestNumber]
      )
      if (dup.rows.length > 0) {
        await client.query('ROLLBACK')
        return res
          .status(409)
          .json({ error: `رقم المذكرة/الطلب (${requestNumber}) مسجّل مسبقاً في هذه القضية.` })
      }

      const id = uuidv4()
      const najizReqNum = req.body?.najizRequestNumber
        ? String(req.body.najizRequestNumber).trim() || null
        : null
      const responseDueDate =
        needsResponse && !responseProvided && req.body?.responseDueDate
          ? String(req.body.responseDueDate).trim() || null
          : null
      const finalPdfName = pdfBase64
        ? pdfFileName || `طلب_ومذكرة_${requestNumber}_${requestDate}.pdf`
        : null
      const pdfPath = pdfBase64 ? `OfficeVault/${caseId}/${finalPdfName}` : null

      await client.query(
        `INSERT INTO case_requests (
          id, company_id, case_id, request_number, request_number_int, najiz_request_number, request_date,
          status, submitter_type, submitter_id, submitter_name,
          needs_response, response_provided, response_due_date, description, response_description,
          notes, pdf_path, pdf_file_name, pdf_data_base64, idempotency_key, created_by
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21,$22)`,
        [
          id,
          companyId,
          caseId,
          requestNumber,
          parseNumericOrder(requestNumber),
          najizReqNum,
          requestDate,
          status,
          matched.type,
          matched.id,
          matched.name,
          needsResponse,
          needsResponse && responseProvided,
          responseDueDate,
          description,
          needsResponse && responseProvided ? responseDescription : null,
          notes,
          pdfPath,
          finalPdfName,
          pdfBase64,
          idempotencyKey,
          actor
        ]
      )

      if (needsResponse && !responseProvided) {
        try {
          const caseRowRes = await client.query(
            `SELECT case_number, client_id FROM cases WHERE id::text = $1 AND company_id::text = $2 LIMIT 1`,
            [caseId, companyId]
          )
          const caseRow = caseRowRes.rows[0]
          const taskId = uuidv4()
          const najizTag = najizReqNum ? ` (ناجز: ${najizReqNum})` : ''
          const caseSuffix = caseRow?.case_number ? ` — قضية ${caseRow.case_number}` : ''
          await client.query(
            `INSERT INTO tasks_v2 (
              id, company_id, case_id, client_id, link_type, owner_type,
              title, description, due_date, status, priority,
              task_type, source_type, source_id, is_archived, created_at, updated_at
            ) VALUES ($1,$2,$3,$4,'case','client',$5,$6,$7,'in_progress','عالية','memo_reply','case_request',$8,FALSE,NOW(),NOW())`,
            [
              taskId,
              companyId,
              caseId,
              caseRow?.client_id || null,
              `الرد على الطلب/المذكرة رقم ${requestNumber}${najizTag}${caseSuffix}`,
              description,
              responseDueDate || requestDate,
              id
            ]
          )
          await client.query(`UPDATE case_requests SET task_id = $1 WHERE id = $2`, [taskId, id])
        } catch (taskErr: any) {
          console.warn('[CaseRequests] Linked task warning:', taskErr?.message)
        }
      }

      await logActivity(client, {
        companyId,
        actionKey: 'case_requests:create',
        details: `إضافة طلب/مذكرة رقم ${requestNumber} بتاريخ ${requestDate} — المقدم: ${matched.name} — الحالة: ${status}`,
        actor,
        actorUserId: userId,
        metadata: { id, caseId, requestNumber, status, submitterType: matched.type }
      })

      const saved = await client.query(
        `SELECT id, company_id, case_id, request_number, request_number_int, najiz_request_number, request_date,
                status, submitter_type, submitter_id, submitter_name,
                needs_response, response_provided, response_due_date, task_id, description, response_description,
                notes, pdf_path, pdf_file_name,
                (pdf_data_base64 IS NOT NULL AND LENGTH(pdf_data_base64) > 0) AS has_pdf,
                created_by, created_at, updated_at
         FROM case_requests WHERE id = $1`,
        [id]
      )
      await client.query('COMMIT')
      return res.json(saved.rows[0])
    } catch (err: any) {
      await client.query('ROLLBACK')
      console.error('[CaseRequests] create error:', err)
      return res.status(500).json({ error: err?.message || 'فشل حفظ الطلب/المذكرة' })
    } finally {
      client.release()
    }
  }
)

caseRequestsRouter.put(
  '/:requestId',
  requirePermission('edit_cases'),
  async (req: Request, res: Response) => {
    await ensureSchemaOnce()
    const companyId = getCompanyId(req)
    const userId = getUserId(req)
    const actor = req.auth?.username || 'web-user'
    const requestId = String(req.params.requestId || '').trim()

    const client = await getClient()
    try {
      await client.query('BEGIN')
      const curRes = await client.query(
        `SELECT * FROM case_requests WHERE id = $1 AND company_id = $2 FOR UPDATE`,
        [requestId, companyId]
      )
      const existing = curRes.rows[0]
      if (!existing) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'سجل الطلب/المذكرة غير موجود.' })
      }

      const requestNumber =
        req.body?.requestNumber !== undefined
          ? String(req.body.requestNumber).trim()
          : existing.request_number
      const requestDate =
        req.body?.requestDate !== undefined ? String(req.body.requestDate).trim() : existing.request_date
      const status = (
        req.body?.status !== undefined ? String(req.body.status).trim() : existing.status
      ) as CaseRequestStatus
      const submitterType = (
        req.body?.submitterType !== undefined
          ? String(req.body.submitterType).trim()
          : existing.submitter_type
      ) as 'CLIENT' | 'OPPONENT'
      const submitterId =
        req.body?.submitterId !== undefined ? String(req.body.submitterId).trim() : existing.submitter_id
      const needsResponse =
        req.body?.needsResponse !== undefined ? Boolean(req.body.needsResponse) : Boolean(existing.needs_response)
      const responseProvided =
        req.body?.responseProvided !== undefined
          ? Boolean(req.body.responseProvided)
          : needsResponse
            ? Boolean(existing.response_provided)
            : false
      const description =
        req.body?.description !== undefined ? String(req.body.description).trim() : existing.description
      const responseDescription =
        req.body?.responseDescription !== undefined
          ? req.body.responseDescription !== null
            ? String(req.body.responseDescription).trim() || null
            : null
          : existing.response_description
      const notes =
        req.body?.notes !== undefined
          ? req.body.notes !== null
            ? String(req.body.notes).trim() || null
            : null
          : existing.notes

      if (!requestNumber) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'رقم المذكرة/الطلب إلزامي.' })
      }
      if (!requestDate || !isValidIsoDate(requestDate)) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'تاريخ المذكرة/الطلب غير صالح.' })
      }
      if (!VALID_STATUSES.includes(status)) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'حالة الطلب غير صالحة.' })
      }
      if (!description) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'الوصف التفصيلي إلزامي.' })
      }
      if (!needsResponse && responseProvided) {
        await client.query('ROLLBACK')
        return res
          .status(400)
          .json({ error: 'لا يمكن تحديد «تم الرد» عندما يكون «هل تحتاج رد؟» = لا.' })
      }
      if (responseProvided && !responseDescription) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'حقل «وصف الرد» إلزامي عند تحديد «تم الرد = نعم».' })
      }

      const submitters = await resolveCaseSubmittersPg(
        (sql, params) => client.query(sql, params),
        companyId,
        existing.case_id
      )
      const matched = submitters.find(
        (s) => s.type === submitterType && (!submitterId || s.id === submitterId)
      )
      if (!matched) {
        await client.query('ROLLBACK')
        return res.status(400).json({ error: 'مقدم الطلب المحدد غير موجود ضمن أطراف القضية.' })
      }

      if (requestNumber !== existing.request_number) {
        const dup = await client.query(
          `SELECT id FROM case_requests
           WHERE company_id = $1 AND case_id = $2 AND request_number = $3 AND id <> $4`,
          [companyId, existing.case_id, requestNumber, requestId]
        )
        if (dup.rows.length > 0) {
          await client.query('ROLLBACK')
          return res
            .status(409)
            .json({ error: `رقم المذكرة/الطلب (${requestNumber}) مسجّل مسبقاً في هذه القضية.` })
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
          String(req.body?.pdfFileName || '').trim() || `طلب_ومذكرة_${requestNumber}_${requestDate}.pdf`
        pdfPath = `OfficeVault/${existing.case_id}/${pdfFileName}`
      }

      const najizReqNum =
        req.body?.najizRequestNumber !== undefined
          ? req.body.najizRequestNumber
            ? String(req.body.najizRequestNumber).trim() || null
            : null
          : existing.najiz_request_number
      const responseDueDate =
        needsResponse && !responseProvided
          ? req.body?.responseDueDate !== undefined
            ? req.body.responseDueDate
              ? String(req.body.responseDueDate).trim() || null
              : null
            : existing.response_due_date
          : null

      await client.query(
        `UPDATE case_requests
         SET request_number = $1,
             request_number_int = $2,
             najiz_request_number = $3,
             request_date = $4,
             status = $5,
             submitter_type = $6,
             submitter_id = $7,
             submitter_name = $8,
             needs_response = $9,
             response_provided = $10,
             response_due_date = $11,
             description = $12,
             response_description = $13,
             notes = $14,
             pdf_path = $15,
             pdf_file_name = $16,
             pdf_data_base64 = $17,
             updated_at = NOW()
         WHERE id = $18`,
        [
          requestNumber,
          parseNumericOrder(requestNumber),
          najizReqNum,
          requestDate,
          status,
          matched.type,
          matched.id,
          matched.name,
          needsResponse,
          needsResponse && responseProvided,
          responseDueDate,
          description,
          needsResponse && responseProvided ? responseDescription : null,
          notes,
          pdfPath,
          pdfFileName,
          pdfDataBase64,
          requestId
        ]
      )

      await logActivity(client, {
        companyId,
        actionKey: 'case_requests:update',
        details: `تعديل طلب/مذكرة رقم ${requestNumber} — الحالة: ${status} — تم الرد: ${needsResponse && responseProvided ? 'نعم' : 'لا'}`,
        actor,
        actorUserId: userId,
        metadata: { requestId, caseId: existing.case_id, requestNumber, status }
      })

      const updated = await client.query(
        `SELECT id, company_id, case_id, request_number, request_number_int, najiz_request_number, request_date,
                status, submitter_type, submitter_id, submitter_name,
                needs_response, response_provided, response_due_date, task_id, description, response_description,
                notes, pdf_path, pdf_file_name,
                (pdf_data_base64 IS NOT NULL AND LENGTH(pdf_data_base64) > 0) AS has_pdf,
                created_by, created_at, updated_at
         FROM case_requests WHERE id = $1`,
        [requestId]
      )
      await client.query('COMMIT')
      return res.json(updated.rows[0])
    } catch (err: any) {
      await client.query('ROLLBACK')
      console.error('[CaseRequests] update error:', err)
      return res.status(500).json({ error: err?.message || 'فشل تعديل الطلب/المذكرة' })
    } finally {
      client.release()
    }
  }
)

caseRequestsRouter.delete(
  '/:requestId',
  requirePermission('edit_cases'),
  async (req: Request, res: Response) => {
    await ensureSchemaOnce()
    const companyId = getCompanyId(req)
    const userId = getUserId(req)
    const actor = req.auth?.username || 'web-user'
    const requestId = String(req.params.requestId || '').trim()

    const client = await getClient()
    try {
      await client.query('BEGIN')
      const cur = await client.query(
        `SELECT id, case_id, request_number FROM case_requests WHERE id = $1 AND company_id = $2 FOR UPDATE`,
        [requestId, companyId]
      )
      const existing = cur.rows[0]
      if (!existing) {
        await client.query('ROLLBACK')
        return res.status(404).json({ error: 'سجل الطلب/المذكرة غير موجود.' })
      }

      await client.query(`DELETE FROM case_requests WHERE id = $1`, [requestId])

      await logActivity(client, {
        companyId,
        actionKey: 'case_requests:delete',
        details: `حذف طلب/مذكرة رقم ${existing.request_number} من القضية`,
        actor,
        actorUserId: userId,
        metadata: { requestId, caseId: existing.case_id, requestNumber: existing.request_number }
      })

      await client.query('COMMIT')
      return res.json({ deleted: true })
    } catch (err: any) {
      await client.query('ROLLBACK')
      console.error('[CaseRequests] delete error:', err)
      return res.status(500).json({ error: err?.message || 'فشل حذف الطلب/المذكرة' })
    } finally {
      client.release()
    }
  }
)
