import Papa from 'papaparse'
import type { Example, Level, Word } from '../db/db'

const sound = (s: string) => s.match(/\[sound:(.+?)\]/)?.[1] ?? ''
/** 牌組用 <b> 標出單字，這裡改成 {…} */
const mark = (s: string) => s.replace(/<b>(.*?)<\/b>/g, '{$1}').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim()
const plain = (s: string) => s.replace(/<br\s*\/?>/g, '；').replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim()

/** 解析 notes.csv：只留 N5–N3，丟掉簡體中文欄位（8、14、20、26、32 欄的簡體版本）。 */
export function parseDeck(text: string): Word[] {
  const body = text.replace(/^\uFEFF/, '').replace(/^(#.*\r?\n)+/, '')
  const { data } = Papa.parse<string[]>(body, { delimiter: '\t', skipEmptyLines: true })
  const words: Word[] = []
  for (const r of data) {
    if (r.length !== 39) throw new Error('單字檔的欄位和預期不同，可能是牌組改了格式。')
    const level = Number(r[1].match(/::\d-N([1-5])(?:::|$)/)?.[1])
    if (!(level >= 3)) continue
    const w = r[3].replace(/\[[^\]]*\]/g, '').replace(/ /g, '')
    const furi = plain(r[6])
    const isKana = /^[ぁ-ゖァ-ヺー〜・、／/（） ]+$/.test(furi)
    const ex: Example[] = []
    for (let i = 11; i < 35; i += 6) {
      if (r[i + 2]) ex.push({ type: r[i] as Example['type'], furi: mark(r[i + 2]), zh: plain(r[i + 4]), audio: sound(r[i + 5]) })
    }
    words.push({
      id: r[2], level: level as Level, ord: Number(r[35]) || 0, w,
      // 外來語的假名欄是原文，改用單字本身
      kana: isKana ? furi.replace(/ /g, '') : w, origin: isKana ? '' : furi,
      pitch: r[4], pos: r[5], zh: plain(r[8]), note: plain(r[9]), audio: sound(r[10]), ex,
    })
  }
  if (!words.length) throw new Error('單字檔裡找不到 N5–N3 的單字，可能是牌組改了格式。')
  return words.sort((a, b) => b.level - a.level || a.ord - b.ord)
}

const NAMES: [RegExp, string][] = [
  [/^自他動([123])$/, '自他動詞'], [/^自動([123])$/, '自動詞'], [/^他動([123])$/, '他動詞'], [/^補動([123])?$/, '補助動詞'],
]
const SHORT: Record<string, string> = {
  名: '名詞', イ形: 'い形容詞', ナ形: 'な形容詞', 副: '副詞', 代: '代名詞', 感: '感嘆詞', 接: '接續詞', 接尾: '接尾詞', 接頭: '接頭詞',
  連体: '連體詞', 連語: '詞組', 成句: '慣用句', 造: '構詞成分', 副助: '副助詞', 接助: '接續助詞', 終助: '句尾助詞', 助: '助詞', 補形: '補助形容詞', トタル形: 'たる形容詞',
}
/** 「名・他動3」→「名詞、他動詞（第三類）」 */
export function posLabel(pos: string) {
  return pos.replace(/[⓪①-⑳]/g, '').split('・').map((p) => {
    for (const [re, name] of NAMES) {
      const m = p.match(re)
      if (m) return m[1] ? `${name}（第${'一二三'[+m[1] - 1]}類）` : name
    }
    return SHORT[p] ?? p
  }).join('、')
}
export const POS_FILTERS: Record<string, RegExp> = {
  名詞: /(^|・)名/, 自動詞: /自動|自他動/, 他動詞: /他動/, い形容詞: /イ形/, な形容詞: /ナ形/, 副詞: /(^|・)副(?!助)/,
  '接續詞、感嘆詞': /(^|・)(接(?!尾|頭|助)|感)/, 接頭與接尾: /接尾|接頭/,
}
