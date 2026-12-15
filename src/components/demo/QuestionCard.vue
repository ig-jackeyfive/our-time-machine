<script setup lang="ts">
import AppIcon from '../AppIcon.vue'
import { dailyQuestion, myAnswer, today } from '../../demo/store'
defineEmits<{ open: [] }>()
</script>
<template>
  <view class="demo-question">
    <view class="demo-row"><text class="demo-section-label">今日问答</text><text class="demo-date">{{ Number(today.slice(5, 7)) }} / {{ Number(today.slice(8)) }}</text></view>
    <text class="demo-question-text">{{ dailyQuestion.text }}</text>
    <view class="demo-question-bottom">
      <view class="demo-answer-status"><text class="demo-status-dot"/><text>{{ myAnswer ? '两个人的答案 都在这里' : '阿北已作答 等你一起揭晓' }}</text></view>
      <button role="button" class="demo-round-button" :aria-label="myAnswer ? '查看彼此的回答' : '写下我的回答'" @click="$emit('open')"><AppIcon name="arrow-up-right" :size="22" light/></button>
    </view>
  </view>
</template>
