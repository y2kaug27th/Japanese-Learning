import 'fake-indexeddb/auto'
import { beforeEach, expect, test } from 'vitest'
import type { Grade } from 'ts-fsrs'
import { AppDB, DEFAULTS, saveSettings, type Card, type Review } from '../src/db/db'
import { makeBackup, parseBackup, restoreBackup } from '../src/db/backup'
import { applyDeck } from '../src/features/deck'
import { parseDeck } from '../src/features/parseDeck'
import { addDays, answer, buildQueue, dayStart, loadQueue, makeStats, preview, setAside, undo } from '../src/features/review'
import { sample } from './helpers'

const NOW = new Date(2026, 11, 23, 12).getTime(), MIN = 60_000, DAY = 86_400_000
const words = parseDeck(sample(300))
const card = (i: number, o: Partial<Card> = {}): Card => ({ id: `w${i}:r`, wordId: `w${i}`, dir: 'r', due: NOW - DAY, stability: 5, difficulty: 5, scheduled_days: 5, reps: 3, lapses: 0, learning_steps: 0, state: 2, last_review: NOW - 6 * DAY, ...o })
const build = (o: Partial<Parameters<typeof buildQueue>[0]> = {}) => buildQueue({ words, cards: [], mine: [], today: [], settings: DEFAULTS, now: NOW, ...o })

let d: AppDB
beforeEach(async () => { d = new AppDB('r' + Math.random()); await applyDeck(words, '1', d) })
const rate = async (g: Grade, now: number) => {
  const item = (await loadQueue(now, d)).items[0]
  await answer(item, g, preview(item, 90, now)[g], 5000, now, d)
  return item
}

