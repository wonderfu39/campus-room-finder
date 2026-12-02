const assert = require('node:assert/strict');
const { resolve } = require('node:path');
const { pathToFileURL } = require('node:url');
const { statSync } = require('node:fs');
const { startBrowser } = require('../tests/browser.cjs');

async function main() {
  const index = resolve(process.argv[2] || 'web/dist/index.html');
  const url = pathToFileURL(index);
  const movie = new URL('media/multi-role.mp4', url);
  assert(statSync(movie).size > 0, 'recorded demo is missing');
  const browser = await startBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
    const errors = [];
    const external = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route(/^https?:/, route => {
      external.push(route.request().url());
      return route.abort();
    });

    await page.goto(url.href);
    assert.equal(await page.locator('video').evaluate(video => video.src), movie.href);
    if (await page.locator('video').evaluate(video => !!video.canPlayType('video/mp4; codecs="avc1.42E01E"'))) {
      await page.waitForFunction(() => document.querySelector('video').readyState >= 1);
      assert(Math.abs(await page.locator('video').evaluate(video => video.duration) - 45) < 1);
    }
    await page.getByTestId('demo-start').click();
    await page.getByTestId('room-305').getByText('整段可用').waitFor();
    await page.getByLabel('计划结束').selectOption('1050');
    await page.getByRole('checkbox').check();
    await page.locator('.route').first().waitFor();
    await page.getByTestId('time-slider').fill('900');
    await page.getByText('15:00 开始自习').waitFor();
    await page.getByTestId('demo-step-1').click();
    await page.getByTestId('room-305').getByText('时段占用').waitFor();
    await page.getByRole('button', {name: '改去 308 教室'}).click();
    await page.getByRole('heading', {name: '已改选 308'}).waitFor();
    assert.equal(await page.getByTestId('room-308').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.getByLabel('计划结束').inputValue(), '960');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
    assert.deepEqual(errors, []);
    assert.deepEqual(external, []);
    console.log('PASS · file://, offline timeline, routes, 305 → 308 until 16:00, recording and mobile layout');
  } finally {
    await browser.close();
  }
}

main().catch(error => {console.error(error); process.exitCode = 1;});
