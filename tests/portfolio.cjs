const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { spawn, execFileSync } = require('node:child_process')
const { once } = require('node:events')
const { performance } = require('node:perf_hooks')
const { startBrowser, signIn } = require('./browser.cjs')

const record = process.argv.includes('--record')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const output = path.resolve(__dirname, '../docs/media')
const ffmpeg = process.env.FFMPEG_BIN || 'ffmpeg'

// Capture the two actual browser sessions at playback time, with a role heading and a step caption.
async function recordViews(browser, student, state) {
  const compositor = await browser.newPage()
  await compositor.setContent('<canvas width="1440" height="850"></canvas>')
  fs.mkdirSync(output, { recursive: true })
  const temporary = fs.mkdtempSync(path.join(output, '.recording-'))
  const movie = path.join(temporary, 'multi-role.mp4')
  const codecs = execFileSync(ffmpeg, ['-hide_banner', '-encoders'], { encoding: 'utf8' })
  const video = /\blibx264\b/.test(codecs)
    ? ['-c:v', 'libx264', '-crf', '19']
    : ['-c:v', 'libopenh264', '-b:v', '3M']
  const rate = 12
  const encoder = spawn(
    ffmpeg,
    [
      '-y',
      '-loglevel',
      'error',
      '-f',
      'image2pipe',
      '-framerate',
      String(rate),
      '-i',
      'pipe:0',
      ...video,
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      movie,
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  )
  const exited = once(encoder, 'exit')
  let frame = 0,
    captured = 0
  const started = performance.now()
  try {
    while (frame < 45 * rate) {
      const [left, right] = await Promise.all(
        [student, state.page].map((p) =>
          p.screenshot({ type: 'jpeg', quality: 88, timeout: 6000 }),
        ),
      )
      captured++
      const jpg = await compositor.evaluate(
        async ({ left, right, who, n, caption, t }) => {
          const canvas = document.querySelector('canvas'),
            g = canvas.getContext('2d')
          const images = await Promise.all(
            [left, right].map(async (src) => {
              const image = new Image()
              image.src = 'data:image/jpeg;base64,' + src
              await image.decode()
              return image
            }),
          )
          g.fillStyle = '#faf9f6'
          g.fillRect(0, 0, 1440, 850)
          g.font = 'bold 24px "PingFang SC",sans-serif'
          g.fillStyle = '#a14d32'
          g.fillText('哪间空', 28, 41)
          g.font = '16px "PingFang SC",sans-serif'
          g.fillStyle = '#46453e'
          g.fillText('真实多端演示  /  校园教室导览', 123, 39)
          g.fillStyle = '#eeebe3'
          g.fillRect(24, 60, 396, 676)
          g.fillRect(434, 60, 982, 676)
          function view(image, x, width, label) {
            g.fillStyle = '#53664d'
            g.fillRect(x, 60, width, 33)
            g.fillStyle = 'white'
            g.font = 'bold 15px "PingFang SC",sans-serif'
            g.fillText(label, x + 13, 82)
            const ratio = Math.min(width / image.width, 643 / image.height)
            g.drawImage(
              image,
              x + (width - image.width * ratio) / 2,
              93,
              image.width * ratio,
              image.height * ratio,
            )
          }
          view(images[0], 24, 396, '学生  /  手机')
          view(images[1], 434, 982, who + '  /  桌面')
          g.fillStyle = '#a14d32'
          g.font = 'bold 22px monospace'
          g.fillText('0' + n, 28, 792)
          g.fillStyle = '#282924'
          g.font = 'bold 24px "PingFang SC",sans-serif'
          g.fillText(caption, 91, 791)
          g.fillStyle = '#d8d1c5'
          g.fillRect(29, 825, 1382, 3)
          g.fillStyle = '#a14d32'
          g.fillRect(29, 825, 1382 * t, 3)
          return canvas.toDataURL('image/jpeg', 0.88).split(',')[1]
        },
        {
          left: left.toString('base64'),
          right: right.toString('base64'),
          who: state.who,
          n: state.n,
          caption: state.caption,
          t: frame / (45 * rate),
        },
      )
      const buffer = Buffer.from(jpg, 'base64')
      const target = Math.min(
        45 * rate,
        Math.max(frame + 1, Math.floor(((performance.now() - started) / 1000) * rate) + 1),
      )
      while (frame < target) {
        if (encoder.exitCode !== null)
          throw new Error('Video encoder exited before capture finished')
        if (!encoder.stdin.write(buffer)) {
          await Promise.race([
            once(encoder.stdin, 'drain'),
            exited.then(() => {
              throw new Error('Video encoder stopped while receiving frames')
            }),
          ])
        }
        frame++
      }
      await sleep(Math.max(0, started + (frame / rate) * 1000 - performance.now()))
    }
    encoder.stdin.end()
    const [code] = await exited
    assert.equal(code, 0, 'ffmpeg encoding')
    console.log(
      'Recorded ' + captured + ' live browser captures across ' + frame + ' encoded frames.',
    )
    execFileSync(ffmpeg, [
      '-y',
      '-loglevel',
      'error',
      '-ss',
      '21',
      '-i',
      movie,
      '-frames:v',
      '1',
      path.join(temporary, 'poster.jpg'),
    ])
    for (const name of ['multi-role.mp4', 'poster.jpg'])
      fs.renameSync(path.join(temporary, name), path.join(output, name))
  } finally {
    if (encoder.exitCode === null) encoder.kill()
    fs.rmSync(temporary, { recursive: true, force: true })
    await compositor.close()
  }
}

async function run() {
  const browser = await startBrowser()
  let student, admin, planId, slotId, recording
  const title = '临时答辩 · 三方联动'
  try {
    student = await signIn(browser, 'student', 390, 650)
    const club = await signIn(browser, 'club', 980, 650)
    admin = await signIn(browser, 'admin', 980, 650)
    const mirror = await signIn(browser, 'student', 390, 650)
    assert.match(await student.getByTestId('next-slot').innerText(), /16:30/)
    await student.getByTestId('room-302').click()
    assert.match(await student.getByTestId('current-slot').innerText(), /当前 13:00/)
    await student.getByTestId('room-305').click()
    await student.getByTestId('query-end').fill('17:30')
    await student.getByTestId('allow-switch').check()
    await student.locator('.route').first().waitFor()
    await student.getByTestId('query-end').fill('16:00')
    await student.getByTestId('allow-switch').uncheck()
    await student.getByTestId('room-recommendation').waitFor()
    await student.evaluate(() => scrollTo(0, 0))
    const state = {
      n: 1,
      caption: '学生准备自习到 16:00，305 可以覆盖整段时间。',
      who: '借用人',
      page: club,
    }
    const epoch = performance.now()
    const at = async (seconds) => {
      if (record) await sleep(Math.max(0, epoch + seconds * 1000 - performance.now()))
    }
    if (record) {
      recording = recordViews(browser, student, state)
      recording.catch(() => {}) // propagated by await below
    }
    await at(4)
    const saved = student.waitForResponse(
      (r) => r.url().endsWith('/api/plans') && r.request().method() === 'POST',
    )
    await student.getByTestId('follow').click()
    planId = (await (await saved).json()).id
    assert.ok(planId)
    await student.locator('.plan').filter({ hasText: '305 教室' }).first().scrollIntoViewIfNeeded()
    await mirror.locator('.plan').filter({ hasText: '305 教室' }).first().waitFor()
    await mirror.context().setOffline(true)
    await at(9)
    state.n = 2
    state.caption = '借用人申请 305，答辩从 15:10 开始。待审期间教室安排仍可查询。'
    await club.getByTestId('req-room').selectOption('305')
    const purpose = club.getByTestId('req-title')
    if (record) await purpose.pressSequentially(title, { delay: 100 })
    else await purpose.fill(title)
    await club.getByTestId('req-start').fill('15:10')
    await club.getByTestId('req-end').fill('16:10')
    if (record) await club.getByTestId('req-submit').focus()
    await at(14)
    const submitted = club.waitForResponse(
      (r) => r.url().endsWith('/api/requests') && r.request().method() === 'POST',
    )
    await club.getByTestId('req-submit').click()
    const id = (await (await submitted).json()).id
    assert.ok(id)
    await at(19)
    state.n = 3
    state.who = '管理员'
    state.page = admin
    state.caption = '管理员在审批队列中看到借用申请，批准后该时段才被占用。'
    const approve = admin.getByTestId('approve-' + id)
    await approve.scrollIntoViewIfNeeded()
    if (record) await approve.focus()
    await at(23)
    const approved = admin.waitForResponse(
      (r) => r.url().endsWith('/requests/' + id + '/approve') && r.request().method() === 'POST',
    )
    await approve.click()
    assert.equal((await approved).status(), 200)
    let details = await (await admin.request.get('/api/board')).json()
    slotId = details.rooms
      .find((r) => r.id === '305')
      .slots.find((s) => s.title === title && s.kind === 'temporary').id
    await student
      .locator('.plan .notice')
      .filter({ hasText: title })
      .first()
      .waitFor({ timeout: 15000 })
    await student.getByTestId('switch-308').scrollIntoViewIfNeeded()
    state.n = 4
    state.caption = '学生收到实时提醒。308 从 15:00 起空闲，覆盖剩余自习时段。'
    await mirror.context().setOffline(false)
    await mirror.getByTestId('switch-308').waitFor({ timeout: 18000 })
    if (record) await student.getByTestId('switch-308').focus()
    await at(33)
    const switched = student.waitForResponse(
      (r) => r.url().endsWith('/plans/' + planId + '/switch') && r.request().method() === 'POST',
    )
    await student.getByTestId('switch-308').click()
    assert.equal((await switched).status(), 200)
    await student.locator('.plan').filter({ hasText: '308 教室' }).first().scrollIntoViewIfNeeded()
    details = await (await student.request.get('/api/board')).json()
    const plan = details.plans.find((p) => p.id === planId)
    assert.deepEqual([plan.room_id, plan.start, plan.end], ['308', 910, 960])
    state.n = 5
    state.caption = '学生已改选 308。自习从 15:10 接续，结束时间仍为 16:00。'
    await at(39)
    await student.locator('.plan').filter({ hasText: '308 教室' }).first().scrollIntoViewIfNeeded()
    if (recording) await recording
    const secondClub = await signIn(browser, 'club2')
    await secondClub.getByTestId('req-title').fill('活动室调整验证')
    await secondClub.getByTestId('req-start').fill('15:00')
    await secondClub.getByTestId('req-end').fill('15:30')
    const request = secondClub.waitForResponse(
      (r) => r.url().endsWith('/api/requests') && r.request().method() === 'POST',
    )
    await secondClub.getByTestId('req-submit').click()
    const secondId = (await (await request).json()).id
    const booking = admin
      .locator('.booking')
      .filter({ has: admin.getByTestId('approve-' + secondId) })
    await booking.locator('.conflict').filter({ hasText: '15:10–15:30' }).waitFor()
    assert(
      await admin.getByTestId('approve-' + secondId).isDisabled(),
      'known conflict must prevent approval',
    )
    const rejected = await admin.request.post('/api/requests/' + secondId + '/approve')
    assert.equal(rejected.status(), 409)
    const interval = (await rejected.json()).detail
    assert.deepEqual([interval.start, interval.end], [910, 930])
    await secondClub.getByTestId('edit-' + secondId).click()
    await secondClub.getByTestId('req-room').selectOption('308')
    const revised = secondClub.waitForResponse(
      (r) => r.url().endsWith('/requests/' + secondId) && r.request().method() === 'PATCH',
    )
    await secondClub.getByTestId('req-submit').click()
    assert.equal((await revised).status(), 200)
    await booking.getByText('308 教室', { exact: true }).waitFor()
    const accepted = admin.waitForResponse((r) =>
      r.url().endsWith('/requests/' + secondId + '/approve'),
    )
    await admin.getByTestId('approve-' + secondId).click()
    assert.equal((await accepted).status(), 200)
    await admin.getByTestId('approve-feedback').filter({ hasText: '308 教室' }).waitFor()
    const after = await (await admin.request.get('/api/board')).json()
    const spare = after.rooms
      .find((r) => r.id === '308')
      .slots.find((s) => s.title === '活动室调整验证')
    await admin.request.delete('/api/occupancies/' + spare.id)
    console.log(
      'PASS · 3 roles, mobile layout, one-switch routes, approval, SSE inbox, offline recovery, room switch, overlap and request revision',
      record ? '· 45.0 s real screen recording' : '',
    )
  } finally {
    try {
      if (slotId) await admin.request.delete('/api/occupancies/' + slotId)
      if (planId) await student.request.delete('/api/plans/' + planId)
    } finally {
      await browser.close()
    }
  }
}
run().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
