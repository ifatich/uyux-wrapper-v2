<script setup>
import { computed, ref } from 'vue'

const props = defineProps({ report: { type: Object, required: true } })
const emit = defineEmits(['open-report', 'signed-out'])

const roleDetails = {
  designer: { label: 'Designer', regiment: 'Visual Studio', crest: 'roles/designer.svg' },
  researcher: { label: 'Researcher', regiment: 'Signal Room', crest: 'roles/researcher.svg' },
  illustrator: { label: 'Illustrator', regiment: 'Poster Artist', crest: 'roles/illustrator.svg' },
  engineer: { label: 'Engineer', regiment: 'Sound & Light', crest: 'roles/engineer.svg' },
  member: { label: 'Anggota', regiment: 'Night Crew', crest: 'roles/engineer.svg' }
}

const profile = computed(() => props.report.profile || {})
const role = computed(() => roleDetails[String(profile.value.role || 'member').toLowerCase()] || roleDetails.member)
const name = computed(() => profile.value.displayName || props.report.personal?.targetName || 'Anggota Night Crew')
const year = computed(() => props.report.year || 2026)
const emblem = computed(() => `/assets/nightclub/${role.value.crest}`)
const portrait = ref(props.report.personal?.profilePhoto || '/assets/nightclub/club-poster-bg.png')
const portraitUnavailable = ref(!props.report.personal?.profilePhoto)

function onPortraitError(event) {
  portraitUnavailable.value = true
}
</script>

<template>
  <section class="scout-cover" id="cover" aria-labelledby="cover-title">
    <div class="cover-archive">
      <div class="cover-brand">
        <strong class="club-wordmark">NIGHTSHIFT</strong>
        <span>THE YEAR IN LIGHTS <b>· {{ year }}</b></span>
      </div>
      <div class="cover-title">
        <span class="cover-kicker">18+ · After Hours · Guest Edition</span>
        <h1 id="cover-title">Your year<br>in lights<span>.</span></h1>
      </div>
      <div class="cover-visual">
        <div class="cover-atlas-rings" aria-hidden="true"></div>
        <img v-if="!portraitUnavailable" class="cover-portrait" :src="portrait" :alt="`Potret rapor ${name}`" width="900" height="1200" @error="onPortraitError">
        <div v-else class="cover-headliner" aria-hidden="true"><span>TONIGHT'S HEADLINER</span><strong>{{ name }}</strong><small>ONE NIGHT · YOUR STORY · {{ year }}</small></div>
        <img class="cover-crest cover-crest-default" :src="emblem" :alt="`${role.regiment} emblem`" width="400" height="515">
        <img class="cover-crest cover-crest-role" :src="emblem" alt="" width="400" height="515">
      </div>
      <div class="cover-actions">
        <div class="cover-nameplate">
          <span>Guest of honor</span>
          <strong>{{ name }}</strong>
        </div>
        <div class="cover-regiments" :aria-label="`${role.label} · ${role.regiment}`">
          <div data-selected>
            <img :src="emblem" alt="">
            <span>{{ role.regiment }}<span class="cover-role-label">{{ role.label }}</span></span>
          </div>
        </div>
        <button class="cover-open" type="button" @click="emit('open-report')">Open Table <span aria-hidden="true">↗</span></button>
        <button class="cover-exit" type="button" @click="emit('signed-out')">Leave the venue</button>
      </div>
    </div>
  </section>
</template>

<style scoped>
.cover-exit {
  padding: 8px 0 3px;
  border: 0;
  border-bottom: 1px solid #d1af6b80;
  color: #eed09b;
  background: transparent;
  font: 600 10px/1.3 "IBM Plex Mono", monospace;
  letter-spacing: .08em;
  text-transform: uppercase;
  cursor: pointer;
}
.cover-exit:focus-visible { outline: 2px solid #fff0c8; outline-offset: 4px; }
.cover-open { cursor: pointer; }
.cover-portrait.image-unavailable { visibility: hidden; }
</style>
