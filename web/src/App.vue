<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import RoleEntry from './RoleEntry.vue'
import StudentDesk from './StudentDesk.vue'
import StaffDesk from './StaffDesk.vue'
import {
  api,
  ApiError,
  minutes,
  time,
  type Board,
  type Booking,
  type Session,
  type Role,
} from './model'

const props = withDefaults(defineProps<{ preview?: boolean }>(), {
  preview: false,
})
const legacyNav = document.querySelector<HTMLElement>('body > nav[aria-label="切换工作台"]')
const localHub =
  document.querySelector<HTMLMetaElement>('meta[name="roomfinder-hub"]')?.content ||
  legacyNav?.querySelector('a')?.href
legacyNav?.remove()

const names: Record<Role, string> = {
  student: '学生',
  club: '社团',
  admin: '管理员',
}
const tasks: Record<Role, string> = {
  student: '找自习教室',
  club: '申请借教室',
  admin: '处理用室申请',
}
const icons: Record<Role, string> = {
  student: 'book',
  club: 'calendar',
  admin: 'inbox',
}
const roleList: Role[] = ['student', 'club', 'admin']
const session = ref<Session | null>(null)
const board = ref<Board | null>(null)
const bookings = ref<Booking[]>([])
const initializing = ref(true)
const busy = ref(false)
const start = ref('14:00'),
  end = ref('16:00')
const problem = ref(''),
  actionError = ref(''),
  feedback = ref('')
const online = ref(navigator.onLine),
  connected = ref(false)
const syncStatus = computed(() =>
  connected.value ? '实时同步' : online.value ? '同步中' : '已离线',
)
const menu = ref(false),
  menuRoot = ref<HTMLElement>(),
  menuButton = ref<HTMLButtonElement>()
const content = ref<HTMLElement>()
let stream: EventSource | null = null
let requestNumber = 0
let feedbackTimer: ReturnType<typeof setTimeout>
let queryTimer: ReturnType<typeof setTimeout> | undefined
const validTime = computed(
  () => Number.isFinite(minutes(start.value)) && minutes(start.value) < minutes(end.value),
)
function announce(message: string) {
  clearTimeout(feedbackTimer)
  feedback.value = message
  if (message)
    feedbackTimer = setTimeout(() => {
      feedback.value = ''
    }, 5200)
}
function showError(e: unknown, action = false) {
  if (e instanceof ApiError && e.status === 401) {
    session.value = null
    board.value = null
  }
  const target = action ? actionError : problem
  target.value =
    e instanceof TypeError
      ? '暂时无法连接，请检查网络后重试。'
      : e instanceof Error
        ? e.message
        : '没有完成，请重试。'
}
async function refresh() {
  const version = ++requestNumber
  const user = session.value
  if (!user) return
  try {
    const isQuery = user.role === 'student' && validTime.value
    const a = isQuery ? minutes(start.value) : (board.value?.start ?? 840)
    const b = isQuery ? minutes(end.value) : (board.value?.end ?? 960)
    const [next, items] = await Promise.all([
      api<Board>(`/board?start=${a}&end=${b}`),
      user.role === 'student' ? Promise.resolve([]) : api<Booking[]>('/requests'),
    ])
    if (version !== requestNumber) return
    board.value = next
    bookings.value = items
    problem.value = ''
  } catch (e) {
    if (version === requestNumber) showError(e)
  }
}
async function login(username: string, password = 'roomdemo') {
  if (busy.value) return
  busy.value = true
  problem.value = ''
  actionError.value = ''
  menu.value = false
  try {
    const result = await api<Session>('/session', 'POST', {
      username,
      password,
    })
    board.value = null
    bookings.value = []
    announce('')
    session.value = result
    await refresh()
    window.scrollTo(0, 0)
    await nextTick()
    content.value?.focus({ preventScroll: true })
  } catch (e) {
    showError(e)
  } finally {
    busy.value = false
  }
}
async function leave() {
  try {
    await api('/session', 'DELETE')
    ++requestNumber
    session.value = null
    board.value = null
    bookings.value = []
    menu.value = false
    problem.value = ''
    actionError.value = ''
    announce('')
    window.scrollTo(0, 0)
  } catch (e) {
    showError(e)
  }
}
async function mutate(path: string, method: string, data: unknown, message: string) {
  if (busy.value) return
  busy.value = true
  actionError.value = ''
  announce('')
  try {
    await api(path, method, data)
    await refresh()
    announce(message)
  } catch (e) {
    showError(e, true)
  } finally {
    busy.value = false
  }
}
function move(minute: number) {
  if (minute >= minutes(end.value)) end.value = time(Math.min(1320, minute + 120))
  start.value = time(minute)
}
function connect() {
  stream?.close()
  stream = null
  connected.value = false
  if (!session.value || props.preview || !online.value) return
  const feed = new EventSource('/api/events')
  stream = feed
  feed.onopen = () => {
    if (stream === feed) {
      connected.value = true
      void refresh()
    }
  }
  feed.onerror = () => {
    if (stream === feed) connected.value = false
  }
  feed.addEventListener('change', () => {
    if (stream === feed) void refresh()
  })
}
function networkChanged() {
  online.value = navigator.onLine
  connect()
  if (online.value && session.value) void refresh()
}
function outside(event: PointerEvent) {
  if (!menuRoot.value?.contains(event.target as Node)) menu.value = false
}
function keydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && menu.value) {
    menu.value = false
    menuButton.value?.focus()
  }
}
watch(session, (next) => {
  document.title = next ? tasks[next.role] + ' · 哪间空' : '哪间空 · 校园教室'
  connect()
})
watch([start, end], () => {
  if (session.value?.role !== 'student' || !validTime.value) return
  if (props.preview) {
    void refresh()
    return
  }
  // Sample a continuous drag while the thumb keeps following the pointer locally.
  if (queryTimer === undefined) {
    queryTimer = setTimeout(() => {
      queryTimer = undefined
      if (session.value?.role === 'student' && validTime.value) void refresh()
    }, 75)
  }
})
onMounted(async () => {
  window.addEventListener('online', networkChanged)
  window.addEventListener('offline', networkChanged)
  document.addEventListener('pointerdown', outside)
  document.addEventListener('keydown', keydown)
  if (!props.preview) {
    try {
      session.value = await api<Session>('/session')
      await refresh()
    } catch (e) {
      if (!(e instanceof ApiError && e.status === 401)) showError(e)
    }
  }
  initializing.value = false
})
onUnmounted(() => {
  clearTimeout(queryTimer)
  stream?.close()
  clearTimeout(feedbackTimer)
  window.removeEventListener('online', networkChanged)
  window.removeEventListener('offline', networkChanged)
  document.removeEventListener('pointerdown', outside)
  document.removeEventListener('keydown', keydown)
})
</script>

