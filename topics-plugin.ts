import { readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'
import { parse } from 'yaml'

const ROOT = resolve(import.meta.dirname, 'content')

export interface TopicMeta {
  id: string
  title: string
  level: string
  desc: string
  group: string
  written: boolean
  related: string[]
  sources: string[]
  checked: boolean
}

/** 讀 content/catalog.md（目錄）與各主題 MDX 開頭的資料，合併成主題清單。 */
export function readTopics(root = ROOT) {
  const files = new Map<string, { meta: Record<string, unknown>; body: string }>()
  for (const f of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!f.endsWith('.mdx')) continue
    const src = readFileSync(join(root, f), 'utf8').replace(/\r\n/g, '\n')
    const m = src.match(/^---\n([\s\S]*?)\n---\n/)
    if (!m) throw new Error(`${f}：缺少開頭的主題資料`)
    const meta = parse(m[1]) as Record<string, unknown>
    const id = f.split(/[\\/]/).pop()!.replace('.mdx', '')
    if (meta.id !== id) throw new Error(`${f}：檔名與 id 不一致`)
    if (typeof meta.lead !== 'string') throw new Error(`${f}：缺少 lead`)
    files.set(id, { meta, body: src.slice(m[0].length) })
  }
  const topics: TopicMeta[] = []
  const text: Record<string, string> = {}
  let group = ''
  for (const line of readFileSync(join(root, 'catalog.md'), 'utf8').split(/\r?\n/)) {
    const g = line.match(/^### [GCVP]\d+ (.+)/)
    if (g) group = g[1].trim()
    const m = line.trim().match(/^\| ([GCVP]\d+-\d+)(?: ★)? \| (.*?) \| (.*?) \| (.*?) \|$/)
    if (!m) continue
    const file = files.get(m[1])
    topics.push({
      id: m[1], title: m[2], level: m[3], group, written: !!file,
      desc: (file?.meta.lead as string) ?? m[4],
      related: (file?.meta.related as string[]) ?? [],
      sources: (file?.meta.sources as string[]) ?? [],
      checked: file?.meta.checked === true,
    })
    text[m[1]] = m[4] + ' ' + (file?.body ?? '')
      .replace(/ ?([^\s[\]{}`"]+)\[[^\]]+\]/g, '$1').replace(/<\/?[A-Z]\w*|\/>|\b(ja|zh|bad|good)=|[{}`"*|#>]/g, ' ')
      .replace(/\s+/g, ' ')
    files.delete(m[1])
  }
  if (files.size) throw new Error(`目錄裡沒有這些主題：${[...files.keys()].join('、')}`)
  const ids = new Set(topics.map((t) => t.id))
  for (const t of topics) for (const r of t.related) if (!ids.has(r)) throw new Error(`${t.id}：相關主題 ${r} 不存在`)
  return { topics, text }
}

export function topicsPlugin(): Plugin {
  const names = ['virtual:topics', 'virtual:topic-text']
  return {
    name: 'topics',
    resolveId: (id) => (names.includes(id) ? '\0' + id : undefined),
    load(id) {
      if (!names.includes(id.slice(1)) || id[0] !== '\0') return
      const data = readTopics()
      return `export default ${JSON.stringify(id.endsWith('text') ? data.text : data.topics)}`
    },
    configureServer(server) {
      const refresh = (f: string) => {
        if (!f.replace(/\\/g, '/').includes('/content/')) return
        for (const n of names) {
          const m = server.moduleGraph.getModuleById('\0' + n)
          if (m) server.moduleGraph.invalidateModule(m)
        }
        server.ws.send({ type: 'full-reload' })
      }
      server.watcher.add(ROOT)
      server.watcher.on('add', refresh).on('change', refresh).on('unlink', refresh)
    },
  }
}
