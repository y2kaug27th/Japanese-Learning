import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router'
import { PageTitle, TopicRow } from '../components/ui'
import { db, getMeta } from '../db/db'
import { AREAS, topicById, topicsIn, type Area } from '../features/topics'
import { fmtNum } from '../features/format'
import { loadQueue } from '../features/review'

export async function lastVisits() {
  const m = new Map<string, number>()
  await db.visits.orderBy('ts').each((v) => { m.set(v.topicId, v.ts) })
  return [...m].filter(([id]) => topicById(id)).sort((a, b) => b[1] - a[1])
}
export async function needsBackup(now = Date.now()) {
  const last = await getMeta('lastExport', 0)
  const first = (await db.reviews.orderBy('id').first())?.ts
  return first !== undefined && now - Math.max(last, first) > 14 * 86_400_000
}

function Today() {
  const d = useLiveQuery(async () => {
    if (!(await db.words.count())) return null
    const q = await loadQueue()
    const recent = await db.reviews.orderBy('id').reverse().limit(200).toArray()
    const avg = recent.length >= 20 ? recent.reduce((a, r) => a + r.ms, 0) / recent.length : 15_000
    return { ...q, min: Math.max(1, Math.round((q.items.length * avg) / 60_000)) }
  })
  if (d === undefined) return <div className="today" style={{ minBlockSize: '7rem' }} />
  if (d === null) return <div className="today"><div><p className="big">開始練習單字</p><p className="muted">先下載 N5–N3 單字，只需要一次。</p></div><Link className="btn primary" to="/review">下載單字</Link></div>
  if (!d.items.length) return <div className="today"><div><p className="big">今天的單字卡複習完了</p><p className="muted">{d.paused ? '到期卡片較多，今天暫停新字。' : '可以回頭看看主題。'}</p></div><Link className="btn" to="/practice">自由練習</Link></div>
  return (
    <div className="today">
      <div><p className="big num">{fmtNum(d.items.length)} 張單字卡等你複習</p>
        <p className="muted num">到期 {fmtNum(d.due)} 張，新字 {d.fresh} 個，約 {d.min} 分鐘</p>
        {d.paused && <p className="small">到期卡片較多，今天暫停新字。</p>}</div>
      <Link className="btn primary" to="/review">開始複習</Link>
    </div>
  )
}

export function Home() {
  const visits = useLiveQuery(lastVisits)
  const remind = useLiveQuery(() => needsBackup())
  const old = visits?.filter(([, ts]) => Date.now() - ts > 14 * 86_400_000).reverse().slice(0, 4) ?? []
  const list = (v: [string, number][]) => <ul className="rows">{v.map(([id, ts]) => <TopicRow key={id} topic={topicById(id)!} seen={ts} />)}</ul>
  return <>
    <PageTitle title="首頁">今天想查什麼？</PageTitle>
    <Today />
    {remind && <div className="notice"><span>已經超過 14 天沒有備份。紀錄只存在這個瀏覽器。</span><Link className="btn" to="/log">前往備份</Link></div>}
    <h2>依主題瀏覽</h2>
    <div className="areas">{(Object.keys(AREAS) as Area[]).map((k) => {
      const all = topicsIn(k)
      return <Link key={k} to={'/topics/' + k}><strong>{AREAS[k].name}</strong><span className="muted small">{AREAS[k].desc}</span><br />
        <span className="small num">{all.length} 個主題，已寫 {all.filter((t) => t.written).length} 個</span></Link>
    })}</div>
    {visits && (visits.length ? <div className="cols"><section><h2>最近看過</h2>{list(visits.slice(0, 4))}</section>
      {old.length > 0 && <section><h2>很久沒看</h2>{list(old)}</section>}</div>
      : <section><h2>還沒有查看紀錄</h2><p className="muted">看過的主題會列在這裡，方便你回頭複習。</p></section>)}
  </>
}