test('一天從凌晨 4 點開始', () => {
  expect(dayStart(new Date(2026, 11, 24, 3, 59).getTime())).toBe(new Date(2026, 11, 23, 4).getTime())
  expect(dayStart(new Date(2026, 11, 24, 4).getTime())).toBe(new Date(2026, 11, 24, 4).getTime())
})
test('每天新字上限，今天看過的會扣掉', () => {
  expect(build().fresh).toBe(10)
  const today = Array.from({ length: 4 }, (_, i) => ({ id: i, cardId: 'w' + i, ts: NOW, rating: 3, ms: 1, prev: null }) as Review)
  expect(build({ today }).fresh).toBe(6)
  expect(build({ settings: { ...DEFAULTS, newPerDay: 0 } }).items).toHaveLength(0)
})
test('新字順序：我的單字優先，再依級別；可從指定級別開始', () => {
  expect(build({ mine: [{ wordId: 'w299', ts: 1 }] }).items[0].word.id).toBe('w299')
  expect(build({ settings: { ...DEFAULTS, startLevel: 4 } }).items.every((x) => x.word.level === 4)).toBe(true)
})
test('先複習最容易忘的，再出現新字', () => {
  const q = build({ cards: [card(0, { stability: 50 }), card(1, { stability: 2 })] })
  expect(q.items.slice(0, 2).map((x) => x.word.id)).toEqual(['w1', 'w0'])
  expect(q.items[2].card).toBeNull()
})
test('到期超過門檻就暫停新字，複習到一半也不會恢復', () => {
  const cards = Array.from({ length: 101 }, (_, i) => card(i))
  expect(build({ cards })).toMatchObject({ due: 101, fresh: 0, paused: true })
  const today = cards.slice(0, 50).map((c, i) => ({ id: i, cardId: c.id, ts: NOW, rating: 3, ms: 1, prev: c }) as Review)
  const after = cards.map((c, i) => (i < 50 ? { ...c, due: NOW + 9 * DAY } : c))
  expect(build({ cards: after, today })).toMatchObject({ due: 51, fresh: 0, paused: true })
  expect(build({ cards: cards.slice(1) }).paused).toBe(false)
})
test('暫停與跳過的卡片不出現', () => {
  expect(build({ cards: [card(0, { suspended: 1 }), card(1, { buriedUntil: NOW + 1 })] }).due).toBe(0)
})
test('中→日 要等 日→中 學會才出現', () => {
  const settings = { ...DEFAULTS, reverse: true, newPerDay: 1 }
  expect(build({ settings, cards: [card(0, { due: NOW + 9 * DAY })] }).items[0]).toMatchObject({ dir: 'p', word: { id: 'w0' } })
  expect(build({ settings, cards: [card(0, { state: 1, due: NOW + 9 * DAY })] }).items[0]).toMatchObject({ dir: 'r', word: { id: 'w1' } })
})
test('評分後排到未來；重來會在當天再出現', async () => {
  const a = await rate(4, NOW)
  expect((await d.cards.get(a.word.id + ':r'))!.due).toBeGreaterThan(NOW + DAY)
  const b = await rate(1, NOW + MIN)
  expect((await loadQueue(NOW + 3 * MIN, d)).items[0].word.id).toBe(b.word.id)
})
test('四種評分的間隔遞增', () => {
  const p = preview({ word: words[0], dir: 'r', card: card(0) }, 90, NOW)
  expect(p[1].due).toBeLessThan(p[2].due); expect(p[2].due).toBeLessThanOrEqual(p[3].due); expect(p[3].due).toBeLessThan(p[4].due)
})
test('復原會還原卡片與新字額度，但不會復原昨天的', async () => {
  const a = await rate(3, NOW)
  const mid = await d.cards.get(a.word.id + ':r')
  await answer({ ...a, card: mid! }, 1, preview({ ...a, card: mid! }, 90, NOW + 11 * MIN)[1], 1, NOW + 11 * MIN, d)
  expect(await undo(NOW + 12 * MIN, d)).toBe(a.word.id + ':r')
  expect(await d.cards.get(a.word.id + ':r')).toEqual(mid)
  await undo(NOW + 12 * MIN, d)
  expect(await d.cards.count()).toBe(0)
  expect((await loadQueue(NOW, d)).fresh).toBe(10)
  await rate(3, NOW)
  expect(await undo(NOW + DAY, d)).toBeNull()
})
test('新字今天跳過，明天仍是新字', async () => {
  const first = (await loadQueue(NOW, d)).items[0]
  await setAside(first, 'bury', NOW, d)
  expect((await loadQueue(NOW, d)).items.some((x) => x.word.id === first.word.id)).toBe(false)
  const t = (await loadQueue(NOW + DAY, d)).items.find((x) => x.word.id === first.word.id)
  expect(t?.card).toBeNull()
})
test('連續 60 天每天複習完，不會卡住或失控', async () => {
  let max = 0
  for (let day = 0; day < 60; day++) {
    let t = addDays(NOW, day), n = 0
    for (;; n++) {
      const q = await loadQueue(t, d)
      if (!q.items.length) break
      await answer(q.items[0], n % 9 === 0 ? 1 : 3, preview(q.items[0], 90, t)[n % 9 === 0 ? 1 : 3], 1, t, d)
      t += MIN / 2
      if (n > 400) throw new Error('複習沒有結束')
    }
    max = Math.max(max, n)
  }
  expect((await d.cards.count())).toBe(300)
  expect(max).toBeGreaterThan(20)
}, 60_000)
test('統計：未來七天與答對率', () => {
  const s = makeStats([card(0), card(1, { due: NOW + DAY }), card(2, { suspended: 1 })], [{ id: 1, cardId: 'a', ts: NOW, rating: 1, ms: 1, prev: card(0) }, { id: 2, cardId: 'b', ts: NOW, rating: 3, ms: 1, prev: card(1) }], NOW)
  expect(s.forecast.slice(0, 2).map((f) => f.n)).toEqual([1, 1])
  expect(s).toMatchObject({ rate: 50, learned: 3, suspended: 1 })
})
test('備份可以完整還原；壞檔不會動到資料', async () => {
  await rate(3, NOW); await rate(1, NOW + MIN)
  await d.mine.put({ wordId: 'w5', ts: 1 }); await saveSettings({ newPerDay: 7 }, d)
  const b = await makeBackup(d)
  const d2 = new AppDB('b' + Math.random())
  await restoreBackup(parseBackup(JSON.stringify(b)), d2)
  const c = await makeBackup(d2)
  expect({ ...c, exportedAt: 0, deckTag: 0 }).toEqual({ ...b, exportedAt: 0, deckTag: 0 })
  expect(() => parseBackup('x')).toThrow('JSON')
  expect(() => parseBackup('{}')).toThrow('不是日文百科')
  expect(() => parseBackup(JSON.stringify({ ...b, version: 2 }))).toThrow('較新')
  expect(() => parseBackup(JSON.stringify({ ...b, cards: [{ id: 'a' }] }))).toThrow('不完整')
  await expect(restoreBackup({ ...b, visits: [{ id: 1, topicId: 'a', ts: 1 }, { id: 1, topicId: 'a', ts: 1 }] }, d)).rejects.toThrow()
  expect(await d.cards.count()).toBe(b.cards.length)
})

