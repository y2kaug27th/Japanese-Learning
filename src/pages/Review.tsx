import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import type { Grade } from 'ts-fsrs'
import { DeckGate } from '../components/DeckGate'
import { Flashcard } from '../components/Flashcard'
import { PageTitle } from '../components/ui'
import { db, getSettings, type Card, type Settings } from '../db/db'
import { play } from '../features/deck'
import { fmtInterval } from '../features/format'
import { announce } from '../features/live'
import { answer, dayStart, LEECH, loadQueue, makeStats, preview, setAside, undo, type Queue } from '../features/review'

export function Review() { return <><PageTitle title="單字複習" className="sr" /><DeckGate><Session /></DeckGate></> }

const LABELS = ['重來', '困難', '良好', '簡單']
function Session() {
  const [q, setQ] = useState<Queue>()
  const [settings, setSettings] = useState<Settings>()
  const [done, setDone] = useState(0)
  const [undoable, setUndoable] = useState(false)
  const [next, setNext] = useState<Record<Grade, Card> | null>(null)
  const [error, setError] = useState('')
  const [sum, setSum] = useState<{ n: number; ok: number; tomorrow: number }>()
  const shown = useRef(0), busy = useRef(false)
  const ans = useRef<HTMLDivElement>(null), flipBtn = useRef<HTMLButtonElement>(null)
  const item = q?.items[0]

  const load = useCallback(async (focusId?: string) => {
    const s = await getSettings()
    const queue = await loadQueue()
    if (focusId) { // 復原後先顯示剛才那張
      const i = queue.items.findIndex((x) => `${x.word.id}:${x.dir}` === focusId)
      if (i > 0) queue.items.unshift(...queue.items.splice(i, 1))
    }
    const last = await db.reviews.orderBy('id').last()
    setUndoable(!!last && last.ts >= dayStart(Date.now()))
    if (!queue.items.length) {
      const today = await db.reviews.where('ts').aboveOrEqual(dayStart(Date.now())).toArray()
      const st = makeStats(await db.cards.toArray(), [], Date.now())
      setSum({ n: today.length, ok: today.filter((r) => r.rating > 1).length, tomorrow: st.forecast[0].n + st.forecast[1].n }) // 今天延後的也算進明天
    }
    setSettings(s); setQ(queue); setNext(null); shown.current = Date.now()
  }, [])
  useEffect(() => { void load(); void navigator.storage?.persist?.() }, [load])

  const flip = useCallback(() => {
    if (!item || !settings || next) return
    setNext(preview(item, settings.retention, Date.now()))
    if (settings.autoplay && item.word.audio) play(item.word.audio).catch((e: Error) => announce(e.message))
    setTimeout(() => ans.current?.focus({ preventScroll: true }))
  }, [item, settings, next])

  /** 一次只處理一個動作，避免連按重複寫入 */
  const act = useCallback(async (fn: () => Promise<string | void | null>) => {
    if (busy.current) return
    busy.current = true; setError('')
    try { await load((await fn()) ?? undefined); setTimeout(() => flipBtn.current?.focus({ preventScroll: true })); scrollTo(0, 0) }
    catch { setError('無法儲存這次評分。確認瀏覽器還有儲存空間後再試一次。') }
    busy.current = false
  }, [load])
  const rate = useCallback((g: Grade) => {
    if (!item || !next) return
    void act(async () => { await answer(item, g, next[g], Date.now() - shown.current); setDone((n) => n + 1) })
  }, [item, next, act])
  const back = () => act(async () => { const id = await undo(); if (id) { setDone((n) => Math.max(0, n - 1)); announce('已復原上一張') } return id })

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || t.closest('input,select,dialog')) return
      if (e.key === ' ' && !next && !t.closest('button,a')) { e.preventDefault(); flip() }
      else if (next && '1234'.includes(e.key)) rate(+e.key as Grade)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [next, flip, rate])

  if (!q || !settings) return null
  const undoBtn = <button type="button" className="btn" disabled={!undoable} onClick={back}>復原上一張</button>
  if (!item) return (
    <div className="rev"><div className="state"><h2>今天複習完了</h2>
      <p className="num">{sum?.n ? `今天評分 ${sum.n} 次，答對 ${sum.ok} 次。` : ''}明天有 {sum?.tomorrow ?? 0} 張到期。{q.paused && '到期卡片較多，今天暫停新字。'}</p>
      <Link className="btn" to="/topics">瀏覽主題</Link><Link className="btn" to="/practice">自由練習</Link>{undoable && undoBtn}</div></div>
  )
  const total = done + q.items.length
  const now = Date.now()
  return (
    <div className="rev">
      <div className="revtop"><p className="num"><strong>第 {done + 1} 張</strong>，共 {total} 張{!item.card && <> <span className="tag">新字</span></>}</p>{undoBtn}</div>
      <progress max={total} value={done} aria-label="複習進度" />
      {error && <p role="alert" className="notice">{error}</p>}
      <Flashcard key={`${item.word.id}:${item.dir}:${done}`} word={item.word} dir={item.dir} flipped={!!next} leech={(item.card?.lapses ?? 0) >= LEECH} answerRef={ans} />
      <div className="dock">
        {next ? <div className="rate" role="group" aria-label="記得多少">{LABELS.map((l, i) => (
          <button key={l} type="button" className="btn" onClick={() => rate((i + 1) as Grade)}>{l}<small className="num">{fmtInterval(next[(i + 1) as Grade].due - now)}</small></button>))}</div>
          : <button type="button" className="btn primary full" ref={flipBtn} onClick={flip}>顯示答案</button>}
        <p className="small muted keys" style={{ marginBlockStart: '.75rem', textAlign: 'center' }}>{next ? <><kbd>1</kbd> 到 <kbd>4</kbd> 評分</> : <><kbd>空白鍵</kbd> 顯示答案</>}</p>
      </div>
      <div className="btns" style={{ justifyContent: 'center' }}>
        <button type="button" className="linkbtn" onClick={() => act(async () => { await setAside(item, 'bury'); announce('今天不再出現這張') })}>今天跳過</button>
        <button type="button" className="linkbtn" onClick={() => act(async () => { await setAside(item, 'suspend'); announce('已暫停這張，可在紀錄頁恢復') })}>暫停這張</button>
      </div>
    </div>
  )
}
