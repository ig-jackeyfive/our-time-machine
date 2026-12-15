<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AppIcon from './AppIcon.vue'
import type { Post } from '../lib/api'

const props = defineProps<{ posts: Post[]; hasMore: boolean }>()
defineEmits<{ open: [post: Post] }>()
const selected = ref('')
const places = computed(() => {
  const groups = new Map<string, { key: string; name: string; address: string; posts: Post[] }>()
  for (const post of props.posts) {
    if (!post.location?.name) continue
    const { name, address } = post.location
    const key = JSON.stringify([name, address])
    const place = groups.get(key) || { key, name, address, posts: [] }
    place.posts.push(post)
    groups.set(key, place)
  }
  return [...groups.values()]
})
const activePlace = computed(() => places.value.find(place => place.key === selected.value))
watch(places, () => { if (selected.value && !activePlace.value) selected.value = '' })
</script>

<template>
  <view class="demo demo-inset demo-view-enter">
    <text class="demo-help">来自真实动态的地点 · {{ hasMore ? '可继续加载更早的足迹' : '已加载全部动态' }}</text>
    <view v-if="places.length" class="demo-footprint">
      <view class="demo-map-grid"/><view v-if="places.length>1" class="demo-map-route"/>
      <button v-for="(place,index) in places.slice(0,2)" :key="place.key" role="button" class="demo-map-point" :class="{ second:index===1 }" @click="selected=place.key"><view class="demo-pin"><AppIcon name="map-pin" :size="23" light/></view><text>{{ place.name }}</text></button>
      <text class="demo-map-caption">地点示意 非实际地图 · 已加载 {{ places.length }} 处</text>
    </view>
    <view class="demo-section-row"><text class="demo-section-title">{{ activePlace?.name || '我们一起走过' }}</text><button v-if="activePlace" role="button" class="demo-text-link" @click="selected=''">全部地点</button></view>
    <template v-if="activePlace">
      <text v-if="activePlace.address" class="demo-help">{{ activePlace.address }}</text>
      <slot name="records" :posts="activePlace.posts"><button v-for="post in activePlace.posts" :key="post.id" role="button" class="demo-recent footprint-post" @click="$emit('open',post)">
        <image v-if="post.images.length" :src="post.images[0].thumbnail" mode="aspectFill"/><view v-else class="demo-recent-text-icon"><AppIcon name="align-left" :size="23"/></view>
        <view class="demo-recent-copy"><text>{{ post.content || (post.images.length ? '一起留下的照片' : post.location?.name || '这一刻') }}</text><text class="demo-date">{{ post.happenedOn }} · {{ post.author.name }}</text></view><AppIcon name="chevron-right" :size="15"/>
      </button></slot>
    </template>
    <template v-else>
      <button v-for="place in places" :key="place.key" role="button" class="demo-place-row" @click="selected=place.key"><view class="demo-action-icon"><AppIcon name="map-pin" :size="21"/></view><view><text>{{ place.name }}</text><text class="demo-date">{{ place.address }}</text><text class="demo-date">{{ place.posts.length }} 段时光</text></view><AppIcon name="chevron-right" :size="16"/></button>
      <view v-if="!places.length" class="demo-empty"><AppIcon name="map-pin" :size="30"/><text>{{ hasMore ? '已加载的动态还没有地点 可以继续往前翻' : '发布动态时留下地点 就能在这里回看' }}</text></view>
    </template>
  </view>
</template>
