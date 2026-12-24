import { Router, Request, Response } from 'express'
import { query, getClient } from '../db/connection'
import { authMiddleware } from '../middleware/auth'
import { requirePermission } from '../middleware/permission'
import { getCompanyId, getUserId } from '../middleware/tenant'
import { v4 as uuidv4 } from 'uuid'
import * as caseService from '../services/case.service'

export const casesRouter = Router()

casesRouter.use(authMiddleware)

casesRouter.get(
  '/analytics/dashboard',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const data = await caseService.getDashboardAnalytics(companyId)
      res.json(data)
    } catch (err) {
      console.error('[CASES] Dashboard analytics error:', err)
      res.status(500).json({ error: 'فشل تحميل الإحصائيات' })
    }
  }
)

// 2. Check Case Number Uniqueness
casesRouter.get(
  '/is-unique',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const { caseNumber, ignoreId } = req.query

      let result
      if (ignoreId) {
        result = await query(
          'SELECT COUNT(*) as count FROM cases WHERE case_number = $1 AND id != $2 AND company_id = $3',
          [caseNumber, ignoreId, companyId]
        )
      } else {
        result = await query(
          'SELECT COUNT(*) as count FROM cases WHERE case_number = $1 AND company_id = $2',
          [caseNumber, companyId]
        )
      }

      res.json(parseInt(result.rows[0].count) === 0)
    } catch (err) {
      console.error('[Cases] Check uniqueness error:', err)
      res.status(500).json({ error: 'فشل التحقق من التفرد' })
    }
  }
)

// 3. Get Cases by Client ID
casesRouter.get(
  '/by-client/:clientId',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const result = await query(
        `SELECT c.*, cl.name as client_name, COALESCE(u.full_name, u.username) as responsible_name
       FROM cases c
       LEFT JOIN clients cl ON c.client_id = cl.id
       LEFT JOIN users u ON c.responsible_user_id = u.id
       WHERE c.client_id = $1 AND c.company_id = $2
       ORDER BY c.created_at DESC`,
        [req.params.clientId, companyId]
      )
      res.json(result.rows)
    } catch (err) {
      console.error('[Cases] Get by client error:', err)
      res.status(500).json({ error: 'فشل جلب القضايا' })
    }
  }
)

// 4. List Case Assignments
casesRouter.get(
  '/:id/assignments',
  requirePermission('view_cases'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const result = await query(
        `SELECT al.*, COALESCE(u.full_name, u.username) as employee_name, u.role_key as employee_role
       FROM assignment_logs al
       JOIN users u ON al.employee_id = u.id
       WHERE al.case_id = $1 AND al.company_id = $2
       ORDER BY al.created_at DESC`,
        [req.params.id, companyId]
      )
      res.json(result.rows)
    } catch (err) {
      console.error('[Cases] Get assignments error:', err)
      res.status(500).json({ error: 'فشل جلب تعيينات القضية' })
    }
  }
)

