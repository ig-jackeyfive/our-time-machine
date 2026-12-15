<script setup lang="ts">
import { computed, ref } from 'vue'
import { onHide } from '@dcloudio/uni-app'
import AppIcon from '../AppIcon.vue'
import DemoSheet from './DemoSheet.vue'
import { demo, moods, today, dateOffset, displayDate, type Panel } from '../../demo/store'

const panel = ref<Panel>(null)
const week = computed(() => {
  // Also recompute when the app is opened again after midnight.
  const currentDay = today.value
  return Array.from({ length: 7 }, (_, index) => {
    const date = dateOffset(index - 6)
    const mood = demo.moods.find(item => item.date === date)
    return { date, day: Number(date.slice(8)), isToday: date === currentDay, icon: moods.find(item => item.name === mood?.name)?.icon }
  })
})
const entries = computed(() => [...demo.moods].sort((a, b) => b.date.localeCompare(a.date)))
onHide(() => { panel.value = null })
</script>

<template>
  <view class="demo demo-inset demo-view-enter">
    <text class="demo-help">心情预览 · 保存在本机 与小窝同步</text>
    <view class="demo-section-row first"><text class="demo-section-title">这一周的心情</text><button role="button" class="demo-text-link" @click="panel='mood'">记下今天<AppIcon name="plus" :size="15"/></button></view>
    <view class="demo-week"><view v-for="day in week" :key="day.date" :class="{ today: day.isToday }"><text>{{ day.day }}</text><AppIcon v-if="day.icon" :name="day.icon" :size="22"/><text v-else class="demo-week-dot"/></view></view>
    <view v-for="mood in entries" :key="mood.date" class="demo-mood-card">
      <view class="demo-row"><view class="demo-inline"><AppIcon :name="moods.find(item=>item.name===mood.name)?.icon || 'smile'" :size="22"/><text class="demo-author-name">{{ mood.name }}</text></view><text class="demo-date">{{ displayDate(mood.date) }}</text></view>
      <text class="demo-memory-text">{{ mood.note || '记住今天的心情' }}</text>
      <view class="demo-inline demo-help"><AppIcon :name="mood.shared ? 'users-round' : 'lock-keyhole'" :size="12"/><text>{{ mood.shared ? '共同查看（预览）' : '仅自己可见（预览）' }}</text></view>
    </view>
    <view v-if="!entries.length" class="demo-empty"><text>今天是什么心情 记下来吧</text></view>
    <DemoSheet v-model="panel"/>
  </view>
</template>
