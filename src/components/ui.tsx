import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router'
import { fmtAgo } from '../features/format'
import type { Topic } from '../features/topics'
import { Mixed } from './Ja'

const PATHS = {
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  book: 'M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14',
  word: 'M4 5h16M4 12h16M4 19h10',
  cards: 'M6 8h9a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM8 4h10a2 2 0 0 1 2 2v10',
  clock: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM12 7v5l3 2',
  find: 'M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM20 20l-4.500-4.500',
  snd: 'M4 10v4h3l5 4V6L7 10zM16 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11',
  plus: 'M12 5v14M5 12h14', ok: 'M5 12l5 5 9-10',
  gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM8 15a2 2 0 1 0 0 4 2 2 0 0 0 0-4z',
}
export const Icon = ({ name }: { name: keyof typeof PATHS }) => <svg className="i" viewBox="0 0 24 24" aria-hidden="true"><path d={PATHS[name]} /></svg>

/** 設定分頁標題，並在換頁後把焦點移到主標題 */
export function PageTitle({ title, children, className }: { title: string; children?: ReactNode; className?: string }) {
  const ref = useRef<HTMLHeadingElement>(null)
  useEffect(() => { document.title = title + '｜日文百科' }, [title])
  useEffect(() => { if (sessionStorage.navigated) ref.current?.focus({ preventScroll: true }) }, [])
  return <h1 ref={ref} tabIndex={-1} className={className}>{children ?? title}</h1>
}

export function Seg<T extends string>({ label, options, value, onChange }: { label: string; options: readonly T[]; value: T; onChange: (v: T) => void }) {
  return (
    <div>
      <span className="lab" aria-hidden="true">{label}</span>
      <div role="group" aria-label={label} className="seg">
        {options.map((o) => <button key={o} type="button" aria-pressed={o === value} onClick={() => onChange(o)}>{o}</button>)}
      </div>
    </div>
  )
}

export function TopicRow({ topic: t, seen }: { topic: Topic; seen?: number }) {
  const body = <>
    <span className="t"><Mixed>{t.title}</Mixed></span><span className="m">{t.level}</span>
    <span className="g"><Mixed>{t.desc}</Mixed></span><span className="m">{seen ? fmtAgo(seen) + '看過' : t.written ? '' : '待撰寫'}</span>
  </>
  return <li>{t.written ? <Link className="row" to={'/t/' + t.id}>{body}</Link> : <div className="row todo">{body}</div>}</li>
}

export function Dialog({ title, children, confirm, danger, onConfirm, onClose }: {
  title: string; children: ReactNode; confirm: string; danger?: boolean; onConfirm: () => void; onClose: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null
    ref.current?.showModal()
    return () => opener?.focus()
  }, [])
  return (
    <dialog ref={ref} aria-labelledby="dlg-t" onClose={onClose}>
      <h2 id="dlg-t">{title}</h2>
      <div style={{ marginBlockStart: '.5rem' }}>{children}</div>
      <div className="acts">
        <button type="button" className="btn" autoFocus onClick={onClose}>取消</button>
        <button type="button" className={'btn ' + (danger ? 'danger' : 'primary')} onClick={onConfirm}>{confirm}</button>
      </div>
    </dialog>
  )
}

export const scrollToId = (id: string) => {
  const x = document.getElementById(id)
  x?.scrollIntoView(); x?.focus({ preventScroll: true })
}
export function Jump({ items }: { items: { id: string; label: string }[] }) {
  return (
    <div className="jump">
      <label className="lab" htmlFor="jump">跳到段落</label>
      <select id="jump" value="" onChange={(e) => scrollToId(e.target.value)}>
        <option value="">選擇段落</option>
        {items.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
      </select>
    </div>
  )
}
