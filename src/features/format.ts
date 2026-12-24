import { dayStart } from './review'
const DAY = 86_400_000
export const fmtNum = (n: number) => new Intl.NumberFormat('zh-TW').format(n)
export const fmtMB = (b: number) => `${(b / 1e6).toFixed(1)} MB`
export const fmtDate = (ts: number) => new Intl.DateTimeFormat('zh-TW', { month: 'long', day: 'numeric' }).format(ts)
export function fmtAgo(ts: number, now = Date.now()) {
  const d = Math.round((dayStart(now) - dayStart(ts)) / DAY)
  return d <= 0 ? '今天' : d === 1 ? '昨天' : `${d} 天前`
}
export function fmtInterval(ms: number) {
  const m = Math.max(1, Math.round(ms / 60_000))
  if (m < 60) return `${m} 分鐘`
  if (m < 1440) return `${Math.round(m / 60)} 小時`
  const d = Math.round(m / 1440)
  if (d < 31) return `${d} 天`
  if (d < 365) return `${(d / 30.4).toFixed(1).replace(/\.0$/, '')} 個月`
  return `${(d / 365).toFixed(1).replace(/\.0$/, '')} 年`
}
