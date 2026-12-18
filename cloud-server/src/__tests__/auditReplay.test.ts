import { randomUUID } from 'node:crypto'
import { Pool } from 'pg'
import { expect, it, vi } from 'vitest'
import { systemRouter } from '../routes/system'

vi.mock('../db/connection', () => ({ getClient: () => pool.connect(), query: (sql:string,params:any[]) => pool.query(sql,params) }))
vi.mock('../middleware/auth', () => ({ authMiddleware: vi.fn() }))
vi.mock('../middleware/tenant', () => ({ getCompanyId: () => office }))
const office = randomUUID()
const task = randomUUID()
const pool = new Pool({ connectionString: process.env.TEST_AUDIT_REPLAY_URL })
it.skipIf(!process.env.TEST_AUDIT_REPLAY_URL)('imports an audit event once and rolls back conflicting or foreign events', async () => {
  const route = (systemRouter as any).stack.find((s:any) => s.route?.path === '/system/import-snapshot')
  const handler = route.route.stack.at(-1).handle
  const event = { id: randomUUID(), task_id: task, action_key:'created', actor_user_id:'old123', created_at:'2026-11-01T00:00:00Z', before_json:null }
  async function submit(events:any[], mode='merge', extra={}) {
    let code = 200
    let body:any
    const res = {status(n:number){code=n;return this},json(data:any){body=data}}
    await handler({body:{mode,tables:{task_audit_log:events,...extra}},auth:{roleKey:'admin'}},res)
    return {code,body}
  }
  try {
    await pool.query('INSERT INTO tasks_v2(id,company_id,title) VALUES($1,$2,$3)',[task,office,'fixture'])
    const firm = [{ key: 'test-one', value: 'first' }, { key: 'test-two', value: 'second' }]
    const first = await submit([event], 'merge', { firm_data: firm })
    expect(first.body.counts.firm_data.imported).toBe(2)
    expect(first.code).toBe(200)
    expect(first.body.counts.task_audit_log.imported).toBe(1)
    const replay = await submit([{...event,created_at:'2026-11-01T03:00:00+03:00'}])
    expect(replay.body.unchangedAudit).toBe(1)
    expect(replay.body.counts.task_audit_log.imported).toBe(0)
    expect((await pool.query('SELECT legacy_actor_id FROM task_audit_log WHERE id=$1',[event.id])).rows[0].legacy_actor_id).toBe('old123')
    expect((await submit([{...event,actor_user_id:'old456'}])).code).toBe(409)
    const conflict = await submit([{...event,id:randomUUID()},{...event,action_key:'changed'}])
    expect(conflict.code).toBe(409)
    expect((await submit([{...event,id:randomUUID(),task_id:randomUUID()}])).code).toBe(409)
    expect((await submit([event],'replace',{tasks_v2:[{id:task,title:'new'}]})).code).toBe(409)
    expect((await pool.query('SELECT action_key FROM task_audit_log WHERE company_id=$1',[office])).rows).toEqual([{action_key:'created'}])
    const batch = Array.from({length:92}, (_,i) => ({
      ...event, id:randomUUID(), actor_user_id:i<44?'user01':i<86?randomUUID():null
    }))
    expect((await submit(batch)).body.counts.task_audit_log.imported).toBe(92)
    const exportRoute = (systemRouter as any).stack.find((s:any) => s.route?.path === '/system/export-snapshot')
    let content = ''
    await exportRoute.route.stack.at(-1).handle({}, {
      setHeader:vi.fn(),write:(chunk:string)=>{content+=chunk},end:vi.fn()
    })
    const exported = JSON.parse(content).tables.task_audit_log
    expect(exported).toHaveLength(93)
    expect(exported.find((item:any)=>item.id===event.id).actor_user_id).toBe('old123')
    expect(exported.filter((item:any)=>item.actor_user_id==='user01')).toHaveLength(44)
    const replayAll = await submit(exported)
    expect(replayAll.body.unchangedAudit).toBe(93)
    expect(replayAll.body.counts.task_audit_log.imported).toBe(0)
  } finally {
    await pool.query('DELETE FROM firm_data WHERE company_id=$1',[office])
    await pool.query('DELETE FROM tasks_v2 WHERE id=$1 AND company_id=$2',[task,office])
    await pool.end()
  }
})
