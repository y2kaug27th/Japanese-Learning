import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState, type ReactNode } from 'react'
import { db } from '../db/db'
import { APPROX_BYTES, applyDeck, DEFAULT_TAG, downloadDeck } from '../features/deck'
import { fmtMB } from '../features/format'

export function Progress({ bytes }: { bytes: number }) {
  const total = Math.max(APPROX_BYTES, bytes)
  return <>
    <progress max={total} value={bytes} aria-label="下載進度" />
    <p className="num small muted">已下載 {fmtMB(bytes)}，共約 {fmtMB(total)}</p>
  </>
}
/** 單字還沒下載時顯示下載畫面 */
export function DeckGate({ children }: { children: ReactNode }) {
  const count = useLiveQuery(() => db.words.count())
  const [bytes, setBytes] = useState<number | null>(null)
  const [error, setError] = useState('')
  const busy = useRef(false)
  if (count === undefined) return null
  if (count) return children
  const start = async () => {
    if (busy.current) return
    busy.current = true; setError(''); setBytes(0)
    try { await applyDeck(await downloadDeck(DEFAULT_TAG, setBytes), DEFAULT_TAG) }
    catch (e) { setError((e as Error).message) }
    busy.current = false; setBytes(null)
  }
  return (
    <div className="state" style={{ maxInlineSize: '36rem', marginBlock: '1.5rem' }} role={error ? 'alert' : undefined}>
      {bytes !== null ? <><h2>正在下載單字</h2><p>完成後會存在這個瀏覽器，不用再下載。</p><Progress bytes={bytes} /></>
        : error ? <><h2>無法下載單字</h2><p>{error}主題內容不受影響，可以照常閱讀。</p><button type="button" className="btn primary" onClick={start}>重新下載</button></>
        : <><h2>先下載單字</h2><p>從 GitHub 下載 N5–N3 共約 3,500 個單字，約 {fmtMB(APPROX_BYTES)}。只需要下載一次。</p><button type="button" className="btn primary" onClick={start}>下載單字</button></>}
    </div>
  )
}