// 5. Assign Employee
casesRouter.post(
  '/:id/assignments',
  requirePermission('create_cases'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const caseId = req.params.id
      const { employeeId, role, notes } = req.body
      const id = uuidv4()

      await query(
        `INSERT INTO assignment_logs (id, company_id, case_id, employee_id, role, notes, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
        [id, companyId, caseId, employeeId, role, notes || '']
      )
      res.json(id)
    } catch (err) {
      console.error('[Cases] Assign employee error:', err)
      res.status(500).json({ error: 'فشل تعيين الموظف' })
    }
  }
)

// 6. Remove Employee Assignment
casesRouter.delete(
  '/:id/assignments/:employeeId',
  requirePermission('edit_cases'),
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      await query(
        `DELETE FROM assignment_logs WHERE case_id = $1 AND employee_id = $2 AND company_id = $3`,
        [req.params.id, req.params.employeeId, companyId]
      )
      res.json({ success: true })
    } catch (err) {
      console.error('[Cases] Remove assignment error:', err)
      res.status(500).json({ error: 'فشل إزالة التعيين' })
    }
  }
)

// 7. Get Count of Cases
casesRouter.get('/count', requirePermission('view_cases'), async (req: Request, res: Response) => {
  try {
    const companyId = getCompanyId(req)
    const { q, status, priority, responsible_user_id, stage, phase } = req.query

    let whereClause = 'WHERE c.company_id = $1'
    const params: any[] = [companyId]
    let paramIndex = 2

    if(status==='نشطة'||status==='active'){
      whereClause+=` AND NOT COALESCE(c.is_archived,false) AND c.status NOT IN ('معلقة','كأن لم تكن')
        AND c.status !~ 'منتهي|مغلق|مؤرشف|لم تكن|قطعي|تنفيذ|مشطوب'
        AND NOT (c.status LIKE '%محكوم%' AND c.status NOT LIKE '%غير نهائي%')`
    } else if(status==='report_decided'){
      whereClause+=" AND trim(c.final_outcome) IN ('full_win','dismissed','settled','partial_win','lost')"
    } else if (status && status !== 'الكل') {
      whereClause += ` AND c.status = $${paramIndex++}`
      params.push(status)
    }
    if (priority && priority !== 'الكل') {
      whereClause += ` AND c.priority = $${paramIndex++}`
      params.push(priority)
    }
    if (responsible_user_id) {
      whereClause += ` AND c.responsible_user_id = $${paramIndex++}`
      params.push(responsible_user_id)
    }
    const stageVal = String(stage || phase || '').trim()
    if (stageVal && stageVal !== 'الكل') {
      if (stageVal.includes('استشارة') || stageVal.includes('دراسة')) {
        whereClause += ` AND (c.phase ILIKE '%استشارة%' OR c.phase ILIKE '%دراسة%' OR c.status = 'تحت الدراسة')`
      } else if (stageVal.includes('تنفيذ')) {
        whereClause += ` AND (c.phase ILIKE '%تنفيذ%' OR c.court ILIKE '%تنفيذ%' OR c.case_type ILIKE '%تنفيذ%' OR c.status ILIKE '%تنفيذ%')`
      } else if (stageVal.includes('حكم')) {
        whereClause += ` AND (c.phase ILIKE '%حكم%' OR c.status ILIKE '%محكوم%' OR c.status ILIKE '%حكم%')`
      } else if (stageVal.includes('مرافعة')) {
        whereClause += ` AND (c.phase ILIKE '%مرافعة%' OR c.phase IN ('استئناف', 'نقض (المحكمة العليا)') OR c.status = 'قيد النظر')`
      } else if (stageVal.includes('تحضير')) {
        whereClause += ` AND (c.phase ILIKE '%تحضير%' OR (c.phase = 'ابتدائية' AND c.status != 'محكومة بحكم غير نهائي' AND c.status != 'محكومة بحكم نهائي') OR (c.phase IS NULL AND c.status = 'قيد النظر'))`
      } else {
        whereClause += ` AND c.phase ILIKE $${paramIndex++}`
        params.push(`%${stageVal}%`)
      }
    }
    if (q) {
      whereClause += ` AND (
        c.case_number ILIKE $${paramIndex}
        OR c.subject ILIKE $${paramIndex}
        OR cl.name ILIKE $${paramIndex}
        OR c.opponent_name ILIKE $${paramIndex}
        OR EXISTS (
          SELECT 1 FROM case_parties cp
          LEFT JOIN clients cp_cl ON cp.client_id = cp_cl.id
          LEFT JOIN defendants cp_df ON cp.defendant_id = cp_df.id
          WHERE cp.case_id = c.id
          AND (cp.name ILIKE $${paramIndex} OR cp_cl.name ILIKE $${paramIndex} OR cp_df.name ILIKE $${paramIndex})
        )
      )`
      params.push(`%${q}%`)
      paramIndex++
    }

    const result = await query(
      `SELECT COUNT(*) FROM cases c
       LEFT JOIN clients cl ON c.client_id = cl.id
       ${whereClause}`,
      params
    )
    res.json({ count: parseInt(result.rows[0].count) })
  } catch (err) {
    console.error('[Cases] Count error:', err)
    res.status(500).json({ error: 'فشل عد القضايا' })
  }
})

// 8. Search Cases
casesRouter.get('/search', requirePermission('view_cases'), async (req: Request, res: Response) => {
  try {
    const companyId = getCompanyId(req)
    const q = req.query.q as string
    if (!q) {
      res.status(400).json({ error: 'الاستعلام مطلوب' })
      return
    }

    const result = await query(
      `SELECT c.*, cl.name as client_name 
       FROM cases c
       LEFT JOIN clients cl ON c.client_id = cl.id
       WHERE c.company_id = $1 AND (
         c.case_number ILIKE $2
         OR c.subject ILIKE $2
         OR cl.name ILIKE $2
         OR c.opponent_name ILIKE $2
         OR EXISTS (
           SELECT 1 FROM case_parties cp
           LEFT JOIN clients cp_cl ON cp.client_id = cp_cl.id
           LEFT JOIN defendants cp_df ON cp.defendant_id = cp_df.id
           WHERE cp.case_id = c.id
           AND (cp.name ILIKE $2 OR cp_cl.name ILIKE $2 OR cp_df.name ILIKE $2)
         )
       )
       LIMIT 20`,
      [companyId, `%${q}%`]
    )
    res.json(result.rows)
  } catch (err) {
    console.error('[Cases] Search error:', err)
    res.status(500).json({ error: 'فشل البحث' })
  }
})

// 10. Get All Cases (non-paginated)
casesRouter.get('/all', requirePermission('view_cases'), async (req: Request, res: Response) => {
  try {
    const companyId = getCompanyId(req)
    const result = await query(
      `SELECT c.*, cl.name as client_name, COALESCE(u.full_name, u.username) as responsible_name
       FROM cases c
       LEFT JOIN clients cl ON c.client_id = cl.id
       LEFT JOIN users u ON c.responsible_user_id = u.id
       WHERE c.company_id = $1 AND c.is_archived = FALSE
       ORDER BY c.created_at DESC`,
      [companyId]
    )
    res.json(result.rows)
  } catch (err) {
    console.error('[Cases] GetAll error:', err)
    res.status(500).json({ error: 'فشل جلب جميع القضايا' })
  }
})

// 9. Get Case by ID (with parties)
casesRouter.get('/:id', requirePermission('view_cases'), async (req: Request, res: Response) => {
  try {
    const companyId = getCompanyId(req)
    const result = await query(
      `SELECT c.*, cl.name as client_name, COALESCE(u.full_name, u.username) as responsible_name
       FROM cases c
       LEFT JOIN clients cl ON c.client_id = cl.id
       LEFT JOIN users u ON c.responsible_user_id = u.id
       WHERE c.id = $1 AND c.company_id = $2`,
      [req.params.id, companyId]
    )
    if (result.rows.length === 0) {
      res.status(404).json({ error: 'القضية غير موجودة' })
      return
    }

    const caseData = result.rows[0]

    // Fetch parties
    const partiesRes = await query(
      `SELECT cp.*, cl.name as client_linked_name, d.name as defendant_linked_name
       FROM case_parties cp
       LEFT JOIN clients cl ON cp.client_id = cl.id
       LEFT JOIN defendants d ON cp.defendant_id = d.id
       WHERE cp.case_id = $1 AND cp.company_id = $2`,
      [req.params.id, companyId]
    )
    caseData.parties = partiesRes.rows

    res.json(caseData)
  } catch (err) {
    console.error('[Cases] GetById error:', err)
    res.status(500).json({ error: 'فشل جلب القضية' })
  }
})

// 10. List Cases (paginated)
casesRouter.get('/', requirePermission('view_cases'), async (req: Request, res: Response) => {
  try {
    const companyId = getCompanyId(req)
    const {
      page = '1',
      pageSize = '25',
      q,
      status,
      priority,
      responsible_user_id,
      stage,
      phase,
      sortBy,
      sortDir
    } = req.query
    const offset = (parseInt(page as string) - 1) * parseInt(pageSize as string)
    const limit = parseInt(pageSize as string)

    let whereClause = 'WHERE c.company_id = $1'
    const params: any[] = [companyId]
    let paramIndex = 2

    if (status && status !== 'الكل') {
      whereClause += ` AND c.status = $${paramIndex++}`
      params.push(status)
    }
    if (priority && priority !== 'الكل') {
      whereClause += ` AND c.priority = $${paramIndex++}`
      params.push(priority)
    }
    if (responsible_user_id) {
      whereClause += ` AND c.responsible_user_id = $${paramIndex++}`
      params.push(responsible_user_id)
    }
    const stageVal = String(stage || phase || '').trim()
    if (stageVal && stageVal !== 'الكل') {
      if (stageVal.includes('استشارة') || stageVal.includes('دراسة')) {
        whereClause += ` AND (c.phase ILIKE '%استشارة%' OR c.phase ILIKE '%دراسة%' OR c.status = 'تحت الدراسة')`
      } else if (stageVal.includes('تنفيذ')) {
        whereClause += ` AND (c.phase ILIKE '%تنفيذ%' OR c.court ILIKE '%تنفيذ%' OR c.case_type ILIKE '%تنفيذ%' OR c.status ILIKE '%تنفيذ%')`
      } else if (stageVal.includes('حكم')) {
        whereClause += ` AND (c.phase ILIKE '%حكم%' OR c.status ILIKE '%محكوم%' OR c.status ILIKE '%حكم%')`
      } else if (stageVal.includes('مرافعة')) {
        whereClause += ` AND (c.phase ILIKE '%مرافعة%' OR c.phase IN ('استئناف', 'نقض (المحكمة العليا)') OR c.status = 'قيد النظر')`
      } else if (stageVal.includes('تحضير')) {
        whereClause += ` AND (c.phase ILIKE '%تحضير%' OR (c.phase = 'ابتدائية' AND c.status != 'محكومة بحكم غير نهائي' AND c.status != 'محكومة بحكم نهائي') OR (c.phase IS NULL AND c.status = 'قيد النظر'))`
      } else {
        whereClause += ` AND c.phase ILIKE $${paramIndex++}`
        params.push(`%${stageVal}%`)
      }
    }
    if (q) {
      whereClause += ` AND (
        c.case_number ILIKE $${paramIndex}
        OR c.subject ILIKE $${paramIndex}
        OR cl.name ILIKE $${paramIndex}
        OR c.opponent_name ILIKE $${paramIndex}
        OR EXISTS (
          SELECT 1 FROM case_parties cp
          LEFT JOIN clients cp_cl ON cp.client_id = cp_cl.id
          LEFT JOIN defendants cp_df ON cp.defendant_id = cp_df.id
          WHERE cp.case_id = c.id
          AND (cp.name ILIKE $${paramIndex} OR cp_cl.name ILIKE $${paramIndex} OR cp_df.name ILIKE $${paramIndex})
        )
      )`
      params.push(`%${q}%`)
      paramIndex++
    }

    const countRes = await query(
      `SELECT COUNT(*) FROM cases c
       LEFT JOIN clients cl ON c.client_id = cl.id
       ${whereClause}`,
      params
    )

    const SORT_COLUMNS: Record<string, string> = {
      case_number: 'c.case_number',
      priority:
        "CASE c.priority WHEN 'حرجة' THEN 4 WHEN 'عالية' THEN 3 WHEN 'متوسطة' THEN 2 WHEN 'متوسط' THEN 2 WHEN 'منخفضة' THEN 1 WHEN 'منخفض' THEN 1 ELSE 0 END",
      subject: "COALESCE(c.subject, '')",
      client_name: "COALESCE(cl.name, '')",
      responsible_name: "COALESCE(u.full_name, u.username, '')",
      sub_classification: "COALESCE(c.sub_classification, '')",
      main_classification: "COALESCE(c.main_classification, '')",
      case_type: "COALESCE(c.case_type, '')",
      court: "COALESCE(c.court, '')",
      phase: "COALESCE(c.phase, '')",
      status: "COALESCE(c.status, '')",
      registration_date: "COALESCE(c.registration_date::text, '')",
      created_at: 'c.created_at'
    }
    const sortExpr = sortBy ? SORT_COLUMNS[String(sortBy)] : undefined
    const sortDirection = String(sortDir) === 'asc' ? 'ASC' : 'DESC'
    const orderBy = sortExpr
      ? `${sortExpr} ${sortDirection}, c.created_at DESC, c.id DESC`
      : 'c.created_at DESC, c.id DESC'

    const dataRes = await query(
      `SELECT c.*, cl.name as client_name, COALESCE(u.full_name, u.username) as responsible_name
       FROM cases c
       LEFT JOIN clients cl ON c.client_id = cl.id
       LEFT JOIN users u ON c.responsible_user_id = u.id
       ${whereClause}
       ORDER BY ${orderBy}
       LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, limit, offset]
    )

    const caseList = dataRes.rows
    for (const c of caseList) {
      const parties = await query(
        `SELECT cp.*, cl.name as client_linked_name, d.name as defendant_linked_name
         FROM case_parties cp
         LEFT JOIN clients cl ON cp.client_id = cl.id
         LEFT JOIN defendants d ON cp.defendant_id = d.id
         WHERE cp.case_id = $1 AND cp.company_id = $2`,
        [c.id, companyId]
      )
      c.parties = parties.rows
    }

    res.json({
      data: caseList,
      total: parseInt(countRes.rows[0].count),
      page: parseInt(page as string),
      pageSize: limit
    })
  } catch (err) {
    console.error('[Cases] List error:', err)
    res.status(500).json({ error: 'فشل عرض القضايا' })
  }
})

