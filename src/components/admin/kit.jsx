// Shared pieces of the back office: icons, buttons, status chips, time and points wording.
import { Icon } from '../icons.jsx'
import { useLang } from '../../lib/i18n.jsx'
import { REAL } from '../../data/real.js'
import { LAUNCHES } from '../../data/launches.js'
import { projectKey } from '../../lib/agentApi.js'

const icon = (...paths) => p => <Icon {...p}>{paths.map((d, i) => <path key={i} d={d} />)}</Icon>
export const IcShield = icon('M12 3l7.5 2.8v5.7c0 4.6-3.1 7.8-7.5 9.5-4.4-1.7-7.5-4.9-7.5-9.5V5.8L12 3z', 'M8.8 12l2.3 2.3 4.2-4.4')
export const IcUsers = icon('M9 11.2a3.6 3.6 0 1 0 0-7.2 3.6 3.6 0 0 0 0 7.2z', 'M2.8 20c.3-3.4 2.8-5.4 6.2-5.4s5.9 2 6.2 5.4', 'M16 4.3a3.6 3.6 0 0 1 0 6.6', 'M18 14.9c1.9.7 3 2.5 3.2 5.1')
export const IcComment = icon('M5.5 4.5h13a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2H12l-4.5 3.5V17h-2a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2z', 'M8 9h8', 'M8 12.5h5')
export const IcCopy = icon('M9 8.5h9.5a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9.5a1 1 0 0 1 1-1z', 'M16 5.5v-.5a1 1 0 0 0-1-1H5.5a1 1 0 0 0-1 1v9.5a1 1 0 0 0 1 1H6')
export const IcCheck = icon('M5 12.5l4.5 4.5L19 7.5')
export const IcX = icon('M6 6l12 12', 'M18 6L6 18')
export const IcBack = icon('M14.5 5.5L8 12l6.5 6.5')
export const IcExternal = icon('M13.5 4.5h6v6', 'M19.5 4.5L11 13', 'M18 14v4.5a1 1 0 0 1-1 1H5.5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1H10')
export const IcSearch = icon('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13z', 'M15.5 15.5L20 20')
export const IcStar = ({ filled, ...p }) => <Icon {...p}><path d="M12 3.8l2.5 5.2 5.7.8-4.1 4 1 5.7-5.1-2.7-5.1 2.7 1-5.7-4.1-4 5.7-.8L12 3.8z" fill={filled ? 'currentColor' : 'none'} /></Icon>
export const IcEye = icon('M2.8 12S6 5.8 12 5.8 21.2 12 21.2 12 18 18.2 12 18.2 2.8 12 2.8 12z', 'M12 14.7a2.7 2.7 0 1 0 0-5.4 2.7 2.7 0 0 0 0 5.4z')
export const IcEyeOff = icon('M4 4l16 16', 'M9.8 6c.7-.15 1.4-.2 2.2-.2 6 0 9.2 6.2 9.2 6.2a15 15 0 0 1-2.5 3.3', 'M6.3 7.7A14.5 14.5 0 0 0 2.8 12S6 18.2 12 18.2c1.6 0 3-.4 4.2-1.1', 'M10.2 10.2a2.7 2.7 0 0 0 3.7 3.7')
export const IcRotate = icon('M19.5 12a7.5 7.5 0 1 1-2.4-5.5', 'M19.5 3.5v4.5H15')
export const IcLogout = icon('M10 4.5H6a1.5 1.5 0 0 0-1.5 1.5v12A1.5 1.5 0 0 0 6 19.5h4', 'M15 8l4 4-4 4', 'M19 12H9.5')
export const IcHome = icon('M4 11.5L12 4.5l8 7', 'M6 10v9.5h12V10', 'M10 19.5v-5h4v5')
export const IcThumb = icon('M7.5 11v8.5H4.5V11z', 'M7.5 11l3.7-7c1.5 0 2.4 1.1 2.1 2.5L12.7 9.5h5.2a1.8 1.8 0 0 1 1.8 2.2l-1.4 6.3a2 2 0 0 1-2 1.5H7.5')

