<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import FloorMap from './FloorMap.vue'
import RoomDetails from './RoomDetails.vue'
import TimeRail from './TimeRail.vue'
import AppIcon from './AppIcon.vue'
import { minutes, time, type Board, type Plan, type Room } from './model'

const props = defineProps<{
  board: Board | null
  busy: boolean
  start: string
  end: string
}>()
const emit = defineEmits<{
  'update:start': [value: string]
  'update:end': [value: string]
  move: [value: number]
  mutate: [path: string, method: string, data: unknown, message: string]
}>()
const requestedRoom = ref('')
const allowSwitch = ref(false)
const floorMap = ref<InstanceType<typeof FloorMap>>()
const roomDetails = ref<InstanceType<typeof RoomDetails>>()
async function selectOnMap(id: string) {
  requestedRoom.value = id
  await nextTick()
  if (window.matchMedia('(max-width:660px)').matches) roomDetails.value?.reveal()
}

const eligible = computed(() =>
  (props.board?.rooms ?? [])
    .filter((r) => r.eligible)
    .sort(
      (a, b) => (b.available_until ?? 0) - (a.available_until ?? 0) || a.id.localeCompare(b.id),
    ),
)
const selectedRoom = computed(
  () =>
    props.board?.rooms.find((r) => r.id === requestedRoom.value) ??
    eligible.value[0] ??
    props.board?.rooms[0],
)
const recommended = computed(() =>
  selectedRoom.value?.eligible ? selectedRoom.value : eligible.value[0],
)
const plan = computed(() => props.board?.plans[0])
const activeNotice = computed(() =>
  plan.value?.status === 'affected'
    ? props.board?.notifications.find(
        (n) => n.plan_id === plan.value?.id && n.room_id === plan.value?.room_id,
      )
    : undefined,
)
const otherNotices = computed(() =>
  (props.board?.notifications ?? []).filter((n) => n.id !== activeNotice.value?.id),
)
const currentQuery = computed(
  () =>
    !!props.board &&
    minutes(props.start) === props.board.start &&
    minutes(props.end) === props.board.end,
)
const invalidQuery = computed(() => !(minutes(props.end) > minutes(props.start)))
function following(room: Room) {
  return (
    !!plan.value &&
    plan.value.room_id === room.id &&
    plan.value.start === props.board?.start &&
    plan.value.end === props.board?.end
  )
}
function follow(room: Room) {
  if (!currentQuery.value || !room.eligible || props.busy || following(room)) return
  emit(
    'mutate',
    '/plans',
    'POST',
    { room_id: room.id, start: props.board!.start, end: props.board!.end },
    '已关注 ' + room.id + ' 教室。',
  )
}
function reasonFor(p: Plan, id: string) {
  const room = props.board?.rooms.find((r) => r.id === id)
  const start = p.switch_at ?? p.start
  if (!room) return '从 ' + time(start) + ' 可用到 ' + time(p.end) + '。'
  const previous = room.slots.filter((s) => s.end <= start).sort((a, b) => b.end - a.end)[0]
  const next = room.slots.filter((s) => s.start >= start).sort((a, b) => a.start - b.start)[0]
  const opening = previous
    ? '上一项安排 ' + time(previous.end) + ' 结束'
    : time(room.opens) + ' 开门'
  const closing = next ? '下一项安排 ' + time(next.start) + ' 开始' : time(room.closes) + ' 关门'
  return opening + '，' + closing + '，可以学到 ' + time(p.end) + '。'
}
function switchRoom(p: Plan, id: string) {
  emit('mutate', '/plans/' + p.id + '/switch', 'POST', { room_id: id }, '已改选 ' + id + ' 教室。')
}
function unfollow(p: Plan) {
  emit('mutate', '/plans/' + p.id, 'DELETE', undefined, '已取消关注。')
}
function nextUse(room: Room) {
  const next = room.slots.find((s) => s.start === room.available_until)
  return next
    ? time(next.start) +
        ' 开始' +
        (next.kind === 'course' ? '上课' : '临时用室') +
        ' · ' +
        next.title
    : time(room.closes) + ' 教室关闭'
}
function updateTime(event: Event, field: 'start' | 'end') {
  const input = event.target as HTMLInputElement
  if (field === 'start') emit('update:start', input.value)
  else emit('update:end', input.value)
}
</script>

