<script setup lang="ts">
import { computed, ref } from 'vue'
import FloorMap from './FloorMap.vue'
import RoomDetails from './RoomDetails.vue'
import TimeRail from './TimeRail.vue'
import snapshots from './demo-day.json'
import { time, type Board, type Room } from './model'

type Point = { until: (number | null)[]; eligible: string[]; routes: Board['routes'] }
type Sample = {
  rooms: Omit<Room, 'eligible' | 'available_until'>[]
  timetable: Record<string, Point>
}
const data = snapshots as Sample[]
const launched = ref(false),
  step = ref(0),
  minute = ref(840),
  goal = ref(960),
  selected = ref('305')
const routesAllowed = ref(false)
const sample = computed(() => data[step.value ? 1 : 0])
const point = computed(() => sample.value.timetable[minute.value + '-' + goal.value])
const rooms = computed<Room[]>(() =>
  sample.value.rooms.map((r, i) => ({
    ...r,
    available_until: point.value.until[i],
    eligible: point.value.eligible.includes(r.id),
  }))
)
const selectedRoom = computed(() => rooms.value.find((r) => r.id === selected.value)!)
const media = import.meta.env.BASE_URL + 'media/'
function advance(value: number) {
  step.value = value
  minute.value = value === 0 ? 840 : 910
  goal.value = 960
  selected.value = value === 2 ? '308' : '305'
}
function startDemo() {
  launched.value = true
  advance(0)
}
</script>
<template>
  <header class="mast">
    <div class="mast-inner">
      <a href="./" class="brand"><i class="mark"></i>哪间空</a><span class="mast-divider"></span
      ><span class="mast-caption">校园教室导览</span><span class="mast-spacer"></span
      ><span class="identity">互动预览</span
      ><button v-if="launched" @click="launched = false" class="plain">返回首页</button>
    </div>
  </header>
  <main v-if="!launched" class="login-layout showcase">
    <section class="login-story">
      <span class="eyebrow">教学楼 A / 三层</span>
      <h1>哪间教室，<br />能学到四点？</h1>
      <p>在楼层图上选择自习教室，看看一次临时答辩如何改变下午的计划。</p>
      <button
        class="primary launch"
        data-testid="demo-start"
        @click="startDemo"
      >
        体验演示日 →
      </button>
      <div class="entry-map" aria-hidden="true">
        <span v-for="n in 8" :key="n" :class="{ lit: n === 5 }">{{ 300 + n }}</span>
      </div>
    </section>
    <section class="panel recording">
      <span class="eyebrow">真实系统录屏</span>
      <h2>一次换室，三个角色</h2>
      <video
        :src="media + 'multi-role.mp4'"
        :poster="media + 'poster.jpg'"
        controls
        playsinline
        preload="metadata"
        aria-label="多角色换室实录"
      ></video>
      <p class="muted">借用人提交、管理员审批、学生收到提醒的多端联动。</p>
    </section>
  </main>
  <main v-else class="workspace">
    <section class="topline">
      <div>
        <span class="eyebrow">校园空间 / 固定样例</span>
        <h1>自习演示日</h1>
      </div>
      <button @click="advance(0)" class="refresh">重新体验</button>
    </section>
    <div class="scenario">
      <button
        v-for="(name, i) in ['选择 305', '临时答辩', '换到 308']"
        :key="name"
        :data-testid="'demo-step-' + i"
        :aria-pressed="step === i"
        @click="advance(i)"
      >
        {{ name }}
      </button>
    </div>
    <div class="query">
      <div>
        <span class="eyebrow">演示时段</span><strong>{{ time(minute) }} 开始自习</strong>
      </div>
      <label class="preview-end"
        >计划结束<select v-model.number="goal">
          <option :value="960">16:00</option>
          <option :value="1050">17:30</option>
        </select></label
      ><span class="result"
        ><b>{{ point.eligible.length }}</b> 间整段可用</span
      >
    </div>
    <TimeRail :start="minute" :end="goal" :min="840" :max="955" @move="minute = $event" />
    <div class="layout">
      <div class="left">
        <FloorMap
          :rooms="rooms"
          :selected="selected"
          :start="minute"
          @select="selected = $event"
        /><RoomDetails :room="selectedRoom" :start="minute" />
      </div>
      <aside>
        <section class="panel">
          <span class="eyebrow">本次自习</span>
          <h2>{{ ['关注 305 教室', '305 安排变更', '已改选 308'][step] }}</h2>
          <p class="muted">
            {{
              [
                '14:00 至 16:00，305 的下一节课从 16:30 开始。',
                '305 临时增加 15:10–16:10 的答辩，308 从 15:00 起空闲，能覆盖剩余时段。',
                '这次自习的结束时间仍是 16:00，教室从 305 换成了 308。',
              ][step]
            }}
          </p>
          <button v-if="step < 2" class="primary" @click="advance(step + 1)">
            {{ step === 0 ? '模拟 305 临时借用' : '改去 308 教室' }} →
          </button>
        </section>
        <section class="panel">
          <h2>接受换一次</h2>
          <label class="check"
            ><input type="checkbox" v-model="routesAllowed" />查看同楼接续方案</label
          >
          <template v-if="routesAllowed"
            ><p v-if="point.eligible.length" class="muted">已有教室可覆盖全程。</p>
            <p v-else-if="!point.routes.length" class="muted">本楼暂无覆盖此时段的接续方案。</p>
            <p v-for="r in point.routes.slice(0, 3)" :key="r.first + '-' + r.second" class="route">
              {{ r.first }} 至 {{ time(r.switch_at) }} → 步行 {{ r.walk_minutes }} 分钟 →
              {{ r.second }} {{ time(r.arrival_at) }}–{{ time(goal) }}
            </p></template
          >
        </section>
      </aside>
    </div>
  </main>
</template>
