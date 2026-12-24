import type { Ref } from 'react'
import type { Dir, Word } from '../db/db'
import { posLabel } from '../features/parseDeck'
import { Ja } from './Ja'
import { PlayButton } from './words'

export function Flashcard({ word: w, dir, flipped, leech, answerRef }: { word: Word; dir: Dir; flipped: boolean; leech?: boolean; answerRef: Ref<HTMLDivElement> }) {
  const e = w.ex[0]
  const rest = w.ex.slice(1)
  return (
    <div className="card">
      {leech && <p style={{ marginBlockEnd: '.5rem' }}><span className="tag">常忘</span></p>}
      {dir === 'r' ? <>
        <p className="w" lang="ja">{w.w}</p>
        {e && <p className="ja" style={{ marginBlockStart: '.75rem' }}><Ja reading={flipped}>{e.furi}</Ja></p>}
      </> : <>
        <p className="def" style={{ fontSize: '1.75rem' }}>{w.zh}</p><p className="muted small">{posLabel(w.pos)}</p>
        {e && <p style={{ marginBlockStart: '.75rem' }}>{e.zh}</p>}
      </>}
      {flipped && <div className="back" id="ans" ref={answerRef} tabIndex={-1}>
        {dir === 'p' && <p className="w" lang="ja">{w.w}</p>}
        <p style={{ fontSize: '1.25rem' }}><span lang="ja">{w.kana}</span> {w.pitch}</p>
        {dir === 'r' && <><p className="def">{w.zh}</p><p className="muted small">{posLabel(w.pos)}</p></>}
        {w.origin && <p className="small muted">原文：{w.origin}</p>}
        {w.note && <p className="small" lang="ja">{w.note}</p>}
        {e && (dir === 'r' ? <p style={{ marginBlockStart: '.75rem' }}>{e.zh}</p> : <p className="ja"><Ja>{e.furi}</Ja></p>)}
        <div className="btns" style={{ justifyContent: 'center' }}>
          <PlayButton word={w.w} file={w.audio} label="播放發音" />
          {e && <PlayButton word={w.w} file={e.audio} label="播放例句" />}
        </div>
        {rest.length > 0 && <ul className="rows" style={{ marginBlockStart: '1.25rem', textAlign: 'start' }}>{rest.map((x, i) => (
          <li key={i} style={{ paddingBlock: '.5rem' }}>{x.type && <><span className="tag">{x.type === '対' ? '反義' : '相關'}</span> </>}<Ja className="ruled">{x.furi}</Ja>　<span className="small muted">{x.zh}</span></li>))}</ul>}
      </div>}
    </div>
  )
}
