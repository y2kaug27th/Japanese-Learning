import { db, getMeta, getSettings, setMeta, DEFAULTS, type Card, type Mine, type Review, type Settings, type Visit } from './db'

export interface Backup {
  app: 'japanese-wiki'; version: 1; exportedAt: string; deckTag: string
  settings: Settings; cards: Card[]; reviews: Review[]; visits: Visit[]; mine: Mine[]
}

export async function makeBackup(d = db): Promise<Backup> {
  return d.transaction('r', [d.cards, d.reviews, d.visits, d.mine, d.meta], async () => ({
    app: 'japanese-wiki', version: 1, exportedAt: new Date().toISOString(), deckTag: await getMeta('deckTag', '', d),
    settings: await getSettings(d), cards: await d.cards.toArray(), reviews: await d.reviews.toArray(),
    visits: await d.visits.toArray(), mine: await d.mine.toArray(),
  }))
}

const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v)
const str = (v: unknown) => typeof v === 'string' && v !== ''
const isCard = (c: Card) => !!c && str(c.id) && str(c.wordId) && (c.dir === 'r' || c.dir === 'p') &&
  [c.due, c.stability, c.difficulty, c.scheduled_days, c.reps, c.lapses, c.learning_steps, c.state, c.last_review].every(num)

export function parseBackup(text: string): Backup {
  let b: Backup
  try { b = JSON.parse(text) } catch { throw new Error('這個檔案不是 JSON 備份檔。請選擇從這個網站匯出的檔案。') }
  if (b?.app !== 'japanese-wiki') throw new Error('這不是日文百科的備份檔。請選擇從這個網站匯出的檔案。')
  if (b.version !== 1) throw new Error('這個備份檔來自較新的版本。請先更新網站再匯入。')
  const ok = [b.cards, b.reviews, b.visits, b.mine].every(Array.isArray) && b.cards.every(isCard) &&
    b.reviews.every((r) => num(r?.id) && str(r.cardId) && num(r.ts) && [1, 2, 3, 4].includes(r.rating) && (r.prev === null || isCard(r.prev))) &&
    b.visits.every((v) => num(v?.id) && str(v.topicId) && num(v.ts)) && b.mine.every((m) => str(m?.wordId) && num(m.ts))
  if (!ok) throw new Error('備份檔的內容不完整，沒有匯入任何資料。請改用另一個備份檔。')
  return b
}

/** 以備份取代目前的紀錄；中途失敗會全部還原。 */
export async function restoreBackup(b: Backup, d = db) {
  await d.transaction('rw', [d.cards, d.reviews, d.visits, d.mine, d.meta], async () => {
    await Promise.all([d.cards.clear(), d.reviews.clear(), d.visits.clear(), d.mine.clear()])
    await d.cards.bulkAdd(b.cards); await d.reviews.bulkAdd(b.reviews)
    await d.visits.bulkAdd(b.visits); await d.mine.bulkAdd(b.mine)
    await setMeta('settings', { ...DEFAULTS, ...b.settings }, d)
  })
}
