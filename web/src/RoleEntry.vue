<script setup lang="ts">
import { ref } from 'vue'
import AppIcon from './AppIcon.vue'
import type { Role } from './model'

defineProps<{ preview: boolean; busy: boolean; error: string }>()
defineEmits<{
  enter: [role: Role]
  login: [username: string, password: string]
}>()
const media = import.meta.env.BASE_URL + 'media/'
const account = ref('student')
const password = ref('roomdemo')
const roles = [
  {
    role: 'student' as const,
    icon: 'book',
    name: '学生',
    task: '找自习教室',
    detail: '选结束时间，找一间可以一直用的教室。',
  },
  {
    role: 'club' as const,
    icon: 'calendar',
    name: '社团',
    task: '申请借教室',
    detail: '填活动和时段，随时查看审批进度。',
  },
  {
    role: 'admin' as const,
    icon: 'inbox',
    name: '管理员',
    task: '处理用室申请',
    detail: '核对时间冲突，批准借用或登记安排。',
  },
]
</script>

<template>
  <main class="entry page-frame">
    <div class="entry-heading">
      <h1>今天要用教室做什么？</h1>
      <p>教学楼 A · 三层 · 8 间教室</p>
    </div>
    <div class="role-options">
      <button
        v-for="item in roles"
        :key="item.role"
        :class="['role-card', 'role-' + item.role]"
        :data-testid="'enter-' + item.role"
        :disabled="busy"
        @click="$emit('enter', item.role)"
      >
        <span class="role-glyph"><AppIcon :name="item.icon" :size="28" /></span>
        <span class="role-label">{{ item.name }}</span>
        <strong>{{ item.task }}</strong
        ><span class="role-detail">{{ item.detail }}</span>
        <span class="entry-arrow"><AppIcon name="arrow" :size="21" /></span>
      </button>
    </div>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <div class="entry-bottom">
      <details v-if="!preview" class="account-form">
        <summary>使用其他演示账号</summary>
        <form @submit.prevent="$emit('login', account, password)">
          <label
            >账号<input v-model="account" data-testid="account" required autocomplete="username"
          /></label>
          <label
            >密码<input
              v-model="password"
              data-testid="password"
              type="password"
              required
              autocomplete="current-password"
          /></label>
          <button class="primary" data-testid="login" :disabled="busy">登录</button>
        </form>
      </details>
      <template v-else>
        <p>先以学生身份关注 305，再切到社团申请借用、管理员批准。刷新页面即可重来。</p>
        <details class="show-film">
          <summary>看 45 秒实录</summary>
          <video
            :src="media + 'multi-role.mp4'"
            :poster="media + 'poster.jpg'"
            controls
            playsinline
            preload="none"
            aria-label="三角色换室实录"
          ></video>
        </details>
      </template>
    </div>
  </main>
</template>
