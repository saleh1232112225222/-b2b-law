import { Router, Request, Response, NextFunction } from 'express'
import { query, getClient } from '../db/connection'
import { authMiddleware } from '../middleware/auth'
import { getCompanyId } from '../middleware/tenant'

function portableOwner(table: string): string | undefined {
  if (['cases', 'sessions', 'tasks_v2'].includes(table)) return 'responsible_user_id'
  if (table === 'enforcement_files') return 'owner_user_id'
  return undefined
}

class AuditImportConflict extends Error {}

export const systemRouter = Router()

systemRouter.use(authMiddleware)

const requireAdminRole = (req: Request, res: Response, next: NextFunction) => {
  if (req.auth?.roleKey !== 'admin') {
    return res.status(403).json({ error: 'الوصول مخصص للمسؤولين' })
  }
  next()
}

systemRouter.get('/system/diagnostic', requireAdminRole, async (req: Request, res: Response) => {
  try {
    const companyId = getCompanyId(req)
    const username = req.auth?.username || 'unknown'
    const roleKey = req.auth?.roleKey || 'unknown'

    const tablesResult = await query(
      "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
      []
    )
    const inventory: { name: string; count: number }[] = []
    for (const row of tablesResult.rows) {
      const table = row.table_name as string
      try {
        const result = await query(`SELECT COUNT(*) as count FROM ${table} WHERE company_id = $1`, [
          companyId
        ])
        inventory.push({ name: table, count: parseInt(result.rows[0].count) })
      } catch {
        inventory.push({ name: table, count: -1 })
      }
    }

    const totalRecords = inventory.reduce((s, t) => s + (t.count > 0 ? t.count : 0), 0)
    const tablesWithData = inventory.filter((t) => t.count > 0).length

    res.json({
      companyId,
      username,
      roleKey,
      totalTables: inventory.length,
      tablesWithData,
      totalRecords,
      tables: inventory.filter((t) => t.count > 0),
      emptyTables: inventory.filter((t) => t.count === 0).map((t) => t.name),
      missingTables: inventory.filter((t) => t.count === -1).map((t) => t.name)
    })
  } catch (err) {
    console.error('[Diagnostic] Error:', err)
    res.status(500).json({ error: 'فشل التشخيص' })
  }
})

systemRouter.get('/system/settings', async (req: Request, res: Response) => {
  try {
    const companyId = getCompanyId(req)
    if (!companyId) {
      return res.status(401).json({ error: 'المصادقة مطلوبة' })
    }
    const result = await query('SELECT key, value FROM firm_data WHERE company_id = $1', [
      companyId
    ])
    const settings: Record<string, any> = {
      officeName: '',
      firmAddress: '',
      firmPhone: '',
      firmEmail: '',
      vatNumber: '',
      theme: 'light',
      activityLogRetentionDays: 365,
      casesRootPath: '',
      taskNotificationsEnabled: true,
      taskNotificationLeadDays: 1
    }
    for (const row of result.rows) {
      try {
        settings[row.key] = JSON.parse(row.value)
      } catch {
        settings[row.key] = row.value
      }
    }
    res.json(settings)
  } catch (err) {
    console.error('[Settings] Get error:', err)
    res.status(500).json({ error: 'فشل في جلب الإعدادات' })
  }
})

