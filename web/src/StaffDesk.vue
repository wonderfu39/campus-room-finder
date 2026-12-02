<script setup lang="ts">
import { computed, ref } from 'vue'
import AppIcon from './AppIcon.vue'
import AdminPanel from './AdminPanel.vue'
import BorrowPanel from './BorrowPanel.vue'
import type { Board, Booking, Session } from './model'

const props = defineProps<{ user: Session; board: Board | null; items: Booking[]; busy: boolean }>()
const emit = defineEmits<{
  changed: []
  mutate: [path: string, method: string, data: unknown, message: string]
}>()
const view = ref<'queue' | 'schedule' | 'register'>('queue')
const isAdmin = computed(() => props.user.role === 'admin')
function mutate(path: string, method: string, data: unknown, message: string) {
  emit('mutate', path, method, data, message)
}
</script>

<template>
  <article class="staff" :data-testid="isAdmin ? 'admin-desk' : 'borrower-desk'">
    <header class="desk-heading">
      <div>
        <p class="desk-location"><AppIcon name="pin" /> 教学楼 A · 三层</p>
        <h1>{{ isAdmin ? '处理用室申请' : '申请借教室' }}</h1>
        <p class="heading-description">
          {{
            isAdmin
              ? '核对教室与时段，批准后写入当日安排。'
              : '为社团活动、讨论或排练借一间教室，审批结果会出现在这里。'
          }}
        </p>
      </div>
      <button
        v-if="isAdmin"
        type="button"
        class="desk-button secondary-action header-action"
        data-testid="occ-open"
        :disabled="!board || view === 'register'"
        @click="view = 'register'"
      >
        <AppIcon name="plus" />登记临时用室
      </button>
    </header>
    <nav v-if="isAdmin" class="staff-tabs" aria-label="管理员工作区">
      <button
        type="button"
        :aria-current="view === 'queue' ? 'page' : undefined"
        :class="{ active: view === 'queue' }"
        data-testid="admin-queue"
        @click="view = 'queue'"
      >
        <AppIcon name="inbox" />待办审批
      </button>
      <button
        type="button"
        :aria-current="view !== 'queue' ? 'page' : undefined"
        :class="{ active: view !== 'queue' }"
        data-testid="admin-schedule"
        @click="view = 'schedule'"
      >
        <AppIcon name="calendar" />当日安排
      </button>
    </nav>
    <div v-if="!board" class="desk-card desk-empty loading" role="status">
      <AppIcon name="calendar" /><strong>等待教室安排</strong
      ><button type="button" class="desk-link" data-testid="staff-retry" @click="emit('changed')">
        重新加载<AppIcon name="arrow" />
      </button>
    </div>
    <AdminPanel
      v-else-if="isAdmin"
      :board="board"
      :items="items"
      :busy="busy"
      :view="view"
      @view="view = $event"
      @changed="emit('changed')"
      @mutate="mutate"
    />
    <BorrowPanel v-else :board="board" :items="items" :busy="busy" @changed="emit('changed')" />
  </article>
</template>

