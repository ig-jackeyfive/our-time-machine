<script setup lang="ts">
import { ref } from 'vue'
import { onHide } from '@dcloudio/uni-app'
import AppIcon from '../../components/AppIcon.vue'
import DemoShell from '../../components/demo/DemoShell.vue'
import DemoSheet from '../../components/demo/DemoSheet.vue'
import QuestionCard from '../../components/demo/QuestionCard.vue'
import { demo, completedWishes, dayDistance, type Panel } from '../../demo/store'
const panel = ref<Panel>(null)
const game = ref('')
function openCollection(page: 'wishes' | 'anniversaries' | 'answers') {
  uni.navigateTo({ url: `/pages/${page}/index` })
}
onHide(() => { panel.value = null })
</script>
<template>
  <DemoShell title="一起" subtitle="还有好多事 想和你慢慢完成">
    <QuestionCard @open="panel='question'"/>
    <button role="button" class="demo-question-history" @click="openCollection('answers')"><AppIcon name="history" :size="15"/><text>一起回答过的问题</text><AppIcon name="chevron-right" :size="14"/></button>
    <view class="demo-section-row"><view class="demo-inline"><text class="demo-section-title">愿望清单</text><text class="demo-count">{{ completedWishes }} / {{ demo.wishes.length }}</text></view><button role="button" class="demo-text-link" @click="openCollection('wishes')">全部愿望<AppIcon name="arrow-right" :size="14"/></button></view>
    <view class="demo-wish-card">
      <button role="button" v-for="wish in demo.wishes.slice(0,3)" :key="wish.id" class="demo-wish-row" @click="wish.done=!wish.done"><view class="demo-checkbox" :class="{ checked: wish.done }"><AppIcon v-if="wish.done" name="check" :size="14" light/></view><text :class="{ 'demo-strike': wish.done }">{{ wish.title }}</text></button>
      <button role="button" class="demo-wish-add" @click="openCollection('wishes')"><AppIcon name="plus" :size="16"/>再许一个愿望</button>
    </view>
    <view class="demo-section-row"><text class="demo-section-title">值得记住的日子</text><button role="button" class="demo-text-link" @click="openCollection('anniversaries')">查看全部<AppIcon name="arrow-right" :size="14"/></button></view>
    <view class="demo-anniversary-grid"><button role="button" v-for="item in demo.anniversaries.slice(0,2)" :key="item.id" @click="openCollection('anniversaries')"><AppIcon name="calendar-heart" :size="21"/><text class="demo-anniversary-title">{{ item.title }}</text><view class="demo-countdown"><text>{{ Math.abs(dayDistance(item.date)) }}</text><text>天</text></view><text class="demo-date">{{ dayDistance(item.date) >= 0 ? '距离这一天' : '已经过去' }}</text></button></view>
    <view class="demo-section-row"><text class="demo-section-title">玩一会</text><text class="demo-date">一点小默契</text></view>
    <view class="demo-game-grid"><button role="button" @click="game='你发我猜'; panel='game'"><AppIcon name="puzzle" :size="28"/><text>你发我猜</text><text class="demo-help">猜猜我在想什么</text><AppIcon name="arrow-up-right" class="demo-game-arrow" :size="16"/></button><button role="button" @click="game='你问我答'; panel='game'"><AppIcon name="messages-square" :size="28"/><text>你问我答</text><text class="demo-help">再了解你一点点</text><AppIcon name="arrow-up-right" class="demo-game-arrow" :size="16"/></button></view>
    <template #overlay><DemoSheet v-model="panel" :game="game"/></template>
  </DemoShell>
</template>
