import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router'
import { Dialog, PageTitle, TopicRow } from '../components/ui'
import { clearProgress, db, getMeta, setMeta } from '../db/db'
import { makeBackup, parseBackup, restoreBackup, type Backup } from '../db/backup'
import { fmtAgo, fmtDate, fmtNum } from '../features/format'
import { makeStats } from '../features/review'
import { topicById } from '../features/topics'
import { lastVisits } from './Home'

export function Log() {
  const visits = useLiveQuery(lastVisits)
  const d = useLiveQuery(async () => {
    const [cards, reviews, lastExport] = await Promise.all([db.cards.toArray(), db.reviews.toArray(), getMeta('lastExport', 0)])
    const paused = cards.filter((c) => c.suspended)
    const words = await db.words.bulkGet(paused.map((c) => c.wordId))
    return { stats: makeStats(cards, reviews, Date.now()), cards: cards.length, reviews: reviews.length, lastExport, paused: paused.map((c, i) => ({ c, w: words[i] })) }
  })
  const [n, setN] = useState(30)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean }>()
  const [ask, setAsk] = useState<'clear' | Backup>()
  const file = useRef<HTMLInputElement>(null)

  const save = async () => {
    const b = await makeBackup()
    const url = URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' }))
    const a = document.createElement('a')
    const t = new Date(), p = (x: number) => String(x).padStart(2, '0')
    a.href = url; a.download = `日文百科備份-${t.getFullYear()}${p(t.getMonth() + 1)}${p(t.getDate())}.json`; a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
    await setMeta('lastExport', Date.now())
    setMsg({ text: '已匯出備份，請確認檔案在下載資料夾。' })
  }
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    try { setMsg(undefined); setAsk(parseBackup(await f.text())) } catch (err) { setMsg({ text: (err as Error).message, bad: true }) }
  }
  const confirm = async () => {
    const what = ask
    setAsk(undefined)
    try {
      if (what === 'clear') { await clearProgress(); setMsg({ text: '已清除複習進度。' }) }
      else if (what) { await restoreBackup(what); setMsg({ text: '已匯入備份。' }) }
    } catch { setMsg({ text: '沒有完成，原本的紀錄都還在。請重新整理後再試一次。', bad: true }) }
  }
  return <>
    <PageTitle title="紀錄" />
    <div className="cols" style={{ marginBlockStart: '1.5rem' }}>
      <section><h2>查看過的主題</h2>
        {visits && (visits.length ? <><ul className="rows">{visits.slice(0, n).map(([id, ts]) => <TopicRow key={id} topic={topicById(id)!} seen={ts} />)}</ul>
          {n < visits.length && <button type="button" className="btn full more" onClick={() => setN(n + 30)}>顯示更多主題</button>}</>
          : <><p className="muted">看過的主題會列在這裡，方便你回頭複習。</p><Link className="btn more" to="/topics">瀏覽主題</Link></>)}
      </section>
      {d && <section className="stack">
        <div><h2>單字複習</h2>
          <p className="muted small num">學過 {fmtNum(d.stats.learned)} 個字{d.stats.rate !== null && `，近 30 天答對率 ${d.stats.rate}%`}</p>
          <table style={{ minInlineSize: 0, marginBlockStart: '.75rem' }}><thead><tr><th scope="col">日期</th><th scope="col">到期卡片</th></tr></thead>
            <tbody className="num">{d.stats.forecast.map((f, i) => <tr key={f.ts}><td>{['今天', '明天'][i] ?? fmtDate(f.ts)}</td><td>{f.n} 張</td></tr>)}</tbody></table></div>
        {d.paused.length > 0 && <div><h2>暫停的卡片</h2><ul className="rows">{d.paused.map(({ c, w }) => <li key={c.id} className="row"><span><span lang="ja">{w?.w ?? '（單字未下載）'}</span> <span className="small muted">{w?.zh}{c.dir === 'p' && '，中→日'}</span></span>
          <button type="button" className="btn" aria-label={`恢復 ${w?.w ?? ''}`} onClick={() => db.cards.update(c.id, { suspended: undefined })}>恢復</button></li>)}</ul></div>}
        <div><h2>備份</h2><p>紀錄只存在這個瀏覽器。清除網站資料或換網址前，先匯出備份。</p>
          <p className="muted small num">{d.lastExport ? `上次匯出：${fmtAgo(d.lastExport)}` : '還沒有匯出過。'}</p>
          <div className="btns"><button type="button" className="btn" onClick={save}>匯出備份</button><button type="button" className="btn" onClick={() => file.current?.click()}>匯入備份…</button>
            <input ref={file} type="file" accept=".json,application/json" hidden aria-label="選擇備份檔" onChange={pick} /></div>
          <div role="status">{msg && <p className="notice" style={{ marginBlock: '1rem 0' }}>{msg.bad && <strong>無法匯入</strong>}{msg.text}</p>}</div></div>
        <div><h2>清除資料</h2><button type="button" className="btn" style={{ marginBlockStart: '.75rem', color: 'var(--danger-text)' }} disabled={!d.cards && !d.reviews} onClick={() => setAsk('clear')}>清除複習進度…</button></div>
      </section>}
    </div>
    {ask === 'clear' && d && <Dialog title="清除所有複習進度" confirm="清除複習進度" danger onConfirm={confirm} onClose={() => setAsk(undefined)}>
      <p className="num">{fmtNum(d.cards)} 張卡片的進度和 {fmtNum(d.reviews)} 筆評分紀錄會被刪除，無法復原。主題查看紀錄和我的單字會保留。</p></Dialog>}
    {ask && ask !== 'clear' && d && <Dialog title="以備份取代目前紀錄" confirm="匯入並取代" danger={d.reviews > 0} onConfirm={confirm} onClose={() => setAsk(undefined)}>
      <p className="num">備份日期 {new Intl.DateTimeFormat('zh-TW', { dateStyle: 'long' }).format(new Date(ask.exportedAt))}，有 {fmtNum(ask.cards.length)} 張卡片、{fmtNum(ask.reviews.length)} 筆評分。</p>
      <p className="num">目前的 {fmtNum(d.cards)} 張卡片、{fmtNum(d.reviews)} 筆評分、查看紀錄和設定會被取代，無法復原。</p></Dialog>}
  </>
}
