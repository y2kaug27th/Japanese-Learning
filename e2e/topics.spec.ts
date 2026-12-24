import { readdirSync } from 'node:fs'
import { expect, test } from '@playwright/test'
// 每個主題頁都要能開、顯示已校對與來源，手機寬度不能水平溢出
const ids = ['grammar', 'communication', 'vocab', 'sound'].flatMap((d) => readdirSync(`content/${d}`)).map((f) => f.replace('.mdx', ''))
const n = 8
for (let k = 0; k < n; k++) test(`主題頁 ${k + 1}/${n}`, async ({ page }) => {
  test.setTimeout(90_000)
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.setViewportSize({ width: 320, height: 700 })
  const bad: string[] = []
  for (const id of ids.filter((_, i) => i % n === k)) {
    await page.goto(`/#/t/${id}`)
    await expect(page.locator(`main article[data-topic="${id}"] [data-toc]`).first(), id).toBeVisible()
    await expect(page.getByText('內容已對照來源校對').first(), id).toBeAttached()
    const over = await page.evaluate(() => document.documentElement.scrollWidth - Math.ceil(document.body.getBoundingClientRect().width))
    if (over > 0) bad.push(`${id} +${over}px`)
  }
  expect(bad).toEqual([])
  expect(errors).toEqual([])
})