<style scoped>
.staff {
  --desk-line: #dedbd1;
  --desk-muted: #66635a;
  --desk-accent: #a14d32;
  --desk-soft: #f6f3ec;
  color: #282924;
  min-width: 0;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Microsoft YaHei', sans-serif;
}
.desk-heading {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 16px;
  margin-bottom: 28px;
}
.desk-location {
  margin: 0 0 10px;
  display: inline-flex;
  align-items: center;
  gap: 5px;
  color: var(--desk-muted);
  font-size: 0.8rem;
  letter-spacing: 0.025em;
}
.desk-location svg {
  width: 15px;
  height: 15px;
  color: var(--desk-accent);
}
.staff h1,
.staff :deep(.section-title h2) {
  color: #282924;
  font-family: 'Songti SC', 'STSong', 'Noto Serif CJK SC', 'SimSun', Georgia, serif;
}
.staff h1 {
  margin: 0;
  font-size: clamp(2.25rem, 4.8vw, 3.58rem);
  font-weight: 600;
  line-height: 1.19;
  letter-spacing: -0.045em;
}
.heading-description {
  margin: 11px 0 0;
  line-height: 1.65;
  color: var(--desk-muted);
  font-size: 0.95rem;
}
.staff-tabs {
  display: flex;
  gap: 23px;
  border-bottom: 1px solid var(--desk-line);
  margin: 0 0 22px;
}
.staff-tabs button {
  position: relative;
  border: 0;
  border-radius: 0;
  color: var(--desk-muted);
  background: transparent;
  padding: 0 2px 13px;
  display: flex;
  gap: 7px;
  align-items: center;
  font-size: 0.92rem;
  font-weight: 600;
}
.staff-tabs button.active {
  color: var(--desk-accent);
}
.staff-tabs button::after {
  content: '';
  height: 2px;
  position: absolute;
  bottom: -1px;
  left: 0;
  right: 0;
  transform: scaleX(0);
  transform-origin: left;
  background: var(--desk-accent);
  transition: transform 0.18s ease;
}
.staff-tabs button.active::after {
  transform: scaleX(1);
}
.staff-tabs svg {
  width: 17px;
  height: 17px;
}
.staff :deep(.staff-grid) {
  display: grid;
  grid-template-columns: minmax(0, 1.38fr) minmax(0, 0.86fr);
  gap: clamp(15px, 2.2vw, 26px);
  align-items: start;
}
.staff :deep(.borrower-grid),
.staff :deep(.schedule-grid) {
  grid-template-columns: minmax(0, 1.12fr) minmax(0, 1fr);
}
.staff :deep(.desk-card) {
  min-width: 0;
  padding: clamp(19px, 2.5vw, 31px);
  border: 1px solid var(--desk-line);
  border-radius: 18px;
  background: #fffefa;
  animation: desk-arrive 0.28s ease-out;
}
.staff :deep(.section-title) {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0 0 20px;
}
.staff :deep(.section-title h2) {
  font-size: clamp(1.32rem, 2.1vw, 1.66rem);
  line-height: 1.3;
  margin: 0;
  letter-spacing: -0.025em;
  font-weight: 600;
}
.staff :deep(.section-icon) {
  width: 35px;
  height: 35px;
  display: grid;
  place-items: center;
  border-radius: 11px;
  color: #98492f;
  background: #f5e9de;
  flex: none;
}
.staff :deep(.section-icon.quiet) {
  color: #536750;
  background: #eaf0e5;
}
.staff :deep(.section-icon svg) {
  width: 19px;
  height: 19px;
}
.staff :deep(.section-count) {
  margin-left: auto;
  font:
    1.09rem Georgia,
    serif;
  background: var(--desk-soft);
  border-radius: 99px;
  min-width: 29px;
  text-align: center;
  padding: 4px 7px;
  color: var(--desk-muted);
}
.staff :deep(.desk-subtitle) {
  color: var(--desk-muted);
  line-height: 1.6;
  font-size: 0.85rem;
  margin: -9px 0 18px;
}
.staff :deep(.desk-field) {
  display: grid;
  gap: 7px;
  min-width: 0;
  color: #423f36;
  font-weight: 600;
  font-size: 0.86rem;
}
.staff :deep(.desk-field input),
.staff :deep(.desk-field select) {
  margin: 0;
  width: 100%;
  min-width: 0;
  min-height: 45px;
  font-family: inherit;
  line-height: 1.25;
  font-weight: 400;
  font-size: 0.96rem;
  border: 1px solid #ccc8bb;
  border-radius: 9px;
  background: #fcfbf7;
  padding: 10px 12px;
  color: #282924;
  box-sizing: border-box;
}
.staff :deep(.desk-field input::placeholder) {
  color: #777367;
}
.staff :deep(.desk-button),
.staff :deep(.desk-link) {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font: inherit;
  font-size: 0.88rem;
  font-weight: 600;
  line-height: 1.3;
  cursor: pointer;
  transition:
    background-color 0.16s ease,
    border-color 0.16s ease,
    transform 0.16s ease;
}
.staff :deep(.desk-button) {
  min-height: 43px;
  border-radius: 10px;
  padding: 9px 15px;
  border: 1px solid transparent;
}
.staff :deep(.desk-button svg),
.staff :deep(.desk-link svg) {
  width: 16px;
  height: 16px;
  flex: none;
}
.staff :deep(.primary-action) {
  color: #fff;
  background: var(--desk-accent);
}
.staff :deep(.primary-action:hover:not(:disabled)) {
  background: #873d26;
  border-color: #873d26;
}
.staff :deep(.secondary-action) {
  color: #534537;
  background: #fffefa;
  border-color: #ccc5b5;
}
.staff :deep(.secondary-action:hover:not(:disabled)) {
  background: #f5f0e6;
  border-color: #a99b87;
}
.staff :deep(.desk-link) {
  color: var(--desk-accent);
  background: transparent;
  padding: 3px 0;
  border: 0;
  min-height: 30px;
}
.staff :deep(.desk-link:hover) {
  text-decoration: underline;
  text-underline-offset: 3px;
}
.staff :deep(button:focus-visible),
.staff :deep(input:focus-visible),
.staff :deep(select:focus-visible) {
  outline: 2px solid var(--desk-accent);
  outline-offset: 3px;
}
.staff :deep(button:disabled) {
  opacity: 0.58;
  cursor: default;
}
.staff :deep(.desk-empty) {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  justify-content: center;
  gap: 8px;
  min-height: 152px;
  padding: 20px;
  border-radius: 12px;
  background: var(--desk-soft);
}
.staff :deep(.desk-empty > svg) {
  width: 25px;
  height: 25px;
  color: #798071;
}
.staff :deep(.desk-empty strong) {
  margin: 2px 0 0;
  font-size: 1.02rem;
}
.staff :deep(.desk-empty p) {
  max-width: 34em;
  font-size: 0.86rem;
  line-height: 1.65;
  margin: 0;
  color: var(--desk-muted);
}
.staff :deep(.queue-empty) {
  min-height: 205px;
}
.staff :deep(.queue-empty button) {
  margin-top: 7px;
}
.staff :deep(.desk-message) {
  display: flex;
  gap: 8px;
  align-items: flex-start;
  padding: 10px 13px;
  border-radius: 9px;
  margin: 15px 0;
  font-size: 0.86rem;
  line-height: 1.6;
}
.staff :deep(.desk-message.good) {
  color: #435e3e;
  background: #ebf1e6;
}
.staff :deep(.desk-message.problem) {
  color: #843820;
  background: #fbebe3;
}
.staff :deep(.desk-message svg) {
  width: 17px;
  height: 17px;
  margin-top: 2px;
  flex: none;
}
@keyframes desk-arrive {
  from {
    opacity: 0;
    transform: translateY(5px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}
@media (max-width: 760px) {
  .staff :deep(.staff-grid) {
    grid-template-columns: minmax(0, 1fr);
  }
  .desk-heading {
    align-items: flex-start;
  }
}
@media (max-width: 540px) {
  .desk-heading {
    display: grid;
    gap: 15px;
    margin-bottom: 22px;
  }
  .header-action {
    justify-self: start;
  }
  .staff :deep(.desk-card) {
    padding: 18px;
  }
  .staff :deep(.section-title) {
    gap: 8px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .staff :deep(*),
  .staff :deep(*::after) {
    animation: none !important;
    transition: none !important;
  }
}
</style>