// 11. Create Case (with Transaction)
casesRouter.post('/', requirePermission('create_cases'), async (req: Request, res: Response) => {
  const client = await getClient()
  try {
    const companyId = getCompanyId(req)
    const caseData = req.body

    const id = uuidv4()

    const allowedFields = [
      'case_number',
      'client_id',
      'responsible_user_id',
      'case_type',
      'main_classification',
      'sub_classification',
      'subject',
      'court',
      'circuit',
      'opponent_name',
      'opponent_id',
      'opponent_nationality',
      'opponent_city',
      'opponent_phone',
      'opponent_address',
      'opponent_email',
      'registration_date',
      'registration_date_hijri',
      'contract_date',
      'contract_amount',
      'client_role',
      'assessment',
      'client_requirement',
      'plaintiff_requests',
      'phase',
      'status',
      'priority',
      'folder_link',
      'najiz_url',
      'notes'
    ]

    const keys = ['id', 'company_id']
    const values: any[] = [id, companyId]

    for (const f of allowedFields) {
      if (caseData[f] !== undefined) {
        keys.push(f)
        values.push(caseData[f] === '' ? null : caseData[f])
      }
    }

    const columns = keys.join(', ')
    const placeholders = values.map((_, i) => `$${i + 1}`).join(', ')

    await client.query('BEGIN')

    await client.query(`INSERT INTO cases (${columns}) VALUES (${placeholders})`, values)

    // Insert parties
    if (caseData.parties && caseData.parties.length > 0) {
      for (const p of caseData.parties) {
        await client.query(
          `INSERT INTO case_parties (
            id, company_id, case_id, party_type, client_id, defendant_id, name, id_number, 
            phone, nationality, city, address, email, role, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), NOW())`,
          [
            uuidv4(),
            companyId,
            id,
            p.party_type,
            p.client_id || null,
            p.defendant_id || null,
            p.name || null,
            p.id_number || null,
            p.phone || null,
            p.nationality || null,
            p.city || null,
            p.address || null,
            p.email || null,
            p.role || null
          ]
        )
      }
    }

    await client.query('COMMIT')
    res.status(201).json(id)
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('[Cases] Create error:', err)
    res.status(500).json({ error: 'فشل إنشاء القضية' })
  } finally {
    client.release()
  }
})

