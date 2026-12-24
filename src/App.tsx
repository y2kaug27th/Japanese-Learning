import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { registerSW } from 'virtual:pwa-register'
import { Icon, PageTitle } from './components/ui'

const NAV = [['/', '首頁', 'home'], ['/topics', '主題', 'book'], ['/vocab', '單字', 'word'], ['/review', '複習', 'cards'], ['/log', '紀錄', 'clock']] as const

let update: ((reload?: boolean) => Promise<void>) | undefined

export function App() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const main = useRef<HTMLElement>(null)
  const first = useRef(true)
  const [stale, setStale] = useState(false)
  const [q, setQ] = useState('')

  useEffect(() => { update = registerSW({ onNeedRefresh: () => setStale(true) }) }, [])
  useEffect(() => {
    if (first.current) { first.current = false; return }
    sessionStorage.navigated = '1'
    scrollTo(0, 0)
  }, [pathname])

  const search = (e: FormEvent) => { e.preventDefault(); if (q.trim()) navigate('/search/' + encodeURIComponent(q.trim())) }
  return <>
    <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); main.current?.focus() }}>跳到主要內容</a>
    <header className="app"><div className="bar">
      <Link className="brand" to="/"><span>日文百科</span></Link>
      <nav className="main" aria-label="主要導覽">
        {NAV.map(([to, label, icon]) => {
          const on = to === '/' ? pathname === '/' : pathname.startsWith(to) || (to === '/topics' && pathname.startsWith('/t/'))
          return <Link key={to} to={to} aria-current={on ? 'page' : undefined}><Icon name={icon} />{label}</Link>
        })}
      </nav>
      <form className="search" role="search" onSubmit={search}>
        <label className="sr" htmlFor="q">搜尋主題和單字</label><Icon name="find" />
        <input id="q" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="例如：てしまう、被動" autoComplete="off" />
      </form>
      <NavLink className="gear" to="/settings" aria-label="設定"><Icon name="gear" /></NavLink>
    </div></header>
    <main id="main" ref={main} tabIndex={-1}>
      {stale && <div className="notice" role="status"><span>網站有新版本。更新不會影響你的紀錄。</span><button type="button" className="btn" onClick={() => update?.(true)}>更新網站</button></div>}
      <Outlet key={pathname} />
    </main>
    <div role="status" className="sr" id="live" />
  </>
}

export function RouteError() {
  return <main><PageTitle title="無法開啟這一頁" /><p style={{ marginBlock: '.5rem 1rem' }}>網址可能有誤，或網站剛更新過。重新整理後仍打不開，請回首頁。</p><a className="btn" href="#/" onClick={() => setTimeout(() => location.reload())}>回首頁</a></main>
}
