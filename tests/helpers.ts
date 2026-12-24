/** 產生和 notes.csv 相同格式的測試資料（內容是自己寫的，不取自牌組） */
export function row(o: { id: string; level: number; w: string; kana?: string; zh?: string; ord?: number; pos?: string; ex?: string; exZh?: string }) {
  const r = Array(39).fill('')
  r[0] = 'deck'; r[1] = `deck::${6 - o.level}-N${o.level}`; r[2] = o.id; r[3] = o.w; r[4] = '⓪'; r[5] = o.pos ?? '名'
  r[6] = o.kana ?? o.w; r[7] = '简体'; r[8] = o.zh ?? '中文' + o.id; r[10] = `[sound:${o.id}.mp3]`
  r[13] = o.ex ?? `これは <b>${o.w}</b>です`; r[14] = '简体例句'; r[15] = o.exZh ?? '這是例句'; r[16] = `[sound:ex-${o.id}.mp3]`
  r[35] = String(o.ord ?? 1)
  return r.join('\t')
}
export const HEAD = '#separator:Tab\n#html:true\n#notetype column:1\n#deck column:2\n#tags column:39\n'
export const csv = (rows: string[]) => HEAD + rows.join('\n') + '\n'
export const sample = (n = 30) => csv(Array.from({ length: n }, (_, i) => row({ id: `w${i}`, level: i < n / 2 ? 5 : i < n * 0.8 ? 4 : 3, w: `言葉${i}`, kana: 'ことば', ord: i, ex: `新[あたら]しい <b>言葉[ことば]${i}</b>です` })))
