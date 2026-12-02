const assert = require('node:assert/strict')
const { resolve } = require('node:path')
const { pathToFileURL } = require('node:url')
const { statSync } = require('node:fs')
const { startBrowser } = require('../tests/browser.cjs')

async function switchRole(page, role) {
  await page.getByRole('button', { name: '切换角色' }).click()
  await page.getByTestId('switch-role-' + role).click()
}

async function main() {
  const target = process.argv[2] || 'web/dist/index.html'
  const url = /^https?:/.test(target) ? new URL(target) : pathToFileURL(resolve(target))
  const movie = new URL('media/multi-role.mp4', url)
  if (url.protocol === 'file:') assert(statSync(movie).size > 0, 'recorded demo is missing')

  const browser = await startBrowser()
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      locale: 'zh-CN',
      reducedMotion: 'reduce',
    })
    const errors = []
    const unexpected = []
    page.on('pageerror', (error) => errors.push(error.message))
    await page.route(/^https?:/, (route) => {
      const resource = new URL(route.request().url())
      if (
        url.protocol !== 'file:' &&
        resource.origin === url.origin &&
        (resource.pathname === url.pathname ||
          resource.href === movie.href ||
          resource.href === new URL('media/poster.jpg', url).href)
      )
        return route.continue()
      unexpected.push(resource.href)
      return route.abort()
    })
    await page.goto(url.href)
    await page.getByTestId('enter-student').waitFor()
    const video = page.locator('video')
    assert.equal(await video.evaluate((el) => el.src), movie.href)
    if (await video.evaluate((el) => !!el.canPlayType('video/mp4; codecs="avc1.42E01E"'))) {
      await page.getByText('看 45 秒实录', { exact: true }).click()
      await video.evaluate((el) => {
        el.preload = 'metadata'
        el.load()
      })
      await page.waitForFunction(() => document.querySelector('video').readyState >= 1)
      assert(Math.abs((await video.evaluate((el) => el.duration)) - 45) < 1)
    }
    await page.getByTestId('enter-student').click()
    await page.getByTestId('room-recommendation').getByText('305 教室', { exact: true }).waitFor()
    await page.getByTestId('query-end').fill('17:30')
    await page.getByTestId('allow-switch').check()
    await page.locator('.route').first().waitFor()
    await page.getByTestId('query-end').fill('16:00')
    await page.getByTestId('time-slider').fill('900')
    await page
      .getByTestId('query-start')
      .evaluate((el) => el.value === '15:00')
      .then(assert.ok)
    const slider = page.getByTestId('time-slider')
    const ticks = page.getByTestId('start-time-scale').locator('time')
    const period = page.getByTestId('study-period')
    await slider.fill('1260')
    assert.equal(await page.getByTestId('query-end').inputValue(), '22:00')
    assert.equal(await period.innerText(), '21:00–22:00')
    assert.deepEqual(await ticks.allTextContents(), ['08:00', '21:55'])
    const firstTick = await ticks.first().boundingBox()
    const lastTick = await ticks.last().boundingBox()
    const interval = await period.boundingBox()
    assert(firstTick.x < lastTick.x && firstTick.y === lastTick.y)
    assert(interval.y >= lastTick.y + lastTick.height, 'study period overlaps the scale')
    await slider.press('End')
    assert.equal(await period.innerText(), '21:55–22:00')
    await slider.press('ArrowLeft')
    assert.equal(await period.innerText(), '21:50–22:00')
    await page.getByTestId('query-start').fill('14:00')
    await page.getByTestId('query-end').fill('16:00')
    await page.getByTestId('follow').click()
    const plan = page.locator('.plan')
    await plan.getByText('已关注的自习', { exact: true }).waitFor()

    await switchRole(page, 'club')
    const title = '社团项目答辩'
    await page.getByTestId('req-title').fill(title)
    await page.getByTestId('req-room').selectOption('305')
    await page.getByTestId('req-start').fill('15:10')
    await page.getByTestId('req-end').fill('16:10')
    await page.getByTestId('req-submit').click()
    await page
      .getByTestId('req-feedback')
      .getByText(/等待管理员审批/)
      .waitFor()

    await switchRole(page, 'admin')
    await page
      .locator('.booking')
      .filter({ hasText: title })
      .getByRole('button', { name: '批准用室' })
      .click()
    await page.getByTestId('approve-feedback').waitFor()
    await switchRole(page, 'student')
    await plan.getByText('需要换教室', { exact: true }).waitFor()
    await page.getByTestId('query-end').fill('13:00')
    await page.getByTestId('switch-308').waitFor()
    await page.getByTestId('switch-308').click()
    await plan
      .locator('h2')
      .filter({ hasText: /308.*15:10.*16:00/ })
      .waitFor()

    await switchRole(page, 'club')
    await page
      .locator('.booking')
      .filter({ hasText: title })
      .getByText('已批准', { exact: true })
      .waitFor()
    for (const role of ['student', 'club', 'admin']) {
      await page.setViewportSize({ width: 320, height: 700 })
      await switchRole(page, role)
      assert(
        await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1),
        role + ' overflows at 320px',
      )
    }
    await page.reload()
    await page.getByTestId('enter-student').click()
    await page.getByTestId('room-recommendation').getByText('305 教室', { exact: true }).waitFor()
    assert.equal(await plan.count(), 0, 'a fresh preview should start before the activity')
    assert.deepEqual(errors, [])
    assert.deepEqual(unexpected, [])
    console.log(
      'PASS · three roles, time slider, one-switch route, 305 → 308 until 16:00, 320px layout, video and restart',
    )
  } finally {
    await browser.close()
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
