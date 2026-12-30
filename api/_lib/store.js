// Storage for agents, comments, votes and ID uploads: private Vercel Blob in production.
// For local testing set MPI_LOCAL_STORE=/some/dir and the same calls read and write files there instead.
import { put, get, list, del } from '@vercel/blob'
import { promises as fs } from 'node:fs'
import path from 'node:path'

const LOCAL = process.env.MPI_LOCAL_STORE
export const storeReady = () => Boolean(LOCAL || process.env.BLOB_READ_WRITE_TOKEN)

const lp = p => path.join(LOCAL, p)

async function streamToBuffer(stream) {
  const chunks = []
  const reader = stream.getReader()
  for (;;) { const { done, value } = await reader.read(); if (done) break; chunks.push(Buffer.from(value)) }
  return Buffer.concat(chunks)
}

/** Raw bytes + content type, or null when missing. */
export async function getBytes(pathname) {
  if (LOCAL) {
    try {
      const buf = await fs.readFile(lp(pathname))
      let type = 'application/octet-stream'
      try { type = (await fs.readFile(lp(pathname) + '.type', 'utf8')).trim() } catch {}
      return { buf, type }
    } catch { return null }
  }
  const r = await get(pathname, { access: 'private', useCache: false })
  if (!r || r.statusCode !== 200 || !r.stream) return null
  return { buf: await streamToBuffer(r.stream), type: r.blob.contentType }
}

export async function getJSON(pathname) {
  const r = await getBytes(pathname)
  if (!r) return null
  try { return JSON.parse(r.buf.toString('utf8')) } catch { return null }
}

/** overwrite=false fails (returns false) when the path already exists. */
export async function putBytes(pathname, body, contentType, { overwrite = true } = {}) {
  if (LOCAL) {
    await fs.mkdir(path.dirname(lp(pathname)), { recursive: true })
    try { await fs.writeFile(lp(pathname), body, { flag: overwrite ? 'w' : 'wx' }) } catch (e) { if (e.code === 'EEXIST') return false; throw e }
    await fs.writeFile(lp(pathname) + '.type', contentType)
    return true
  }
  try {
    await put(pathname, body, { access: 'private', contentType, addRandomSuffix: false, allowOverwrite: overwrite })
    return true
  } catch (e) {
    if (!overwrite && /exist/i.test(String(e?.message))) return false
    throw e
  }
}
export const putJSON = (pathname, obj, opts) => putBytes(pathname, JSON.stringify(obj), 'application/json', opts)

/** Pathnames under a prefix. */
export async function listPaths(prefix) {
  if (LOCAL) {
    const out = []
    async function walk(dir) {
      let ents = []
      try { ents = await fs.readdir(lp(dir), { withFileTypes: true }) } catch { return }
      for (const e of ents) {
        const rel = path.posix.join(dir, e.name)
        if (e.isDirectory()) await walk(rel)
        else if (!e.name.endsWith('.type')) out.push(rel)
      }
    }
    const base = prefix.endsWith('/') ? prefix.slice(0, -1) : path.posix.dirname(prefix)
    await walk(base)
    return out.filter(p => p.startsWith(prefix)).sort()
  }
  const out = []
  let cursor
  do {
    const r = await list({ prefix, cursor, limit: 1000 })
    out.push(...r.blobs.map(b => b.pathname))
    cursor = r.hasMore ? r.cursor : undefined
  } while (cursor)
  return out.sort()
}

export async function remove(pathname) {
  if (LOCAL) { await fs.rm(lp(pathname), { force: true }); await fs.rm(lp(pathname) + '.type', { force: true }); return }
  await del(pathname)
}
