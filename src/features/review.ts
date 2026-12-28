import { fsrs, createEmptyCard, State, type Grade } from 'ts-fsrs'
import { db, getSettings, type Card, type Dir, type Mine, type Review, type Settings, type Word } from '../db/db'

const DAY = 86_400_000
/** 一天從凌晨 4 點開始算，熬夜複習仍算前一天 */
export function dayStart(ts: number) {
  const d = new Date(ts)
  if (d.getHours() < 4) d.setDate(d.getDate() - 1)
  return d.setHours(4, 0, 0, 0)
}
export function addDays(start: number, n: number) {
  const d = new Date(start); d.setDate(d.getDate() + n); return d.getTime()
}

/**
 * ts-fsrs 用 UTC 日期算隔了幾天，台灣會變成早上 8 點換日。
 * 交給它之前先平移，讓 UTC 午夜對應本地凌晨 4 點。
 */
const toFsrs = (ts: number) => ts - new Date(ts).getTimezoneOffset() * 60_000 - 4 * 3_600_000

const schedulers = new Map<number, ReturnType<typeof fsrs>>()
function scheduler(retention: number) {
  let s = schedulers.get(retention)
  if (!s) schedulers.set(retention, (s = fsrs({ request_retention: retention / 100, enable_fuzz: true })))
  return s
}

export interface Item { word: Word; dir: Dir; card: Card | null }
export interface Queue {
  items: Item[]
  due: number; fresh: number
  /** 到期太多，今天暫停新字 */
  paused: boolean
}
export interface QueueInput { words: Word[]; cards: Card[]; mine: Mine[]; today: Review[]; settings: Settings; now: number }

