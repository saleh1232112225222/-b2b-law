import type { Request } from 'express'
import { CANONICAL_CONTRACT_REGISTRY, type PlatformTableBinding } from '../shared/canonicalContract'

export const MAX_SYNC_BATCH = 100
export const MAX_SYNC_PAGE = 500
export const MAX_SYNC_PAYLOAD_BYTES = 512 * 1024

export interface SyncIdentity { companyId: string; userId: string }
export interface SyncEntityAdapter {
  canonicalName: string
  tableName: string
  primaryKey: string
  tenantColumn: string
  allowedFields: ReadonlySet<string>
  desktopExportFields: ReadonlySet<string>
  binding: PlatformTableBinding
  immutableFields: ReadonlySet<string>
  appendOnly: boolean
}

export function requireSyncIdentity(req: Request): SyncIdentity {
  const companyId = req.auth?.companyId?.trim()
  const userId = req.auth?.userId?.trim()
  if (!companyId || !userId) throw new Error('SYNC_AUTH_CONTEXT_REQUIRED')
  return { companyId, userId }
}

export function getSyncEntityAdapter(entityType: unknown): SyncEntityAdapter {
  if (typeof entityType !== 'string') throw new Error('SYNC_ENTITY_REQUIRED')
  const contract = CANONICAL_CONTRACT_REGISTRY[entityType]
  const binding = contract?.pgBinding
  const desktopBinding = contract?.sqliteBinding
  if (
    !contract || !binding || !desktopBinding || contract.syncPolicy !== 'bidirectional' ||
    contract.exportPolicy !== 'tenant_export' ||
    binding.primaryKey.length !== 1 ||
    binding.tenantScope.kind !== 'column'
  ) throw new Error('SYNC_ENTITY_NOT_ALLOWED')
  return {
    canonicalName: contract.canonicalName,
    tableName: binding.tableName,
    primaryKey: binding.primaryKey[0],
    tenantColumn: binding.tenantScope.column,
    allowedFields: new Set(binding.allowedImportColumns.filter(field => desktopBinding.allowedExportColumns.includes(field))),
    desktopExportFields: new Set(desktopBinding.allowedExportColumns),
    binding,
    immutableFields: new Set(contract.immutableColumns),
    appendOnly: contract.isAppendOnly
  }
}

export function validateSyncPayload(adapter: SyncEntityAdapter, payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) throw new Error('SYNC_PAYLOAD_INVALID')
  if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > MAX_SYNC_PAYLOAD_BYTES) throw new Error('SYNC_PAYLOAD_TOO_LARGE')
  const sanitized: Record<string, unknown> = {}
  for (const [field, value] of Object.entries(payload as Record<string, unknown>)) {
    if (adapter.allowedFields.has(field)) {
      sanitized[field] = value
    } else if (adapter.desktopExportFields.has(field)) {
      // Legitimate SQLite-only export column (e.g. tasks_v2.task_type, finances.updated_at) not present in PG import schema; omit safely.
      continue
    } else {
      throw new Error(`SYNC_FIELD_NOT_ALLOWED:${field}`)
    }
  }
  return sanitized
}

export function assertSyncOperationAllowed(adapter: SyncEntityAdapter, operation: unknown): asserts operation is 'create' | 'update' | 'delete' {
  if (!['create', 'update', 'delete'].includes(String(operation))) throw new Error('SYNC_OPERATION_INVALID')
  if (adapter.appendOnly && operation !== 'create') throw new Error('SYNC_APPEND_ONLY_ENTITY')
}

export function quoteRegisteredIdentifier(identifier: string): string {
  if (!/^[a-z_][a-z0-9_]*$/i.test(identifier)) throw new Error('UNSAFE_REGISTERED_IDENTIFIER')
  return `"${identifier}"`
}

const SYNC_METADATA_IGNORE_FIELDS = new Set([
  'created_at',
  'updated_at',
  'created_by',
  'updated_by',
  'sync_version',
  'deleted_at',
  'deleted_by'
])

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/
const ISO_MIDNIGHT_RE = /^(\d{4}-\d{2}-\d{2})T00:00:00(?:\.000)?Z$/

function normalizeSyncScalar(value: unknown): unknown {
  if (value === null || value === undefined) return null
  if (value instanceof Date) {
    const iso = value.toISOString()
    const m = iso.match(ISO_MIDNIGHT_RE)
    return m ? m[1] : iso
  }
  if (typeof value === 'boolean') return value ? 1 : 0
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed === '') return null
    const midnight = trimmed.match(ISO_MIDNIGHT_RE)
    if (midnight) return midnight[1]
    if (trimmed === 'true') return 1
    if (trimmed === 'false') return 0
    // Normalize numeric strings (e.g. Postgres NUMERIC '5000.00' vs SQLite REAL 5000)
    if (/^-?\d+(?:\.\d+)?$/.test(trimmed) && !/^0\d+/.test(trimmed)) {
      const n = Number(trimmed)
      if (Number.isFinite(n) && String(n) !== 'Infinity') return n
    }
    return trimmed
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return String(value)
    }
  }
  return String(value)
}

function areSyncFieldValuesEqual(localVal: unknown, remoteVal: unknown): boolean {
  const a = normalizeSyncScalar(localVal)
  const b = normalizeSyncScalar(remoteVal)
  if (a === b) return true
  if (
    typeof a === 'string' &&
    typeof b === 'string' &&
    ((DATE_ONLY_RE.test(a) && b.startsWith(`${a}T`)) ||
      (DATE_ONLY_RE.test(b) && a.startsWith(`${b}T`)))
  ) {
    return true
  }
  return false
}

/**
 * Compares mutable business fields between a pushed local payload and the current remote row.
 * Returns true ONLY when every compared business field is semantically identical across SQLite/PostgreSQL.
 * Any genuine difference in any business field returns false so a real conflict is always preserved.
 */
export function areSyncRecordsSemanticallyEqual(
  localPayload: Record<string, unknown>,
  remoteRow: Record<string, unknown> | null | undefined,
  adapter: Pick<SyncEntityAdapter, 'primaryKey' | 'tenantColumn' | 'allowedFields' | 'immutableFields'>
): boolean {
  if (!remoteRow || typeof remoteRow !== 'object') return false
  const keysToCompare = Object.keys(localPayload).filter(
    (key) =>
      adapter.allowedFields.has(key) &&
      key !== adapter.primaryKey &&
      key !== adapter.tenantColumn &&
      !adapter.immutableFields.has(key) &&
      !SYNC_METADATA_IGNORE_FIELDS.has(key)
  )
  if (keysToCompare.length === 0) return true
  for (const key of keysToCompare) {
    if (!areSyncFieldValuesEqual(localPayload[key], remoteRow[key])) {
      return false
    }
  }
  return true
}
