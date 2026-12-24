import Dexie, { type EntityTable } from 'dexie'

export type Level = 5 | 4 | 3
export type Dir = 'r' | 'p' // r：日→中，p：中→日

export interface Example { type: '' | '関' | '対'; furi: string; zh: string; audio: string }
export interface Word {
  id: string; level: Level; ord: number
  w: string; kana: string; pitch: string; pos: string; origin: string
  zh: string; note: string; audio: string; ex: Example[]
  /** 牌組已移除，但使用者有進度或收藏，所以保留 */
  retired?: 1
}
/** FSRS 狀態，時間一律存毫秒 */
export interface Card {
  id: string; wordId: string; dir: Dir
  due: number; stability: number; difficulty: number; scheduled_days: number
  reps: number; lapses: number; learning_steps: number; state: number; last_review: number
  suspended?: 1
  /** 今天先跳過，到這個時間才再出現 */
  buriedUntil?: number
}
export interface Review {
  id: number; cardId: string; ts: number; rating: 1 | 2 | 3 | 4; ms: number
  /** 評分前的卡片；null 表示這是新卡。用來復原。 */
  prev: Card | null
}
export interface Visit { id: number; topicId: string; ts: number }
export interface Mine { wordId: string; ts: number }

export interface Settings {
  newPerDay: number
  /** 目標記得率（%） */
  retention: number
  /** 今天到期超過這個數量就暫停新字 */
  pauseAt: number
  startLevel: Level
  reverse: boolean
  autoplay: boolean
}
export const DEFAULTS: Settings = { newPerDay: 10, retention: 90, pauseAt: 100, startLevel: 5, reverse: false, autoplay: false }

export class AppDB extends Dexie {
  words!: EntityTable<Word, 'id'>
  cards!: EntityTable<Card, 'id'>
  reviews!: EntityTable<Review, 'id'>
  visits!: EntityTable<Visit, 'id'>
  mine!: EntityTable<Mine, 'wordId'>
  meta!: EntityTable<{ key: string; value: unknown }, 'key'>
  constructor(name = 'japanese-wiki') {
    super(name)
    // 改資料格式時新增 version(2).upgrade(...)，不要改這一段
    this.version(1).stores({
      words: 'id', cards: 'id, wordId, due', reviews: '++id, ts, cardId',
      visits: '++id, topicId, ts', mine: 'wordId', meta: 'key',
    })
  }
}
export const db = new AppDB()

export async function getMeta<T>(key: string, fallback: T, d = db): Promise<T> {
  return ((await d.meta.get(key))?.value as T | undefined) ?? fallback
}
export const setMeta = (key: string, value: unknown, d = db) => d.meta.put({ key, value })
export const getSettings = async (d = db): Promise<Settings> => ({ ...DEFAULTS, ...(await getMeta<Partial<Settings>>('settings', {}, d)) })
export const saveSettings = async (s: Partial<Settings>, d = db) => setMeta('settings', { ...(await getSettings(d)), ...s }, d)

/** 同一主題 5 分鐘內重開只算一次 */
export async function recordVisit(topicId: string, now = Date.now(), d = db) {
  await d.transaction('rw', d.visits, async () => {
    const last = (await d.visits.where('topicId').equals(topicId).sortBy('ts')).at(-1)
    if (!last || now - last.ts > 5 * 60_000) await d.visits.add({ topicId, ts: now } as Visit)
  })
}
export async function toggleMine(wordId: string, d = db) {
  return d.transaction('rw', d.mine, async () => {
    if (await d.mine.get(wordId)) { await d.mine.delete(wordId); return false }
    await d.mine.put({ wordId, ts: Date.now() }); return true
  })
}
export async function clearProgress(d = db) {
  await d.transaction('rw', d.cards, d.reviews, async () => { await d.cards.clear(); await d.reviews.clear() })
}
