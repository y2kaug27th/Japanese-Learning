import topics from 'virtual:topics'
import type { TopicMeta } from '../../topics-plugin'
import type { Word } from '../db/db'

export type Topic = TopicMeta
export { topics }
export const AREAS = {
  G: { name: '文法', desc: '助詞、動詞變化、句型與易混淆比較' },
  C: { name: '日常溝通', desc: '禮貌程度、口語縮約、應答與情境會話' },
  V: { name: '單字主題', desc: '生活主題、詞性、漢字陷阱與相近詞' },
  P: { name: '發音與文字', desc: '假名、發音規則、重音與書寫' },
} as const
export type Area = keyof typeof AREAS
export const LEVELS = ['全部', 'N5', 'N4', 'N3'] as const
export type LevelFilter = (typeof LEVELS)[number]
const byId = new Map(topics.map((t) => [t.id, t]))
export const topicById = (id: string) => byId.get(id)
export const topicsIn = (a: string) => topics.filter((t) => t.id[0] === a)

export function inLevel(level: string, f: LevelFilter) {
  if (f === '全部') return true
  if (level === '入門') return f === 'N5'
  const n = level.match(/\d/g)!.map(Number), x = +f[1]
  return x <= Math.max(...n) && x >= Math.min(...n)
}

/** 搜尋用：忽略大小寫、全半形、片假名與平假名的差別，以及「〜」 */
export const fold = (s: string) => s.normalize('NFKC').toLowerCase().replace(/[〜～~\s]/g, '')
  .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 96))

export function searchTopics(q: string, text: Record<string, string>): Topic[] {
  const k = fold(q)
  if (!k) return []
  const score = (t: Topic) => {
    const title = fold(t.title)
    if (title === k) return 5
    if (title.split('/').includes(k)) return 4
    if (title.includes(k)) return 3
    if (fold(t.desc).includes(k)) return 2
    return fold(text[t.id] ?? '').includes(k) ? 1 : 0
  }
  return topics.map((t) => ({ t, s: score(t) + (t.written ? 0.5 : 0) })).filter((x) => x.s >= 1)
    .sort((a, b) => b.s - a.s).map((x) => x.t)
}
export function searchWords(q: string, words: Word[]): Word[] {
  const k = fold(q)
  if (!k) return []
  const score = (w: Word) => {
    const a = fold(w.w), b = fold(w.kana)
    if (a === k || b === k) return 4
    if (a.startsWith(k) || b.startsWith(k)) return 3
    if (a.includes(k) || b.includes(k)) return 2
    return fold(w.zh).includes(k) ? 1 : 0
  }
  return words.map((w) => ({ w, s: score(w) })).filter((x) => x.s).sort((a, b) => b.s - a.s).map((x) => x.w)
}
