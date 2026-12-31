// Unified Google login API test. Uses an isolated temporary local store.
import assert from 'node:assert/strict'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
process.env.MPI_LOCAL_STORE = mkdtempSync(path.join(tmpdir(), 'mpi-unified-'))
process.env.ADMIN_TOKEN = 'local-admin-test-token'
const load = async p => (await import('../api/' + p)).default
const agents = await load('agents.js'), reviews = await load('reviews.js'), admin = await load('admin.js'), rentals = await load('rentals.js')
const { createSessionToken } = await import('../api/_lib/session.js')
const { putJSON, getJSON } = await import('../api/_lib/store.js')
const { sha } = await import('../api/_lib/http.js')

async function call(h, method, { user, key, q = {}, body } = {}) {
  const out = { headers: {} }
  const headers = { 'x-forwarded-for': '10.1.1.1' }
  if (user) headers.cookie = 'mpi_session=' + encodeURIComponent(createSessionToken({ sub: user, name: user, email: user + '@example.com' }))
  if (key) headers.authorization = 'Bearer ' + key
  const res = { setHeader: (k,v) => { out.headers[k]=v }, status: c => { out.status=c; return res }, json: o => { out.body=o; return res }, send: o => { out.body=o; return res } }
  await h({ method, query:q, body, headers }, res)
  return { status:out.status, ...out.body }
}
const img = 'data:image/png;base64,' + Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'), Buffer.alloc(2200, 1)]).toString('base64')
const form = { name:'Agent One', ren:'REN 12345', agency:'Agency', phone:'0123456789', email:'agent@example.com', ren_card:img, business_card:img, consent:true }
const P='property-real-pavilion-hilltop'
assert.equal((await call(agents,'POST',{body:form})).status,401)
let r=await call(agents,'POST',{user:'alice',body:form})
assert.equal(r.status,201)
assert.equal(r.token,undefined)
const id=r.agent.id
assert.equal((await call(agents,'POST',{user:'alice',body:{...form,ren:'REN 54321'}})).status,409)
assert.equal((await call(agents,'POST',{user:'bob',body:form})).status,409)
assert.equal((await call(reviews,'POST',{user:'alice',body:{action:'user_comment',project:P,text:'Pending agent comment'}})).status,200)
const badge=async()=> (await call(reviews,'GET',{q:{project:P}})).comments[0].author
assert.notEqual((await badge()).role,'agent')
assert.equal((await call(admin,'POST',{user:'alice',body:{action:'approve',agent_id:id}})).status,401)
r=await call(admin,'GET',{key:process.env.ADMIN_TOKEN,q:{view:'agents'}})
assert.equal(r.agents[0].google_email,'alice@example.com')
assert.equal(r.agents[0].google_linked,true)
assert.equal((await call(admin,'POST',{key:process.env.ADMIN_TOKEN,body:{action:'approve',agent_id:id}})).status,200)
assert.equal((await badge()).role,'agent')
assert.equal((await badge()).ren,'REN 12345')
assert.equal((await call(admin,'POST',{key:process.env.ADMIN_TOKEN,body:{action:'suspend',agent_id:id}})).status,200)
assert.notEqual((await badge()).role,'agent')

const legacyId=sha('REN 777',24), legacy=legacyId+'.legacy-secret'
await putJSON('agents/'+legacyId+'.json',{id:legacyId,name:'Legacy',ren:'REN 777',agency:'A',status:'approved',points:20,token_hash:sha(legacy,64)})
assert.equal((await call(agents,'GET',{key:legacy})).signed_in,false)
assert.equal((await call(agents,'POST',{key:legacy,body:{action:'link',key:legacy}})).status,401)
r=await call(agents,'POST',{user:'bob',body:{action:'link',key:legacy}})
assert.equal(r.status,200)
assert.equal((await call(agents,'GET',{user:'bob'})).agent.status,'approved')
assert.equal((await call(agents,'POST',{user:'carol',body:{action:'link',key:legacy}})).status,409)

const ownerKey='own_'+'A'.repeat(32), owner=sha('owner:'+ownerKey,40)
const uid=P+'~abcdef123456abcdef123456'
await putJSON('rentals/'+P+'/abcdef123456abcdef123456.json',{id:uid,project:P,owner_id:owner,rooms:2,rent:2500,agent_id:null,expires_at:'2030-01-01T00:00:00Z'})
const { saveUnit }=await import('../api/_lib/rentals.js')
await saveUnit(await getJSON('rentals/'+P+'/abcdef123456abcdef123456.json'))
assert.equal((await call(rentals,'GET',{key:ownerKey,q:{view:'mine'}})).status,401)
assert.equal((await call(rentals,'POST',{user:'carol',body:{action:'link',key:ownerKey}})).status,200)
assert.equal((await call(rentals,'GET',{user:'carol',q:{view:'mine'}})).units.length,1)
assert.equal((await call(rentals,'POST',{user:'bob',body:{action:'link',key:ownerKey}})).status,409)
assert.equal((await call(rentals,'POST',{user:'bob',body:{action:'remove',id:uid}})).status,404)
assert.equal((await call(rentals,'POST',{user:'carol',body:{action:'remove',id:uid}})).status,200)
console.log('unified login: all checks passed')
