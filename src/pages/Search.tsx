import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { PageTitle, TopicRow } from '../components/ui'
import { useMine, WordRow } from '../components/words'
import { db } from '../db/db'
import { searchTopics, searchWords } from '../features/topics'

export function Search() {
  const { q = '' } = useParams()
  const [text, setText] = useState<Record<string, string>>()
  const words = useLiveQuery(() => db.words.toArray())
  const mine = useMine()
  const [n, setN] = useState(20)
  useEffect(() => { import('virtual:topic-text').then((m) => setText(m.default), () => setText({})) }, [])
  const topics = useMemo(() => (text ? searchTopics(q, text) : []), [q, text])
  const found = useMemo(() => searchWords(q, words ?? []), [q, words])
  const ready = text && words
  return <>
    <PageTitle title={'搜尋：' + q}>「<bdi>{q}</bdi>」的搜尋結果</PageTitle>
    <p className="muted num" role="status">{ready ? `${topics.length} 個主題，${found.length} 個單字` : ''}</p>
    {ready && !topics.length && !found.length && <div className="state" style={{ marginBlockStart: '1.5rem' }}><h2>找不到符合的內容</h2><p>試試較短的關鍵字，或用假名、中文說明搜尋。</p><Link className="btn" to="/topics">瀏覽主題</Link></div>}
    {topics.length > 0 && <section style={{ marginBlockStart: '1.5rem' }}><h2>主題</h2><ul className="rows">{topics.map((t) => <TopicRow key={t.id} topic={t} />)}</ul></section>}
    {found.length > 0 && <section style={{ marginBlockStart: '2.5rem' }}><h2>單字</h2><ul className="rows">{found.slice(0, n).map((w) => <WordRow key={w.id} word={w} mine={mine.has(w.id)} />)}</ul>
      {n < found.length && <button type="button" className="btn full more" onClick={() => setN(n + 40)}>顯示更多單字</button>}</section>}
    {words?.length === 0 && <p className="small muted" style={{ marginBlockStart: '2rem' }}>還沒有下載單字，所以只搜尋主題。<Link to="/vocab">前往下載單字</Link></p>}
  </>
}
