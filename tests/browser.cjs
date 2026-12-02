const { chromium } = require('playwright')
const assert = require('node:assert/strict')

const baseURL = process.env.BASE_URL || 'http://127.0.0.1:8080'
async function startBrowser() {
  return chromium.launch({ executablePath: process.env.BROWSER_BIN || undefined, headless: true })
}

async function signIn(browser, username, width = 1150, height = 880) {
  const context = await browser.newContext({
    baseURL,
    viewport: { width, height },
    locale: 'zh-CN',
  })
  const page = await context.newPage()
  await page.goto('/')
  const role = username.replace(/\d+$/, '')
  if (username === role) {
    await page.getByTestId('enter-' + role).click()
  } else {
    await page.getByText('使用其他演示账号', { exact: true }).click()
    await page.getByTestId('account').fill(username)
    await page.getByTestId('password').fill('roomdemo')
    await page.getByTestId('login').click()
  }
  const home = { student: 'room-recommendation', club: 'req-title', admin: 'admin-queue' }
  await page.getByTestId(home[role]).waitFor()
  assert(
    await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
    'horizontal overflow',
  )
  return page
}

async function registerSlot(admin, title) {
  await admin.getByTestId('occ-open').click()
  await admin.getByTestId('occ-room').selectOption('305')
  await admin.getByTestId('occ-title').fill(title)
  await admin.getByTestId('occ-start').fill('15:10')
  await admin.getByTestId('occ-end').fill('16:00')
  const response = admin.waitForResponse(
    (r) => r.url().endsWith('/api/occupancies') && r.request().method() === 'POST',
  )
  await admin.getByTestId('occ-submit').click()
  const saved = await response
  assert.equal(saved.status(), 201)
  return (await saved.json()).id
}

module.exports = { baseURL, startBrowser, signIn, registerSlot }
