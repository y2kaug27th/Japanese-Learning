import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { DeckGate } from '../components/DeckGate'
import { Flashcard } from '../components/Flashcard'
import { PageTitle, Seg } from '../components/ui'
import { db, type Word } from '../db/db'

const SCOPES = ['學過的', '我的單字', 'N5', 'N4', 'N3'] as const
type Scope = (typeof SCOPES)[number]
export function Practice() {
  return <><PageTitle title="自由練習" /><p className="muted">隨機抽 20 個字，不會影響複習排程。</p><DeckGate><Run /></DeckGate></>
}
function Run() {
  const [scope, setScope] = useState<Scope>('學過的')
  const [round, setRound] = useState(0)
  const [list, setList] = useState<Word[]>()
  const [i, setI] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const ans = useRef<HTMLDivElement>(null), btn = useRef<HTMLButtonElement>(null)
  const mine = useLiveQuery(() => db.mine.count())
  useEffect(() => {
    let live = true
    void (async () => {
      const ids = scope === '學過的' ? new Set((await db.cards.filter((c) => c.state > 0).toArray()).map((c) => c.wordId))
        : scope === '我的單字' ? new Set((await db.mine.toArray()).map((m) => m.wordId)) : null
      const pool = await db.words.filter((w) => (ids ? ids.has(w.id) : 'N' + w.level === scope && !w.retired)).toArray()
      for (let k = pool.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [pool[k], pool[j]] = [pool[j], pool[k]] }
      if (live) { setList(pool.slice(0, 20)); setI(0); setFlipped(false) }
    })()
    return () => { live = false }
  }, [scope, round, mine])
  const step = () => {
    if (!flipped) { setFlipped(true); setTimeout(() => ans.current?.focus({ preventScroll: true })) }
    else { setFlipped(false); setI(i + 1); setTimeout(() => btn.current?.focus({ preventScroll: true })) }
  }
  const w = list?.[i]
  return <>
    <div className="tools"><Seg label="範圍" options={SCOPES} value={scope} onChange={setScope} /></div>
    <div className="rev">
      {list && !list.length && <div className="state"><h2>這個範圍還沒有單字</h2><p>選擇其他範圍，或先複習一些新字。</p><Link className="btn" to="/review">開始複習</Link></div>}
      {list && list.length > 0 && !w && <div className="state"><h2>練習完了</h2><p className="num">看了 {list.length} 個字。</p><button type="button" className="btn primary" onClick={() => setRound(round + 1)}>再抽一次</button></div>}
      {w && <><p className="num" style={{ marginBlockEnd: '1rem' }}><strong>第 {i + 1} 個</strong>，共 {list!.length} 個</p>
        <Flashcard key={w.id} word={w} dir="r" flipped={flipped} answerRef={ans} />
        <div className="dock"><button type="button" ref={btn} className="btn primary full" onClick={step}>{flipped ? '下一個' : '顯示答案'}</button></div></>}
    </div>
  </>
}
