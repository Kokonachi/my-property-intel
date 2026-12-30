// Persistent admin authentication limits in the private Blob store.
// 5 failed attempts per IP and 30 overall, each within a rolling 15-minute window.
import { put, get } from '@vercel/blob'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { createHmac, randomBytes } from 'node:crypto'
import { isIP } from 'node:net'

const WINDOW_MS = 15 * 60 * 1000
const IP_LIMIT = 5
const GLOBAL_LIMIT = 30
const STATE = 'admin-auth/failures.json'
const LOCAL = process.env.MPI_LOCAL_STORE
const sleep = ms => new Promise(r => setTimeout(r, ms))

function adminIp(req) {
  // Vercel overwrites this header; other forwarded headers are not trusted here.
  const supplied = req.headers?.['x-vercel-forwarded-for']
  const vercelIp = typeof supplied === 'string' ? supplied.split(',')[0].trim() : ''
  if (isIP(vercelIp)) return vercelIp.toLowerCase()
  if (process.env.VERCEL) {
    const real = req.headers?.['x-real-ip']
    if (typeof real === 'string' && isIP(real.trim())) return real.trim().toLowerCase()
  }
  return req.socket?.remoteAddress || 'unknown'
}

function parse(text) {
  const data = JSON.parse(text)
  if (!data || !Array.isArray(data.failures) ||
      !data.failures.every(f => f && Number.isFinite(f.at) && typeof f.ip === 'string')) {
    throw new Error('invalid admin rate limit state')
  }
  return data.failures
}

async function readState() {
  if (LOCAL) {
    try { return { failures: parse(await fs.readFile(path.join(LOCAL, STATE), 'utf8')), etag: null } }
    catch (e) { if (e.code === 'ENOENT') return { failures: [], etag: null }; throw e }
  }
  const r = await get(STATE, { access: 'private', useCache: false })
  if (!r) return { failures: [], etag: null }
  if (r.statusCode !== 200 || !r.stream) throw new Error('admin rate limit read failed')
  const failures = parse(await new Response(r.stream).text())
  const etag = String(r.blob?.etag || '').replace(/^W\//, '')
  if (!etag) throw new Error('admin rate limit etag missing')
  return { failures, etag, exists: true }
}

function active(failures, now) {
  return failures.filter(f => f.at + WINDOW_MS > now).sort((a, b) => a.at - b.at)
}

function lockInfo(failures, ip, now) {
  const current = active(failures, now)
  const mine = current.filter(f => f.ip === ip)
  let until = 0
  if (current.length >= GLOBAL_LIMIT) until = Math.max(until, current[current.length - GLOBAL_LIMIT].at + WINDOW_MS)
  if (mine.length >= IP_LIMIT) until = Math.max(until, mine[mine.length - IP_LIMIT].at + WINDOW_MS)
  return { current, retry: until ? Math.max(1, Math.ceil((until - now) / 1000)) : 0 }
}

async function recordLocal(ip) {
  const file = path.join(LOCAL, STATE)
  const lock = file + '.lock'
  await fs.mkdir(path.dirname(file), { recursive: true })
  let handle
  for (let i = 0; i < 200; i++) {
    try { handle = await fs.open(lock, 'wx'); break }
    catch (e) { if (e.code !== 'EEXIST') throw e; await sleep(10) }
  }
  if (!handle) throw new Error('admin rate limit busy')
  try {
    const { failures } = await readState()
    const now = Date.now()
    const info = lockInfo(failures, ip, now)
    if (info.retry) return { locked: true, retry: info.retry }
    const next = [...info.current, { at: now, ip }]
    const tmp = file + '.' + randomBytes(8).toString('hex') + '.tmp'
    await fs.writeFile(tmp, JSON.stringify({ failures: next }))
    await fs.rename(tmp, file)
    return { locked: false, retry: lockInfo(next, ip, now).retry }
  } finally {
    await handle.close()
    await fs.rm(lock, { force: true })
  }
}

async function record(ip) {
  if (LOCAL) return recordLocal(ip)
  for (let i = 0; i < 12; i++) {
    const state = await readState()
    const now = Date.now()
    const info = lockInfo(state.failures, ip, now)
    if (info.retry) return { locked: true, retry: info.retry }
    const next = [...info.current, { at: now, ip }]
    try {
      await put(STATE, JSON.stringify({ failures: next }), {
        access: 'private', contentType: 'application/json', addRandomSuffix: false,
        ...(state.exists ? { allowOverwrite: true, ifMatch: state.etag } : { allowOverwrite: false }),
      })
      return { locked: false, retry: lockInfo(next, ip, now).retry }
    } catch (e) {
      const conflict = e?.name === 'BlobPreconditionFailedError' || e?.constructor?.name === 'BlobPreconditionFailedError'
        || (!state.exists && /already exists|precondition/i.test(String(e?.message || '')))
      if (!conflict) {
        // Another instance may have changed the state while this write was in flight.
        const latest = await readState();
        const changed = latest.exists && (!state.exists || latest.etag !== state.etag);
        if (!changed) throw e;
      }
      await sleep(20 + Math.floor(Math.random() * 60) * (i + 1))
    }
  }
  throw new Error('admin rate limit busy')
}

/** Returns { status } : 200 authenticated, 401 invalid, 429 locked. */
export async function checkAdmin(req, valid) {
  const ip = createHmac('sha256', process.env.VOTE_SALT || process.env.ADMIN_TOKEN || '')
    .update(adminIp(req)).digest('hex').slice(0, 32)
  const { failures } = await readState()
  const info = lockInfo(failures, ip, Date.now())
  if (info.retry) return { status: 429, retry: info.retry }
  // Successful admin requests only read; they never add or reset failures.
  if (valid) return { status: 200 }
  const result = await record(ip)
  return result.retry ? { status: 429, retry: result.retry } : { status: 401 }
}
