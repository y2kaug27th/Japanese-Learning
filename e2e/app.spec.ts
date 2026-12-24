import { readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { csv, row, sample } from '../tests/helpers'

const deck = (page: Page, body = sample()) => page.route('**/raw.githubusercontent.com/**', (r) =>
  r.request().url().endsWith('.csv') ? r.fulfill({ body, contentType: 'text/plain; charset=utf-8', headers: { 'access-control-allow-origin': '*' } }) : r.fulfill({ status: 404 }))
const errors: string[] = []
test.beforeEach(({ page }) => { errors.length = 0; page.on('pageerror', (e) => errors.push(e.message)) })
test.afterEach(() => expect(errors).toEqual([]))
async function install(page: Page) {
  await deck(page)
  await page.goto('/#/review')
  await page.getByRole('button', { name: '下載單字' }).click()
  await expect(page.getByRole('button', { name: '顯示答案' })).toBeVisible()
}

test('下載失敗可以重試', async ({ page }) => {
  await page.route('**/raw.githubusercontent.com/**', (r) => r.abort())
  await page.goto('/#/vocab')
  await page.getByRole('button', { name: '下載單字' }).click()
  await expect(page.getByRole('heading', { name: '無法下載單字' })).toBeVisible()
  await page.unroute('**/raw.githubusercontent.com/**'); await deck(page)
  await page.getByRole('button', { name: '重新下載' }).click()
  await expect(page.getByText('30 個單字')).toBeVisible()
})

test('鍵盤複習、復原、重新整理後進度還在', async ({ page }) => {
  await install(page)
  await expect(page.getByText('共 10 張')).toBeVisible()
  await expect(page.locator('.card rt')).toHaveCount(0) // 正面不給讀音
  const first = await page.locator('.card .w').textContent()
  await page.locator('body').press(' ')
  await expect(page.locator('.card .def')).toHaveText('中文w0')
  await expect(page.locator('#ans')).toBeFocused()
  await page.keyboard.press('4')
  await expect(page.getByText('第 2 張')).toBeVisible()
  await expect(page.getByRole('button', { name: '顯示答案' })).toBeFocused()
  await page.getByRole('button', { name: '復原上一張' }).click()
  await expect(page.getByText('第 1 張')).toBeVisible()
  await expect(page.locator('.card .w')).toHaveText(first!)
  await page.getByRole('button', { name: '顯示答案' }).click()
  await page.getByRole('button', { name: '簡單' }).click()
  await expect(page.getByText('第 2 張')).toBeVisible()
  await page.reload()
  await expect(page.getByText('共 9 張')).toBeVisible()
  await page.goto('/#/')
  await expect(page.getByText('9 張單字卡等你複習')).toBeVisible()
})

test('複習到完，顯示結果', async ({ page }) => {
  await install(page)
  for (let i = 1; i <= 10; i++) {
    await expect(page.getByText(`第 ${i} 張`)).toBeVisible()
    await page.getByRole('button', { name: '顯示答案' }).click(); await page.keyboard.press('4')
  }
  await expect(page.getByRole('heading', { name: '今天複習完了' })).toBeVisible()
  await expect(page.getByText('今天評分 10 次，答對 10 次')).toBeVisible()
})

test('備份、清除、還原', async ({ page }) => {
  await install(page)
  await page.keyboard.press(' '); await page.keyboard.press('3')
  await expect(page.getByText('第 2 張')).toBeVisible()
  await page.goto('/#/log')
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: '匯出備份' }).click()
  const path = await (await dl).path()
  expect(JSON.parse(readFileSync(path, 'utf8')).cards).toHaveLength(1)
  await page.getByRole('button', { name: '清除複習進度…' }).click()
  const box = page.getByRole('dialog')
  await expect(box.getByRole('button', { name: '取消' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(box).toBeHidden()
  await expect(page.getByRole('button', { name: '清除複習進度…' })).toBeFocused()
  await page.getByRole('button', { name: '清除複習進度…' }).click()
  await box.getByRole('button', { name: '清除複習進度' }).click()
  await expect(page.getByText('學過 0 個字')).toBeVisible()
  await page.locator('input[type=file]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{}') })
  await expect(page.getByText('這不是日文百科的備份檔')).toBeVisible()
  await page.locator('input[type=file]').setInputFiles(path)
  await box.getByRole('button', { name: '匯入並取代' }).click()
  await expect(page.getByText('學過 1 個字')).toBeVisible()
})

test('暫停的卡片可以恢復', async ({ page }) => {
  await install(page)
  await page.getByRole('button', { name: '暫停這張' }).click()
  await expect(page.locator('.card .w')).toHaveText('言葉1')
  await page.goto('/#/log')
  await page.getByRole('button', { name: '恢復 言葉0' }).click()
  await page.goto('/#/review')
  await expect(page.locator('.card .w')).toHaveText('言葉0')
})

