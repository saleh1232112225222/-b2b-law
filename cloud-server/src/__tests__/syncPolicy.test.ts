import { describe, expect, it } from 'vitest'
import { areSyncRecordsSemanticallyEqual, assertSyncOperationAllowed, getSyncEntityAdapter, requireSyncIdentity, validateSyncPayload } from '../sync/syncPolicy'

describe('hardened sync policy', () => {
  it('fails closed without authenticated tenant and user identities', () => {
    expect(() => requireSyncIdentity({ auth: undefined } as any)).toThrow('SYNC_AUTH_CONTEXT_REQUIRED')
    expect(() => requireSyncIdentity({ auth: { companyId: 'tenant', userId: '' } } as any)).toThrow('SYNC_AUTH_CONTEXT_REQUIRED')
  })

  it('resolves only server-registered tenant entities', () => {
    expect(getSyncEntityAdapter('clients').tableName).toBe('clients')
    expect(() => getSyncEntityAdapter('clients; DROP TABLE users')).toThrow('SYNC_ENTITY_NOT_ALLOWED')
    expect(() => getSyncEntityAdapter('subscriptions')).toThrow('SYNC_ENTITY_NOT_ALLOWED')
  })

  it('rejects unknown fields and oversized payloads while stripping SQLite-only export columns like task_type', () => {
    const adapter = getSyncEntityAdapter('clients')
    expect(() => validateSyncPayload(adapter, { id: '1', injected_column: true })).toThrow('SYNC_FIELD_NOT_ALLOWED')
    expect(() => validateSyncPayload(adapter, { created_by: 'server-only-column' })).toThrow('SYNC_FIELD_NOT_ALLOWED')
    expect(() => validateSyncPayload(adapter, { name: 'x'.repeat(600_000) })).toThrow('SYNC_PAYLOAD_TOO_LARGE')

    const tasksAdapter = getSyncEntityAdapter('tasks_v2')
    const sanitized = validateSyncPayload(tasksAdapter, {
      id: 'task-1',
      title: 'اعتراض',
      task_type: 'objection',
      source_type: 'judgment',
      source_id: 'jud-1'
    })
    expect(sanitized).toEqual({ id: 'task-1', title: 'اعتراض' })
    expect('task_type' in sanitized).toBe(false)
  })

  it('never updates or deletes append-only financial entities', () => {
    const adapter = getSyncEntityAdapter('accounts')
    expect(() => assertSyncOperationAllowed(adapter, 'update')).toThrow('SYNC_APPEND_ONLY_ENTITY')
    expect(() => assertSyncOperationAllowed(adapter, 'delete')).toThrow('SYNC_APPEND_ONLY_ENTITY')
  })

  it('recognizes semantically identical records across SQLite/PostgreSQL without false conflicts', () => {
    const adapter = getSyncEntityAdapter('cases')
    const localPayload = {
      id: 'case-1',
      court: 'أخرى',
      phase: 'استئناف',
      status: 'منتهية',
      circuit: '2',
      subject: 'المتخصصة',
      priority: 'منخفضة',
      case_type: 'ما دون النفس',
      contract_amount: 5000,
      is_archived: 0,
      registration_date: '2026-09-06',
      notes: '',
      updated_at: '2026-09-06T10:00:00Z'
    }
    const remoteRow = {
      id: 'case-1',
      company_id: 'comp-1',
      court: 'أخرى',
      phase: 'استئناف',
      status: 'منتهية',
      circuit: '2',
      subject: 'المتخصصة',
      priority: 'منخفضة',
      case_type: 'ما دون النفس',
      contract_amount: '5000.00',
      is_archived: false,
      registration_date: new Date('2026-09-06T00:00:00.000Z'),
      notes: null,
      updated_at: '2026-12-01T08:00:00Z'
    }
    expect(areSyncRecordsSemanticallyEqual(localPayload, remoteRow, adapter)).toBe(true)
  })

  it('strictly preserves real conflicts when any business field genuinely differs', () => {
    const adapter = getSyncEntityAdapter('cases')
    const localPayload = {
      id: 'case-1',
      status: 'قيد النظر',
      contract_amount: 5000
    }
    const remoteRow = {
      id: 'case-1',
      status: 'منتهية',
      contract_amount: '5000.00'
    }
    expect(areSyncRecordsSemanticallyEqual(localPayload, remoteRow, adapter)).toBe(false)
  })
})
