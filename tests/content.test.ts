import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { createElement } from 'react'
import { compile } from '@mdx-js/mdx'
import remarkFrontmatter from 'remark-frontmatter'
import remarkGfm from 'remark-gfm'
import { expect, test } from 'vitest'
import { readTopics } from '../topics-plugin'
import { Ja, Mixed } from '../src/components/Ja'

const html = (s: string) => renderToStaticMarkup(createElement(Ja, null, s)).replace(/<rp>.<\/rp>/g, '')
test('假名標音', () => {
  expect(html('猫[ねこ]は 部屋[へや]{に}います')).toBe('<span lang="ja"><ruby>猫<rt>ねこ</rt></ruby>は<ruby>部屋<rt>へや</rt></ruby><mark>に</mark>います</span>')
  expect(html('{誘[さそ]う}')).toContain('<mark><ruby>誘<rt>さそ</rt></ruby>う</mark>')
  expect(html('食べる[たべる]')).toContain('<ruby>食<rt>た</rt></ruby>べる')
  expect(html('お 茶[ちゃ]')).toBe('<span lang="ja">お<ruby>茶<rt>ちゃ</rt></ruby></span>')
})
test('中日夾雜時只標日文', () => {
  expect(renderToStaticMarkup(createElement(Mixed, null, '接名詞加「な」'))).toBe('接名詞加「<span lang="ja">な</span>」')
})
test('目錄有 241 個主題，編號不重複', () => {
  const { topics } = readTopics()
  expect(topics).toHaveLength(241)
  expect(new Set(topics.map((t) => t.id)).size).toBe(241)
})
test('★ 主題都已寫好', () => {
  const star = [...readFileSync('content/catalog.md', 'utf8').matchAll(/^\| (\S+) ★/gm)].map((m) => m[1])
  const { topics } = readTopics()
  expect(star.filter((id) => !topics.find((t) => t.id === id)?.written)).toEqual([])
})
const files = readdirSync('content', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.mdx'))
test.each(files)('%s 的格式正確', async (f) => {
  const s = readFileSync(join('content', f), 'utf8')
  const ja = [...s.matchAll(/\b(?:ja|bad|good)="([^"]*)"/g)].map((m) => m[1]).concat([...s.matchAll(/`([^`]+)`/g)].map((m) => m[1]))
  for (const x of ja) {
    // 每個漢字都要有讀音；讀音只能是假名
    const rest = x.replace(/[^\s[\]{}]+\[[ぁ-ゖァ-ヺー・]+\]/g, '')
    expect(rest, x).not.toMatch(/[\[\]]/)
    expect(x.split('{').length, x).toBe(x.split('}').length)
    // [ ] 前的底字除了開頭的假名，不應夾到前一個詞（忘了空格）
    for (const m of x.matchAll(/([^\s[\]{}]+)\[/g)) expect(m[1], x).not.toMatch(/^[ぁ-ゖ、。]/)
  }
  for (const m of s.matchAll(/<Ex ja="([^"]*)"/g)) expect(m[1].replace(/[^\s[\]{}]+\[[^\]]+\]/g, ''), '例句漢字缺讀音').not.toMatch(/[一-龯]/)
  for (const m of s.matchAll(/\b(?:bad|good)="([^"]*)"/g)) expect(m[1].replace(/（[^）]*）/g, '').replace(/[^\s[\]{}]+\[[^\]]+\]/g, ''), '漢字缺讀音').not.toMatch(/[一-龯]/)
  // 能編譯，而且只用已提供的元件
  const js = String(await compile(s, { remarkPlugins: [remarkFrontmatter, remarkGfm] }))
  for (const m of js.matchAll(/_missingMdxReference\("(\w+)"/g)) expect(['Ex', 'Fix', 'Words']).toContain(m[1])
  // 常見簡體字（排除日文也使用的字形）
  expect(s).not.toMatch(/[这说们个过还没给让书东车见觉语词动为吗么]/)
})
test('標音只標在日文上：底字不含標點', () => {
  const bad = ['grammar', 'communication', 'vocab', 'sound'].flatMap((d) => readdirSync(join('content', d)).flatMap((f) =>
    [...readFileSync(join('content', d, f), 'utf8').matchAll(/([^\s[\]{}`"|]*[（）＋「」〜：，、。→／][^\s[\]{}`"|]*)\[[ぁ-ゖー]+\]/g)].map((m) => `${f} ${m[0]}`)))
  expect(bad).toEqual([])
})
