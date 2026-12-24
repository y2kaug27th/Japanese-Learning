import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { Jump, PageTitle, scrollToId, Seg, TopicRow } from '../components/ui'
import { announce } from '../features/live'
import { AREAS, inLevel, LEVELS, topicsIn, type Area, type LevelFilter } from '../features/topics'
import { lastVisits } from './Home'

export function Topics() {
  const p = useParams().area
  const area: Area = p && p in AREAS ? (p as Area) : 'G'
  const [params, setParams] = useSearchParams()
  const lv = (LEVELS as readonly string[]).includes(params.get('level') ?? '') ? (params.get('level') as LevelFilter) : '全部'
  const only = params.get('written') === '1'
  const set = (k: string, v: string | null) => { const n = new URLSearchParams(params); v ? n.set(k, v) : n.delete(k); setParams(n, { replace: true }) }
  const seen = useLiveQuery(async () => new Map(await lastVisits()), [], new Map<string, number>())
  const list = topicsIn(area).filter((t) => inLevel(t.level, lv) && (!only || t.written))
  const groups = useMemo(() => [...new Set(topicsIn(area).map((t) => t.group))], [area])
  const jump = groups.map((g, i) => ({ id: 'g' + i, label: g })).filter((g) => list.some((t) => t.group === g.label))
  return <>
    <PageTitle title={AREAS[area].name} /><p className="muted">{AREAS[area].desc}</p>
    <div className="tools">
      <Seg label="級別" options={LEVELS} value={lv} onChange={(v) => { set('level', v === '全部' ? null : v); announce('已套用級別：' + v) }} />
      <label className="switch"><input type="checkbox" checked={only} onChange={(e) => set('written', e.target.checked ? '1' : null)} />只看已寫好的</label>
      <p className="num muted">{list.length} 個主題</p>
    </div>
    <Jump items={jump} />
    <div className="browse">
      <nav className="side" aria-label="主題分類">
        {(Object.keys(AREAS) as Area[]).map((k) => <Link key={k} to={`/topics/${k}`} aria-current={k === area ? 'page' : undefined}><span>{AREAS[k].name}</span><span className="num muted">{topicsIn(k).length}</span></Link>)}
        <div className="subs" style={{ marginBlockStart: '1.5rem' }}><p className="small muted">本區段落</p>
          {jump.map((g) => <a key={g.id} href={'#' + g.id} onClick={(e) => { e.preventDefault(); scrollToId(g.id) }}>{g.label}</a>)}</div>
      </nav>
      <div>
        {jump.map((g) => <section key={g.id} className="grp" id={g.id} tabIndex={-1}><h2>{g.label}</h2>
          <ul className="rows">{list.filter((t) => t.group === g.label).map((t) => <TopicRow key={t.id} topic={t} seen={seen.get(t.id)} />)}</ul></section>)}
        {!list.length && <div className="state"><h2>沒有符合的主題</h2><p>這個級別還沒有寫好的主題。</p><button type="button" className="btn" onClick={() => setParams({}, { replace: true })}>清除篩選</button></div>}
      </div>
    </div>
  </>
}
