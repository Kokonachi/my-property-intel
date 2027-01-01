// Per-user property portfolio + saved alert preferences stored in private Vercel Blob.
// Keyed by sha256(user.sub) so each Google account has isolated server-side storage.
import { randomBytes } from 'node:crypto'
import { readBody, clean, sha, queryOf } from './_lib/http.js'
import { getJSON, putJSON, storeReady } from './_lib/store.js'
import { getSession } from './_lib/session.js'

const MAX_HOLDINGS = 50
const DEFAULT_ALERTS = {
  area: 'bss',
  maxPrice: 500000,
  minYield: 6,
  push: false,
  email: false,
}

function userBlobPath(sub) {
  return 'portfolio/users/' + sha('sub:' + sub, 40) + '.json'
}

function normalizeStore(raw) {
  const holdings = Array.isArray(raw?.holdings) ? raw.holdings : []
  const alerts = { ...DEFAULT_ALERTS, ...(raw?.alerts && typeof raw.alerts === 'object' ? raw.alerts : {}) }
  return {
    version: 1,
    updatedAt: raw?.updatedAt || null,
    holdings,
    alerts,
  }
}

function validateHoldingInput(body) {
  const projectId = clean(body?.projectId, 80)
  if (!projectId || !/^[a-z0-9-]+$/i.test(projectId)) {
    return { error: 'Invalid projectId' }
  }
  const buyPrice = Math.round(Number(body?.buyPrice))
  if (!Number.isFinite(buyPrice) || buyPrice < 20000 || buyPrice > 50000000) {
    return { error: 'Purchase price must be between RM 20,000 and RM 50,000,000' }
  }
  const sqft = Math.round(Number(body?.sqft))
  if (!Number.isFinite(sqft) || sqft < 100 || sqft > 50000) {
    return { error: 'Area must be between 100 and 50,000 sqft' }
  }
  const ltv = Math.round(Number(body?.ltv))
  if (!Number.isFinite(ltv) || ltv < 0 || ltv > 95) {
    return { error: 'Loan % must be between 0 and 95' }
  }
  const buyDate = clean(body?.buyDate, 10)
  if (buyDate && !/^\d{4}-\d{2}$/.test(buyDate)) {
    return { error: 'Date must be YYYY-MM' }
  }
  let rent = null
  if (body?.rent !== null && body?.rent !== undefined && body?.rent !== '') {
    const r = Math.round(Number(body.rent))
    if (!Number.isFinite(r) || r < 0 || r > 500000) {
      return { error: 'Rent must be between 0 and RM 500,000' }
    }
    rent = r
  }
  // null = no bill entered, so the site keeps using its own estimate
  let maint = null
  if (body?.maint !== null && body?.maint !== undefined && body?.maint !== '') {
    const m = Math.round(Number(body.maint))
    if (!Number.isFinite(m) || m < 0 || m > 50000) {
      return { error: 'Management fee must be between 0 and RM 50,000' }
    }
    maint = m
  }
  return {
    value: {
      projectId,
      sqft,
      buyPrice,
      buyDate: buyDate || new Date().toISOString().slice(0, 7),
      ltv,
      rent,
      maint,
    },
  }
}

function validateAlerts(raw, prev) {
  const area = clean(raw?.area ?? prev.area, 60) || DEFAULT_ALERTS.area
  const maxPrice = Math.round(Number(raw?.maxPrice ?? prev.maxPrice))
  const minYield = Number(raw?.minYield ?? prev.minYield)
  return {
    area,
    maxPrice: Number.isFinite(maxPrice) && maxPrice >= 100000 && maxPrice <= 10000000 ? maxPrice : prev.maxPrice,
    minYield: Number.isFinite(minYield) && minYield >= 0 && minYield <= 20 ? Math.round(minYield * 10) / 10 : prev.minYield,
    push: Boolean(raw?.push ?? prev.push),
    email: Boolean(raw?.email ?? prev.email),
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')

  if (!storeReady()) {
    return res.status(503).json({ error: 'Storage is not configured' })
  }

  const user = getSession(req)
  if (!user) {
    return res.status(401).json({ error: 'Sign in required' })
  }

  const blobPath = userBlobPath(user.sub)

  try {
    const data = normalizeStore(await getJSON(blobPath))

    if (req.method === 'GET') {
      return res.status(200).json({
        holdings: data.holdings,
        alerts: data.alerts,
        updatedAt: data.updatedAt,
      })
    }

    if (req.method === 'POST') {
      const body = await readBody(req, 32 * 1024)
      if (body?.__tooLarge) return res.status(413).json({ error: 'Payload too large' })
      if (data.holdings.length >= MAX_HOLDINGS) {
        return res.status(400).json({ error: 'Maximum holdings reached' })
      }
      const checked = validateHoldingInput(body)
      if (checked.error) return res.status(400).json({ error: checked.error })
      const now = new Date().toISOString()
      const holding = {
        id: 'h_' + randomBytes(8).toString('hex'),
        ...checked.value,
        createdAt: now,
        updatedAt: now,
      }
      const next = {
        ...data,
        updatedAt: now,
        holdings: [...data.holdings, holding],
      }
      await putJSON(blobPath, next)
      return res.status(201).json({ holding, holdings: next.holdings })
    }

    if (req.method === 'PATCH') {
      const body = await readBody(req, 32 * 1024)
      if (body?.__tooLarge) return res.status(413).json({ error: 'Payload too large' })
      const now = new Date().toISOString()

      if (body?.alerts && typeof body.alerts === 'object') {
        const nextAlerts = validateAlerts(body.alerts, data.alerts)
        const next = { ...data, updatedAt: now, alerts: nextAlerts }
        await putJSON(blobPath, next)
        return res.status(200).json({ alerts: nextAlerts })
      }

      const id = clean(body?.id, 40)
      if (!id) return res.status(400).json({ error: 'Missing holding id' })
      const idx = data.holdings.findIndex(h => h.id === id)
      if (idx === -1) return res.status(404).json({ error: 'Holding not found' })
      const checked = validateHoldingInput({ ...data.holdings[idx], ...body })
      if (checked.error) return res.status(400).json({ error: checked.error })
      const updated = {
        ...data.holdings[idx],
        ...checked.value,
        updatedAt: now,
      }
      const holdings = data.holdings.slice()
      holdings[idx] = updated
      const next = { ...data, updatedAt: now, holdings }
      await putJSON(blobPath, next)
      return res.status(200).json({ holding: updated, holdings })
    }

    if (req.method === 'DELETE') {
      const q = queryOf(req)
      const body = await readBody(req, 8 * 1024)
      const id = clean(q?.id || body?.id, 40)
      if (!id) return res.status(400).json({ error: 'Missing holding id' })
      const holdings = data.holdings.filter(h => h.id !== id)
      if (holdings.length === data.holdings.length) {
        return res.status(404).json({ error: 'Holding not found' })
      }
      const next = { ...data, updatedAt: new Date().toISOString(), holdings }
      await putJSON(blobPath, next)
      return res.status(200).json({ holdings })
    }

    return res.status(405).json({ error: 'Method not allowed' })
  } catch (e) {
    console.error('[api/portfolio]', e)
    return res.status(500).json({ error: 'Server storage error' })
  }
}