<template>
  <div class="app-shell">
    <a class="skip" href="#main-content">跳到主要内容</a>
    <header class="app-bar">
      <div class="app-bar-inner">
        <a v-if="localHub" :href="localHub" class="wordmark" aria-label="哪间空，返回工作台入口"
          ><span class="brand-icon"><AppIcon name="door" :size="23" /></span>哪间空</a
        >
        <button
          v-else-if="preview && session"
          class="wordmark"
          @click="leave"
          aria-label="哪间空，返回角色选择"
        >
          <span class="brand-icon"><AppIcon name="door" :size="23" /></span>哪间空
        </button>
        <span v-else class="wordmark"
          ><span class="brand-icon"><AppIcon name="door" :size="23" /></span>哪间空</span
        >
        <span class="header-context">校园教室</span>
        <div v-if="session" ref="menuRoot" class="session-tools">
          <span v-if="preview" class="preview-indicator">互动演示</span>
          <span
            v-else
            class="live-indicator"
            :class="{ synced: connected }"
            role="status"
            :title="syncStatus"
            ><i aria-hidden="true"></i><span class="sync-text">{{ syncStatus }}</span></span
          >
          <button
            ref="menuButton"
            class="role-menu-button"
            :aria-expanded="menu"
            aria-controls="identity-options"
            aria-label="切换角色"
            @click="menu = !menu"
          >
            <AppIcon :name="icons[session.role]" :size="16" />{{ names[session.role]
            }}<span class="switch-label">切换</span><AppIcon name="chevron" :size="13" />
          </button>
          <Transition name="menu-pop"
            ><div v-if="menu" id="identity-options" class="identity-menu">
              <template v-if="preview"
                ><button
                  v-for="r in roleList"
                  :key="r"
                  :data-testid="'switch-role-' + r"
                  :aria-current="r === session.role"
                  @click="login(r)"
                >
                  <AppIcon :name="icons[r]" :size="17" />{{ tasks[r]
                  }}<AppIcon v-if="r === session.role" name="check" :size="15" />
                </button>
                <button class="menu-last" @click="leave">返回角色选择</button>
              </template>
              <a v-else-if="localHub" :href="localHub"
                ><AppIcon name="layers" :size="17" />切换工作台</a
              >
              <template v-else
                ><span class="menu-note">当前账号 · {{ session.username }}</span
                ><button @click="leave">退出并切换账号</button></template
              >
            </div></Transition
          >
        </div>
        <span v-else class="entry-indicator">{{ preview ? '互动演示' : '教室工作台' }}</span>
      </div>
    </header>
    <div id="main-content" ref="content" tabindex="-1">
      <p v-if="initializing" class="loading-line page-frame" role="status">正在打开工作台…</p>
      <RoleEntry
        v-else-if="!session"
        :preview="preview"
        :busy="busy"
        :error="problem"
        @enter="login"
        @login="login"
      />
      <main v-else class="desk-frame page-frame" :key="session.role">
        <div v-if="problem" role="alert" class="service-error">
          <span>{{ problem }}</span
          ><button @click="refresh">重试</button>
        </div>
        <div v-if="actionError" role="alert" class="service-error">
          <span>{{ actionError }}</span
          ><button aria-label="关闭操作提示" @click="actionError = ''">关闭</button>
        </div>
        <StudentDesk
          v-if="session.role === 'student'"
          v-model:start="start"
          v-model:end="end"
          :busy="busy"
          :board="board"
          @move="move"
          @mutate="mutate"
        />
        <StaffDesk
          v-else
          :user="session"
          :busy="busy"
          :board="board"
          :items="bookings"
          @changed="refresh"
          @mutate="mutate"
        />
        <button v-if="!preview" class="manual-refresh" data-testid="refresh" @click="refresh">
          <AppIcon name="reset" :size="14" />刷新数据
        </button>
      </main>
    </div>
    <div class="toast-wrap" role="status" aria-live="polite">
      <Transition name="toast"
        ><div v-if="feedback" :key="feedback" class="app-toast">
          <AppIcon name="check" :size="17" />{{ feedback
          }}<button aria-label="关闭提示" @click="announce('')">
            <AppIcon name="close" :size="14" />
          </button></div
      ></Transition>
    </div>
  </div>
</template>
