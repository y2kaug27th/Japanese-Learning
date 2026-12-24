import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, toggleMine, type Word } from '../db/db'
import { play } from '../features/deck'
import { posLabel } from '../features/parseDeck'
import { announce } from '../features/live'
import { Ja } from './Ja'
import { Icon } from './ui'

export function PlayButton({ word, file, label }: { word: string; file: string; label?: string }) {
  const [err, setErr] = useState('')
  if (!file) return null
  const go = () => { setErr(''); play(file).catch((e: Error) => { setErr(e.message); announce(e.message) }) }
  return <>
    <button type="button" className={label ? 'btn' : 'ib'} aria-label={label ? undefined : `播放 ${word} 的發音`} onClick={go}><Icon name="snd" />{label}</button>
    {err && <p className="small play-err" style={{ inlineSize: '100%' }}>{err}</p>}
  </>
}

export function WordRow({ word: w, mine }: { word: Word; mine: boolean }) {
  const toggle = async () => announce((await toggleMine(w.id)) ? `已將 ${w.w} 加入我的單字` : `已從我的單字移除 ${w.w}`)
  const e = w.ex[0]
  return (
    <li className="v">
      <div><p className="w" lang="ja">{w.w}</p><p className="small">{w.kana !== w.w && <span lang="ja">{w.kana} </span>}{w.pitch}</p></div>
      <div className="d">
        <p><strong>{w.zh}</strong> <span className="lv">{posLabel(w.pos)}，N{w.level}{w.retired ? '，牌組已移除' : ''}</span></p>
        {w.origin && <p className="small muted">原文：{w.origin}</p>}
        {e && <><p style={{ fontSize: '1.125rem', lineHeight: 1.9 }}><Ja>{e.furi}</Ja></p><p className="small muted">{e.zh}</p></>}
      </div>
      <div className="act" style={{ flexWrap: 'wrap', maxInlineSize: '8rem', justifyContent: 'flex-end' }}>
        <PlayButton word={w.w} file={w.audio} />
        <button type="button" className="ib" aria-pressed={mine} aria-label={`將 ${w.w} 加入我的單字`} onClick={toggle}><Icon name={mine ? 'ok' : 'plus'} /></button>
      </div>
    </li>
  )
}

export const useMine = () => useLiveQuery(async () => new Set((await db.mine.toArray()).map((m) => m.wordId)), [], new Set<string>())

/** 主題頁用：從單字庫列出指定的字 */
export function Words({ list }: { list: string }) {
  const mine = useMine()
  const names = list.split(/[、,\s]+/).filter(Boolean)
  const words = useLiveQuery(async () => {
    const all = await db.words.filter((w) => names.includes(w.w)).toArray()
    return names.flatMap((n) => all.filter((w) => w.w === n).slice(0, 1))
  }, [list])
  if (!words) return null
  if (!words.length) return <p className="muted">下載單字後，這裡會列出相關單字，可以直接加入單字卡。</p>
  return <ul className="rows">{words.map((w) => <WordRow key={w.id} word={w} mine={mine.has(w.id)} />)}</ul>
}
