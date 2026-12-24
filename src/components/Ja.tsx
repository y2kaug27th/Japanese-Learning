import type { ReactNode } from 'react'

const KANA = /[ぁ-ゖァ-ヺー]/

/** 解析「猫[ねこ]は 部屋[へや]{に}います」：漢字後的 [ ] 是讀音，{ } 是標記，空格只用來分隔。 */
export function parseJa(src: string, reading = true): ReactNode[] {
  const out: ReactNode[] = []
  src.split(/(\{[^}]*\})/).forEach((part, i) => {
    if (part.startsWith('{')) out.push(<mark key={i}>{ruby(part.slice(1, -1), reading, `${i}-`)}</mark>)
    else out.push(...ruby(part, reading, `${i}-`))
  })
  return out
}
function ruby(s: string, reading: boolean, k: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const m of s.matchAll(/([^\s[\]]+)\[([^\]]+)\]/g)) {
    out.push(s.slice(last, m.index).replace(/ /g, ''))
    last = m.index + m[0].length
    let [, base, yomi] = m
    // 假名不需要標音：開頭和結尾的假名移到外面
    let head = '', tail = ''
    while (base.length > 1 && !/[一-龯々]/.test(base[0]) && !/[0-9０-９]/.test(base[0])) {
      if (yomi.startsWith(base[0])) yomi = yomi.slice(1)
      head += base[0]; base = base.slice(1)
    }
    while (base.length > 1 && KANA.test(base.at(-1)!) && yomi.length > 1 && yomi.endsWith(base.at(-1)!)) {
      tail = base.at(-1)! + tail; base = base.slice(0, -1); yomi = yomi.slice(0, -1)
    }
    out.push(head, reading ? <ruby key={k + m.index}>{base}<rp>（</rp><rt>{yomi}</rt><rp>）</rp></ruby> : base, tail)
  }
  out.push(s.slice(last).replace(/ /g, ''))
  return out.filter((x) => x !== '')
}
export function Ja({ children, reading = true, className }: { children: string; reading?: boolean; className?: string }) {
  return <span lang="ja" className={className}>{parseJa(children, reading)}</span>
}

/** 中日夾雜的短文：把含假名的片段標成日文，讓字形和朗讀正確。 */
export function Mixed({ children }: { children: string }) {
  const parts = children.split(/([、，；：（）「」／→。…\s]|的|與|是|加|讀|接|和)/)
  return parts.map((p, i) => (KANA.test(p) ? <span key={i} lang="ja">{p}</span> : p))
}
