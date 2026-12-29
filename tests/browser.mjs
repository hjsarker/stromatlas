import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
const browser = await chromium.launch()
const feed = readFileSync('public/archive.json', 'utf8')
const destination = 'http://127.0.0.1:8765/'
try {
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1024, 800],
    [768, 1024],
    [430, 932],
    [390, 844],
    [360, 740],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/api/grid', (route) =>
      route.fulfill({
        contentType: 'application/json',
        body: feed,
        headers: { 'Access-Control-Allow-Origin': '*' },
      }),
    )
    await page.route('**/api/wind', (r) => r.abort())
    await page.route('**/snapshots/fleet.json', (r) => r.abort())
    await page.route('**/snapshots/grid.json', (r) => r.abort())
    await page.goto(destination)
    const nav = page.locator('nav')
    const button = (name) => page.getByRole('button', { name, exact: true })
    await page.locator('.exchange').first().waitFor()
    await page.locator('.mapstate').waitFor({ state: 'hidden' })
    assert.equal(await page.locator('.exchange').count(), 11)
    assert.ok(
      await page
        .locator('.latest')
        .evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight),
    )
    assert.ok(await page.locator('header').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    if (width === 1440) await page.screenshot({ path: 'overview.jpg', quality: 94 })
    await button('Previous quarter hour').click()
    assert.equal(await page.locator('input[type=range]').inputValue(), '94')
    await page.locator('.latest').click()
    assert.equal(await page.locator('input[type=range]').inputValue(), '95')
    await button('Choose replay window').click()
    await page.getByText('6 days earlier', { exact: true }).click()
    assert.equal(await page.locator('.clock span').innerText(), 'Replay')
    await nav.getByText('Market', { exact: true }).click()
    await page.getByText('Offshore capture price', { exact: true }).waitFor()
    await page.locator('.plot-select').press('Home')
    assert.equal(await page.locator('.history input').inputValue(), '0')
    assert.ok(await page.locator('.market').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('.market .export').click(),
    ])
    const csv = readFileSync(await download.path(), 'utf8')
      .trim()
      .split(/\r?\n/)
    assert.equal(csv.length, 97)
    assert.equal(csv[0].split(',').length, csv[1].split(',').length)
    await page.locator('.latest').click()
    await nav.getByText('Overview').click()
    await button('Map layers').click()
    await page.getByRole('switch', { name: 'Onshore wind by district' }).click()
    assert.ok((await page.locator('.site.wind').count()) > 0)
    await button('Close').click()
    await nav.getByText('Offshore wind').click()
    await button('Find a plant').click()
    await page.getByRole('textbox').fill('Nordergruende')
    await page.getByRole('textbox').press('Enter')
    await page.getByText('Installed capacity').waitFor()
    assert.match(page.url(), /plant=Nordergr/)
    await page.locator('.turbine').first().waitFor({ state: 'visible', timeout: 5000 })
    assert.equal(await page.locator('.turbine').count(), 18)
    await page.getByText('No model value for this hour.', { exact: true }).waitFor()
    if (width <= 740) {
      const windBox = await page.locator('.wind-sea').boundingBox()
      const footer = await page.locator('footer').boundingBox()
      assert.ok(windBox.y + windBox.height <= footer.y)
    }
    await button('Zoom out').click()
    await button('Reset map').click()
    assert.equal(await page.locator('.turbine').count(), 18)
    const marker = await page.locator('.site.selected').boundingBox()
    if (width <= 740)
      assert.ok(marker.y + marker.height < (await page.locator('aside').boundingBox()).y)
    await nav.getByText('Cross-border').click()
    await page.locator('.exchange').first().click()
    assert.equal(await page.locator('.bdetail').count(), 1)
    await page.locator('.language').click()
    assert.ok(await page.locator('header').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    await nav.getByText('Übersicht').click()
    await button('Daten und Methode').click()
    await page.getByText('Offshore-Datenprüfung').waitFor()
    await page.keyboard.press('Escape')
    assert.deepEqual(errors, [])
    await page.close()
    console.log(width, height, 'OK')
  }
  for (const width of [1440, 360]) {
    const page = await browser.newPage({
      viewport: { width, height: 800 },
      reducedMotion: 'reduce',
    })
    const d = JSON.parse(feed)
    const t = Math.floor(Date.now() / 900000) * 900000 - 900000
    const projected = {
      t,
      m: Array(11).fill(null),
      l: null,
      r: null,
      b: null,
      c: null,
      offshore: 6600,
      onshore: 29000,
      solar: 1500,
      demand: 50000,
    }
    const report = {
      ...projected,
      t: t - 8 * 900000,
      m: [6200, 23000, ...Array(9).fill(null)],
      l: 51000,
      r: [4700, 1500],
    }
    const saved = { ...report, t: t - 12 * 900000, b: Array(11).fill(601) }
    const recovery = { version: 1, generated: saved.t + 900000, rows: [saved] }
    await page.route('**/snapshots/grid.json', (r) =>
      r.fulfill({ json: recovery, headers: { 'Access-Control-Allow-Origin': '*' } }),
    )
    d.rows = [report, projected]
    d.generated = t + 900000
    await page.route('**/archive.json', (r) => r.abort())
    await page.route('**/api/grid', (r) =>
      r.fulfill({ json: d, headers: { 'Access-Control-Allow-Origin': '*' } }),
    )
    await page.goto(destination)
    const title = page.locator('.hero span').first()
    await page.locator('.hero .predicted').waitFor({ state: 'attached', timeout: 8000 })
    await page.locator('.key .flow-time').nth(1).waitFor({ timeout: 8000 })
    const times = await page.locator('.key .flow-time').allTextContents()
    assert.equal(new Set(times).size, 2)
    assert.equal(await page.locator('.exchange').count(), 11)
    assert.ok((await page.locator('.exchange').first().getAttribute('title')).includes(times[0]))
    const originalTime = await page.locator('.clock strong').textContent()
    assert.ok(!times.includes(originalTime.trim()))
    await page.getByRole('button', { name: 'Previous quarter hour' }).click()
    assert.equal(await page.locator('.exchange, .flow-time').count(), 0)
    await page.locator('.latest').click()
    await page.locator('.exchange').first().click()
    assert.equal((await page.locator('.clock strong').textContent()).trim(), times[0])
    assert.match(await page.locator('.borderlist').textContent(), /601/)
    await page.locator('nav').getByText('Overview').click()
    assert.equal(await page.locator('.clock strong').textContent(), originalTime)
    console.log(width, 'dated animation fallback and exact replay OK')
    if (width === 360) {
      assert.match(await page.locator('.sheet-handle').innerText(), /Wind forecast/i)
      await page.locator('.sheet-handle').click()
    }
    assert.equal(await title.textContent(), 'Wind forecast')
    assert.match(await page.locator('.main-value').innerText(), /35.6/)
    assert.match(await page.locator('.two').first().innerText(), /Demand forecast/)
    assert.equal(await page.locator('.forecast-bar').count(), 3)
    assert.equal(await page.locator('.ratio').count(), 0)
    assert.ok(await page.locator('header').evaluate((el) => el.scrollWidth <= el.clientWidth + 1))
    d.generated++
    d.rows = [
      { ...projected, m: [6000, 24000, 1400, ...Array(8).fill(null)], l: 51000, ec: ['offshore'] },
    ]
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await page.locator('.hero .muted').waitFor({ state: 'attached', timeout: 8000 })
    assert.equal(await title.textContent(), 'Total wind power')
    assert.equal(await page.locator('.forecast-bar').count(), 0)
    assert.equal(await page.locator('.ratio').count(), 1)
    const clock = page.locator('.clock strong')
    const latestTime = await clock.textContent()
    const before = [-810, -994, -2206, 447, 1314, -314, -403, -1170, -2175, 227, -1875]
    d.generated++
    d.rows = [
      { ...d.rows[0], t: t - 900000, b: before },
      { ...d.rows[0], b: [-538, -997, -2194, 0, 787, -327, -309, -1171, 0, 0, -364] },
    ]
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await page.locator('nav').getByText('Cross-border').click()
    await page.locator('.age', { hasText: 'Delayed' }).waitFor({ timeout: 8000 })
    assert.notEqual(await clock.textContent(), latestTime)
    assert.equal(await page.locator('.exchange').count(), 11)
    assert.match(await page.locator('.borderlist button').nth(3).textContent(), /447/)
    assert.match(await page.locator('aside .note').first().textContent(), /dropped to zero/)
    d.generated++
    d.rows[1].b = before.with(3, 301)
    d.rows[1].r = [4500, 1500]
    await page.evaluate(() => window.dispatchEvent(new Event('online')))
    await page
      .locator('.borderlist button')
      .nth(3)
      .filter({ hasText: '301' })
      .waitFor({ state: 'attached', timeout: 8000 })
    assert.equal(await clock.textContent(), latestTime)
    assert.doesNotMatch(await page.locator('.age').textContent(), /Delayed/)
    await page.locator('nav').getByText('Overview').click()
    assert.equal(await page.locator('.flow-time').count(), 0)
    assert.equal(await page.locator('.exchange').count(), 11)
    console.log(width, 'border delay and correction OK')
    await page.close()
    console.log(width, 'forecast and automatic recovery OK')
  }
  const offline = await browser.newPage()
  const failed = []
  await offline.route(
    (url) => url.protocol === 'https:',
    (route) => {
      failed.push(new URL(route.request().url()).hostname)
      return route.abort('failed')
    },
  )
  await offline.goto(destination)
  await offline
    .getByText('Saved data', { exact: true })
    .waitFor({ state: 'attached', timeout: 8000 })
    .catch(async (e) => {
      console.error('Attempted sources:', failed, await offline.locator('header').innerText())
      throw e
    })
  assert.ok(
    failed.includes('stromatlas-hjsarker.vercel.app') &&
      failed.includes('raw.githubusercontent.com'),
  )
  await offline.locator('.exchange').first().waitFor()
  console.log('Offline data fallback OK')
} finally {
  await browser.close()
}
