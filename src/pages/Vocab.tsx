import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { DeckGate } from '../components/DeckGate'
import { PageTitle, Seg } from '../components/ui'
import { useMine, WordRow } from '../components/words'
import { db, getMeta } from '../db/db'
import { REPO } from '../features/deck'
import { fmtNum } from '../features/format'
import { POS_FILTERS } from '../features/parseDeck'
import { LEVELS, type LevelFilter } from '../features/topics'

const PAGE = 60
export function Vocab() {
  return <><PageTitle title="單字" /><DeckGate><List /></DeckGate></>
}
function List() {
  const words = useLiveQuery(async () => (await db.words.toArray()).sort((a, b) => b.level - a.level || a.ord - b.ord))
  const tag = useLiveQuery(() => getMeta('deckTag', ''))
  const mine = useMine()
  const [lv, setLv] = useState<LevelFilter>('全部')
  const [scope, setScope] = useState<'全部單字' | '我的單字'>('全部單字')
  const [pos, setPos] = useState('')
  const [n, setN] = useState(PAGE)
  const list = useMemo(() => (words ?? []).filter((w) => (lv === '全部' || 'N' + w.level === lv) && (!pos || POS_FILTERS[pos].test(w.pos)) && (scope === '我的單字' ? mine.has(w.id) : !w.retired)), [words, lv, pos, scope, mine])
  if (!words) return null
  return <>
    <p className="muted num" role="status">{fmtNum(list.length)} 個單字</p>
    <div className="tools">
      <Seg label="級別" options={LEVELS} value={lv} onChange={(v) => { setLv(v); setN(PAGE) }} />
      <Seg label="範圍" options={['全部單字', '我的單字']} value={scope} onChange={(v) => { setScope(v); setN(PAGE) }} />
      <div><label className="lab" htmlFor="pos">詞性</label><select id="pos" className="sel" value={pos} onChange={(e) => { setPos(e.target.value); setN(PAGE) }}>
        <option value="">全部詞性</option>{Object.keys(POS_FILTERS).map((k) => <option key={k}>{k}</option>)}</select></div>
      <Link className="btn" to="/practice">自由練習</Link>
    </div>
    {list.length ? <ul className="rows">{list.slice(0, n).map((w) => <WordRow key={w.id} word={w} mine={mine.has(w.id)} />)}</ul>
      : <div className="state">{scope === '我的單字' && !mine.size ? <><h2>還沒有加入單字</h2><p>按單字旁的加號，會優先排進新字。</p><button type="button" className="btn" onClick={() => setScope('全部單字')}>瀏覽全部單字</button></>
        : <><h2>沒有符合的單字</h2><p>換一個級別或詞性試試。</p><button type="button" className="btn" onClick={() => { setLv('全部'); setPos('') }}>清除篩選</button></>}</div>}
    {n < list.length && <button type="button" className="btn full more" onClick={() => setN(n + PAGE)}>再顯示 {Math.min(PAGE, list.length - n)} 個</button>}
    <p className="small muted" style={{ marginBlockStart: '2rem' }}>單字資料：<a href={`https://github.com/${REPO}`}>egg rolls JLPT 牌組</a>，CC BY-NC 4.0，版本 {tag}</p>
  </>
}
