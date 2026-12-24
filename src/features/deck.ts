import { db, getMeta, setMeta, type Word } from '../db/db'

export const REPO = '5mdld/anki-jlpt-decks'
export const DEFAULT_TAG = '26.12.22_2'
export const APPROX_BYTES = 6_800_000
const raw = (tag: string, path: string) => `https://raw.githubusercontent.com/${REPO}/${tag}/deck-source/${path}`
export const audioUrl = (tag: string, file: string) => raw(tag, 'medias/' + encodeURIComponent(file))

function parseInWorker(text: string): Promise<Word[]> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./deck.worker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e) => { w.terminate(); e.data.error ? reject(new Error(e.data.error)) : resolve(e.data.words) }
    w.onerror = () => { w.terminate(); reject(new Error('無法解析單字檔。請重新整理後再試一次。')) }
    w.postMessage(text)
  })
}

export async function downloadDeck(tag: string, onProgress: (bytes: number) => void): Promise<Word[]> {
  let res: Response
  try { res = await fetch(raw(tag, 'notes.csv')) } catch { throw new Error('連不上 GitHub。檢查網路連線後再試一次。') }
  if (!res.ok || !res.body) throw new Error(`GitHub 沒有提供單字檔（${res.status}）。請稍後再試一次。`)
  const chunks: Uint8Array<ArrayBuffer>[] = []
  let n = 0
  const reader = res.body.getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value); n += value.length; onProgress(n)
    }
  } catch { throw new Error('下載中斷。檢查網路連線後再試一次。') }
  return parseInWorker(await new Blob(chunks).text())
}

export async function latestTag(): Promise<string> {
  let res: Response
  try { res = await fetch(`https://api.github.com/repos/${REPO}/tags?per_page=20`) } catch { throw new Error('連不上 GitHub。檢查網路連線後再試一次。') }
  if (!res.ok) throw new Error('GitHub 暫時無法查詢版本。請過一小時再試。')
  const tags = ((await res.json()) as { name: string }[]).map((t) => t.name).filter((n) => /^\d+\.\d+\.\d+(_\d+)?$/.test(n))
  if (!tags.length) throw new Error('找不到可用的版本。')
  const key = (t: string) => t.split(/[._]/).map(Number)
  return tags.sort((a, b) => {
    const x = key(a), y = key(b)
    for (let i = 0; i < 4; i++) { const c = (y[i] ?? 0) - (x[i] ?? 0); if (c) return c }
    return 0
  })[0]
}

export interface DeckDiff { added: Word[]; removed: Word[]; replaced: { from: Word; to: Word }[]; edited: number }
export function diffDeck(old: Word[], next: Word[]): DeckDiff {
  const prev = new Map(old.filter((w) => !w.retired).map((w) => [w.id, w]))
  const d: DeckDiff = { added: [], removed: [], replaced: [], edited: 0 }
  for (const w of next) {
    const p = prev.get(w.id)
    if (!p) d.added.push(w)
    else if (p.w !== w.w && p.kana !== w.kana) d.replaced.push({ from: p, to: w })
    else if (JSON.stringify(p) !== JSON.stringify(w)) d.edited++
    prev.delete(w.id)
  }
  d.removed = [...prev.values()]
  return d
}

/** 換成新的單字內容。移除的字若有進度或收藏就保留；同編號換成別的字，舊進度作廢。 */
export async function applyDeck(next: Word[], tag: string, d = db) {
  await d.transaction('rw', [d.words, d.cards, d.mine, d.meta], async () => {
    const old = await d.words.toArray()
    const { removed, replaced } = diffDeck(old, next)
    const keep = new Set([...(await d.cards.toArray()).map((c) => c.wordId), ...(await d.mine.toArray()).map((m) => m.wordId)])
    const nextIds = new Set(next.map((w) => w.id))
    const retired = [...removed, ...old.filter((w) => w.retired && !nextIds.has(w.id))]
      .filter((w) => keep.has(w.id)).map((w) => ({ ...w, retired: 1 as const }))
    const gone = replaced.map((r) => r.from.id)
    await d.cards.where('wordId').anyOf(gone).delete()
    await d.mine.bulkDelete(gone)
    await d.words.clear()
    await d.words.bulkAdd([...next, ...retired])
    await setMeta('deckTag', tag, d)
  })
}

const player = typeof Audio === 'undefined' ? null : new Audio()
/** 播放發音；播過的檔案會存到本機（需要 HTTPS 或 localhost）。 */
export async function play(file: string) {
  if (!player) return
  const url = audioUrl(await getMeta('deckTag', DEFAULT_TAG), file)
  const cache = 'caches' in globalThis ? await caches.open('audio').catch(() => null) : null
  const key = 'https://audio.local/' + encodeURIComponent(file)
  const hit = await cache?.match(key)
  if (player.src.startsWith('blob:')) URL.revokeObjectURL(player.src)
  player.src = hit ? URL.createObjectURL(await hit.blob()) : url
  try { await player.play() } catch (e) {
    if ((e as Error).name === 'AbortError') return // 被下一次播放取代
    throw new Error((e as Error).name === 'NotAllowedError'
      ? '瀏覽器擋下了自動播放。請按播放發音。'
      : '無法播放發音。這個發音還沒存到本機，需要連上網路才能播放。')
  }
  // no-store：避免拿到播放器留下的片段（206），那種回應不能存
  if (cache && !hit) fetch(url, { cache: 'no-store' }).then((r) => (r.status === 200 ? cache.put(key, r) : undefined)).catch(() => {})
}