// 12. Update Case (with Transaction)
casesRouter.put('/:id', requirePermission('edit_cases'), async (req: Request, res: Response) => {
  const client = await getClient()
  try {
    const companyId = getCompanyId(req)
    const id = req.params.id
    const caseData = req.body

    if (caseData.final_outcome != null && !['pending','full_win','partial_win','dismissed','settled','lost'].includes(caseData.final_outcome)) {
      return res.status(400).json({ error: 'نتيجة القضية غير معروفة' })
    }
    const allowedFields = [
      'case_number',
      'client_id',
      'responsible_user_id',
      'case_type',
      'main_classification',
      'sub_classification',
      'subject',
      'court',
      'circuit',
      'opponent_name',
      'opponent_id',
      'opponent_nationality',
      'opponent_city',
      'opponent_phone',
      'opponent_address',
      'opponent_email',
      'registration_date',
      'registration_date_hijri',
      'contract_date',
      'contract_amount',
      'final_outcome',
      'client_role',
      'assessment',
      'client_requirement',
      'plaintiff_requests',
      'phase',
      'status',
      'priority',
      'folder_link',
      'najiz_url',
      'notes',
      'is_archived',
      'archived_at',
      'archived_by',
      'archive_reason'
    ]

    const sets: string[] = []
    const values: any[] = [id, companyId]
    let valIndex = 3

    for (const f of allowedFields) {
      if (caseData[f] !== undefined) {
        sets.push(`${f} = $${valIndex++}`)
        values.push(caseData[f] === '' ? null : caseData[f])
      }
    }

    await client.query('BEGIN')

    if (sets.length > 0) {
      await client.query(
        `UPDATE cases SET ${sets.join(', ')}, updated_at = NOW() WHERE id = $1 AND company_id = $2`,
        values
      )
    }

    // Update parties if provided
    if (caseData.parties !== undefined) {
      await client.query('DELETE FROM case_parties WHERE case_id = $1 AND company_id = $2', [
        id,
        companyId
      ])
      for (const p of caseData.parties) {
        await client.query(
          `INSERT INTO case_parties (
            id, company_id, case_id, party_type, client_id, defendant_id, name, id_number, 
            phone, nationality, city, address, email, role, created_at, updated_at
          ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, NOW(), NOW())`,
          [
            uuidv4(),
            companyId,
            id,
            p.party_type,
            p.client_id || null,
            p.defendant_id || null,
            p.name || null,
            p.id_number || null,
            p.phone || null,
            p.nationality || null,
            p.city || null,
            p.address || null,
            p.email || null,
            p.role || null
          ]
        )
      }
    }

    await client.query('COMMIT')
    res.json({ success: true })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('[Cases] Update error:', err)
    res.status(500).json({ error: 'فشل تحديث القضية' })
  } finally {
    client.release()
  }
})