const at = (d: number, h: number, m = 0) => new Date(2026, 11, d, h, m).getTime()
/** 複習一張穩定度 2.31 的卡，回傳新的穩定度 */
const grow = (from: number, to: number) => preview({ word: words[0], dir: 'r', card: card(0, { stability: 2.31, last_review: from, due: from + DAY }) }, 90, to)[3].stability
test('FSRS 的天數也以凌晨 4 點換日', () => {
  const nextDay = grow(at(20, 12), at(21, 12)), sameDay = grow(at(20, 12), at(20, 13))
  expect(nextDay).toBeGreaterThan(sameDay)
  expect(grow(at(20, 21, 10), at(21, 7, 30))).toBe(nextDay) // 前一晚到隔天一早
  expect(grow(at(20, 21, 10), at(21, 4, 0))).toBe(nextDay)
  expect(grow(at(20, 7, 30), at(20, 21))).toBe(sameDay) // 同一天早晚
  expect(grow(at(20, 21), at(21, 3, 59))).toBe(sameDay) // 熬夜仍算前一天
})
test('下次時間從實際複習的時刻起算，學習中是幾分鐘後', () => {
  const now = at(21, 7, 30), p = preview({ word: words[0], dir: 'r', card: null }, 90, now)
  expect(p[1].due - now).toBe(MIN); expect(p[3].due - now).toBe(10 * MIN)
  expect((p[4].due - now) % DAY).toBe(0); expect(p[4].due - now).toBe(p[4].scheduled_days * DAY)
  expect(p[3].last_review).toBe(now)
})
const both = { ...DEFAULTS, reverse: true, newPerDay: 0 }
const pcard = (i: number, o: Partial<Card> = {}) => card(i, { id: `w${i}:p`, dir: 'p', ...o })
const ids = (q: ReturnType<typeof build>) => q.items.map((x) => `${x.word.id}:${x.dir}`)
const seen = (c: Card, prev: Card | null = c): Review => ({ id: 1, cardId: c.id, ts: NOW, rating: 3, ms: 1, prev })
test('同一個字的兩個方向不在同一天出現', () => {
  // 都到期：只出現較容易忘的，另一張不算進今天
  expect(build({ settings: both, cards: [card(0, { stability: 50 }), pcard(0, { stability: 2 }), card(1)] })).toMatchObject({ due: 2 })
  expect(ids(build({ settings: both, cards: [card(0, { stability: 50 }), pcard(0, { stability: 2 })] }))).toEqual(['w0:p'])
  // 今天複習過其中一張，另一張延到隔天
  const cards = [card(0, { due: NOW + 9 * DAY }), pcard(0)]
  expect(ids(build({ settings: both, cards, today: [seen(card(0))] }))).toEqual([])
  expect(ids(build({ settings: both, cards, now: NOW + DAY }))).toEqual(['w0:p'])
  // 一張正在學習時，另一張先不出現；學習中的卡片不受影響
  expect(ids(build({ settings: both, cards: [card(0, { state: 3, due: NOW }), pcard(0)] }))).toEqual(['w0:r'])
  expect(ids(build({ settings: both, cards: [card(0, { state: 3, due: NOW })], today: [seen(card(0))] }))).toEqual(['w0:r'])
})
test('日→中 剛學會的當天不出現 中→日，隔天才出現', () => {
  const settings = { ...both, newPerDay: 5 }, cards = [card(0, { due: NOW + 9 * DAY })]
  expect(ids(build({ settings, cards, today: [seen(cards[0], null)] }))).not.toContain('w0:p')
  expect(ids(build({ settings, cards, now: NOW + DAY }))[0]).toBe('w0:p')
  expect(ids(build({ settings, cards: [card(0)] }))).not.toContain('w0:p') // 今天還要複習 日→中
})
test('開啟中→日，連續 40 天沒有同日重複，兩個方向都學得到', async () => {
  await saveSettings({ reverse: true }, d)
  for (let day = 0; day < 40; day++) {
    let t = addDays(NOW, day)
    const dirs = new Map<string, string>()
    for (let n = 0; ; n++) {
      const [item] = (await loadQueue(t, d)).items
      if (!item) break
      expect(dirs.get(item.word.id) ?? item.dir).toBe(item.dir)
      dirs.set(item.word.id, item.dir)
      const g = n % 9 === 0 ? 1 : 3
      await answer(item, g, preview(item, 90, t)[g], 1, t, d)
      t += MIN / 2
      if (n > 400) throw new Error('複習沒有結束')
    }
  }
  const all = await d.cards.toArray()
  expect(all.filter((c) => c.dir === 'p').length).toBeGreaterThan(50)
  // 沒有卡片一直被另一個方向擠掉
  expect(all.filter((c) => c.due < addDays(NOW, 36))).toEqual([])
}, 60_000)