<template>
  <article class="student-desk">
    <header class="desk-heading">
      <div>
        <h1>找自习教室</h1>
        <p>选好开始和结束时间，看看哪间教室可以一直待到最后。</p>
      </div>
      <span class="location"><AppIcon name="pin" /> 教学楼 A · 三层</span>
    </header>

    <section
      v-if="plan"
      class="plan plan-card"
      :class="{ affected: plan.status === 'affected' }"
      aria-live="polite"
    >
      <div class="plan-head">
        <span class="plan-label"
          ><AppIcon :name="plan.status === 'affected' ? 'bell' : 'book'" />{{
            plan.status === 'affected' ? '需要换教室' : '已关注的自习'
          }}</span
        >
        <button type="button" class="desk-link" :disabled="busy" @click="unfollow(plan)">
          取消关注
        </button>
      </div>
      <h2>
        {{ plan.room_id }} 教室<span> · {{ time(plan.start) }}–{{ time(plan.end) }}</span>
      </h2>
      <template v-if="plan.status === 'affected'">
        <p>
          从 <b>{{ time(plan.switch_at ?? plan.start) }}</b> 起这间教室有安排，你原计划学到
          <b>{{ time(plan.end) }}</b
          >。
        </p>
        <p v-if="activeNotice" class="notice plan-note">{{ activeNotice.message }}</p>
        <div class="alt-actions" v-if="plan.alternatives.length">
          <div v-for="id in plan.alternatives" :key="id" class="alternate">
            <div>
              <b>推荐 {{ id }} 教室</b>
              <p>{{ reasonFor(plan, id) }}</p>
            </div>
            <button
              type="button"
              class="desk-primary"
              :data-testid="'switch-' + id"
              :disabled="busy"
              @click="switchRoom(plan, id)"
            >
              改去 {{ id }} 教室 <AppIcon name="arrow" />
            </button>
          </div>
        </div>
        <p v-else>附近暂时没有能学到 {{ time(plan.end) }} 的其他教室，可在下方缩短时间再找。</p>
      </template>
      <p v-else>这段时间内教室可用。如果安排改变，换室提醒会显示在这里。</p>
    </section>

    <section class="finder" aria-label="选择时段与推荐教室">
      <div class="time-panel">
        <h2>{{ plan ? '再查一个自习时段' : '想学到几点？' }}</h2>
        <p v-if="plan" class="new-query-note">下面按新选择的完整时段重新找教室。</p>
        <div class="time-controls">
          <label
            ><span>开始自习</span
            ><input
              data-testid="query-start"
              type="time"
              aria-label="开始自习"
              :value="start"
              @input="updateTime($event, 'start')"
          /></label>
          <span class="time-arrow" aria-hidden="true"><AppIcon name="arrow" /></span>
          <label
            ><span>结束自习</span
            ><input
              data-testid="query-end"
              type="time"
              aria-label="结束自习"
              :value="end"
              @input="updateTime($event, 'end')"
          /></label>
        </div>
      </div>
      <div v-if="invalidQuery" class="result-card missing" role="status">
        <h3>再选一下结束时间</h3>
        <p>结束时间要晚于开始时间，例如 14:00 到 16:00。</p>
      </div>
      <div v-else-if="!board" class="result-card missing" role="status">
        <h3>正在查询可用教室…</h3>
        <p>正在读取这个时段的课程和临时安排。</p>
      </div>
      <div
        v-else-if="recommended && board"
        class="result-card"
        data-testid="room-recommendation"
        :aria-busy="!currentQuery"
      >
        <div class="result-copy">
          <span class="result-kicker"
            ><i></i
            >{{
              !currentQuery
                ? '新时段查询中…'
                : eligible.length > 1
                  ? '可选教室 · 共 ' + eligible.length + ' 间'
                  : '推荐教室'
            }}</span
          >
          <h3>{{ recommended.id }} 教室</h3>
          <p class="until">
            可一直用到 <b>{{ time(recommended.available_until!) }}</b>
          </p>
          <p class="next-use">{{ nextUse(recommended) }}</p>
        </div>
        <button
          type="button"
          class="desk-primary"
          data-testid="follow"
          :disabled="busy || !currentQuery || following(recommended)"
          @click="follow(recommended)"
        >
          {{
            following(recommended)
              ? '已关注本次自习'
              : plan
                ? '改为关注 ' + recommended.id
                : '关注本次自习'
          }}
          <AppIcon :name="following(recommended) ? 'check' : 'arrow'" />
        </button>
      </div>
      <div v-else class="result-card missing" role="status">
        <span class="result-kicker"
          ><AppIcon name="search" /> {{ currentQuery ? '查询结果' : '新时段查询中…' }}</span
        >
        <h3>没有教室能从 {{ time(board.start) }} 一直用到 {{ time(board.end) }}</h3>
        <p>可以缩短自习时间，也可以看看中途换一次教室的方案。</p>
      </div>
    </section>

    <section v-if="board && !invalidQuery" class="route-card" aria-label="换一次教室的方案">
      <label class="route-check"
        ><input data-testid="allow-switch" v-model="allowSwitch" type="checkbox" /><span
          >可以中途换一次教室</span
        ></label
      >
      <div v-if="allowSwitch" class="route-options">
        <p v-if="eligible.length">当前已有 {{ eligible.length }} 间教室能学完全程，无需换室。</p>
        <p v-else-if="!board.routes.length">
          这个时段换一次教室也无法覆盖全程，可提前结束或推迟开始时间。
        </p>
        <div v-for="r in board.routes" :key="r.first + '-' + r.second" class="route">
          <b>{{ r.first }} → {{ r.second }}</b>
          <span
            >{{ time(r.start) }}–{{ time(r.switch_at) }} 在 {{ r.first }}，步行
            {{ r.walk_minutes }} 分钟；{{ time(r.arrival_at) }}–{{ time(r.end) }} 在
            {{ r.second }}。</span
          >
        </div>
      </div>
    </section>
    <template v-if="board && !invalidQuery">
      <section class="explore" aria-label="楼层和课表">
        <div class="explore-heading">
          <h2>看看其他教室</h2>
          <span>按教室查看当天安排</span>
        </div>
        <div class="explore-grid">
          <FloorMap
            ref="floorMap"
            :rooms="board.rooms"
            :selected="selectedRoom?.id ?? ''"
            :start="board.start"
            @select="selectOnMap"
          />
          <RoomDetails
            ref="roomDetails"
            v-if="selectedRoom"
            :room="selectedRoom"
            :start="board.start"
            @back="floorMap?.focusSelected()"
          >
            <button
              v-if="selectedRoom.eligible"
              type="button"
              class="detail-follow"
              :disabled="busy || !currentQuery || following(selectedRoom)"
              @click="follow(selectedRoom)"
            >
              {{
                following(selectedRoom)
                  ? '已关注此教室'
                  : (plan ? '改为关注 ' : '关注 ') + selectedRoom.id + ' 教室'
              }}
              <AppIcon name="arrow" />
            </button>
          </RoomDetails>
        </div>
        <div class="timeline">
          <TimeRail :start="minutes(start)" :end="minutes(end)" @move="$emit('move', $event)" />
        </div>
      </section>
    </template>
    <details v-if="otherNotices.length" class="inbox">
      <summary>
        <AppIcon name="inbox" />过往提醒 <b>{{ otherNotices.length }}</b>
      </summary>
      <p class="notice" v-for="n in otherNotices" :key="n.id">{{ n.message }}</p>
    </details>
  </article>