systemRouter.put('/system/settings', async (req: Request, res: Response) => {
  try {
    const companyId = getCompanyId(req)
    if (!companyId) {
      return res.status(401).json({ error: 'المصادقة مطلوبة' })
    }
    const body = req.body || {}
    for (const [key, value] of Object.entries(body)) {
      if (!key || typeof key !== 'string') continue
      const val = typeof value === 'string' ? value : JSON.stringify(value)

      // 1. Try UPDATE first (works regardless of whether unique index is already ready)
      const updateResult = await query(
        `UPDATE firm_data SET value = $3, updated_at = NOW() WHERE company_id = $1 AND key = $2`,
        [companyId, key, val]
      )

      // 2. If no existing row was updated, insert new entry
      if ((updateResult?.rowCount ?? 0) === 0) {
        try {
          await query(
            `INSERT INTO firm_data (id, company_id, key, value, created_at, updated_at)
             VALUES (gen_random_uuid(), $1, $2, $3, NOW(), NOW())
             ON CONFLICT (company_id, key)
             DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
            [companyId, key, val]
          )
        } catch {
          // Fallback if ON CONFLICT clause has any issue in runtime schema
          await query(
            `INSERT INTO firm_data (id, company_id, key, value, created_at, updated_at)
             VALUES (gen_random_uuid(), $1, $2, $3, NOW(), NOW())`,
            [companyId, key, val]
          )
        }
      }
    }
    res.json({ success: true })
  } catch (err: any) {
    console.error('[Settings] Update error:', err)
    res.status(500).json({ error: err?.message || 'فشل في تحديث الإعدادات' })
  }
})

systemRouter.get(
  '/system/database-inventory',

  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      const tablesResult = await query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name",
        []
      )
      const inventory: { name: string; count: number }[] = []
      for (const row of tablesResult.rows) {
        const table = row.table_name as string
        try {
          const result = await query(
            `SELECT COUNT(*) as count FROM ${table} WHERE company_id = $1`,
            [companyId]
          )
          inventory.push({ name: table, count: parseInt(result.rows[0].count) })
        } catch {
          inventory.push({ name: table, count: 0 })
        }
      }
      res.json(inventory)
    } catch (err) {
      console.error('[Inventory] Error:', err)
      res.status(500).json({ error: 'فشل في جلب المخزون' })
    }
  }
)

systemRouter.post(
  '/system/export-snapshot',
  requireAdminRole,
  async (req: Request, res: Response) => {
    try {
      const companyId = getCompanyId(req)
      if (!companyId) {
        return res.status(401).json({ error: 'المصادقة مطلوبة' })
      }

      // Canonical business tables in preferred order (matches import-snapshot schema)
      const allowedTables = [
        'companies',
        'employees',
        'accounts',
        'users',
        'clients',
        'defendants',
        'legal_service_categories',
        'legal_service_types',
        'legal_service_statuses',
        'legal_service_priorities',
        'legal_engagements',
        'cases',
        'case_folders',
        'case_parties',
        'case_assignments',
        'sessions',
        'session_outcomes',
        'case_session_minutes',
        'case_requests',
        'case_actions',
        'tasks_v2',
        'tasks',
        'task_notifications',
        'task_audit_log',
        'assignment_logs',
        'evidence',
        'judgments',
        'judgment_amendments',
        'enforcement_files',
        'enforcement_requests',
        'enf_financial_details',
        'enf_decisions',
        'enf_request_parties',
        'enforcement_actions',
        'enforcement_parties',
        'memoranda',
        'documents_v2',
        'documents',
        'finances',
        'invoices',
        'invoice_items',
        'receivables',
        'vouchers',
        'firm_data',
        'contract_party_types',
        'contract_templates',
        'contracts',
        'contract_parties',
        'contract_participants',
        'contract_signatures',
        'contract_schedules',
        'contract_links',
        'contract_amendments',
        'contract_party_audits',
        'agencies',
        'expense_categories',
        'session_client_reports'
      ]

      const existingTablesResult = await query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
        []
      )
      const existingTables = new Set(existingTablesResult.rows.map((r: any) => r.table_name))

      // Query column metadata to find which tables have company_id
      const columnsResult = await query(
        `SELECT table_name, column_name 
         FROM information_schema.columns 
         WHERE table_schema = 'public'`,
        []
      )
      const tableColumns: Record<string, Set<string>> = {}
      for (const colRow of columnsResult.rows) {
        const t = colRow.table_name
        const c = colRow.column_name
        if (!tableColumns[t]) tableColumns[t] = new Set()
        tableColumns[t].add(c)
      }

      // Stream JSON directly chunk-by-chunk to guarantee low memory footprint (~10-20MB)
      // and prevent memory exhaustion (OOM) on memory-constrained hosting (Render 512MB)
      res.setHeader('Content-Type', 'application/json; charset=utf-8')
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="manual-snapshot-${new Date().toISOString().replace(/[:.]/g, '-')}.json"`
      )

      res.write('{\n')
      res.write('  "meta": {\n')
      res.write('    "schemaVersion": "1.0",\n')
      res.write(`    "createdAt": "${new Date().toISOString()}",\n`)
      res.write('    "appVersion": "1.0.0"\n')
      res.write('  },\n')
      res.write(`  "companyId": ${JSON.stringify(companyId)},\n`)
      res.write('  "tables": {\n')

      let firstTable = true
      for (const table of allowedTables) {
        if (!existingTables.has(table)) continue

        const hasCompanyId = tableColumns[table]?.has('company_id') ?? false
        let rows: any[] = []

        try {
          if (table === 'companies') {
            const result = await query('SELECT * FROM companies WHERE id = $1', [companyId])
            rows = result.rows
          } else if (hasCompanyId) {
            const result = await query(`SELECT * FROM "${table}" WHERE company_id = $1`, [companyId])
            rows = result.rows
          } else {
            // Reference/lookup tables without tenant column
            const result = await query(`SELECT * FROM "${table}"`)
            rows = result.rows
          }
        } catch (err: any) {
          console.warn(`[ExportSnapshot] Failed to export table ${table}:`, err.message)
          rows = []
        }

        if (table === 'task_audit_log') {
          rows = rows.map(({ legacy_actor_id, ...event }) => ({
            ...event, actor_user_id: event.actor_user_id ?? legacy_actor_id ?? null
          }))
        }
        if (table === 'session_client_reports') {
          for (const row of rows) {
            for (const field of ['approved_by','sent_by','reviewed_by']) {
              row[field] = row[field] ?? row['legacy_' + field] ?? null
              delete row['legacy_' + field]
            }
          }
        }
        const owner = portableOwner(table)
        if (owner) {
          for (const row of rows) {
            row[owner] = row[owner] ?? row['legacy_' + owner] ?? null
            delete row['legacy_' + owner]
          }
        }
        const prefix = firstTable ? '    ' : ',\n    '
        res.write(`${prefix}${JSON.stringify(table)}: ${JSON.stringify(rows)}`)
        firstTable = false
      }

      res.write('\n  }\n}\n')
      res.end()
    } catch (err) {
      console.error('[ExportSnapshot] Error:', err)
      if (!res.headersSent) {
        res.status(500).json({ error: 'فشل في تصدير النسخة الاحتياطية' })
      } else {
        res.end()
      }
    }
  }
)

systemRouter.post(
  '/system/import-snapshot',

  requireAdminRole,
  async (req: Request, res: Response) => {
    const client = await getClient()
    try {
      const companyId = getCompanyId(req)
      const { tables, mode } = req.body
      if (!tables || typeof tables !== 'object') {
        res.status(400).json({ error: 'بيانات النسخة الاحتياطية غير صالحة' })
        return
      }

      const importMode = mode === 'replace' ? 'replace' : 'merge'
      const counts: Record<string, { received: number; imported: number }> = Object.create(null)
      const issues:Record<string,number> = Object.create(null)
      const warn=(table:string,field:string,kind:string)=>{
        const key=table+'.'+field+' / '+kind
        issues[key]=(issues[key]||0)+1
      }
      const importErrors: string[] = []

      // Build ID lookup from snapshot data for cross-referencing FKs within the file
      const snapshotRefIds: Record<string, Set<string>> = {}
      for (const [tableName, rows] of Object.entries(tables)) {
        const idSet = new Set<string>()
        if (Array.isArray(rows)) {
          for (const row of rows) {
            if (row.id) idSet.add(String(row.id))
          }
        }
        snapshotRefIds[tableName] = idSet
      }

      const fkResult = await client.query(`
        SELECT src.relname AS source_table, a.attname AS source_column,
               dst.relname AS referenced_table, b.attname AS referenced_column
        FROM pg_constraint c
        JOIN pg_class src ON src.oid=c.conrelid
        JOIN pg_class dst ON dst.oid=c.confrelid
        CROSS JOIN LATERAL unnest(c.conkey, c.confkey) AS pair(src_key,dst_key)
        JOIN pg_attribute a ON a.attrelid=src.oid AND a.attnum=pair.src_key
        JOIN pg_attribute b ON b.attrelid=dst.oid AND b.attnum=pair.dst_key
        WHERE c.contype='f' AND src.relnamespace='public'::regnamespace
          AND dst.relnamespace='public'::regnamespace AND b.attname='id'
      `)

      // Map: source_table -> Array of { source_column, referenced_table, referenced_column }
      const fkMap: Record<
        string,
        Array<{ source_column: string; referenced_table: string; referenced_column: string }>
      > = {}
      for (const row of fkResult.rows) {
        const t = row.source_table
        if (!fkMap[t]) fkMap[t] = []
        fkMap[t].push({
          source_column: row.source_column,
          referenced_table: row.referenced_table,
          referenced_column: row.referenced_column
        })
      }

      // Local cache of existing IDs to avoid querying DB per row/column
      const existingIds: Record<string, Set<string>> = {}

      const getOrLoadIds = async (table: string): Promise<Set<string>> => {
        if (existingIds[table]) return existingIds[table]
        const set = new Set<string>()
        try {
          // Query column names in public schema for this table
          const colsRes = await client.query(
            `SELECT column_name 
             FROM information_schema.columns 
             WHERE table_schema = 'public' AND table_name = $1`,
            [table]
          )
          const cols = new Set(colsRes.rows.map((r: any) => r.column_name))

          let idCol = 'id'
          if (!cols.has('id')) {
            if (cols.has('key')) idCol = 'key'
            else if (cols.has('code')) idCol = 'code'
            else {
              // Find the first column of the primary key constraint
              const pkRes = await client.query(
                `SELECT kcu.column_name 
                 FROM information_schema.table_constraints tc 
                 JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name 
                 WHERE tc.constraint_type = 'PRIMARY KEY' AND tc.table_name = $1 AND tc.table_schema = 'public'`,
                [table]
              )
              if (pkRes.rows.length > 0) {
                idCol = pkRes.rows[0].column_name
              } else {
                idCol = colsRes.rows[0]?.column_name || ''
              }
            }
          }

          if (idCol && cols.has(idCol)) {
            let res
            if (cols.has('company_id')) {
              res = await client.query(
                `SELECT "${idCol}" AS id FROM "${table}" WHERE company_id = $1`,
                [companyId]
              )
            } else {
              res = await client.query(`SELECT "${idCol}" AS id FROM "${table}"`)
            }
            for (const r of res.rows) {
              if (r.id !== undefined && r.id !== null) {
                set.add(String(r.id))
              }
            }
          }
        } catch (err) {
          console.error(`Failed to load existing IDs for table ${table}:`, (err as Error).message)
        }
        existingIds[table] = set
        return set
      }

      let unchangedAudit = 0
      // Start transaction
      await client.query('BEGIN')

      const existingResult = await client.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
        []
      )
      const existingTables = new Set(existingResult.rows.map((r: any) => r.table_name))

      const tableOrder = [
        'companies',
        'employees',
        'accounts',
        'users',
        'clients',
        'client_accounts',
        'user_activity_logs',
        'user_login_logs',
        'defendants',
        'legal_service_categories',
        'legal_service_types',
        'legal_service_statuses',
        'legal_service_priorities',
        'legal_engagements',
        'cases',
        'case_folders',
        'case_parties',
        'case_assignments',
        'sessions',
        'session_outcomes',
        'case_session_minutes',
        'case_requests',
        'case_actions',
        'tasks_v2',
        'tasks',
        'task_notifications',
        'task_audit_log',
        'assignment_logs',
        'evidence',
        'judgments',
        'judgment_amendments',
        'enforcement_files',
        'enforcement_requests',
        'enf_financial_details',
        'enf_decisions',
        'enf_request_parties',
        'enforcement_actions',
        'enforcement_parties',
        'memoranda',
        'documents_v2',
        'documents',
        'finances',
        'invoices',
        'invoice_items',
        'receivables',
        'vouchers',
        'firm_data',
        'contract_party_types',
        'contract_templates',
        'contracts',
        'contract_parties',
        'contract_participants',
        'contract_signatures',
        'contract_schedules',
        'contract_links',
        'contract_amendments',
        'contract_party_audits',
        'agencies',
        'expense_categories',
        'session_client_reports'
      ]

      const excludedSnapshotTables = new Set([
        'sync_inbox',
        'sync_outbox',
        'attachment_transfer_queue',
        'sync_conflicts',
        'sync_devices',
        'sync_state',
        'restore_runs',
        'backup_catalog',
        'sync_runtime_context',
        '_license_meta'
      ])

      const allSnapshotTables = Object.keys(tables)
        .filter((tbl) => !excludedSnapshotTables.has(tbl))
        .sort((a, b) => {
          let idxA = tableOrder.indexOf(a)
          let idxB = tableOrder.indexOf(b)
          if (idxA === -1) idxA = 999
          if (idxB === -1) idxB = 999
          return idxA - idxB
        })

      for (const table of allSnapshotTables) {
        if (!existingTables.has(table) || !tableOrder.includes(table) || ['users','companies'].includes(table)) {
          if(tables[table]?.length) warn(table,'*','جدول غير منقول أو محمي')
          counts[table] = { received: (tables[table] || []).length, imported: 0 }
          continue
        }
        const rows = tables[table]
        if (!Array.isArray(rows) || rows.length === 0) {
          counts[table] = { received: 0, imported: 0 }
          continue
        }
        counts[table] = { received: rows.length, imported: 0 }

        // Special handling for firm_data: upsert by (company_id, key)
        if (table === 'firm_data') {
          for (const row of rows) {
            const val = typeof row.value === 'string' ? row.value : JSON.stringify(row.value)
            await client.query('SAVEPOINT firm_row')
            try {
              await client.query(
                `INSERT INTO firm_data (id, company_id, key, value, created_at, updated_at)
                 VALUES (gen_random_uuid(), $1, $2, $3, NOW(), NOW())
                 ON CONFLICT (company_id, key)
                 DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
                [companyId, row.key, val]
              )
              await client.query('RELEASE SAVEPOINT firm_row')
              counts[table].imported++
            } catch (err: any) {
              await client.query('ROLLBACK TO firm_row')
              await client.query('RELEASE SAVEPOINT firm_row')
              importErrors.push(`[ImportSnapshot] firm_data key ${row.key} failed: ${err.message}`)
            }
          }
          continue
        }

        const colResult = await client.query(
          "SELECT column_name, data_type, is_nullable FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1",
          [table]
        )
        const colMap: Record<string, { type: string; nullable: boolean }> = {}
        const hasCompanyId = colResult.rows.some((r: any) => r.column_name === 'company_id')
        const hasCreatedAt = colResult.rows.some((r: any) => r.column_name === 'created_at')
        const hasUpdatedAt = colResult.rows.some((r: any) => r.column_name === 'updated_at')
        for (const r of colResult.rows) {
          colMap[r.column_name] = { type: r.data_type, nullable: r.is_nullable === 'YES' }
        }

        if (!hasCompanyId) {
          warn(table,'*','جدول عام خارج نطاق المكتب')
          continue
        }
        // If mode is replace, truncate all records for this company in this table
        if (importMode === 'replace' && table === 'tasks_v2') {
          // Deleting tasks also deletes their audit history via ON DELETE CASCADE.
          const history = await client.query('SELECT 1 FROM task_audit_log WHERE company_id=$1 LIMIT 1', [companyId])
          if (history.rowCount) throw new AuditImportConflict('لا يمكن استبدال مهام لها سجل تدقيق. استخدم الدمج.')
        }
        if (importMode === 'replace' && table !== 'task_audit_log') {
          await client.query(`DELETE FROM ${table} WHERE company_id = $1`, [companyId])
          existingIds[table] = new Set() // Clear cache since it's truncated
        }

        // Cache all referenced table IDs
        const fks = fkMap[table] || []
        for (const fk of fks) {
          await getOrLoadIds(fk.referenced_table)
        }
        await getOrLoadIds(table)

        for (const row of rows) {
          if (hasCompanyId) row.company_id = companyId
          if (table !== 'task_audit_log' && !row.created_at && hasCreatedAt && !existingIds[table].has(String(row.id))) row.created_at = new Date().toISOString()
          if (hasUpdatedAt && (!row.updated_at || !['documents_v2', 'enforcement_requests', 'invoices', 'receivables'].includes(table))) {
            row.updated_at = new Date().toISOString()
          }

          if (table === 'task_audit_log') {
            if (!colMap.legacy_actor_id) throw new AuditImportConflict('يلزم تطبيق تحديث قاعدة بيانات سجل التدقيق قبل الحقن.')
            const actor = row.actor_user_id ?? row.legacy_actor_id ?? null
            if (actor !== null && typeof actor !== 'string') throw new AuditImportConflict('معرّف صاحب سجل التدقيق غير صالح.')
            const legacy = actor && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(actor)
            row.legacy_actor_id = legacy ? actor : null
            row.actor_user_id = legacy ? null : actor
          }
          if (table === 'session_client_reports') {
            for (const field of ['approved_by','sent_by','reviewed_by']) {
              if (!Object.prototype.hasOwnProperty.call(row,field)) continue
              const v = row[field]
              const legacy = v && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
              row['legacy_' + field] = legacy ? String(v) : null
              if (legacy) row[field] = null
            }
          }
          const owner = portableOwner(table)
          if (owner && Object.prototype.hasOwnProperty.call(row, owner)) {
            const id = row[owner]
            const unresolved = id && !(await getOrLoadIds('users')).has(String(id))
            row['legacy_' + owner] = unresolved ? String(id) : null
            if (unresolved) {
              row[owner] = null
              warn(table, owner, 'حُفظ المعرّف الأصلي دون إسناد لغياب المستخدم في المكتب')
            }
          }
          const keys = Object.keys(row).filter((k) => Object.prototype.hasOwnProperty.call(colMap,k))
          for(const k of Object.keys(row)) if(!keys.includes(k) && row[k]!=null) warn(table,k,'حقل غير متاح في جدول الوجهة')
          const sanitized = keys.map((k) => {
            const val = row[k]
            const dtype = colMap[k].type
            if (val === '' || val === null || val === undefined) {
              if (
                dtype.startsWith('date') ||
                dtype.startsWith('timestamp') ||
                dtype === 'uuid' ||
                dtype.startsWith('numeric') ||
                dtype === 'boolean' ||
                dtype === 'integer' ||
                dtype === 'bigint'
              ) {
                return null
              }
              return val
            }
            if (dtype === 'date' && typeof val === 'string' && val.includes('T')) {
              return val.split('T')[0]
            }
            if (
              dtype === 'uuid' &&
              typeof val === 'string' &&
              !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val)
            ) {
              return null
            }
            if (dtype === 'boolean') {
              if (val === 0 || val === '0' || val === false || val === 'false') return false
              if (val === 1 || val === '1' || val === true || val === 'true') return true
              return null
            }
            return val
          })

          if (table === 'task_audit_log') {
            const value = (key: string) => sanitized[keys.indexOf(key)]
            if (!value('id') || !value('task_id') || !value('action_key')) {
              throw new AuditImportConflict('أُلغي الحقن لوجود سجل تدقيق غير صالح.')
            }
            // Never route immutable events through the generic update or its duplicate-key fallback.
            const cols = keys.map(k => `"${k}"`).join(', ')
            const params = keys.map((_, i) => '$' + (i + 1))
            const result = await client.query(
              `INSERT INTO task_audit_log (${cols})
               SELECT ${params.join(', ')} WHERE EXISTS (
                 SELECT 1 FROM tasks_v2 WHERE id = ${params[keys.indexOf('task_id')]}
                 AND company_id = ${params[keys.indexOf('company_id')]}
               ) ON CONFLICT (id) DO NOTHING`, sanitized)
            if (result.rowCount === 0) {
              const same = keys.map((k,i) => `"${k}" IS NOT DISTINCT FROM ${params[i]}`).join(' AND ')
              const match = await client.query(
                `SELECT 1 FROM task_audit_log a WHERE ${same} AND EXISTS (
                   SELECT 1 FROM tasks_v2 t WHERE t.id=a.task_id AND t.company_id=a.company_id
                 ) FOR SHARE`, sanitized)
              if (!match.rowCount) throw new AuditImportConflict('أُلغي الحقن لتعارض سجل تدقيق أو غياب مهمته في المكتب. لم تتغير البيانات.')
              unchangedAudit++
            } else {
              counts[table].imported++
              existingIds[table].add(String(value('id')))
            }
            continue
          }

          // Validate foreign keys using local caches + snapshot cross-reference
          let skipRow = false
          for (const fk of fks) {
            const colIndex = keys.indexOf(fk.source_column)
            if (colIndex >= 0) {
              const val = sanitized[colIndex]
              if (val !== null && val !== undefined && val !== '') {
                const refSet = await getOrLoadIds(fk.referenced_table)
                const refExistsInDb = refSet.has(String(val))
                // Also check if the referenced ID exists within the snapshot file itself
                const refExistsInSnapshot =
                  snapshotRefIds[fk.referenced_table]?.has(String(val)) ?? false
                if (!refExistsInDb && (!refExistsInSnapshot || fk.referenced_table==='users')) {
                  // Referenced ID doesn't exist anywhere
                  const currentUserId = req.auth?.userId
                  if (fk.referenced_table === 'users' && currentUserId && ['created_by','updated_by'].includes(fk.source_column)) {
                    console.log(
                      `[ImportSnapshot] Re-assigning ${table}.${fk.source_column} from ${val} to current active user ${currentUserId}`
                    )
                    warn(table,fk.source_column,'استبدال مرجع مستخدم مفقود بحساب المستورد')
                    sanitized[colIndex] = currentUserId
                  } else {
                    const isNullable = colMap[fk.source_column]?.nullable ?? true
                    if (isNullable) {
                      const msg = `[ImportSnapshot] Nullifying FK ${table}.${fk.source_column} = ${val} because referenced row in ${fk.referenced_table} is missing`
                      console.log(msg)
                      importErrors.push(msg)
                      warn(table,fk.source_column,'مرجع اختياري مفقود')
                      sanitized[colIndex] = null
                    } else {
                      const msg = `[ImportSnapshot] Skipping row in ${table} because non-nullable FK ${fk.source_column} = ${val} references missing row in ${fk.referenced_table}`
                      console.log(msg)
                      importErrors.push(msg)
                      warn(table,fk.source_column,'مرجع إلزامي مفقود')
                      skipRow = true
                      break
                    }
                  }
                }
              }
            }
          }

          if (skipRow) continue

          const placeholders = sanitized.map((_, i) => `$${i + 1}`).join(', ')
          const columns = keys.join(', ')

          // Use Postgres Savepoints to prevent single-row insertion failures from aborting the entire transaction
          await client.query('SAVEPOINT row_insert')

          const idField = keys.includes('id')
            ? 'id'
            : keys.includes('party_type_key')
              ? 'party_type_key'
              : keys.includes('key')
                ? 'key'
                : keys.includes('code')
                  ? 'code'
                  : ''
          const idIndex = idField ? keys.indexOf(idField) : -1

          try {
            if (importMode === 'merge' && idIndex >= 0 && sanitized[idIndex]) {
              const tableCache = await getOrLoadIds(table)
              const exists = tableCache.has(String(sanitized[idIndex]))

              if (!exists && (table === 'case_folders' || table === 'case_session_minutes' || table === 'case_requests')) {
                let existingSecondaryId: string | null = null
                if (table === 'case_folders') {
                  const cnIdx = keys.indexOf('case_number')
                  if (cnIdx >= 0 && sanitized[cnIdx]) {
                    const r = await client.query(
                      `SELECT id FROM case_folders WHERE company_id = $1 AND case_number = $2 LIMIT 1`,
                      [companyId, String(sanitized[cnIdx])]
                    )
                    existingSecondaryId = r.rows[0]?.id ? String(r.rows[0].id) : null
                  }
                } else if (table === 'case_session_minutes') {
                  const cidIdx = keys.indexOf('case_id')
                  const snIdx = keys.indexOf('session_number')
                  if (cidIdx >= 0 && snIdx >= 0 && sanitized[cidIdx] && sanitized[snIdx] !== null) {
                    const r = await client.query(
                      `SELECT id FROM case_session_minutes WHERE company_id = $1 AND case_id = $2 AND session_number = $3 LIMIT 1`,
                      [companyId, String(sanitized[cidIdx]), Number(sanitized[snIdx])]
                    )
                    existingSecondaryId = r.rows[0]?.id ? String(r.rows[0].id) : null
                  }
                } else if (table === 'case_requests') {
                  const cidIdx = keys.indexOf('case_id')
                  const rnIdx = keys.indexOf('request_number')
                  if (cidIdx >= 0 && rnIdx >= 0 && sanitized[cidIdx] && sanitized[rnIdx]) {
                    const r = await client.query(
                      `SELECT id FROM case_requests WHERE company_id = $1 AND case_id = $2 AND request_number = $3 LIMIT 1`,
                      [companyId, String(sanitized[cidIdx]), String(sanitized[rnIdx])]
                    )
                    existingSecondaryId = r.rows[0]?.id ? String(r.rows[0].id) : null
                  }
                }
                if (existingSecondaryId) {
                  sanitized[idIndex] = existingSecondaryId
                  tableCache.add(existingSecondaryId)
                }
              }

              const existsResolved = tableCache.has(String(sanitized[idIndex]))
              if (existsResolved) {
                const nonIdKeys = keys.filter((k) => k !== idField && k !== 'company_id')
                if (nonIdKeys.length > 0) {
                  const setClauses = nonIdKeys.map((k, i) => `"${k}" = $${i + 1}`).join(', ')
                  const setValues = nonIdKeys.map((k) => sanitized[keys.indexOf(k)])
                  const update = await client.query(
                    `UPDATE "${table}" SET ${setClauses} WHERE "${idField}" = $${nonIdKeys.length + 1} AND company_id = $${nonIdKeys.length + 2}`,
                    [...setValues, sanitized[idIndex],companyId]
                  )
                  if(update.rowCount!==1) throw new Error('تعذر مطابقة سجل واحد للمكتب الحالي')
                }
              } else {
                await client.query(
                  `INSERT INTO "${table}" (${columns}) VALUES (${placeholders})`,
                  sanitized
                )
                tableCache.add(String(sanitized[idIndex]))
              }
            } else {
              await client.query(
                `INSERT INTO "${table}" (${columns}) VALUES (${placeholders})`,
                sanitized
              )
              if (idIndex >= 0 && sanitized[idIndex]) {
                const tableCache = await getOrLoadIds(table)
                tableCache.add(String(sanitized[idIndex]))
              }
            }
            await client.query('RELEASE SAVEPOINT row_insert')
            counts[table].imported++
          } catch (err) {
            // Always rollback to savepoint FIRST to clear the aborted transaction state
            try {
              await client.query('ROLLBACK TO SAVEPOINT row_insert')
              await client.query('RELEASE SAVEPOINT row_insert')
            } catch {
              // Savepoint might not exist if error happened before it was created
            }

            const errMsg: string = (err as Error).message || ''
            if (
              errMsg.includes('duplicate key') && hasCompanyId &&
              importMode === 'merge' &&
              idIndex >= 0 &&
              sanitized[idIndex]
            ) {
              try {
                const nonIdKeys = keys.filter((k) => k !== idField && k !== 'company_id')
                if (nonIdKeys.length > 0) {
                  await client.query('SAVEPOINT row_update')
                  const setClauses = nonIdKeys.map((k, i) => `"${k}" = $${i + 1}`).join(', ')
                  const setValues = nonIdKeys.map((k) => sanitized[keys.indexOf(k)])
                  const update = await client.query(
                    `UPDATE "${table}" SET ${setClauses} WHERE "${idField}" = $${nonIdKeys.length + 1} AND company_id = $${nonIdKeys.length + 2}`,
                    [...setValues, sanitized[idIndex],companyId]
                  )
                  if(update.rowCount!==1) throw new Error('تعذر مطابقة سجل واحد للمكتب الحالي')
                  await client.query('RELEASE SAVEPOINT row_update')
                  counts[table].imported++
                  continue
                }
              } catch (updateErr) {
                try {
                  await client.query('ROLLBACK TO SAVEPOINT row_update')
                  await client.query('RELEASE SAVEPOINT row_update')
                } catch {}
                const fallbackMsg = `[ImportSnapshot] FAILED row in ${table} (UPDATE fallback also failed): ${(updateErr as Error).message}`
                console.error(fallbackMsg)
                warn(table,'*','تعارض لم يتم تحديثه')
                importErrors.push(fallbackMsg)
              }
            } else {
              console.error(`[ImportSnapshot] SKIP row in ${table}: ${errMsg}`)
              warn(table,'*','لم يقبل الخادم السجل')
              importErrors.push(errMsg)
            }
          }
        }
      }

      // Snapshot status and result are authoritative. A recorded outcome
      // does not authorize editing this or other sessions during a merge.
      // Only sync company name if this import actually supplied it.
      if (Array.isArray(tables.firm_data) && tables.firm_data.some((r: any) => r.key === 'name')) {
        await client.query(
          `UPDATE companies c
           SET name = fd.value,
               updated_at = NOW()
           FROM firm_data fd
           WHERE fd.company_id = c.id
             AND c.id = $1
             AND fd.key = 'name'
             AND NULLIF(TRIM(fd.value), '') IS NOT NULL`,
          [companyId]
        )
      }

      const committed=await client.query('COMMIT')
      if(committed.command!=='COMMIT') throw new Error('لم تثبت معاملة الاستيراد')
      res.json({success:true,counts,unchangedAudit,issues,errors:importErrors.map(()=> 'تنبيه أثناء النقل')})
    } catch (err) {
      try {
        await client.query('ROLLBACK')
      } catch (e) {
        console.error('Error during rollback/reset origin:', e)
      }
      if (err instanceof AuditImportConflict) {
        res.status(409).json({ error: err.message, message: err.message })
        return
      }
      console.error('[ImportSnapshot] Error:', err)
      res.status(500).json({ error: 'فشل في استيراد النسخة الاحتياطية' })
    } finally {
      client.release()
    }
  }
)

systemRouter.post(
  '/system/clear-all-data',
  requireAdminRole,
  async (req: Request, res: Response) => {
    const client = await getClient()
    try {
      const companyId = getCompanyId(req)
      const tablesToClear = [
        // Finance & Collections
        'invoice_items',
        'invoices',
        'vouchers',
        'receivables',
        'finances',
        'finances_new',
        'collections_payments',
        'collections_claims',
        // Enforcement
        'enf_attachments',
        'enf_decisions',
        'enf_request_parties',
        'enf_financial_details',
        'enf_personal_details',
        'enf_direct_details',
        'enforcement_actions',
        'enforcement_parties',
        'enforcement_files',
        'enforcement_requests',
        // Sessions & Judgments
        'session_outcomes',
        'sessions',
        'judgment_amendments',
        'judgments',
        // Tasks & Documents
        'tasks_v2',
        'tasks',
        'documents_v2',
        'documents',
        'file_assets',
        'communications',
        'evidence',
        'experts',
        'agencies',
        // Case Children & Access
        'case_actions',
        'assignment_logs',
        'professional_liability_logs',
        'user_case_access',
        'case_parties',
        // Contracts
        'contract_signatures',
        'contract_participants',
        'contract_parties',
        'contract_party_types',
        'contract_party_audits',
        'contract_links',
        'contract_schedules',
        'contract_amendments',
        'contracts',
        'contract_templates',
        // Cases
        'cases',
        // Clients & Defendants
        'user_client_access',
        'user_permissions',
        'clients',
        'defendants',
        // General
        'activity_logs',
        'accounts'
      ]

      await client.query('BEGIN')
      try {
        await client.query('SET CONSTRAINTS ALL DEFERRED')
      } catch {}

      const tablesResult = await client.query(
        "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'",
        []
      )
      const existingTables = new Set(tablesResult.rows.map((r: any) => r.table_name))

      for (const table of tablesToClear) {
        if (!existingTables.has(table)) {
          continue
        }
        const colResult = await client.query(
          "SELECT column_name FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 AND column_name = 'company_id'",
          [table]
        )
        if (colResult.rows.length > 0) {
          await client.query(`DELETE FROM ${table} WHERE company_id = $1`, [companyId])
        }
      }

      await client.query('COMMIT')

      res.json({ success: true })
    } catch (err) {
      try {
        await client.query('ROLLBACK')
      } catch (e) {
        console.error('Error during rollback/reset origin:', e)
      }
      console.error('[ClearAllData] Error:', err)
      res.status(500).json({ error: 'فشل مسح جميع البيانات' })
    } finally {
      client.release()
    }
  }
)
