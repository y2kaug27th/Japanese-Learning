import { parseDeck } from './parseDeck'
self.onmessage = (e: MessageEvent<string>) => {
  try { self.postMessage({ words: parseDeck(e.data) }) }
  catch (err) { self.postMessage({ error: (err as Error).message }) }
}