</template>

<style scoped>
.student-desk {
  --ink: #282924;
  --clay: #a14d32;
  --edge: #dfdcd3;
  --soft: #65665d;
  --song: 'Songti SC', 'STSong', 'Noto Serif CJK SC', 'Source Han Serif SC', serif;
  display: grid;
  gap: 19px;
  min-width: 0;
  color: var(--ink);
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.student-desk * {
  box-sizing: border-box;
}
.student-desk button,
.student-desk input {
  font-family: inherit;
}
.desk-heading,
.plan-head,
.explore-heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.desk-heading {
  align-items: flex-end;
  margin: 0 0 6px;
}
.desk-heading h1 {
  font: 600 clamp(36px, 5vw, 56px) / 1.15 var(--song);
  letter-spacing: -0.055em;
  margin: 0;
  color: var(--ink);
}
.desk-heading p {
  margin: 11px 0 0;
  color: var(--soft);
  font-size: 15px;
  line-height: 1.65;
}
.location {
  flex: none;
  color: #656358;
  display: flex;
  align-items: center;
  gap: 5px;
  font-size: 13px;
}
.student-desk svg {
  width: 17px;
  height: 17px;
  flex: none;
}
.student-desk h2 {
  color: var(--ink);
}
.finder {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr);
  border: 1px solid var(--edge);
  border-radius: 18px;
  background: #fffefb;
  overflow: hidden;
}
.time-panel,
.result-card {
  padding: clamp(23px, 3.2vw, 39px);
  min-width: 0;
}
.time-panel {
  display: flex;
  flex-direction: column;
  justify-content: center;
}
.time-panel h2,
.explore-heading h2 {
  font: 600 clamp(23px, 2.6vw, 30px) / 1.4 var(--song);
  letter-spacing: -0.025em;
  margin: 0;
}
.time-controls {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 16px minmax(0, 1fr);
  align-items: end;
  gap: 7px;
  margin-top: 21px;
}
.time-controls label {
  display: grid;
  gap: 7px;
  min-width: 0;
  text-align: left;
  font-weight: 500;
  font-size: 13px;
  color: #626157;
}
.time-controls input {
  border: 1px solid #cecbc1;
  background: #faf9f6;
  color: #282924;
  font-size: clamp(14px, 1.5vw, 19px);
  font-weight: 600;
  padding: 7px 8px;
  height: 45px;
  width: 100%;
  min-width: 0;
  border-radius: 9px;
  font-variant-numeric: tabular-nums;
  display: block;
}
.time-arrow {
  display: grid;
  place-items: center;
  color: #8e8c80;
  height: 45px;
}
.time-controls input:focus-visible,
.student-desk button:focus-visible,
.student-desk summary:focus-visible {
  outline: 3px solid #aa664c;
  outline-offset: 3px;
}
.result-card {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  justify-content: space-between;
  gap: 18px;
  background: #eef2e8;
  border-left: 1px solid #dcded2;
}
.result-copy {
  min-width: 0;
}
.result-kicker,
.plan-label {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 13px;
  font-weight: 650;
  line-height: 1.5;
  color: #475a43;
}
.result-kicker i {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: #6e8962;
}
.result-card h3 {
  margin: 10px 0 3px;
  font: 600 clamp(33px, 4vw, 50px) / 1.18 var(--song);
  letter-spacing: -0.045em;
  color: var(--ink);
}
.until {
  margin: 0;
  color: #3c5138;
  font-size: 17px;
  line-height: 1.6;
}
.until b {
  font-variant-numeric: tabular-nums;
}
.next-use {
  margin: 10px 0 0;
  color: #61695b;
  font-size: 13px;
  line-height: 1.5;
}
.desk-primary,
.detail-follow {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 10px;
  border-radius: 10px;
  cursor: pointer;
  font-weight: 650;
  font-size: 14px;
  line-height: 1.35;
  transition:
    background 0.16s,
    transform 0.16s;
}
.desk-primary {
  border: 1px solid #93462d;
  background: var(--clay);
  color: #fffdf9;
  min-height: 44px;
  padding: 10px 16px;
}
.desk-primary:disabled,
.detail-follow:disabled {
  opacity: 0.67;
  cursor: default;
}
.result-card.missing {
  display: block;
  background: #f2efe7;
}
.missing h3 {
  font: 600 clamp(21px, 2.6vw, 27px) / 1.5 var(--song);
  margin: 4px 0 6px;
}
.missing p,
.route-options p {
  font-size: 14px;
  line-height: 1.65;
  color: #68665b;
  margin: 0;
}
.explore {
  display: grid;
  gap: 13px;
  margin-top: 9px;
}
.explore-heading h2 {
  font-size: 24px;
}
.explore-heading span {
  color: var(--soft);
  font-size: 13px;
}
.explore-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.36fr) minmax(0, 1fr);
  align-items: stretch;
  gap: 16px;
}
.timeline {
  background: #f2f0e9;
  border-radius: 14px;
  padding: 13px 18px;
}
.detail-follow {
  border: 1px solid #c4b8aa;
  background: #fffdf8;
  color: #85482f;
  padding: 8px 13px;
  min-height: 39px;
  margin: 12px 0 0;
}
.detail-follow svg {
  width: 15px;
  height: 15px;
}
.route-card {
  border-bottom: 1px solid var(--edge);
  padding: 0 4px 16px;
}
.route-check {
  display: inline-flex;
  align-items: center;
  gap: 9px;
  font-size: 14px;
  font-weight: 500;
  color: #494b42;
  min-height: 30px;
  cursor: pointer;
}
.route-check input {
  accent-color: var(--clay);
  width: 17px;
  height: 17px;
  margin: 0;
}
.route-options {
  padding-top: 10px;
}
.route {
  display: grid;
  gap: 5px;
  padding: 12px 0;
  border-top: 1px solid var(--edge);
}
.route b {
  font-size: 15px;
}
.route span {
  font-size: 14px;
  color: #68685e;
  line-height: 1.65;
}
.plan-card {
  border: 1px solid #c2d0bd;
  border-radius: 18px;
  background: #eef3e9;
  padding: 19px clamp(18px, 3vw, 29px);
}
.plan-label {
  gap: 7px;
}
.plan-card.affected {
  background: #f9eee6;
  border-color: #dbb6a2;
}
.affected .plan-label {
  color: #87462e;
}
.plan-card h2 {
  margin: 8px 0 4px;
  font: 600 25px/1.45 var(--song);
}
.plan-card h2 span {
  font-family: inherit;
  font-size: 0.78em;
  white-space: nowrap;
}
.plan-card p,
.inbox p {
  font-size: 14px;
  color: #53564b;
  line-height: 1.65;
  margin: 5px 0;
}
.plan-card .plan-note {
  font-size: 13px;
  color: #664f43;
}
.alt-actions {
  display: grid;
  gap: 10px;
  margin-top: 12px;
}
.alternate {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 13px 0 0;
  border-top: 1px solid #decbbc;
}
.alternate > div > b {
  color: #3e553a;
}
.alternate .desk-primary {
  flex: none;
}
.new-query-note {
  color: var(--soft);
  font-size: 13px;
  line-height: 1.6;
  margin: 5px 0 0;
}
.desk-link {
  color: #57584f;
  border: 0;
  background: transparent;
  cursor: pointer;
  text-decoration: underline;
  text-underline-offset: 3px;
  font-size: 13px;
  padding: 6px;
}
.inbox {
  border: 1px solid var(--edge);
  border-radius: 14px;
  background: #fffdf9;
  padding: 13px 17px;
}
.inbox summary {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-weight: 600;
  font-size: 14px;
  color: #53534a;
}
.inbox summary:after {
  content: '⌄';
  margin-left: auto;
}
.inbox[open] summary:after {
  transform: rotate(180deg);
}
.inbox summary b {
  font-size: 12px;
  background: #eeece4;
  padding: 1px 7px;
  border-radius: 10px;
}
.inbox .notice {
  margin-top: 12px;
  border-top: 1px solid #e6e2d9;
  padding-top: 10px;
}
@media (hover: hover) {
  .desk-primary:not(:disabled):hover {
    background: #88412b;
    transform: translateY(-1px);
  }
  .detail-follow:not(:disabled):hover {
    background: #f4eee5;
  }
}
@media (min-width: 760px) {
  .finder,
  .plan-card {
    animation: desk-enter 0.3s ease-out both;
  }
  @keyframes desk-enter {
    from {
      opacity: 0.65;
      transform: translateY(4px);
    }
    to {
      opacity: 1;
      transform: none;
    }
  }
}
@media (max-width: 800px) {
  .finder {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
  .time-panel,
  .result-card {
    padding: 21px;
  }
  .result-card {
    gap: 14px;
  }
  .time-controls {
    grid-template-columns: minmax(0, 1fr) 12px minmax(0, 1fr);
    gap: 4px;
  }
}
@media (max-width: 660px) {
  .student-desk {
    gap: 15px;
  }
  .alternate {
    align-items: flex-start;
    flex-direction: column;
  }
  .desk-heading {
    display: block;
  }
  .desk-heading h1 {
    font-size: 36px;
  }
  .location {
    margin-top: 8px;
    font-size: 12px;
  }
  .desk-heading p {
    margin-top: 7px;
    font-size: 14px;
  }
  .finder {
    grid-template-columns: 1fr;
  }
  .time-panel,
  .result-card {
    padding: 17px 18px;
  }
  .time-panel h2 {
    font-size: 20px;
  }
  .time-controls {
    margin-top: 11px;
    grid-template-columns: minmax(0, 1fr) 16px minmax(0, 1fr);
    gap: 8px;
  }
  .time-controls label {
    gap: 4px;
  }
  .time-controls input {
    height: 42px;
    font-size: 16px;
  }
  .result-card {
    border-left: 0;
    border-top: 1px solid #dcded2;
    align-items: flex-end;
    gap: 13px;
  }
  .result-card h3 {
    font-size: 32px;
    margin-top: 5px;
  }
  .next-use {
    margin-top: 5px;
  }
  .until {
    font-size: 15px;
  }
  .desk-primary {
    padding: 10px 12px;
  }
  .explore-grid {
    grid-template-columns: 1fr;
  }
  .explore {
    margin-top: 3px;
  }
  .explore-heading span {
    font-size: 12px;
  }
  .explore-heading h2 {
    font-size: 22px;
  }
  .plan-card {
    padding: 14px 16px;
  }
  .plan-card h2 {
    font-size: 23px;
  }
}
@media (max-width: 354px) {
  .time-controls {
    grid-template-columns: 1fr;
    gap: 6px;
  }
  .time-controls label {
    grid-template-columns: 64px minmax(0, 1fr);
    align-items: center;
    gap: 6px;
  }
  .time-arrow {
    display: none;
  }
}
@media (prefers-reduced-motion: reduce) {
  .finder,
  .plan-card {
    animation: none;
  }
  .desk-primary,
  .detail-follow {
    transition: none;
  }
  .desk-primary:not(:disabled):hover {
    transform: none;
  }
}
</style>
