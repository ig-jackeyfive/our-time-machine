<script setup lang="ts">
import { onBeforeUnmount, ref } from 'vue'
import { onHide } from '@dcloudio/uni-app'
import AppIcon from '../../components/AppIcon.vue'
import DemoShell from '../../components/demo/DemoShell.vue'
import DemoSheet from '../../components/demo/DemoSheet.vue'
import { demo, petPhoto, type Panel } from '../../demo/store'
const panel = ref<Panel>(null)
const reaction = ref('')
const touched = ref(false)
let reactionTimer: ReturnType<typeof setTimeout> | undefined
function interact(play = false) {
  clearTimeout(reactionTimer)
  touched.value = true
  reaction.value = play ? '把小球叼回来啦 还想再玩一次' : '呼噜呼噜……今天也好喜欢你们'
  reactionTimer = setTimeout(() => { touched.value = false; reaction.value = '' }, 2400)
}
onHide(() => { panel.value = null; clearTimeout(reactionTimer); touched.value = false; reaction.value = '' })
onBeforeUnmount(() => clearTimeout(reactionTimer))
</script>
<template>
  <DemoShell title="我们的小伙伴" subtitle="有你们在 每一天都很暖">
    <template #action><button role="button" class="demo-icon-button soft" aria-label="宠物设置" @click="panel='petSettings'"><AppIcon name="settings-2" :size="21"/></button></template>
    <view class="demo-pet-scene" :class="{ touched }">
      <image :src="petPhoto" mode="aspectFill" class="demo-pet-image" @click="interact()"/>
      <view class="demo-pet-name"><text>{{ demo.petName }}</text><text class="demo-date">两个人共同的小伙伴</text></view>
      <view class="demo-pet-bubble" :class="{ visible: reaction }">{{ reaction }}</view>
      <view class="demo-pet-scene-caption"><view class="demo-status-dot"/><text>正在等你摸摸它</text></view>
    </view>
    <view class="demo-pet-actions">
      <button role="button" @click="interact()"><view><AppIcon name="hand" :size="24"/></view><text>摸摸它</text></button>
      <button role="button" @click="interact(true)"><view><AppIcon name="circle-play" :size="24"/></view><text>陪它玩</text></button>
      <button role="button" @click="panel='chat'"><view><AppIcon name="message-circle" :size="24"/></view><text>聊聊天</text></button>
    </view>
    <view class="demo-section-row"><text class="demo-section-title">今日留言</text><text class="demo-date">示例内容</text></view>
    <view class="demo-pet-letter"><AppIcon name="quote" :size="25"/><text>忙碌的时候，也记得给彼此
留一点慢下来的时间。</text><view class="demo-letter-sign"><view/><text>{{ demo.petName }}</text></view></view>
    <template #overlay><DemoSheet v-model="panel"/></template>
  </DemoShell>
</template>
