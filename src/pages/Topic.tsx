import { MDXProvider } from '@mdx-js/react'
import { useLiveQuery } from 'dexie-react-hooks'
import type { MDXContent } from 'mdx/types'
import { createContext, isValidElement, lazy, Suspense, useContext, useEffect, useRef, useState, type LazyExoticComponent, type ReactNode } from 'react'
import { Link, useParams } from 'react-router'
import { Ja, Mixed } from '../components/Ja'
import { Jump, PageTitle, scrollToId } from '../components/ui'
import { Words } from '../components/words'
import { db, recordVisit } from '../db/db'
import { fmtAgo } from '../features/format'
import { AREAS, topicById, type Area } from '../features/topics'

const files = import.meta.glob<{ default: MDXContent }>('../../content/**/*.mdx')
const pages = new Map<string, LazyExoticComponent<MDXContent>>()
for (const [path, load] of Object.entries(files)) pages.set(path.split('/').pop()!.replace('.mdx', ''), lazy(load as never))

const Cover = createContext(false)
function Zh({ children }: { children: string }) {
  const cover = useContext(Cover)
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLParagraphElement>(null)
  useEffect(() => { setOpen(false) }, [cover])
  if (cover && !open) return <button type="button" className="cover" onClick={() => { setOpen(true); setTimeout(() => ref.current?.focus()) }}>顯示中譯</button>
  return <p ref={ref} tabIndex={-1}>{children}</p>
}
/** 例句 */
const Ex = ({ ja, zh }: { ja: string; zh: string }) => <div className="ex"><p className="ja"><Ja>{ja}</Ja></p><Zh>{zh}</Zh></div>
/** 錯誤示範與正確說法 */
const Fix = ({ bad, good, children }: { bad: string; good: string; children?: ReactNode }) => (
  <div className="ex">
    <p className="bad"><b>✕ 錯</b><Ja className="ja">{bad}</Ja></p><p className="good"><b>○ 對</b><Ja className="ja">{good}</Ja></p>{children}
  </div>
)
const text = (n: ReactNode): string => (typeof n === 'string' ? n : Array.isArray(n) ? n.map(text).join('') : isValidElement<{ children?: ReactNode }>(n) ? text(n.props.children) : '')
const components = {
  Ex, Fix, Words,
  code: ({ children }: { children?: ReactNode }) => <Ja>{text(children)}</Ja>,
  table: ({ children }: { children?: ReactNode }) => <div className="tw" tabIndex={0} role="region" aria-label="對照表"><table>{children}</table></div>,
  h2: ({ children }: { children?: ReactNode }) => <h2 tabIndex={-1} data-toc="">{children}</h2>,
}

export function TopicPage() {
  const { id = '' } = useParams()
  const topic = topicById(id)
  const Body = pages.get(id)
  const [furi, setFuri] = useState(localStorage.furi !== '0')
  const [cover, setCover] = useState(false)
  const [toc, setToc] = useState<{ id: string; label: string }[]>([])
  const article = useRef<HTMLElement>(null)
  const visits = useLiveQuery(() => db.visits.where('topicId').equals(id).sortBy('ts'), [id])

  useEffect(() => { if (Body) void recordVisit(id) }, [id, Body])

  if (!topic || !Body) return <>
    <PageTitle title={topic ? topic.title : '找不到這個主題'} />
    <p style={{ marginBlock: '.5rem 1rem' }}>{topic ? '這個主題還沒寫。' : '主題編號可能有誤。'}</p>
    <Link className="btn" to={'/topics/' + (topic?.id[0] ?? 'G')}>瀏覽主題</Link>
  </>
  const area = topic.id[0] as Area
  const before = visits?.at(-2)
  return (
    <div className="topic">
      <article key={id} data-topic={id} ref={article} className={furi ? '' : 'nofuri'}>
        <p className="small"><Link className="tap" to={'/topics/' + area}>{AREAS[area].name}</Link>› {topic.group}</p>
        <PageTitle title={topic.title}><Mixed>{topic.title}</Mixed></PageTitle>
        <p className="lead"><Mixed>{topic.desc}</Mixed></p>
        <p className="small muted num">{topic.level}{visits && visits.length > 0 && `，第 ${visits.length} 次查看`}{before && `，上次是${fmtAgo(before.ts)}`}</p>
        <div className="stickytools">
          <label className="switch"><input type="checkbox" checked={furi} onChange={(e) => { setFuri(e.target.checked); localStorage.furi = e.target.checked ? '1' : '0' }} />顯示假名</label>
          <label className="switch"><input type="checkbox" checked={cover} onChange={(e) => setCover(e.target.checked)} />遮住中譯</label>
        </div>
        <Jump items={toc} />
        <Suspense fallback={<p className="muted">載入中…</p>}>
          <Cover value={cover}><MDXProvider components={components as never}><Body /></MDXProvider></Cover>
          <Toc onReady={() => {
            const hs = [...(article.current?.querySelectorAll<HTMLElement>('[data-toc]') ?? [])]
            hs.forEach((h, i) => { h.id = 's' + i })
            setToc(hs.map((h) => ({ id: h.id, label: h.textContent ?? '' })))
          }} />
        </Suspense>
        <h2>來源與校對</h2>
        <p className="small muted">{topic.checked ? '內容已對照來源校對。' : '草稿：內容由 AI 撰寫，還沒有逐條對照來源。'}</p>
        {topic.sources.length > 0 && <ul className="small">{topic.sources.map((s) => {
          const m = s.match(/^(.*?)\s*(https?:\S+)$/)
          return <li key={s}>{m ? <a href={m[2]} target="_blank" rel="noreferrer">{m[1]}</a> : s}</li>
        })}</ul>}
      </article>
      <aside>
        <nav aria-label="本頁內容"><h2 style={{ fontSize: '1rem' }}>本頁內容</h2><div className="side" style={{ position: 'static' }}>
          {toc.map((x) => <a key={x.id} href={'#' + x.id} onClick={(e) => { e.preventDefault(); scrollToId(x.id) }}>{x.label}</a>)}</div></nav>
        {topic.related.length > 0 && <><h2 style={{ fontSize: '1rem', marginBlockStart: '2rem' }}>相關主題</h2>
          <ul className="small">{topic.related.map((r) => { const t = topicById(r)!; return <li key={r}>{t.written ? <Link className="tap" to={'/t/' + r}>{t.title}</Link> : <span className="tap muted">{t.title}（待撰寫）</span>}</li> })}</ul></>}
      </aside>
    </div>
  )
}
function Toc({ onReady }: { onReady: () => void }) {
  useEffect(onReady, [])
  return null
}
