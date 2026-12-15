<script setup lang="ts">
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import AppIcon from '../AppIcon.vue'
import { syncToday } from '../../demo/store'
defineProps<{ title: string; subtitle?: string; profile?: boolean; previewLabel?: string; back?: boolean }>()
defineEmits<{ profile: []; back: [] }>()
let top = 12
// #ifdef MP-WEIXIN
top = (uni.getWindowInfo?.().statusBarHeight || 20) + 44
// #endif
const animationKey = ref(0)
onShow(() => { syncToday(); animationKey.value++ })
</script>

<template>
  <view class="demo" :style="{ paddingTop: top + 'px' }">
    <view :key="animationKey" class="demo-page">
      <view class="demo-heading">
        <button v-if="back" role="button" class="demo-icon-button soft" aria-label="返回一起" @click="$emit('back')"><AppIcon name="arrow-right" :size="21" style="transform:rotate(180deg)"/></button>
        <view class="demo-heading-copy">
          <text class="demo-preview">{{ previewLabel || '界面预览 · 示例数据' }}</text>
          <text class="demo-title">{{ title }}</text>
          <text v-if="subtitle" class="demo-subtitle">{{ subtitle }}</text>
        </view>
        <button role="button" v-if="profile" class="demo-couple" aria-label="我们的空间" @click="$emit('profile')">
          <text class="demo-avatar">南</text><text class="demo-avatar partner">北</text>
        </button>
        <slot name="action"/>
      </view>
      <slot/>
      <view class="demo-end"><AppIcon name="aperture" :size="13"/><text>我们的时光机</text></view>
    </view>
    <slot name="overlay"/>
  </view>
</template>
