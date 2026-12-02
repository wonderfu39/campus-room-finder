const assert = require('node:assert/strict')
const { startBrowser, signIn } = require('./browser.cjs')

async function run() {
  const browser = await startBrowser()
  try {
    const page = await signIn(browser, 'student', 1150, 880)
    const slider = page.getByTestId('time-slider')
    await slider.scrollIntoViewIfNeeded()
    const firstNode = await slider.elementHandle()
    const box = await slider.boundingBox()
    const thumbRadius = 9
    const xAt = (minute) =>
      box.x + thumbRadius + ((box.width - 2 * thumbRadius) * (minute - 480)) / (1315 - 480)
    const y = box.y + box.height / 2
    let releaseReplies
    const gate = new Promise((resolve) => {
      releaseReplies = resolve
    })
    let delayed = 0
    // Hold real board requests until after mouseup, making every intermediate frame pending.
    await page.route('**/api/board?**', async (route) => {
      delayed++
      await gate
      await route.continue()
    })
    try {
      await page.mouse.move(xAt(840), y)
      await page.mouse.down()
      await page.mouse.move(xAt(860), y, { steps: 4 })
      await page.waitForFunction(
        () => document.querySelector('[data-testid="query-start"]').value !== '14:00',
      )
      assert(await firstNode.evaluate((node) => node.isConnected), 'drag detached the slider')
      assert(await page.getByTestId('follow').isDisabled(), 'stale room can still be followed')
      assert(
        await page.getByTestId('room-305').isVisible(),
        'map disappeared during pending request',
      )
      for (const target of [890, 925, 960, 990, 1040]) {
        await page.mouse.move(xAt(target), y, { steps: 4 })
        const value = Number(await slider.inputValue())
        assert(
          Math.abs(value - target) <= 5,
          'pointer moved to ' + target + ' but input shows ' + value,
        )
        assert(
          await firstNode.evaluate(
            (node) => node === document.querySelector('[data-testid="time-slider"]'),
          ),
        )
      }
      await page.mouse.up()
      assert(delayed > 1, 'expected multiple overlapping board requests')
    } finally {
      releaseReplies()
    }
    await page.waitForFunction(() => {
      const result = document.querySelector('[data-testid="room-recommendation"]')
      return result && result.getAttribute('aria-busy') === 'false'
    })
    assert(Math.abs(Number(await slider.inputValue()) - 1040) <= 5)
    await page.setViewportSize({ width: 320, height: 844 })
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByTestId('room-302').click()
    const detail = page.getByRole('region', { name: '302 教室当天课表' })
    assert(
      await detail.evaluate(
        (el) =>
          el === document.activeElement && el.getBoundingClientRect().top < innerHeight * 0.75,
      ),
    )
    await page.getByRole('button', { name: '返回楼层图', exact: false }).click()
    assert(await page.getByTestId('room-302').evaluate((el) => el === document.activeElement))
    assert(
      await page
        .getByTestId('query-start')
        .evaluate((el) => el.getBoundingClientRect().width >= 138),
      'time input hides minutes',
    )
    console.log(
      'PASS · delayed API, continuous native mouse drag, stable map, stale-follow guard and mobile detail return',
    )
  } finally {
    await browser.close()
  }
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