// 13. Delete Case
casesRouter.delete('/:id', requirePermission('edit_cases'), async (req: Request, res: Response) => {
  const client = await getClient()
  try {
    const companyId = getCompanyId(req)
    const id = req.params.id

    await client.query('BEGIN')

    // Manual cascades to replicate SQLite cleanup
    await client.query(
      'DELETE FROM session_outcomes WHERE session_id IN (SELECT id FROM sessions WHERE case_id = $1) AND company_id = $2',
      [id, companyId]
    )
    await client.query('DELETE FROM sessions WHERE case_id = $1 AND company_id = $2', [
      id,
      companyId
    ])
    await client.query('DELETE FROM tasks_v2 WHERE case_id = $1 AND company_id = $2', [
      id,
      companyId
    ])
    await client.query('DELETE FROM judgments WHERE case_id = $1 AND company_id = $2', [
      id,
      companyId
    ])
    await client.query('DELETE FROM case_parties WHERE case_id = $1 AND company_id = $2', [
      id,
      companyId
    ])
    await client.query('DELETE FROM case_actions WHERE case_id = $1 AND company_id = $2', [
      id,
      companyId
    ])
    await client.query('DELETE FROM memoranda WHERE case_id = $1 AND company_id = $2', [
      id,
      companyId
    ])
    await client.query('DELETE FROM assignment_logs WHERE case_id = $1 AND company_id = $2', [
      id,
      companyId
    ])

    const result = await client.query('DELETE FROM cases WHERE id = $1 AND company_id = $2', [
      id,
      companyId
    ])

    if (result.rowCount === 0) {
      await client.query('ROLLBACK')
      res.status(404).json({ error: 'القضية غير موجودة' })
      return
    }

    await client.query('COMMIT')
    res.json({ success: true })
  } catch (err) {
    await client.query('ROLLBACK')
    console.error('[Cases] Delete error:', err)
    res.status(500).json({ error: 'فشل حذف القضية' })
  } finally {
    client.release()
  }
})
