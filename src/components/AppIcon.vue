<script setup lang="ts">
withDefaults(defineProps<{ name: string; size?: number; light?: boolean }>(), { size: 20, light: false })
</script>
<template><image class="app-icon" :class="{ light }" :src="`/static/icons/${name}.png`" :style="{ width: `${size}px`, height: `${size}px` }" mode="aspectFit" /></template>
<style scoped>.app-icon{display:inline-block;flex-shrink:0;vertical-align:middle;transition:transform .2s ease,opacity .2s ease}.light{filter:brightness(0) invert(1)}</style>
