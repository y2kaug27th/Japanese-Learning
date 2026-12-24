import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Progress } from '../components/DeckGate'
import { PageTitle, Seg } from '../components/ui'
import { db, getMeta, getSettings, saveSettings, type Level, type Settings, type Word } from '../db/db'
import { applyDeck, diffDeck, downloadDeck, latestTag, type DeckDiff } from '../features/deck'

function NumField({ k, label, hint, min, max, unit, value }: { k: keyof Settings; label: string; hint: string; min: number; max: number; unit: string; value: number }) {
  const [v, setV] = useState(String(value))
  const ok = /^\d+$/.test(v) && +v >= min && +v <= max
  return <div><label className="lab" htmlFor={k}>{label}</label>
    <input id={k} type="number" inputMode="numeric" min={min} max={max} value={v} aria-invalid={!ok} aria-describedby={k + '-h'}
      onChange={(e) => { const x = e.target.value; setV(x); if (/^\d+$/.test(x) && +x >= min && +x <= max) void saveSettings({ [k]: +x }) }} /> {unit}
    <p className="hint" id={k + '-h'}>{ok ? hint : `請輸入 ${min} 到 ${max} 的整數。目前仍使用 ${value}。`}</p></div>
}
const THEMES = ['跟隨系統', '淺色', '深色'] as const

export function SettingsPage() {
  const s = useLiveQuery(() => getSettings())
  const [theme, setTheme] = useState<(typeof THEMES)[number]>(localStorage.theme === 'dark' ? '深色' : localStorage.theme === 'light' ? '淺色' : '跟隨系統')
  if (!s) return null
  return <>
    <PageTitle title="設定" /><p className="muted">變更後立即儲存。</p>
    <div className="cols" style={{ marginBlockStart: '1.5rem' }}>
      <section><h2>單字卡</h2><div className="fields">
        <NumField k="newPerDay" label="每天新字" min={0} max={200} unit="個" value={s.newPerDay} hint="設為 0 會暫停新字。每天 10 個，大約一年學完 N5–N3。" />
        <NumField k="retention" label="目標記得率" min={80} max={97} unit="%" value={s.retention} hint="調高會記得更牢，但每天要複習的卡片也會增加。" />
        <NumField k="pauseAt" label="到期超過多少張就暫停新字" min={10} max={1000} unit="張" value={s.pauseAt} hint="避免卡片堆積，隔天會重新計算。" />
        <div><Seg label="新字從哪一級開始" options={['N5', 'N4', 'N3']} value={('N' + s.startLevel) as 'N5'} onChange={(v) => void saveSettings({ startLevel: +v[1] as Level })} />
          <p className="hint">較簡單的級別會略過。加入我的單字的字不受影響。</p></div>
        <div><label className="switch"><input type="checkbox" checked={s.reverse} onChange={(e) => void saveSettings({ reverse: e.target.checked })} />加入中→日卡片</label>
          <p className="hint">看中文回想日文。日→中學會後才會出現，也算在每天新字裡。</p></div>
        <div><label className="switch"><input type="checkbox" checked={s.autoplay} onChange={(e) => void saveSettings({ autoplay: e.target.checked })} />顯示答案時播放發音</label></div>
      </div></section>
      <div className="stack">
        <section><h2>顏色</h2><div style={{ marginBlockStart: '1rem' }}><Seg label="顏色模式" options={THEMES} value={theme} onChange={(v) => {
          setTheme(v)
          if (v === '跟隨系統') { localStorage.removeItem('theme'); delete document.documentElement.dataset.theme }
          else { localStorage.theme = v === '深色' ? 'dark' : 'light'; document.documentElement.dataset.theme = localStorage.theme }
        }} /></div></section>
        <DeckUpdate />
      </div>
    </div>
  </>
}

type Step = { k: 'idle' | 'checking' | 'latest' | 'done' } | { k: 'loading'; bytes: number } | { k: 'error'; msg: string } | { k: 'ready'; tag: string; words: Word[]; diff: DeckDiff }
function DeckUpdate() {
  const deck = useLiveQuery(async () => ({ tag: await getMeta('deckTag', ''), n: await db.words.count() }))
  const [st, setSt] = useState<Step>({ k: 'idle' })
  if (!deck) return null
  const run = async (fn: () => Promise<void>) => { try { await fn() } catch (e) { setSt({ k: 'error', msg: (e as Error).message }) } }
  const check = () => run(async () => {
    setSt({ k: 'checking' })
    const tag = await latestTag()
    if (tag === deck.tag) return setSt({ k: 'latest' })
    const words = await downloadDeck(tag, (bytes) => setSt({ k: 'loading', bytes }))
    setSt({ k: 'ready', tag, words, diff: diffDeck(await db.words.toArray(), words) })
  })
  const names = (w: Word[]) => w.map((x) => `${x.w}（N${x.level}）`).join('、')
  return <section><h2>單字版本</h2>
    {!deck.n ? <p className="muted">還沒有下載單字。</p> : <>
      <p className="num">目前版本 {deck.tag}</p>
      <div role="status">
        {st.k === 'latest' && <p>已經是最新版本。</p>}{st.k === 'done' && <p>已更新單字。</p>}
        {st.k === 'loading' && <Progress bytes={st.bytes} />}
        {st.k === 'error' && <p className="notice" style={{ marginBlockStart: '.75rem' }}>{st.msg}</p>}
        {st.k === 'ready' && <div className="state" style={{ marginBlockStart: '1rem' }}>
          <h3>有新版單字 {st.tag}</h3>
          {st.diff.added.length + st.diff.removed.length + st.diff.replaced.length + st.diff.edited === 0 ? <p>N5–N3 的單字內容沒有變動，更新後只會改版本編號。</p>
            : <p className="num">新增 {st.diff.added.length} 字，移除 {st.diff.removed.length} 字，修改內容 {st.diff.edited} 字。移除的字若有進度或收藏，會繼續保留。</p>}
          {st.diff.replaced.length > 0 && <p className="num">{st.diff.replaced.length} 個編號換成別的字，這些字的進度會重新開始：{st.diff.replaced.map((r) => `${r.from.w}→${r.to.w}`).join('、')}</p>}
          {(st.diff.added.length > 0 || st.diff.removed.length > 0) && <details style={{ marginBlockStart: '.75rem' }}><summary>查看變更</summary>
            <p className="small"><strong>新增：</strong><span lang="ja">{names(st.diff.added) || '無'}</span></p><p className="small"><strong>移除：</strong><span lang="ja">{names(st.diff.removed) || '無'}</span></p></details>}
          <button type="button" className="btn primary" onClick={() => run(async () => { await applyDeck(st.words, st.tag); setSt({ k: 'done' }) })}>更新單字</button>
          <button type="button" className="btn" onClick={() => setSt({ k: 'idle' })}>先不更新</button>
        </div>}
      </div>
      {st.k !== 'ready' && <div className="btns"><button type="button" className="btn" disabled={st.k === 'checking' || st.k === 'loading'} onClick={check}>{st.k === 'checking' ? '檢查中…' : '檢查更新'}</button></div>}
    </>}
  </section>
}
