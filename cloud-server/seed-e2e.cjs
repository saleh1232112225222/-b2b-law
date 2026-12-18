const {Client} = require('pg')
const bcrypt = require('bcryptjs')
async function seed() {
  const url = new URL(process.env.DATABASE_URL)
  if (url.hostname !== '127.0.0.1' || url.pathname !== '/b2b_e2e' || !process.env.ADMIN_PASS) throw Error('Requires isolated b2b_e2e database')
  const db = new Client({connectionString: url.href})
  await db.connect()
  try {
    await db.query('BEGIN')
    const id = '00000000-0000-0000-0000-000000000000'
    await db.query("INSERT INTO companies(id, name, trial_expires_at) VALUES ($1,'Browser tests',now()+interval '1 day')",[id])
    await db.query("INSERT INTO subscriptions(id,company_id,status,trial_start,trial_end) VALUES(gen_random_uuid(),$1,'trial',now(),now()+interval '1 day')",[id])
    const hash = await bcrypt.hash(process.env.ADMIN_PASS, 10)
    for(const [username,role] of [['admin','admin'],['tester','user']]) {
      await db.query('INSERT INTO users(company_id,username,full_name,password_hash,role_key,must_change_password) VALUES($1,$2,$2,$3,$4,false)',[id,username,hash,role])
    }
    await db.query('COMMIT')
  } finally { await db.end() }
}
seed().catch(e=>{console.error(e.message);process.exitCode=1})