const VARIANT = {
  primary: 'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800',
  neutral: 'bg-white text-slate-800 ring-1 ring-inset ring-slate-300 hover:bg-slate-50 active:bg-slate-100',
  danger: 'bg-white text-rose-700 ring-1 ring-inset ring-rose-300 hover:bg-rose-50 active:bg-rose-100',
  dangerSolid: 'bg-rose-700 text-white hover:bg-rose-800 active:bg-rose-900',
  quiet: 'text-slate-700 hover:bg-slate-100 active:bg-slate-200',
}
export const btn = (v = 'neutral', extra = '') =>
  `inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 h-11 lg:h-9 text-[14px] lg:text-[13px] font-medium transition-colors duration-150 disabled:opacity-50 disabled:pointer-events-none ${VARIANT[v]} ${extra}`
export const Btn = ({ v, className, ...p }) => <button type="button" {...p} className={btn(v, className)} />
export const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 text-[16px] lg:text-[14px] text-slate-900 placeholder:text-slate-500 hover:border-slate-400 focus:border-blue-600 outline-none'

export const STATUS = {
  pending: { zh: '待审核', en: 'Pending', cls: 'bg-amber-100 text-amber-900' },
  approved: { zh: '已通过', en: 'Approved', cls: 'bg-emerald-100 text-emerald-900' },
  rejected: { zh: '已拒绝', en: 'Rejected', cls: 'bg-rose-100 text-rose-900' },
  suspended: { zh: '已暂停', en: 'Suspended', cls: 'bg-slate-200 text-slate-800' },
}
export const chip = 'inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[12px] font-medium'
export function StatusChip({ status }) {
  const { L } = useLang()
  const s = STATUS[status] || STATUS.suspended
  return <span className={`${chip} ${s.cls}`}>{L(s)}</span>
}

const hoursSince = iso => { const ms = Date.now() - Date.parse(iso); return Number.isFinite(ms) ? Math.max(0, ms / 36e5) : null }
/** "3 小时" / "3 hours": how long since iso, without "ago". Empty when the date is missing. */
export function sinceText(iso, t) {
  const h = hoursSince(iso)
  if (h === null) return ''
  if (h < 1) { const m = Math.max(1, Math.floor(h * 60)); return t(`${m} 分钟`, `${m} min`) }
  if (h < 24) { const n = Math.floor(h); return t(`${n} 小时`, `${n} hour${n > 1 ? 's' : ''}`) }
  const d = Math.floor(h / 24)
  return t(`${d} 天`, `${d} day${d > 1 ? 's' : ''}`)
}
export const agoText = (iso, t) => { const s = sinceText(iso, t); return s && t(`${s}前`, `${s} ago`) }
export const dateText = (iso, lang) => {
  const d = new Date(iso || NaN)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString(lang === 'zh' ? 'zh-CN' : 'en-MY', { year: 'numeric', month: 'short', day: 'numeric' })
}

const PROJECTS = new Map([
  ...LAUNCHES.map(p => [projectKey('launch', p.id), { name: p.name, href: `#/launch/${encodeURIComponent(p.id)}` }]),
  ...REAL.map(p => [projectKey('property', p.id), { name: p.name, href: `#/property/${encodeURIComponent(p.id)}` }]),
])
/** Name and page of a comment's project key; an unknown key is shown as it is, without a link. */
export const projectOf = key => PROJECTS.get(key) || { name: String(key || ''), href: null }

/** One line of the points history in plain words. */
export function pointsReason(reason, t) {
  const i = String(reason).indexOf(':')
  const kind = i < 0 ? String(reason) : reason.slice(0, i)
  const rest = i < 0 ? '' : reason.slice(i + 1)
  const name = projectOf(rest).name
  switch (kind) {
    case 'review': return t(`发表评语：${name}`, `Comment on ${name}`)
    case 'helpful': return t(`有人点了 👍：${name}`, `👍 on your comment: ${name}`)
    case 'feature': return t(`被选为精选：${name}`, `Featured: ${name}`)
    case 'hide': return t(`评语被隐藏：${name}`, `Comment hidden: ${name}`)
    case 'unhide': return t(`评语恢复显示：${name}`, `Comment restored: ${name}`)
    case 'admin': return rest === 'manual' || rest === 'adjust' ? t('后台手动调整', 'Manual adjustment') : t(`后台调整：${rest}`, `Adjustment: ${rest}`)
    default: return String(reason)
  }
}
