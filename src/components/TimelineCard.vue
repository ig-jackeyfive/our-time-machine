<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from './AppIcon.vue'
import UserAvatar from './UserAvatar.vue'
import { displayDate } from '../demo/store'
import type { Post } from '../lib/api'

const props = defineProps<{ post: Post; userId: string; menuOpen: boolean; pending: boolean; removing: boolean }>()
defineEmits<{
  menu: []; edit: [post: Post]; remove: [post: Post];
  like: [post: Post]; open: [post: Post]; preview: [post: Post, index: number];
}>()
const liked = computed(() => props.post.likes.some(person => person.id === props.userId))
const lastComment = computed(() => props.post.comments[props.post.comments.length - 1])
</script>

<template>
  <view class="demo-memory" :class="{ 'timeline-removing': removing }">
    <view class="demo-row">
      <view class="demo-author"><view class="demo-avatar" :class="{ partner: post.author.id !== userId }"><UserAvatar :person="post.author"/></view><view><text class="demo-author-name">{{ post.author.name }}</text><text class="demo-date">{{ displayDate(post.happenedOn) }}</text></view></view>
      <view v-if="post.author.id===userId" class="demo-menu-anchor" @click.stop>
        <button role="button" class="demo-icon-button" aria-label="动态操作" :aria-expanded="menuOpen" @click="$emit('menu')"><AppIcon name="ellipsis" :size="20"/></button>
        <view class="demo-menu" :class="{ visible: menuOpen }" :aria-hidden="!menuOpen">
          <button role="button" aria-label="编辑动态" :disabled="!menuOpen" @click="$emit('edit',post)"><AppIcon name="pencil" :size="15"/>编辑</button>
          <button role="button" aria-label="删除动态" :disabled="!menuOpen" class="demo-danger" @click="$emit('remove',post)"><AppIcon name="trash-2" :size="15"/>删除</button>
        </view>
      </view>
    </view>
    <text v-if="post.content" class="demo-memory-text" selectable @click="$emit('open',post)">{{ post.content }}</text>
    <view v-if="post.images.length" class="timeline-image-grid" :class="{ single:post.images.length===1, double:post.images.length===2 || post.images.length===4 }">
      <image v-for="(photo,index) in post.images" :key="photo.id" class="demo-memory-image timeline-photo" :src="photo.thumbnail" mode="aspectFill" lazy-load @click="$emit('preview',post,index)"/>
    </view>
    <view class="demo-memory-bottom">
      <view class="demo-location"><AppIcon v-if="post.location" name="map-pin" :size="13"/><text v-if="post.location" class="timeline-location">{{ post.location.name }}</text></view>
      <view class="demo-reactions">
        <button role="button" :class="{ 'is-liked': liked }" :disabled="pending" aria-label="点赞" :aria-pressed="liked" @click="$emit('like',post)"><AppIcon name="heart" :size="17"/><text>{{ post.likes.length || '' }}</text></button>
        <button role="button" aria-label="打开评论" @click="$emit('open',post)"><AppIcon name="message-circle" :size="17"/><text>{{ post.comments.length || '' }}</text></button>
      </view>
    </view>
    <view v-if="lastComment" class="demo-comment-preview" @click="$emit('open',post)"><text>{{ lastComment.author.name }}</text> {{ lastComment.content }}</view>
  </view>
</template>
