<script setup>
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import CoverSection from './CoverSection.vue'
import DesktopReport from './DesktopReport.vue'
import ReportDashboard from './ReportDashboard.vue'

const props = defineProps({ report: { type: Object, required: true } })
const emit = defineEmits(['signed-out'])
const coverVisible = ref(true)

onMounted(() => {
  document.body.dataset.theme = 'aot'
  document.body.dataset.visualTheme = 'nightclub'
  document.body.dataset.reportRole = props.report.profile?.role || 'member'
})

onBeforeUnmount(() => {
  delete document.body.dataset.reportRole
})

async function openReport() {
  coverVisible.value = false
  await nextTick()
  window.scrollTo(0, 0)
  document.querySelector('.report-reader')?.scrollTo(0, 0)
}

function showCover() {
  coverVisible.value = true
  window.scrollTo(0, 0)
}
</script>

<template>
  <div class="authenticated-report">
    <CoverSection v-if="coverVisible" :report="report" @open-report="openReport" @signed-out="emit('signed-out')" />
    <template v-else>
      <div class="live-desktop">
        <DesktopReport :report="report" @signed-out="emit('signed-out')" @show-cover="showCover" />
      </div>
      <div class="live-mobile">
        <ReportDashboard :report="report" :show-cover="false" @signed-out="emit('signed-out')" @show-cover="showCover" />
      </div>
      <button class="cover-return-control" type="button" @click="showCover">POSTER ↑</button>
    </template>
  </div>
</template>

<style scoped>
.live-desktop { display: block; }
.live-mobile { display: none; }
.cover-return-control { position: fixed; z-index: 50; top: 14px; left: 16px; padding: 9px 13px; border: 1px solid #d6bc84; background: #20362a; color: #fff0cb; font: 700 10px 'IBM Plex Mono', monospace; letter-spacing: .08em; cursor: pointer; }
@media (max-width: 700px) {
  .live-desktop { display: none; }
  .live-mobile { display: block; }
  .cover-return-control { display: none; }
}
</style>
