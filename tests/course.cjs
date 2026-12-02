const assert = require('node:assert/strict')
const { startBrowser, signIn, registerSlot } = require('./browser.cjs')

async function run() {
  const browser = await startBrowser()
  let student, admin, slot, plan
  try {
    student = await signIn(browser, 'student29', 390, 840)
    admin = await signIn(browser, 'admin')
    assert.match(await student.getByTestId('room-recommendation').innerText(), /305 教室/)
    const save = student.waitForResponse(
      (r) => r.url().endsWith('/api/plans') && r.request().method() === 'POST',
    )
    await student.getByTestId('follow').click()
    plan = (await (await save).json()).id
    slot = await registerSlot(admin, '期末验收·答辩')
    await student.getByTestId('refresh').click()
    const changed = student.waitForResponse(
      (r) => r.url().endsWith('/switch') && r.request().method() === 'POST',
    )
    await student.getByTestId('switch-308').click()
    assert.equal((await changed).status(), 200)
    const board = await (await student.request.get('/api/board')).json()
    assert.equal(board.plans[0].room_id, '308')
    assert.equal(board.plans[0].end, 960)
    await admin.getByTestId('admin-schedule').click()
    await admin.getByTestId('schedule-room').selectOption('305')
    await admin.getByTestId('schedule-temporary').check()
    await admin.getByTestId('occ-remove-' + slot).click()
    const revoked = admin.waitForResponse(
      (r) => r.url().endsWith('/api/occupancies/' + slot) && r.request().method() === 'DELETE',
    )
    await admin.getByTestId('occ-confirm-' + slot).click()
    assert.equal((await revoked).status(), 200)
    slot = null
    console.log('PASS · mobile student and desktop administrator, 305 → 308 until 16:00')
  } finally {
    try {
      if (slot) await admin.request.delete('/api/occupancies/' + slot)
      if (plan) await student.request.delete('/api/plans/' + plan)
    } finally {
      await browser.close()
    }
  }
}
run().catch((e) => {
  console.error(e)
  process.exitCode = 1
})
