import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import { AppDB, type Card } from '../src/db/db'
import { applyDeck, diffDeck } from '../src/features/deck'
import { parseDeck, posLabel } from '../src/features/parseDeck'
import { csv, row } from './helpers'

let d: AppDB
beforeEach(() => { d = new AppDB('t' + Math.random()) })

test('只留 N5–N3，並依級別與順序排列', () => {
  const w = parseDeck(csv([row({ id: 'a', level: 3, w: 'い' }), row({ id: 'b', level: 1, w: 'ろ' }), row({ id: 'c', level: 5, w: 'は', ord: 2 }), row({ id: 'd', level: 5, w: 'に', ord: 1 }), row({ id: 'e', level: 2, w: 'ほ' })]))
  expect(w.map((x) => x.id)).toEqual(['d', 'c', 'a'])
})
test('不保留簡體，外來語補回片假名，字頭去掉讀音', () => {
  const w = parseDeck(csv([row({ id: 'a', level: 5, w: 'アルバム', kana: 'album' }), row({ id: 'b', level: 5, w: '茶 碗[わん]', kana: 'ちゃわん', ord: 2 })]))
  expect(JSON.stringify(w)).not.toContain('简')
  expect(w[0]).toMatchObject({ kana: 'アルバム', origin: 'album' })
  expect(w[1]).toMatchObject({ w: '茶碗', kana: 'ちゃわん', origin: '' })
  expect(w[0].ex[0].furi).toBe('これは {アルバム}です')
})
test('格式改變時報錯', () => {
  expect(() => parseDeck('a\tb\tc\n')).toThrow('欄位')
  expect(() => parseDeck(csv([row({ id: 'a', level: 1, w: 'あ' })]))).toThrow('找不到')
})
test('詞性改成看得懂的說法', () => {
  expect(posLabel('名・他動3')).toBe('名詞、他動詞（第三類）')
  expect(posLabel('ナ形⓪・副①')).toBe('な形容詞、副詞')
})

const card = (wordId: string): Card => ({ id: wordId + ':r', wordId, dir: 'r', due: 1, stability: 1, difficulty: 5, scheduled_days: 1, reps: 1, lapses: 0, learning_steps: 0, state: 2, last_review: 1 })
test('更新單字：保留有進度的移除字，換字的進度作廢', async () => {
  const v1 = parseDeck(csv(['a', 'b', 'c', 'x'].map((id) => row({ id, level: 5, w: '字' + id, kana: 'じ' + 'あいうえお'['abcx'.indexOf(id)] }))))
  await applyDeck(v1, '1', d)
  await d.cards.bulkAdd([card('a'), card('b'), card('x')])
  const v2 = parseDeck(csv([row({ id: 'a', level: 5, w: '字a', kana: 'じあ', zh: '新解釋' }), row({ id: 'x', level: 5, w: '別', kana: 'べつ' }), row({ id: 'n', level: 5, w: '新' })]))
  const diff = diffDeck(await d.words.toArray(), v2)
  expect([diff.added.length, diff.removed.length, diff.replaced.length, diff.edited]).toEqual([1, 2, 1, 1])
  await applyDeck(v2, '2', d)
  expect((await d.words.toCollection().primaryKeys()).sort()).toEqual(['a', 'b', 'n', 'x'])
  expect((await d.words.get('b'))?.retired).toBe(1)
  expect((await d.cards.toCollection().primaryKeys()).sort()).toEqual(['a:r', 'b:r'])
  await applyDeck(v2, '2', d) // 再更新一次，保留的字不會消失
  expect(await d.words.get('b')).toBeTruthy()
})