export function buildQueue({ words, cards, mine, today, settings, now }: QueueInput): Queue {
  const end = addDays(dayStart(now), 1)
  const byId = new Map(words.map((w) => [w.id, w]))
  const sch = scheduler(settings.retention)
  const active = cards.filter((c) => byId.has(c.wordId) && !c.suspended && (c.buriedUntil ?? 0) <= now)
  const isLearning = (c: Card) => c.state === State.Learning || c.state === State.Relearning
  const learning = active.filter((c) => isLearning(c) && c.due < end).sort((a, b) => a.due - b.due)
  // 最容易忘的先出現
  const today4 = toFsrs(dayStart(now))
  const dueReview = active.filter((c) => c.state === State.Review && c.due < end)
    .map((c) => ({ c, r: sch.retrievability({ ...c, last_review: toFsrs(dayStart(c.last_review)) } as never, today4) })).sort((a, b) => a.r - b.r).map((x) => x.c)
  // 同一個字一天只出現一個方向，另一張留到隔天，免得剛看過答案影響評分
  const busy = new Set([...today.map((r) => r.cardId.slice(0, -2)), ...learning.map((c) => c.wordId)])
  const review = dueReview.filter((c) => !busy.has(c.wordId) && busy.add(c.wordId))

  const freshDone = today.filter((r) => r.prev === null).length
  const reviewedToday = new Set(today.filter((r) => r.prev?.state === State.Review).map((r) => r.cardId))
  const load = new Set([...review.map((c) => c.id), ...reviewedToday]).size
  const paused = load > settings.pauseAt
  const room = paused ? 0 : Math.max(0, settings.newPerDay - freshDone)

  /** 還沒學過，而且沒有被暫停或跳過 */
  const isNew = (c?: Card) => !c || (c.state === State.New && !c.suspended && (c.buriedUntil ?? 0) <= now)
  const fresh: Item[] = []
  if (room) {
    const has = new Map(cards.map((c) => [c.id, c]))
    const order = new Map([...mine].sort((a, b) => a.ts - b.ts).map((m, i) => [m.wordId, i]))
    const first = words.filter((w) => order.has(w.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!)
    const rest = words.filter((w) => !order.has(w.id) && !w.retired && w.level <= settings.startLevel)
      .sort((a, b) => b.level - a.level || a.ord - b.ord)
    for (const word of [...first, ...rest]) {
      if (fresh.length >= room) break
      const r = has.get(word.id + ':r'), p = has.get(word.id + ':p')
      if (isNew(r)) fresh.push({ word, dir: 'r', card: null })
      // 日→中 已經學會，才開始同一個字的 中→日；當天看過 日→中 就等隔天
      else if (settings.reverse && !busy.has(word.id) && r?.state === State.Review && !r.suspended && isNew(p)) fresh.push({ word, dir: 'p', card: null })
    }
  }
  const item = (card: Card): Item => ({ word: byId.get(card.wordId)!, dir: card.dir, card })
  const ready = learning.filter((c) => c.due <= now), later = learning.filter((c) => c.due > now)
  return {
    items: [...ready.map(item), ...review.map(item), ...fresh, ...later.map(item)],
    due: learning.length + review.length, fresh: fresh.length, paused,
  }
}

export async function loadQueue(now = Date.now(), d = db): Promise<Queue> {
  const [words, cards, mine, today, settings] = await Promise.all([
    d.words.toArray(), d.cards.toArray(), d.mine.toArray(), d.reviews.where('ts').aboveOrEqual(dayStart(now)).toArray(), getSettings(d),
  ])
  return buildQueue({ words, cards, mine, today, settings, now })
}

/** 四種評分各自的下一個狀態，索引 1–4 */
export function preview(item: Item, retention: number, now: number): Record<Grade, Card> {
  const at = toFsrs(now), { card } = item
  const base = card ? { ...card, due: toFsrs(card.due), last_review: toFsrs(card.last_review) } : createEmptyCard(at)
  const r = scheduler(retention).repeat(base as never, at)
  const out = {} as Record<Grade, Card>
  for (const g of [1, 2, 3, 4] as Grade[]) {
    const c = r[g].card
    out[g] = {
      id: `${item.word.id}:${item.dir}`, wordId: item.word.id, dir: item.dir,
      due: now + (+c.due - at), stability: c.stability, difficulty: c.difficulty, scheduled_days: c.scheduled_days, reps: c.reps,
      lapses: c.lapses, learning_steps: c.learning_steps, state: c.state, last_review: now,
    }
  }
  return out
}

export async function answer(item: Item, rating: Grade, next: Card, ms: number, now = Date.now(), d = db) {
  await d.transaction('rw', d.cards, d.reviews, async () => {
    await d.cards.put(next)
    await d.reviews.add({ cardId: next.id, ts: now, rating, ms: Math.min(ms, 60_000), prev: item.card } as Review)
  })
}
/** 復原今天的最後一次評分，回傳被復原的卡片編號 */
export async function undo(now = Date.now(), d = db): Promise<string | null> {
  return d.transaction('rw', d.cards, d.reviews, async () => {
    const last = await d.reviews.orderBy('id').last()
    if (!last || last.ts < dayStart(now)) return null
    if (last.prev) await d.cards.put(last.prev)
    else await d.cards.delete(last.cardId)
    await d.reviews.delete(last.id)
    return last.cardId
  })
}
/** 暫停或今天跳過。新卡還沒有狀態，先建立一筆空的。 */
export async function setAside(item: Item, how: 'suspend' | 'bury', now = Date.now(), d = db) {
  const id = `${item.word.id}:${item.dir}`
  await d.cards.put({ ...(item.card ?? empty(id, item, now)), ...(how === 'suspend' ? { suspended: 1 as const } : { buriedUntil: addDays(dayStart(now), 1) }) })
}
const empty = (id: string, item: Item, now: number): Card => ({
  id, wordId: item.word.id, dir: item.dir, due: now, stability: 0, difficulty: 0, scheduled_days: 0,
  reps: 0, lapses: 0, learning_steps: 0, state: State.New, last_review: 0,
})

export interface Stats { forecast: { ts: number; n: number }[]; rate: number | null; learned: number; suspended: number }
export function makeStats(cards: Card[], reviews: Review[], now: number): Stats {
  const start = dayStart(now)
  const live = cards.filter((c) => !c.suspended && c.state !== State.New)
  const forecast = Array.from({ length: 7 }, (_, i) => {
    const a = i ? addDays(start, i) : 0, b = addDays(start, i + 1)
    return { ts: addDays(start, i), n: live.filter((c) => c.due >= a && c.due < b).length }
  })
  const old = reviews.filter((r) => r.ts > now - 30 * DAY && r.prev?.state === State.Review)
  return {
    forecast, rate: old.length ? Math.round((old.filter((r) => r.rating > 1).length / old.length) * 100) : null,
    learned: new Set(cards.filter((c) => c.state !== State.New).map((c) => c.wordId)).size, suspended: cards.filter((c) => c.suspended).length,
  }
}
export const LEECH = 8