test('主題：查看紀錄、遮住中譯、篩選、搜尋', async ({ page }) => {
  await page.goto('/#/topics/G')
  await expect(page.getByText('126 個主題')).toBeVisible()
  await page.getByRole('button', { name: 'N3' }).click()
  await expect(page).toHaveURL(/level=N3/)
  await page.goto('/#/t/G2-4')
  await expect(page.getByText('第 1 次查看')).toBeVisible()
  await page.getByLabel('遮住中譯').check()
  await expect(page.getByText('貓在房間裡。')).toHaveCount(0)
  await page.getByRole('button', { name: '顯示中譯' }).nth(1).click()
  await expect(page.getByText('貓在房間裡。')).toBeFocused()
  await page.getByRole('searchbox').fill('テシマウ'); await page.keyboard.press('Enter')
  await expect(page.getByRole('heading', { level: 1 })).toBeFocused()
  await expect(page.getByRole('link', { name: /常見縮約/ })).toBeVisible()
  await page.goto('/#/search/%E3%81%AB')
  await expect(page.locator('.row .t').first()).toHaveText('に')
  await page.goto('/#/search/zzz')
  await expect(page.getByRole('heading', { name: '找不到符合的內容' })).toBeVisible()
  await page.goto('/#/log')
  await expect(page.locator('main .row .t').first()).toHaveText('に')
})

test('更新單字：先看變更再套用', async ({ page }) => {
  await install(page)
  await page.route('**/api.github.com/**', (r) => r.fulfill({ json: [{ name: 'legacy-v1' }, { name: '26.12.22_4' }, { name: '26.12.22_10' }], headers: { 'access-control-allow-origin': '*' } }))
  await page.unroute('**/raw.githubusercontent.com/**')
  await deck(page, csv([row({ id: 'w0', level: 5, w: '言葉0', kana: 'ことば', zh: '改過' }), row({ id: 'new', level: 5, w: '新しい' })]))
  await page.goto('/#/settings')
  await page.getByRole('button', { name: '檢查更新' }).click()
  await expect(page.getByRole('heading', { name: '有新版單字 26.12.22_10' })).toBeVisible()
  await expect(page.getByText('新增 1 字，移除 29 字，修改內容 1 字')).toBeVisible()
  await page.getByRole('button', { name: '更新單字' }).click()
  await expect(page.getByText('目前版本 26.12.22_10')).toBeVisible()
})

test('設定會影響新字數；不合理的數字不儲存', async ({ page }) => {
  await install(page)
  await page.goto('/#/settings')
  await page.getByLabel('每天新字').fill('3')
  await page.getByLabel('目標記得率').fill('500')
  await expect(page.getByText('請輸入 80 到 97 的整數')).toBeVisible()
  await page.goto('/#/review')
  await expect(page.getByText('共 3 張')).toBeVisible()
})

for (const [w, h] of [[320, 640], [375, 812], [768, 1024], [1280, 860]] as const) test(`${w}px 沒有水平溢出`, async ({ page }) => {
  await page.setViewportSize({ width: w, height: h })
  await install(page)
  for (const p of ['/', '/topics/G', '/topics/P', '/t/G2-4', '/t/V1-2', '/t/G3-1', '/t/P1-1', '/vocab', '/review', '/practice', '/log', '/settings', '/search/に']) {
    await page.goto('/#' + p)
    await expect(page.locator('h1')).toBeAttached()
    await page.waitForTimeout(150)
    if (p === '/review') { await page.getByRole('button', { name: '顯示答案' }).click() }
    expect(await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - Math.ceil(document.body.getBoundingClientRect().width))), p).toBe(0)
    const small = await page.evaluate(() => [...document.querySelectorAll('main button, main a:not(p a, li:not(:has(.tap)) > a)')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.height < 24 || r.width < 24) }).map((e) => e.textContent))
    expect(small, p).toEqual([])
  }
})

test('主題：選級別後各區數量跟著變，切換分區保留級別', async ({ page }) => {
  await page.goto('/#/topics/G')
  const nav = page.getByRole('navigation', { name: '主題分類' })
  const counts = () => nav.locator('a .num').allTextContents()
  const all = await counts()
  expect(all.map(Number).reduce((a, b) => a + b)).toBe(241)
  for (const lv of ['N5', 'N4', 'N3']) {
    const button = page.getByRole('button', { name: lv, exact: true })
    await button.click()
    await expect(button).toHaveAttribute('aria-pressed', 'true')
    const now = await counts()
    expect(now).not.toEqual(all)
    for (let i = 0; i < 4; i++) {
      await nav.getByRole('link').nth(i).click()
      await expect(nav.getByRole('link').nth(i)).toHaveAttribute('aria-current', 'page')
      await expect(page).toHaveURL(new RegExp('level=' + lv))
      await expect(page.locator('.rows > li')).toHaveCount(+now[i])
    }
  }
})
