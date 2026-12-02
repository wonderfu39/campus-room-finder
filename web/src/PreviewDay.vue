<script setup lang="ts">
import App from './App.vue'
import { installPreviewTransport } from './model'
import { createDemoTransport } from './demoTransport'

installPreviewTransport(createDemoTransport())
</script>
<template><App preview /></template>
