// Run from web/ after installing frontend dependencies. Python supplies the production oracle.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'

const root = fileURLToPath(new URL('../', import.meta.url))
const compiled = await build({
  root,
  configFile: false,
  logLevel: 'silent',
  build: {
    write: false,
    minify: false,
    lib: { entry: root + 'src/demoTransport.ts', formats: ['es'], fileName: 'transport' },
  },
})
const moduleCode = compiled[0].output.find((chunk) => chunk.type === 'chunk').code
const { createDemoTransport } = await import(
  'data:text/javascript;base64,' + Buffer.from(moduleCode).toString('base64')
)
const pythonSamples = JSON.parse(
  execFileSync('python3', [root + 'scripts/export_demo.py', '--golden'], { encoding: 'utf8' }),
)
const storedSamples = JSON.parse(await readFile(root + 'src/demo-day.json', 'utf8'))
const api = createDemoTransport()
const login = (username) => api('/session', 'POST', { username, password: 'roomdemo' })
const board = (start = 840, end = 960) => api('/board?start=' + start + '&end=' + end, 'GET')
let comparisons = 0

for (const [i, sample] of pythonSamples.entries()) {
  if (i === 1) {
    await login('admin')
    await api('/occupancies', 'POST', { room_id: '305', start: 910, end: 970, title: '临时答辩' })
  }
  await login('student')
  for (const [param, expected] of Object.entries(sample.timetable)) {
    const [start, end] = param.split('-').map(Number)
    const got = await board(start, end)
    const actual = {
      until: got.rooms.map((r) => r.available_until),
      eligible: got.rooms.filter((r) => r.eligible).map((r) => r.id),
      routes: got.routes,
    }
    assert.deepEqual(actual, expected, 'Python parity ' + i + ' ' + param)
    if (param in storedSamples[i].timetable)
      assert.deepEqual(actual, storedSamples[i].timetable[param], 'committed snapshot ' + param)
    comparisons++
  }
}
assert.equal(comparisons, 192)
console.log(
  'PASS · original day and modified day, 96 time windows each; free-until, eligible rooms, walking time, route order, all original snapshots',
)

// A fresh tab gets fresh state. Exercise the public transport as the workspaces call it.
const call = createDemoTransport()
const enter = (username) => call('/session', 'POST', { username, password: 'roomdemo' })
const getBoard = () => call('/board', 'GET')
const data = { room_id: '305', title: '答辩', start: 910, end: 970 }
await assert.rejects(
  () => call('/session', 'GET'),
  (e) => e.status === 401,
)
await enter('student')
const plan = await call('/plans', 'POST', { room_id: '305', start: 840, end: 960 })
await assert.rejects(
  () => call('/occupancies', 'POST', data),
  (e) => e.status === 403,
)
await enter('club')
const first = await call('/requests', 'POST', data)
const second = await call('/requests', 'POST', { ...data, start: 900, end: 930 })
assert((await getBoard()).rooms.find((r) => r.id === '305').eligible)
await enter('admin')
await call('/requests/' + first.id + '/approve', 'POST')
await call('/requests/' + first.id + '/approve', 'POST')
await assert.rejects(
  () => call('/requests/' + second.id + '/approve', 'POST'),
  (e) => e.status === 409 && e.message.includes('15:10–15:30'),
)
const adjacent = await call('/occupancies', 'POST', { ...data, start: 970, end: 990 })
await call('/occupancies/' + adjacent.id, 'DELETE')
await enter('student')
const affected = await getBoard()
assert.deepEqual(affected.plans[0].alternatives, ['308'])
assert.equal(affected.notifications.length, 1)
await call('/plans/' + plan.id + '/switch', 'POST', { room_id: '308' })
const moved = (await getBoard()).plans[0]
assert.deepEqual([moved.room_id, moved.start, moved.end], ['308', 910, 960])
await enter('club')
await call('/requests/' + second.id, 'PATCH', { ...data, room_id: '308', start: 900, end: 930 })
await enter('admin')
await call('/requests/' + second.id + '/approve', 'POST')
for (const room of (await getBoard()).rooms) {
  for (const slot of room.slots.filter((s) => s.kind === 'temporary'))
    await call('/occupancies/' + slot.id, 'DELETE')
}
assert((await call('/requests', 'GET')).every((r) => r.status === 'cancelled'))
await enter('student')
await call('/plans/' + plan.id, 'DELETE')
assert((await getBoard()).notifications.every((n) => n.plan_id === null))
console.log(
  'PASS · role isolation, follow, pending, duplicate approval, conflict, adjacency, notification, switch, edit, cancellation, retained inbox',
)
