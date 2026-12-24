import { expect, test } from '@playwright/test'
import { sample } from '../tests/helpers'

test('發音播放後存到本機；離線又沒存過會說明原因', async ({ page }) => {
  // 0.1 秒的無聲 WAV
  const wav = Buffer.alloc(44 + 800); wav.write('RIFF', 0); wav.writeUInt32LE(836, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16)
  wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34)
  wav.write('data', 36); wav.writeUInt32LE(800, 40); wav.fill(128, 44)
  let online = true
  const headers = { 'access-control-allow-origin': '*' }
  await page.route('**/raw.githubusercontent.com/**', (r) => !online ? r.abort() : r.request().url().endsWith('.csv') ? r.fulfill({ body: sample(), headers }) : r.fulfill({ body: wav, contentType: 'audio/wav', headers }))
  await page.goto('/#/vocab')
  await page.getByRole('button', { name: '下載單字' }).click()
  await page.getByRole('button', { name: '播放 言葉0 的發音' }).click()
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('audio')).keys()).length)).toBe(1)
  online = false
  await page.getByRole('button', { name: '播放 言葉0 的發音' }).click()
  await page.waitForTimeout(300)
  await expect(page.locator('.play-err')).toHaveCount(0)
  await page.getByRole('button', { name: '播放 言葉1 的發音' }).click()
  await expect(page.locator('.play-err')).toContainText('需要連上網路')
})
