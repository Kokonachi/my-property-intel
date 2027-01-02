// One money format for the whole site: the full amount on detail pages, the short form in lists and on pins.
export const fmtRM = v => 'RM' + Math.round(v).toLocaleString('en-MY')
/** RM666k, RM1.63m. Lists, map pins and filters only. */
export const fmtRMk = v => {
  if (v == null) return null
  if (v >= 999500) return `RM${Number((v / 1e6).toFixed(v >= 1e7 ? 1 : 2))}m`
  return `RM${Math.round(v / 1000)}k`
}
