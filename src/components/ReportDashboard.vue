<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import PersonalityPoster from './PersonalityPoster.vue'
import { summarizePersonality } from '../data/personality.js'

const props = defineProps({ report: { type: Object, required: true }, showCover: { type: Boolean, default: true } })
const emit = defineEmits(['signed-out', 'show-cover'])
const personal = computed(() => props.report.personal || {})
const scrollProgress = ref(0)
const activePhoto = ref(null)
const saluted = ref(false)
const viewportHeight = ref(typeof window === 'undefined' ? 800 : window.innerHeight)
const viewportWidth = ref(typeof window === 'undefined' ? 390 : window.innerWidth)

function updateViewportSize() {
  viewportHeight.value = window.visualViewport?.height || window.innerHeight
  viewportWidth.value = window.visualViewport?.width || window.innerWidth
}

onMounted(() => {
  updateViewportSize()
  window.addEventListener('resize', updateViewportSize, { passive: true })
  window.visualViewport?.addEventListener('resize', updateViewportSize, { passive: true })
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', updateViewportSize)
  window.visualViewport?.removeEventListener('resize', updateViewportSize)
})

const emblems = [
  '/assets/nightclub/roles/designer.svg',
  '/assets/nightclub/roles/researcher.svg',
  '/assets/nightclub/roles/illustrator.svg',
  '/assets/nightclub/roles/engineer.svg'
]

function estimatedResponseCardHeight(item) {
  const charactersPerLine = Math.max(24, Math.floor((viewportWidth.value - 126) / 7.8))
  const lineCount = Math.max(1, Math.ceil(String(item.text || '').length / charactersPerLine))
  return String(item.text || '').length <= 35 ? 82 : 94 + Math.min(12, lineCount) * 21
}

function splitResponseItems(items) {
  const groups = []
  const cardArea = Math.max(260, viewportHeight.value - 282)
  const gap = 10
  const groupHeight = group => group.reduce((height, item, index) => height + (index ? gap : 0) + estimatedResponseCardHeight(item), 0)
  let current = []
  let currentHeight = 0

  for (const item of items) {
    const itemHeight = estimatedResponseCardHeight(item)
    const nextHeight = currentHeight + (current.length ? gap : 0) + itemHeight
    if (current.length && nextHeight > cardArea) {
      groups.push(current)
      current = []
      currentHeight = 0
    }
    currentHeight += (current.length ? gap : 0) + itemHeight
    current.push(item)
  }

  if (current.length) groups.push(current)

  // Greedy pagination can strand one short response on a nearly empty page.
  // Move the last card from the previous page only when both pages still fit.
  for (let index = groups.length - 1; index > 0; index -= 1) {
    const previous = groups[index - 1]
    const page = groups[index]
    while (page.length < 2 && previous.length > 2) {
      const candidate = previous[previous.length - 1]
      const nextPrevious = previous.slice(0, -1)
      const nextPage = [candidate, ...page]
      if (groupHeight(nextPrevious) > cardArea || groupHeight(nextPage) > cardArea) break
      previous.pop()
      page.unshift(candidate)
    }
  }

  return groups
}

const pages = computed(() => {
  const result = props.showCover ? [{ id: 'cover', type: 'cover', wall: 'cover' }] : []
  const team = props.report.team || { scores: [], sections: [] }
  const personal = props.report.personal || { scores: [], sections: [], responseCount: 0, photos: [] }
  const teamSections = team.sections || []
  const personalSections = personal.sections || []
  const name = props.report.profile?.displayName || personal.targetName || 'Anggota Night Crew'
  const roleLabels = { designer: 'DESIGNER · VISUAL STUDIO', researcher: 'RESEARCHER · SIGNAL ROOM', illustrator: 'ILLUSTRATOR · POSTER ARTIST', engineer: 'ENGINEER · SOUND & LIGHT', member: 'NIGHT CREW · GUEST' }
  const roleLabel = roleLabels[props.report.profile?.role] || 'ANGGOTA NIGHT CREW'
  const teamPhotos = teamSections.filter(section => section.kind === 'photos').flatMap(section => section.items || [])
  const personalPhotos = Array.isArray(personal.photos)
    ? personal.photos
    : personalSections.filter(section => section.kind === 'photos').flatMap(section => section.items || [])
  const teamMessages = teamSections.filter(section => section.kind === 'responses' && section.items?.length)
  const personalMessages = personalSections.filter(section => section.kind === 'responses' && section.items?.length)

  // Keep the same editorial order as DesktopReport: hero, map, briefing,
  // team report and moments, team messages, personal file/report/journey,
  // personal messages and archive, then the closing.
  result.push({ id: 'hero', anchor: 'mobile-hero', type: 'hero', wall: 'cover', name, roleLabel })
  result.push({ id: 'expedition-map', anchor: 'mobile-map', type: 'map', wall: 'maria', personalMessageAnchor: personalMessages.length ? 'personal-messages' : 'personal-moments' })
  result.push({
    id: 'briefing', anchor: 'mobile-briefing', type: 'briefing', wall: 'maria',
    commanderMessage: teamMessages[0]?.items?.[0]?.text || `Catatan pembuka ${props.report.year || 2026} merangkum pencapaian, pembelajaran, dan langkah yang ditempuh bersama.`,
    teamCount: team.respondentCount || 0,
    teamSubmissions: team.submittedResponses || team.respondentCount || 0,
    teamAverage: team.average,
    personalCount: personal.responseCount || 0
  })
  const rankedTeamScores = [...(team.scores || [])].filter(score => score.average != null).sort((a, b) => b.average - a.average)
  const strongestTeamScore = rankedTeamScores[0]
  const growthTeamScore = rankedTeamScores.at(-1)
  result.push({
    id: 'team-scores', anchor: 'team-scores', type: 'metrics', wall: 'maria',
    kicker: 'MAIN ROOM · FLOOR REPORT', title: 'Kekuatan pasukan',
    scores: team.scores || [], average: team.average,
    responseCount: team.respondentCount || 0, group: 'TEAM',
    fieldNotes: [
      strongestTeamScore ? `${strongestTeamScore.label} menjadi aspek terkuat dengan nilai ${strongestTeamScore.average.toFixed(1)} dari 5.` : 'Data penilaian tim belum tersedia.',
      growthTeamScore ? `${growthTeamScore.label} memperoleh nilai ${growthTeamScore.average.toFixed(1)} dan dapat menjadi fokus pembelajaran berikutnya.` : `${team.respondentCount || 0} respons tim tercatat pada periode ini.`
    ]
  })
  function appendPhotoPages(items, id, wall, kicker, title, description, emptyMessage) {
    const batches = items.length ? Array.from({ length: Math.ceil(items.length / 4) }, (_, i) => items.slice(i * 4, i * 4 + 4)) : [[]]
    batches.forEach((batch, index) => result.push({
      id: `${id}-${index + 1}`, anchor: index === 0 ? id : undefined, type: 'photos', wall, kicker, title,
      description, items: batch, emptyMessage
    }))
  }
  appendPhotoPages(teamPhotos, 'team-moments', 'maria', 'MAIN ROOM · PHOTO WALL', 'The moments between', `${teamPhotos.length} foto arsip perjalanan tim dari spreadsheet.`, 'Belum ada foto tim pada spreadsheet.')

  function appendMessagePages(sections, wall, group, sectionTitle, sectionKicker, anchor) {
    if (!sections.length) return
    sections.forEach((section, sectionIndex) => {
      const items = section.items || []
      const personality = group === 'personal' && section.id === 'standout-moment' ? summarizePersonality(section) : null
      if (personality?.traits.length) {
        result.push({
          id: 'personality', anchor: sectionIndex === 0 ? anchor : undefined,
          type: 'personality', wall, title: section.title, name, ...personality
        })
        return
      }
      const batches = splitResponseItems(items)
      let itemOffset = 0
      batches.forEach((batch, index) => {
        result.push({
          id: `${group}-${section.id}-${index + 1}`,
          anchor: index === 0 && sectionIndex === 0 ? anchor : undefined,
          type: 'responses', wall, kicker: sectionKicker, title: sectionTitle,
          questionTitle: section.title, sourceQuestion: section.question, section,
          questionNumber: sectionIndex + 1, items: batch,
          batchNumber: index + 1, batchCount: batches.length,
          itemOffset,
          totalItems: items.length
        })
        itemOffset += batch.length
      })
    })
  }

  appendMessagePages(teamMessages, 'maria', 'team', "They've got your back", 'MAIN ROOM · SHOUTOUTS', 'team-messages')
  result.push({ id: 'personal-profile', anchor: 'personal-profile', type: 'profile', wall: 'rose', name, roleLabel })
  const personalScores = [...(personal.scores || [])].filter(score => score.average != null).sort((a, b) => b.average - a.average)
  const bestScores = personalScores.slice(0, 3)
  const growthScores = personalScores.slice(-3).reverse()
  const bestPersonalScore = personalScores[0]
  const growthPersonalScore = personalScores.at(-1)
  result.push({
    id: 'personal-scores', anchor: 'personal-performance', type: 'metrics', wall: 'rose',
    kicker: 'SPOTLIGHT · YOUR SCORE', title: 'Your year · your impact',
    scores: personal.scores || [], average: personal.average,
    responseCount: personal.responseCount || 0, group: 'PERSONAL',
    fieldNotes: [
      bestPersonalScore ? `${name} menonjol pada ${bestPersonalScore.label.toLowerCase()} dengan nilai ${bestPersonalScore.average.toFixed(1)}.` : 'Belum ada penilaian individu yang tercatat untuk anggota ini.',
      growthPersonalScore ? `${growthPersonalScore.label} dapat menjadi fokus pengembangan pada ekspedisi berikutnya.` : 'Section personal akan terisi saat respons untukmu tersedia.'
    ]
  })
  result.push({
    id: 'journey', anchor: 'journey', type: 'journey', wall: 'rose',
    kicker: 'NIGHTSHIFT · MISSION LOG',
    bestScores, growthScores,
    personalCount: personal.responseCount || 0,
    average: personal.average,
    sectionCount: personalMessages.length
  })
  appendMessagePages(personalMessages, 'sina', 'personal', 'A note just for you', 'BACKSTAGE · PERSONAL NOTES', 'personal-messages')
  appendPhotoPages(personalPhotos, 'personal-moments', 'sina', 'BACKSTAGE · PHOTO WALL', 'The many sides of you', `${personalPhotos.length} foto personal dari arsip perjalanan.`, 'Belum ada foto personal pada spreadsheet.')
  result.push({ id: 'closing', type: 'closing', wall: 'closing' })
  return result.map((page, index) => ({ ...page, pageNumber: index + 1, pageCount: result.length, emblem: emblems[index % emblems.length] }))
})

function scoreWidth(value) { return `${Math.max(0, Math.min(100, (Number(value) || 0) / 5 * 100))}%` }
function radarCoordinate(index, count, radius) {
  const angle = -Math.PI / 2 + (index * Math.PI * 2) / Math.max(1, count)
  return { x: 180 + Math.cos(angle) * radius, y: 150 + Math.sin(angle) * radius }
}
function radarGridPoints(count, level) {
  return Array.from({ length: count }, (_, index) => radarCoordinate(index, count, 104 * level / 5)).map(point => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' ')
}
function radarDataPoints(scores) {
  return scores.map((score, index) => {
    const value = Math.max(0, Math.min(5, Number(score.average) || 0))
    const point = radarCoordinate(index, scores.length, 104 * value / 5)
    return `${point.x.toFixed(1)},${point.y.toFixed(1)}`
  }).join(' ')
}
function radarAxisPoint(index, count) { return radarCoordinate(index, count, 104) }
function radarLabelPoint(index, count) {
  const point = radarCoordinate(index, count, 132)
  return { ...point, valueY: point.y + 12, anchor: point.x < 160 ? 'end' : point.x > 200 ? 'start' : 'middle' }
}
function shortRadarLabel(label) {
  const value = String(label || '').toLowerCase()
  const labels = [
    ['komunikasi', 'KOMUNIKASI'], ['kolaborasi', 'KOLABORASI'], ['inisiatif', 'INISIATIF'],
    ['pemecahan', 'PEMECAHAN'], ['adaptasi', 'ADAPTASI'], ['komitmen', 'KOMITMEN'],
    ['kualitas', 'KUALITAS'], ['tenggat', 'TENGGAT'], ['tantangan', 'TANTANGAN'], ['kreativitas', 'KREATIVITAS']
  ]
  return labels.find(([key]) => value.includes(key))?.[1] || String(label || '').toUpperCase().slice(0, 11)
}
function roomLabel(wall) {
  return ({ maria: 'MAIN ROOM', rose: 'SPOTLIGHT', sina: 'BACKSTAGE', closing: 'LAST CALL' })[wall] || 'NIGHTSHIFT'
}
function onImageError(event) {
  event.currentTarget.classList.add('image-unavailable')
  event.currentTarget.closest('.photo-card')?.classList.add('photo-unavailable')
}
function openPhoto(item) { activePhoto.value = item }
function closePhoto() { activePhoto.value = null }
function jumpTo(anchor) { document.getElementById(anchor)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
function updateProgress(event) {
  const reader = event.currentTarget
  const scrollableHeight = reader.scrollHeight - reader.clientHeight
  scrollProgress.value = scrollableHeight > 0 ? Math.min(100, Math.max(0, reader.scrollTop / scrollableHeight * 100)) : 0
}
</script>

<template>
  <main class="report-reader" aria-label="Nightshift annual recap 2026" @scroll.passive="updateProgress">
    <div class="reader-progress" aria-hidden="true"><span :style="{ width: `${scrollProgress}%` }"></span></div>
    <button class="reader-signout" type="button" @click="emit('signed-out')">Leave venue ↗</button>
    <section v-for="page in pages" :id="page.anchor || (page.type === 'cover' ? 'report-cover' : undefined)" :key="page.id" class="report-page" :class="[`wall-${page.wall}`, `page-${page.type}`]" :aria-label="`${page.pageNumber} dari ${page.pageCount}`">
      <div class="page-ornament ornament-one" aria-hidden="true"></div>
      <div class="page-ornament ornament-two" aria-hidden="true"></div>
      <div class="page-inner">
        <template v-if="page.type === 'cover'">
          <div class="cover-header">
            <strong class="club-wordmark">NIGHTSHIFT</strong>
            <span>ANNUAL RECAP · {{ report.year || 2026 }}</span>
            <img class="cover-emblem" :src="emblems[0]" alt="Nightshift sigil">
          </div>
          <div class="cover-grid">
            <div class="cover-copy">
              <span class="page-kicker">18+ · AFTER HOURS / GUEST EDITION</span>
              <h1>YOUR YEAR<br><em>IN LIGHTS.</em></h1>
              <p>Rangkuman pencapaian, kolaborasi, dan momen yang membentuk perjalananmu sepanjang {{ report.year || 2026 }}.</p>
              <div class="cover-name"><span>GUEST OF HONOR</span><strong>{{ report.profile?.displayName }}</strong><small>{{ roleLabel }}</small></div>
            </div>
            <div class="cover-art">
              <img class="cover-landscape" src="/assets/nightclub/club-poster-bg.png" alt="Suasana klub malam dengan DJ dan lampu panggung">
              <div class="cover-portrait-wrap">
                <img v-if="report.personal?.profilePhoto" class="cover-portrait" :src="report.personal.profilePhoto" alt="Potret untuk rapor" @error="onImageError">
              </div>
              <span class="cover-stamp">{{ report.year || 2026 }} · NIGHTSHIFT FILE</span>
              <img class="cover-corner-emblem" :src="emblems[0]" alt="">
            </div>
          </div>
          <div class="page-footer"><span>18+ · AFTER HOURS / GUEST EDITION</span><span>01 / {{ page.pageCount }}</span></div>
        </template>

        <template v-else-if="page.type === 'hero'">
          <div class="mobile-hero-copy">
            <div class="hero-poster-header"><strong class="club-wordmark">NIGHTSHIFT</strong><span>ANNUAL<br>RECAP / {{ report.year || 2026 }}</span></div>
            <h1>AFTER<br><em>HOURS.</em></h1>
            <span class="mobile-hero-record">NIGHT CLUB · ANNUAL RECAP / PRIVATE EDITION</span>
            <p>Tiap tahun punya ritmenya sendiri. Ini rangkuman pencapaian, kolaborasi, dan momen yang membentuk perjalananmu pada {{ report.year || 2026 }}.</p>
            <div class="hero-poster-actions"><span class="mobile-hero-recipient"><small>GUEST OF HONOR</small><b>{{ page.name }}</b><i>{{ page.roleLabel }}</i></span><button class="mobile-hero-map-link" type="button" @click="jumpTo('mobile-map')">VIEW<br>SET LIST <span>↘</span></button></div>
          </div>
          <div class="mobile-hero-art">
            <img class="mobile-hero-landscape" src="/assets/nightclub/club-poster-bg.png" alt="Panggung klub malam dengan sorotan neon">
            <span class="hero-art-index" aria-hidden="true">MAIN ROOM<br><b>01 / 03</b></span>
            <span class="hero-art-seal" aria-hidden="true">ONE NIGHT<br>ALL STORIES <b>✦</b></span>
            <span class="mobile-hero-stamp">{{ report.year || 2026 }} · NIGHTSHIFT</span>
            <img class="mobile-hero-emblem" :src="page.emblem" alt="Nightshift emblem">
          </div>
          <div class="mobile-hero-marquee" aria-hidden="true">AFTER HOURS <i>✦</i> {{ page.roleLabel }} <i>✦</i> THE {{ report.year || 2026 }} IN LIGHTS</div>
          <div class="page-footer"><span>NIGHTSHIFT · {{ page.name.toUpperCase() }}</span><span>{{ page.pageNumber.toString().padStart(2, '0') }} / {{ page.pageCount.toString().padStart(2, '0') }}</span></div>
        </template>

        <template v-else-if="page.type === 'map'">
          <header class="page-heading">
            <div><span class="wall-tab">NIGHTSHIFT · FLOOR PLAN</span><h2>Pilih rute<i>.</i></h2><p class="source-question">Tiga wilayah, satu catatan perjalanan.</p></div>
            <div class="heading-mark"><img :src="page.emblem" alt="Nightshift emblem"><span>{{ page.pageNumber.toString().padStart(2, '0') }} / {{ page.pageCount.toString().padStart(2, '0') }}</span></div>
          </header>
          <div class="mobile-route-map">
            <div class="route-atlas club-menu-cover" aria-hidden="true">
              <span class="club-menu-edition">NIGHTSHIFT / {{ report.year || 2026 }} <b>PRIVATE EDITION</b></span>
              <span class="club-menu-disc"><i>✳</i></span>
              <strong class="club-menu-title">THE<br><em>NIGHT</em><br>MENU<span>™</span></strong>
              <span class="club-menu-subtitle">THREE ROOMS. ONE UNFORGETTABLE SET.</span>
            </div>
          <div class="route-map-note"><span>THE HOUSE SELECTION</span><strong>TONIGHT'S <i>✦</i> LINEUP</strong><b>SELECT A ROOM BELOW</b></div>
            <div class="route-list">
              <button type="button" @click="jumpTo('mobile-briefing')"><b>01</b><span><strong>MAIN ROOM</strong><small>Opening note & team recap</small></span><i>↘</i></button>
              <button type="button" @click="jumpTo('personal-performance')"><b>02</b><span><strong>SPOTLIGHT</strong><small>Your scores & highlights</small></span><i>↘</i></button>
              <button type="button" @click="jumpTo(page.personalMessageAnchor)"><b>03</b><span><strong>BACKSTAGE</strong><small>Your notes & photo wall</small></span><i>↘</i></button>
            </div>
          </div>
          <div class="page-footer"><span>NIGHT ROUTE · SET LIST</span><span>{{ page.pageNumber.toString().padStart(2, '0') }} / {{ page.pageCount.toString().padStart(2, '0') }}</span></div>
        </template>

        <template v-else-if="page.type === 'briefing'">
          <header class="page-heading">
            <div><span class="wall-tab">MAIN ROOM · OPENING NOTE</span><h2>Before we<br><em>begin.</em></h2><p class="source-question">Sebuah catatan dari komandan pasukan.</p></div>
            <div class="heading-mark"><img :src="page.emblem" alt="Nightshift emblem"><span>{{ page.pageNumber.toString().padStart(2, '0') }} / {{ page.pageCount.toString().padStart(2, '0') }}</span></div>
          </header>
          <div class="briefing-content">
            <article class="briefing-quote"><span class="briefing-mark">“</span><blockquote>{{ page.commanderMessage }}</blockquote><div><b>NIGHT CREW</b><small>ANNUAL RECAP · {{ report.year || 2026 }}</small></div></article>
            <div class="briefing-facts"><span>THE NIGHT FILE · {{ report.year || 2026 }}</span><b class="briefing-facts-stamp">GUEST<br>RECORD</b><p>Annual recap {{ report.year || 2026 }} untuk {{ report.profile?.displayName || personal.targetName }}, disusun dari penilaian crew dan catatan personal.</p><p>{{ page.teamCount }} anggota mengirim penilaian tim. Catatan personal hanya memuat masukan yang ditujukan kepadamu.</p><div><span><strong>{{ page.teamSubmissions }}</strong><small>TEAM RESPONSES</small></span><span><strong>{{ page.teamCount }}</strong><small>UNIQUE GUESTS</small></span><span><strong>{{ page.teamAverage == null ? '—' : page.teamAverage.toFixed(2) }}</strong><small>TEAM AVERAGE / 5</small></span><span><strong>{{ page.personalCount }}</strong><small>YOUR NOTES</small></span></div></div>
          </div>
          <div class="page-footer"><span>INCOMING TRANSMISSION · {{ report.year || 2026 }}</span><span>{{ page.pageNumber.toString().padStart(2, '0') }} / {{ page.pageCount.toString().padStart(2, '0') }}</span></div>
        </template>

        <template v-else-if="page.type === 'profile'">
          <div class="mobile-profile-dossier"><span class="wall-tab">HEADLINER FILE · PRIVATE</span><img class="mobile-profile-crest" :src="page.emblem" alt="Nightshift role sigil"></div>
          <div class="mobile-profile-content"><span>TONIGHT, THE SPOTLIGHT IS YOURS.</span><h2>DEAR<br><em>{{ page.name }}.</em></h2><p>{{ page.name.toUpperCase() }} <i>✦</i> {{ page.roleLabel }}</p><div class="mobile-profile-portrait"><img :src="personal.profilePhoto || '/assets/nightclub/club-poster-bg.png'" :alt="`Potret ${page.name}`" @error="onImageError"><span>{{ report.year || 2026 }} · GUEST ARCHIVE</span></div></div>
          <div class="page-footer"><span>{{ page.name.toUpperCase() }} · {{ page.roleLabel }}</span><span>{{ page.pageNumber.toString().padStart(2, '0') }} / {{ page.pageCount.toString().padStart(2, '0') }}</span></div>
        </template>

        <template v-else-if="page.type === 'closing'">
          <div class="mobile-closing-content">
          <span class="page-kicker">LAST CALL / UNTIL NEXT TIME</span>
          <h2>SERU<br><em>BANGET,</em><br>KAN?</h2>
          <p>Terima kasih, {{ report.profile?.displayName || personal.targetName }}, sudah menjadi bagian dari cerita tahun ini. Sampai jumpa di lantai dansa berikutnya!</p>
          <div class="mobile-scout-salute">
            <button type="button" :aria-pressed="saluted" @click="saluted = !saluted"><img :src="emblems[3]" alt="">{{ saluted ? 'LIGHTS UP!' : 'ONE LAST TRACK' }}</button>
            <span v-if="saluted" role="status">Sampai jumpa lagi, {{ report.profile?.displayName || personal.targetName }}!</span>
          </div>
          <div class="closing-actions"><span>SEE YOU AFTER DARK {{ Number(report.year || 2026) + 1 }}!</span><button type="button" @click="emit('show-cover')">BACK TO POSTER ↑</button><button type="button" @click="emit('signed-out')">LEAVE THE VENUE ↗</button></div>
          </div>
          <div class="page-footer"><span>UI/UX WRAPPED · {{ report.year || 2026 }}</span><span>{{ page.pageNumber }} / {{ page.pageCount }}</span></div>
        </template>

        <PersonalityPoster
          v-else-if="page.type === 'personality'"
          :title="page.title"
          :name="page.name"
          :portrait="personal.profilePhoto"
          :year="report.year"
          :traits="page.traits"
          :respondents="page.respondents"
          :folio="page.pageNumber + ' / ' + page.pageCount"
        />

        <template v-else>
          <header class="page-heading">
            <div>
              <span class="wall-tab">{{ page.kicker }}</span>
              <h2 v-if="page.type === 'responses'">{{ page.questionTitle }}<i>.</i></h2>
              <h2 v-else-if="page.type === 'journey' || page.id === 'personal-scores'">YOUR YEAR.<br><em>YOUR IMPACT.</em></h2>
              <h2 v-else-if="page.id === 'team-scores'">STRONGER<br><em>TOGETHER.</em></h2>
              <h2 v-else>{{ page.title }}<i>.</i></h2>
              <p v-if="page.sourceQuestion" class="source-question">{{ page.sourceQuestion }}</p>
            </div>
            <div class="heading-mark"><img :src="page.emblem" alt="Nightshift emblem"><span>{{ page.pageNumber.toString().padStart(2, '0') }} / {{ page.pageCount.toString().padStart(2, '0') }}</span></div>
          </header>

          <div v-if="page.type === 'metrics'" class="metrics-content">
            <div class="score-summary"><span>AVERAGE · SCALE OF 5</span><strong>{{ page.average == null ? '—' : page.average.toFixed(2) }}</strong><small>{{ page.responseCount }} {{ page.group === 'TEAM' ? 'TEAM RESPONSES' : 'GUEST NOTES' }}</small></div>
            <div v-if="page.scores.length" class="radar-visual-card">
              <div class="radar-card-head"><span>FLOOR SIGNAL / {{ report.year || 2026 }}</span><span>SCALE 5.0</span></div>
              <svg class="radar-chart" viewBox="0 0 360 300" role="img" :aria-label="`Radar nilai ${page.group === 'TEAM' ? 'tim' : 'personal'}`">
                <g class="radar-grid">
                  <polygon v-for="ring in [1, 2, 3, 4, 5]" :key="ring" :points="radarGridPoints(page.scores.length, ring)" :class="{ 'radar-grid-ring--outer': ring === 5 }"></polygon>
                  <line v-for="(score, index) in page.scores" :key="score.id" :x1="180" :y1="150" :x2="radarAxisPoint(index, page.scores.length).x" :y2="radarAxisPoint(index, page.scores.length).y"></line>
                </g>
                <polygon class="radar-area" :points="radarDataPoints(page.scores)"></polygon>
                <g v-for="(score, index) in page.scores" :key="`${score.id}-value`" class="radar-axis-value">
                  <circle :cx="radarCoordinate(index, page.scores.length, 104 * Math.max(0, Math.min(5, Number(score.average) || 0)) / 5).x" :cy="radarCoordinate(index, page.scores.length, 104 * Math.max(0, Math.min(5, Number(score.average) || 0)) / 5).y" r="3.5"></circle>
                  <text :x="radarLabelPoint(index, page.scores.length).x" :y="radarLabelPoint(index, page.scores.length).y" :text-anchor="radarLabelPoint(index, page.scores.length).anchor" class="radar-axis-name">{{ shortRadarLabel(score.label) }}</text>
                  <text :x="radarLabelPoint(index, page.scores.length).x" :y="radarLabelPoint(index, page.scores.length).valueY" :text-anchor="radarLabelPoint(index, page.scores.length).anchor" class="radar-axis-number">{{ score.average == null ? '—' : score.average.toFixed(1) }}</text>
                </g>
              </svg>
            </div>
            <div class="metric-list">
              <article v-for="score in page.scores" :key="score.id" class="metric-row">
                <div class="metric-title"><span>{{ score.label }}</span><strong>{{ score.average == null ? '—' : score.average.toFixed(1) }}</strong></div>
                <div class="metric-track"><span :style="{ width: scoreWidth(score.average) }"></span></div>
                <small>{{ score.responses }} respons · dari 5</small>
              </article>
            </div>
            <aside v-if="page.fieldNotes?.length" class="score-field-notes">
              <span>FIELD NOTES / {{ page.group }}</span>
              <p v-for="(note, index) in page.fieldNotes" :key="index">{{ note }}</p>
            </aside>
            <div v-if="!page.scores.length" class="no-data-card"><img :src="page.emblem" alt="" aria-hidden="true"><strong>Belum ada nilai untuk section ini.</strong><p>Rangkuman akan muncul saat data spreadsheet tersedia.</p></div>
          </div>

          <div v-else-if="page.type === 'responses'" class="response-grid" :class="{ 'response-grid--short': page.items.every(item => String(item.text || '').length <= 35) }">
            <div class="response-context"><span>ROOM NOTES / {{ page.questionNumber.toString().padStart(2, '0') }} · {{ page.batchNumber }} / {{ page.batchCount }}</span></div>
            <article v-for="(item, index) in page.items" :key="`${page.id}-${index}`" class="response-card" :data-record="(page.itemOffset + index + 1).toString().padStart(2, '0')">
              <div class="response-top"><span>✳ ANONYMOUS · GUEST NOTE</span><span>{{ (page.itemOffset + index + 1).toString().padStart(2, '0') }}</span></div>
              <p>{{ item.text }}</p>
              <img :src="emblems[(page.pageNumber + page.itemOffset + index) % emblems.length]" alt="" class="response-emblem">
              <div class="response-credit" aria-hidden="true"><span>NIGHTSHIFT / TRANSMISSION</span><span>{{ report.year || 2026 }} ✦</span></div>
            </article>
          </div>

          <div v-else-if="page.type === 'photos'" class="photo-grid">
            <div class="gallery-context"><span>{{ page.kicker }}</span><p>{{ page.description }}</p></div>
            <a v-for="item in page.items" :key="item.id" class="photo-card" :href="item.previewUrl || item.url" @click.prevent="openPhoto(item)">
              <img :src="item.previewUrl" :alt="item.label" loading="lazy" @error="onImageError">
              <span>{{ item.label }} <b>↗</b></span>
            </a>
            <div v-if="!page.items.length" class="gallery-empty"><img :src="page.emblem" alt=""><strong>{{ page.emptyMessage }}</strong><span>ARSIP EKSPEDISI · {{ report.year || 2026 }}</span></div>
          </div>

          <div v-else-if="page.type === 'journey'" class="journey-content">
            <article class="journey-card journey-card--lead"><span>ROOM 01 · TOP RATED</span><h3>{{ page.bestScores.length ? page.bestScores[0].label : 'Your annual recap' }}<br><em>in the spotlight.</em></h3><div v-for="score in page.bestScores" :key="score.id" class="journey-score"><span>{{ score.label }}</span><b>{{ score.average.toFixed(1) }}</b></div><p>{{ page.bestScores.length ? `${report.profile?.displayName || personal.targetName} menonjol pada ${page.bestScores[0].label.toLowerCase()} dengan nilai ${page.bestScores[0].average.toFixed(1)}.` : 'Belum ada penilaian individu yang tercatat untuk anggota ini.' }}</p></article>
            <article class="journey-card"><span>ROOM 02 · NEXT SEASON</span><h3>Room to<br><em>grow.</em></h3><div v-for="score in page.growthScores" :key="score.id" class="journey-score"><span>{{ score.label }}</span><b>{{ score.average.toFixed(1) }}</b></div><p>{{ page.growthScores.length ? `${page.growthScores[0].label} dapat menjadi fokus pengembangan pada perjalanan berikutnya.` : 'Section personal akan terisi saat respons untukmu tersedia.' }}</p></article>
            <article class="journey-card journey-card--summary"><span>ROOM 03 · GUEST ARCHIVE</span><h3>Your after-hours<br><em>recap.</em></h3><div class="journey-counts"><strong>{{ page.personalCount }}</strong><small>INDIVIDUAL SCORES</small><strong>{{ page.average == null ? '—' : page.average.toFixed(2) }}</strong><small>PERSONAL AVERAGE</small><strong>{{ page.sectionCount }}</strong><small>NOTE SECTIONS</small></div><p>Ringkasan penilaian dan catatan yang tersedia di arsipmu.</p></article>
          </div>

          <div v-else class="no-data-card">
            <img :src="page.emblem" alt="" aria-hidden="true">
            <strong>{{ page.type === 'no-data' ? 'Belum ada penilaian untuk anggota ini.' : 'Belum ada jawaban pada section ini.' }}</strong>
            <p v-if="page.type === 'no-data'">Bagian penilaian individu akan muncul saat data untuk {{ report.profile?.displayName }} tersedia di spreadsheet.</p>
          </div>
          <div class="page-footer"><span>NIGHTSHIFT / {{ roomLabel(page.wall) }}</span><span>{{ page.pageNumber.toString().padStart(2, '0') }} / {{ page.pageCount.toString().padStart(2, '0') }}</span></div>
        </template>
      </div>
    </section>
    <Teleport to="body">
      <div v-if="activePhoto" class="photo-lightbox" role="dialog" aria-modal="true" :aria-label="`Pratinjau ${activePhoto.label}`" tabindex="-1" @click.self="closePhoto" @keydown.esc.window="closePhoto">
        <div class="photo-lightbox-frame">
          <div class="photo-lightbox-head"><span>{{ activePhoto.label }}</span><button type="button" aria-label="Tutup pratinjau foto" autofocus @click="closePhoto">TUTUP ✕</button></div>
          <img :src="activePhoto.previewUrl || activePhoto.url" :alt="activePhoto.label" @error="onImageError">
              <p>NIGHTSHIFT PHOTO WALL · {{ report.year || 2026 }}</p>
        </div>
      </div>
    </Teleport>
  </main>
</template>

<style scoped>
.report-reader{height:100vh;height:100dvh;overflow-y:auto;overscroll-behavior-y:contain;scroll-snap-type:y mandatory;background:#f3e8c9;color:#1c2119;font-family:'DM Sans',Arial,sans-serif;scrollbar-width:thin;scrollbar-color:#a84b31 #e9d8ad}
.reader-progress{position:fixed;z-index:20;top:0;left:0;right:0;height:4px;background:#263c31}.reader-progress span{display:block;height:100%;background:#e2aa59;transition:width .2s ease}
.reader-signout{position:fixed;z-index:21;top:14px;right:16px;padding:9px 13px;border:1px solid #f0d397;background:#182d24;color:#fff1cf;font:700 11px 'IBM Plex Mono',monospace;letter-spacing:.08em;text-transform:uppercase;cursor:pointer}
.report-page{--paper:#f5e8c9;--ink:#22251d;--accent:#a7472f;--green:#284638;position:relative;isolation:isolate;display:grid;min-height:100vh;min-height:100dvh;overflow:hidden;scroll-snap-align:start;scroll-snap-stop:always;padding:clamp(22px,4vw,64px);background:var(--paper);border-bottom:6px solid #23392d}
.report-page:before{position:absolute;z-index:-2;inset:9px;content:'';border:1px solid #906644;outline:1px solid #b78b50;outline-offset:-5px;pointer-events:none}
.report-page:after{position:absolute;z-index:-2;inset:0;content:'';opacity:.26;pointer-events:none;background-image:radial-gradient(#835d3a 1px,transparent 1px);background-size:13px 13px;mask-image:linear-gradient(90deg,transparent,#000 12%,#000 88%,transparent)}
.wall-cover{color:#fff0cb;background:#1b2d23}.wall-cover:after{opacity:.8;background-image:linear-gradient(100deg,#17281fdd 12%,#21392944 65%,#17281f77),url('/assets/nightclub/club-poster-bg.png');background-size:cover;background-position:center}
.wall-maria{--paper:#f7e6be;--accent:#b04a2f}.wall-rose{--paper:#d6dfc2;--accent:#426546}.wall-sina{--paper:#ecd6b7;--accent:#8c382b}.wall-closing{color:#f8e9c5;background:#20362a}.wall-closing:after{opacity:.24;background-size:cover;background-image:linear-gradient(120deg,#16271fe0,#293e31bb),url('/assets/nightclub/club-poster-bg.png')}
.page-ornament{position:absolute;z-index:-1;pointer-events:none;border:1px solid currentColor;border-radius:50%;opacity:.18}.ornament-one{width:min(58vw,760px);aspect-ratio:1;right:-12%;top:-38%;box-shadow:0 0 0 26px currentColor,0 0 0 52px transparent,0 0 0 53px currentColor}.ornament-two{width:230px;height:230px;left:-130px;bottom:5%;box-shadow:0 0 0 18px transparent,0 0 0 19px currentColor}
.page-inner{width:min(1220px,100%);margin:auto;display:flex;flex-direction:column;min-height:calc(100vh - 2 * clamp(22px,4vw,64px));min-height:calc(100dvh - 2 * clamp(22px,4vw,64px));position:relative}
.cover-header{display:flex;align-items:center;gap:20px;min-height:52px;padding:0 0 14px;border-bottom:1px solid #e2c98d;position:relative}.aot-wordmark{width:clamp(120px,18vw,220px);height:auto;filter:brightness(0) invert(1)}.cover-header>span,.page-kicker,.cover-name span,.cover-name small,.cover-stamp,.page-footer,.wall-tab,.heading-mark span,.score-summary span,.score-summary small,.metric-row small,.response-top,.photo-card span,.closing-actions{font:700 10px/1.5 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase}.cover-header>span{color:#e3c78d}.cover-emblem{width:48px;height:56px;object-fit:contain;margin-left:auto;filter:drop-shadow(0 0 6px #fff4cc66)}
.cover-grid{display:grid;grid-template-columns:.85fr 1.15fr;align-items:center;gap:clamp(26px,5vw,72px);flex:1;padding:clamp(18px,4vh,44px) 0}.cover-copy{position:relative;z-index:2}.page-kicker{color:#d59e5f}.cover-copy h1{margin:18px 0;font:900 clamp(64px,9vw,128px)/.78 'Barlow Condensed','Impact',sans-serif;letter-spacing:-.035em;text-transform:uppercase}.cover-copy h1 em{font-style:normal;color:#f3c46d}.cover-copy p{max-width:470px;font-size:clamp(14px,1.3vw,18px);line-height:1.7;color:#f6e9cb}.cover-name{display:grid;gap:5px;margin-top:clamp(20px,5vh,48px);padding-top:14px;border-top:1px solid #e6cd9666}.cover-name span,.cover-name small{color:#d9bf8b}.cover-name strong{font:800 clamp(24px,3vw,40px)/1.05 'Barlow Condensed','Impact',sans-serif;text-transform:uppercase;color:#fff0ca}.cover-art{position:relative;min-height:clamp(300px,59vh,690px);border:2px solid #d1a365;background:#553d29;box-shadow:9px 10px 0 #101a13;transform:rotate(1deg);overflow:hidden}.cover-landscape{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:.58;filter:saturate(.75)}.cover-portrait-wrap{position:absolute;inset:10% 18% 0;display:flex;align-items:end;justify-content:center}.cover-portrait{width:100%;height:100%;object-fit:contain;object-position:center bottom;filter:drop-shadow(0 3px 6px #20160f88)}.cover-portrait.image-unavailable{display:none}.cover-stamp{position:absolute;left:14px;bottom:16px;padding:10px 14px;color:#201e19;background:#f3d18b;transform:rotate(-4deg)}.cover-corner-emblem{position:absolute;right:15px;top:15px;width:58px;height:68px;object-fit:contain;filter:drop-shadow(0 0 5px #fff)}
.page-heading{display:flex;justify-content:space-between;align-items:flex-start;gap:18px;padding:0 0 clamp(18px,3vh,32px);border-bottom:2px solid #8c7750}.wall-tab{display:inline-flex;padding:7px 11px;background:var(--accent);color:#fff1d1;max-width:fit-content}.page-heading h2{max-width:900px;margin:clamp(13px,2.5vh,24px) 0 0;font:900 clamp(42px,6.7vw,92px)/.84 'Barlow Condensed','Impact',sans-serif;letter-spacing:-.02em;text-transform:uppercase;color:var(--ink)}.page-heading h2 i{font-style:normal;color:var(--accent)}.source-question{max-width:760px;margin:16px 0 0;color:#5b604d;font-size:13px;line-height:1.45}.heading-mark{display:grid;justify-items:center;gap:6px;flex:none}.heading-mark img{width:48px;height:60px;object-fit:contain}.heading-mark span{color:#5f6552;font-size:9px}
.metrics-content{display:grid;grid-template-columns:minmax(170px,.42fr) 1fr;gap:clamp(20px,4vw,58px);align-items:center;flex:1;padding:clamp(18px,4vh,46px) 0}.score-summary{display:grid;gap:9px;padding:clamp(18px,3vw,32px);border:1px solid #836742;background:color-mix(in srgb,var(--accent) 12%,var(--paper));box-shadow:6px 6px 0 #352d1c28}.score-summary span,.score-summary small{color:#525d4c}.score-summary strong{font:900 clamp(52px,8vw,98px)/.82 'Barlow Condensed','Impact',sans-serif;color:var(--accent)}.metric-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.metric-row{padding:15px 16px 13px;border:1px solid #877957;background:#fff7e5;box-shadow:3px 3px 0 #372c1c1d}.metric-title{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;font-weight:700;font-size:14px;line-height:1.3}.metric-title strong{font:900 25px/.9 'Barlow Condensed','Impact',sans-serif;color:var(--accent)}.metric-track{height:7px;margin:12px 0 6px;background:#ddd0ad;overflow:hidden}.metric-track span{display:block;height:100%;background:linear-gradient(90deg,var(--green),var(--accent));transition:width .7s ease}.metric-row small{font-size:8px;color:#74705b}
.response-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:clamp(10px,2vw,18px);align-content:center;flex:1;padding:clamp(16px,3vh,30px) 0}.response-card{position:relative;display:flex;flex-direction:column;justify-content:space-between;min-height:clamp(150px,24vh,235px);padding:clamp(15px,2vw,24px);border:1px solid #916a42;outline:1px solid #b39568;outline-offset:-5px;background:#fff1d3;box-shadow:5px 6px 0 #342a1d26;overflow:hidden}.response-card:before,.response-card:after{position:absolute;content:'✦';color:var(--accent);opacity:.72;font-size:13px}.response-card:before{top:8px;left:9px}.response-card:after{right:9px;bottom:6px}.response-top{display:flex;justify-content:space-between;padding:0 4px 10px;border-bottom:1px solid #b9a982;color:#566856;font-size:9px}.response-card p{position:relative;z-index:1;margin:12px 28px 16px 0;font-size:clamp(14px,1.25vw,18px);line-height:1.55;color:#25342a}.response-emblem{position:absolute;right:10px;bottom:14px;width:32px;height:38px;object-fit:contain;opacity:.68}
.photo-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:clamp(10px,2vw,18px);align-content:center;flex:1;padding:clamp(14px,3vh,28px) 0}.photo-card{position:relative;display:flex;flex-direction:column;min-width:0;color:#20261f;text-decoration:none;border:1px solid #936a42;background:#fff2d5;box-shadow:4px 5px 0 #342a1d2b;padding:7px;transform:rotate(var(--tilt,0deg));transition:transform .25s ease,box-shadow .25s ease}.photo-card:nth-child(2n){--tilt:1deg}.photo-card:nth-child(3n){--tilt:-1deg}.photo-card:hover{transform:translateY(-4px) rotate(0);box-shadow:7px 9px 0 #342a1d30}.photo-card img{width:100%;height:clamp(120px,26vh,230px);object-fit:cover;background:#cbb88f}.photo-card img.image-unavailable{visibility:hidden}.photo-card span{display:flex;justify-content:space-between;gap:8px;padding:8px 5px 4px;font-size:8px;color:#354133}.photo-card b{color:var(--accent)}
.no-data-card{align-self:center;justify-self:center;display:grid;justify-items:center;gap:14px;width:min(620px,100%);padding:clamp(28px,6vw,65px);border:1px solid #8e7150;background:#fff2d5;text-align:center;box-shadow:7px 8px 0 #342a1d24}.no-data-card img{width:76px;height:90px;object-fit:contain}.no-data-card strong{font:800 clamp(24px,4vw,40px)/.95 'Barlow Condensed','Impact',sans-serif;text-transform:uppercase}.no-data-card p{max-width:460px;margin:0;color:#53604c;line-height:1.6}
.page-footer{display:flex;justify-content:space-between;gap:10px;margin-top:auto;padding-top:12px;border-top:1px solid #8d7955;color:#58614e;font-size:9px}.wall-cover .page-footer,.wall-closing .page-footer{border-color:#ddc78866;color:#dbc697}.page-footer span:first-child{max-width:75%}.page-empty-section .no-data-card{margin:20px auto}
.page-closing .page-inner{justify-content:center}.page-closing .page-kicker{color:#d9bb82}.page-closing h2{margin:20px 0;font:900 clamp(52px,10vw,140px)/.82 'Barlow Condensed','Impact',sans-serif;letter-spacing:-.02em;text-transform:uppercase}.page-closing h2 em{font-style:normal;color:#e8bd69}.page-closing p{max-width:480px;font-size:clamp(15px,1.6vw,20px);line-height:1.7;color:#ecdfc0}.closing-emblems{display:flex;gap:16px;margin-bottom:20px}.closing-emblems img{width:clamp(36px,5vw,62px);height:70px;object-fit:contain;animation:insignia-drift 3s ease-in-out infinite alternate;animation-delay:calc(var(--i)*.2s)}.closing-actions{display:flex;gap:20px;align-items:center;margin-top:20px;flex-wrap:wrap}.closing-actions a,.closing-actions button{padding:10px 14px;border:1px solid #d6bc84;background:transparent;color:#f6e4bf;text-decoration:none;cursor:pointer;font:inherit;letter-spacing:inherit}
.message-divider-content{align-self:center;display:grid;justify-items:center;gap:clamp(16px,3vh,30px);width:min(850px,100%);margin:auto;text-align:center}.divider-emblems{display:flex;align-items:center;gap:clamp(15px,3vw,34px)}.divider-emblems img{width:clamp(46px,7vw,88px);height:clamp(54px,8vw,100px);object-fit:contain}.divider-emblems span{color:var(--accent);font-size:clamp(24px,4vw,46px)}.page-message-divider .wall-tab{justify-self:center}.message-divider-content h2{max-width:850px;margin:0;font:900 clamp(50px,8vw,112px)/.84 'Barlow Condensed','Impact',sans-serif;letter-spacing:-.025em;text-transform:uppercase}.message-divider-content h2 i{font-style:normal;color:var(--accent)}.message-divider-content p{max-width:580px;margin:0;color:#535d4d;font-size:clamp(15px,1.5vw,19px);line-height:1.7}.divider-counts{display:flex;align-items:center;gap:16px;color:#53634f;font:700 10px/1.5 'IBM Plex Mono',monospace;letter-spacing:.12em}.divider-counts i{width:35px;height:1px;background:var(--accent)}.wall-sina.page-message-divider{--paper:#e7d6bb;--accent:#883f32}
@keyframes insignia-drift{to{transform:translateY(-7px) rotate(3deg)}}
@media(max-width:800px){.report-page{padding:20px}.page-inner{min-height:calc(100vh - 40px);min-height:calc(100dvh - 40px)}.cover-grid{grid-template-columns:.78fr 1.22fr;gap:18px}.cover-copy h1{font-size:clamp(55px,10vw,85px)}.cover-art{min-height:48vh}.metrics-content{grid-template-columns:150px 1fr;gap:14px}.metric-list{gap:8px}.metric-row{padding:12px}.metric-title{font-size:12px}.response-grid{gap:9px}.response-card{min-height:175px;padding:14px}.response-card p{font-size:14px}.photo-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@media(max-width:700px){.report-reader{scroll-snap-type:y mandatory}.reader-signout{top:10px;right:12px;padding:7px 9px;font-size:8px}.report-page{padding:17px;min-height:100vh;min-height:100svh}.report-page:before{inset:7px;outline-offset:-4px}.page-inner{height:calc(100vh - 34px);height:calc(100svh - 34px);min-height:0}.cover-header{gap:10px;min-height:42px;padding-bottom:10px}.aot-wordmark{width:116px}.cover-header>span{font-size:8px}.cover-emblem{width:36px;height:43px}.cover-grid{grid-template-columns:1fr;gap:10px;padding:14px 0}.cover-copy h1{font-size:clamp(58px,16vw,76px);margin:12px 0}.cover-copy p{font-size:13px;line-height:1.45;max-width:340px;margin:0}.cover-name{margin-top:12px;padding-top:9px;gap:2px}.cover-name span,.cover-name small{font-size:8px}.cover-name strong{font-size:26px}.cover-art{min-height:0;height:min(39svh,360px);transform:none}.cover-portrait-wrap{inset:5% 15% 0}.cover-stamp{left:8px;bottom:9px;padding:6px 8px;font-size:8px}.cover-corner-emblem{right:8px;top:8px;width:42px;height:50px}.page-heading{padding-bottom:14px;gap:8px}.wall-tab{font-size:8px;padding:6px 8px}.page-heading h2{font-size:clamp(38px,11vw,52px);margin:12px 0 0}.source-question{font-size:10px;line-height:1.35;margin-top:8px}.heading-mark img{width:34px;height:43px}.heading-mark span{font-size:7px}.metrics-content{display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:12px;padding:12px 0}.score-summary{grid-template-columns:1fr auto;align-items:center;gap:4px 12px;padding:12px 14px}.score-summary span{font-size:8px}.score-summary strong{grid-row:span 2;font-size:48px}.score-summary small{font-size:7px}.metric-list{grid-template-columns:repeat(2,minmax(0,1fr));gap:7px}.metric-row{padding:9px 9px 8px}.metric-title{font-size:10px;line-height:1.2}.metric-title strong{font-size:20px}.metric-track{height:5px;margin:8px 0 4px}.metric-row small{font-size:7px;letter-spacing:.04em}.response-grid{grid-template-columns:1fr;align-content:center;gap:8px;padding:10px 0}.response-card{min-height:0;height:auto;max-height:25svh;padding:12px 14px;overflow:auto}.response-top{font-size:7px;padding-bottom:6px}.response-card p{margin:8px 22px 5px 0;font-size:13px;line-height:1.4}.response-emblem{width:25px;height:30px;right:8px;bottom:8px}.photo-grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;align-content:center;padding:12px 0}.photo-card{padding:5px}.photo-card img{height:min(24svh,185px)}.photo-card span{font-size:7px;padding:6px 3px 3px}.no-data-card{padding:26px 20px;gap:10px}.no-data-card img{width:54px;height:64px}.no-data-card strong{font-size:28px}.no-data-card p{font-size:12px}.page-footer{font-size:7px;padding-top:8px}.page-closing h2{font-size:clamp(54px,16vw,78px)}.page-closing p{font-size:14px}.closing-emblems{gap:9px}.closing-emblems img{width:36px;height:45px}.closing-actions{font-size:8px;gap:8px}.closing-actions a,.closing-actions button{padding:8px 9px}}
@media(max-width:700px){.message-divider-content{gap:14px}.message-divider-content h2{font-size:clamp(40px,11vw,54px)}.message-divider-content p{font-size:12px}.divider-emblems img{width:42px;height:50px}.divider-counts{font-size:8px;gap:10px}}
@media(max-width:700px){
  .reader-signout{display:none}
  .report-page{background-position:center;background-size:cover}
  .wall-maria{--accent:#a8432d;--green:#294633;--paper:#eddbb4;--frame:#7b5130;--card:#fff0d2;--seal:#294633;background-image:linear-gradient(135deg,rgba(237,219,180,.92),rgba(237,219,180,.78)),url('/assets/nightclub/club-poster-bg.png')}
  .wall-rose{--accent:#9a3f32;--green:#34553d;--paper:#d5dec2;--frame:#536b4d;--card:#edf0d8;--seal:#274535;background-image:linear-gradient(145deg,rgba(213,222,194,.93),rgba(213,222,194,.8)),url('/assets/nightclub/club-poster-bg.png')}
  .wall-sina{--accent:#923b2d;--green:#314936;--paper:#ecd3b3;--frame:#81543a;--card:#f8e8c8;--seal:#853d30;background-image:linear-gradient(135deg,rgba(236,211,179,.92),rgba(236,211,179,.78)),url('/assets/nightclub/club-poster-bg.png')}
  .report-page:before{border:2px solid var(--frame,#906644);outline:1px solid #d3ad6d;outline-offset:-6px;box-shadow:inset 0 0 0 5px rgba(255,246,218,.25)}
  .report-page:after{opacity:.2;background-image:radial-gradient(var(--frame,#835d3a) 1px,transparent 1px);background-size:12px 12px;mask-image:none}
  .page-ornament{opacity:.24;border-width:2px;animation:wall-drift 16s ease-in-out infinite alternate}
  .ornament-two{animation-delay:-7s}
  .page-heading{position:relative}
  .page-heading:after{position:absolute;bottom:-4px;left:0;width:74px;height:5px;content:'';background:linear-gradient(90deg,var(--green),var(--accent));transform:rotate(-1deg)}
  .wall-tab{box-shadow:3px 3px 0 rgba(31,36,27,.2);transform:rotate(-1deg)}
  .heading-mark{padding:4px 5px 3px;border:1px double var(--frame,#906644);background:rgba(255,245,216,.72);box-shadow:3px 4px 0 rgba(43,39,28,.18);transform:rotate(2deg)}
  .heading-mark img{animation:insignia-drift 4s ease-in-out infinite alternate;filter:drop-shadow(1px 2px 1px rgba(35,40,31,.35))}
  .wall-maria .score-summary,.wall-sina .score-summary{border:2px solid #d9b66c;background:linear-gradient(135deg,#203a2d,#34513d);box-shadow:5px 5px 0 rgba(33,41,31,.3)}
  .wall-rose .score-summary{border:2px solid #e2bd75;background:linear-gradient(135deg,#873c30,#aa5038);box-shadow:5px 5px 0 rgba(33,41,31,.3)}
  .wall-maria .score-summary span,.wall-maria .score-summary small,.wall-sina .score-summary span,.wall-sina .score-summary small{color:#ead9aa}
  .wall-maria .score-summary strong,.wall-sina .score-summary strong{color:#f3c76f}
  .wall-rose .score-summary span,.wall-rose .score-summary small{color:#fff0cd}
  .wall-rose .score-summary strong{color:#ffe19a}
  .metrics-content{display:flex;flex:1;min-height:0;flex-direction:column;justify-content:space-between;gap:8px;padding:10px 0}
  .radar-visual-card{--radar-bg:#15291f;--radar-grid:#3d714b;--radar-glow:#c7f260;display:grid;grid-template-rows:auto minmax(0,1fr);flex:none;width:100%;height:clamp(140px,28vh,260px);min-height:140px;padding:8px 12px;border:2px solid #24251d;border-radius:13px 20px 12px 18px;outline:1px solid #c7a05d;outline-offset:-6px;background:repeating-linear-gradient(0deg,rgba(184,238,94,.035) 0 1px,transparent 1px 6px),radial-gradient(ellipse at 50% 45%,#254431 0%,var(--radar-bg) 72%);box-shadow:5px 7px 0 rgba(36,31,21,.32);color:#f5e8c7;overflow:hidden}
  .wall-rose .radar-visual-card{--radar-bg:#243642;--radar-grid:#4c7179;--radar-glow:#f4cf72}
  .radar-card-head{display:flex;justify-content:space-between;gap:8px;padding:5px 7px 9px;border-bottom:1px solid rgba(202,220,127,.4);color:var(--radar-glow);font:700 8px/1.4 'IBM Plex Mono',monospace;letter-spacing:.08em}
  .radar-chart{display:block;width:100%;height:100%;min-height:0;overflow:visible}
  .radar-grid polygon{fill:none;stroke:var(--radar-grid);stroke-width:1}
  .radar-grid .radar-grid-ring--outer{stroke-width:1.5;opacity:.9}
  .radar-grid line{stroke:var(--radar-grid);stroke-width:1}
  .radar-area{fill:rgba(199,242,96,.16);stroke:var(--radar-glow);stroke-width:2.4;filter:drop-shadow(0 0 3px rgba(194,245,99,.55))}
  .radar-axis-value circle{fill:var(--radar-glow);stroke:#f7f0cf;stroke-width:1}
  .radar-axis-value text{font-family:'IBM Plex Mono',monospace;font-size:8px;font-weight:700;letter-spacing:.03em}
  .radar-axis-name{fill:#dceca4}
  .radar-axis-number{fill:#fff0ac;font-size:10px!important}
  .metric-list{grid-template-columns:repeat(2,minmax(0,1fr));grid-auto-rows:minmax(54px,1fr);gap:7px}
  .metric-row{position:relative;display:grid;grid-template-columns:minmax(0,1fr);grid-template-rows:auto 1fr auto;align-content:space-between;gap:4px;min-height:54px;overflow:hidden;padding:7px 9px;border:1px solid var(--frame);background:linear-gradient(145deg,rgba(255,255,255,.48),rgba(255,255,255,0) 55%),var(--card);box-shadow:3px 4px 0 rgba(44,39,27,.2)}
  .metric-row:after{position:absolute;right:5px;top:0;content:'✧';color:var(--accent);font-size:46px;line-height:1;opacity:.13;pointer-events:none}
  .metric-title{position:relative;z-index:1;font-size:clamp(10px,2.7vw,12px)}
  .metric-title strong{font-size:clamp(21px,5.5vw,28px)}
  .metric-track{height:6px;margin:0}
  .metric-row small{font-size:7px}
  .metric-track{background:#a9a083}
  .metric-track span{background:linear-gradient(90deg,var(--green),var(--accent))}
  .response-grid{grid-template-columns:1fr;grid-auto-rows:minmax(0,1fr);align-content:stretch;gap:clamp(9px,1.5vh,14px);padding:clamp(12px,2vh,20px) 0;min-height:0}
  .response-card{min-height:0;height:auto;max-height:none;padding:clamp(13px,2vh,20px);border:2px double var(--frame);outline:1px solid #d0b27d;outline-offset:-6px;background:linear-gradient(145deg,rgba(255,255,255,.38),rgba(255,255,255,0) 50%),var(--card);box-shadow:4px 5px 0 rgba(40,35,24,.22)}
  .response-card:nth-child(odd){transform:rotate(-.18deg)}
  .response-card:nth-child(even){transform:rotate(.18deg)}
  .response-card:before,.response-card:after{color:var(--accent);font-size:15px;text-shadow:0 1px #fff1d0}
  .response-top{color:var(--green);border-color:var(--frame);font-size:8px}
  .response-card{justify-content:flex-start}
  .response-card p{margin:auto 42px auto 0;font-size:clamp(14px,3.5vw,16px);line-height:1.5;color:#26342a}
  .response-emblem{width:66px;height:78px;right:10px;top:50%;bottom:auto;transform:translateY(-50%);opacity:.2;filter:drop-shadow(1px 2px 1px rgba(32,38,29,.25))}
  .photo-grid{align-content:stretch;grid-auto-rows:minmax(0,1fr);min-height:0}
  .photo-card{min-height:0;border:2px double var(--frame);background:var(--card);box-shadow:4px 5px 0 rgba(44,39,27,.24)}
  .photo-card img{height:auto;min-height:0;flex:1}
  .wall-closing .page-inner{padding:clamp(12px,4vh,32px) 0}
}
@media(max-width:700px){
  .page-hero .page-inner{justify-content:space-between;gap:clamp(8px,1.5vh,14px)}
  .mobile-hero-copy{position:relative;z-index:2;display:grid;gap:clamp(8px,1.5vh,14px);padding-top:clamp(12px,3vh,28px)}
  .mobile-hero-copy h1{margin:0;font:900 clamp(50px,14vw,72px)/.8 'Barlow Condensed','Impact',sans-serif;letter-spacing:-.035em;text-transform:uppercase;color:#1d211a;text-shadow:2px 3px 0 #f1d592}
  .mobile-hero-copy h1 em{font-style:normal;color:#fff0cb;-webkit-text-stroke:1px #30261d;text-shadow:3px 4px 0 #8c3c2b}
  .mobile-hero-copy>p{max-width:360px;margin:0;font-size:clamp(12px,3.2vw,14px);line-height:1.45;color:#20231b;font-weight:700}
  .mobile-hero-recipient{display:inline-flex;align-items:center;gap:8px;width:fit-content;padding:6px 9px;background:#20382b;color:#fff0cb;font:700 8px/1.4 'IBM Plex Mono',monospace;letter-spacing:.07em;text-transform:uppercase}
  .mobile-hero-recipient i{color:#efc46d;font-style:normal}
  .mobile-hero-art{position:relative;isolation:isolate;flex:1;min-height:0;overflow:hidden;border:2px solid #34271c;background:#5b4933;box-shadow:5px 6px 0 #30271d;transform:rotate(-.5deg)}
  .mobile-hero-landscape{position:absolute;z-index:-1;inset:0;width:100%;height:100%;object-fit:cover;filter:saturate(.75) brightness(.8)}
  .mobile-hero-art:after{position:absolute;z-index:0;inset:0;content:'';background:linear-gradient(180deg,rgba(20,29,23,.05),rgba(22,31,23,.35) 72%,rgba(18,26,20,.68))}
  .mobile-hero-person{position:absolute;z-index:1;inset:4% 10% 0;width:80%;height:100%;object-fit:contain;object-position:center bottom;filter:drop-shadow(0 4px 5px rgba(22,19,13,.55))}
  .mobile-hero-person.image-unavailable{display:none}
  .mobile-hero-stamp{position:absolute;z-index:2;left:9px;bottom:10px;padding:7px 9px;background:#f2d08b;color:#222019;font:800 8px/1.4 'IBM Plex Mono',monospace;transform:rotate(-3deg)}
  .mobile-hero-emblem{position:absolute;z-index:2;right:8px;top:8px;width:38px;height:46px;object-fit:contain;filter:drop-shadow(1px 2px 1px #1118)}
  .mobile-hero-marquee{overflow:hidden;white-space:nowrap;padding:8px 0;border-top:1px solid #23382a;border-bottom:1px solid #23382a;background:#20382b;color:#f4d18d;font:700 8px/1.4 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase}
  .mobile-hero-marquee i{padding:0 12px;color:#fff0cb;font-style:normal}
  .page-map .page-inner,.page-briefing .page-inner,.page-profile .page-inner,.page-journey .page-inner{justify-content:space-between;gap:clamp(8px,1.4vh,13px)}
  .mobile-route-map{position:relative;display:flex;flex:1;min-height:0;flex-direction:column;justify-content:center;gap:clamp(10px,2vh,20px);padding:10px 0}
  .route-rings{position:absolute;inset:4% auto auto 50%;width:min(68vw,310px);aspect-ratio:1;transform:translateX(-50%);border:1px solid rgba(78,86,57,.42);border-radius:50%;background:repeating-radial-gradient(circle,transparent 0 25px,rgba(75,84,58,.13) 26px 28px);pointer-events:none}
  .route-rings:before,.route-rings:after{position:absolute;inset:12%;content:'';border:1px solid rgba(70,78,52,.54);border-radius:50%}
  .route-rings:after{inset:26%;border-style:dashed;border-color:#a8442f}
  .route-rings i{position:absolute;width:10px;height:10px;border:2px solid #f4d99f;border-radius:50%;background:#a8442f;box-shadow:0 0 0 4px rgba(168,68,47,.2)}
  .route-rings i:nth-child(1){top:19%;left:48%}.route-rings i:nth-child(2){top:47%;right:18%}.route-rings i:nth-child(3){bottom:17%;left:22%}
  .route-rings span{position:absolute;right:8%;bottom:7%;color:#606448;font:700 8px 'IBM Plex Mono',monospace;letter-spacing:.1em}
  .route-list{position:relative;z-index:1;display:grid;gap:8px;margin-top:auto}
  .route-list button{display:grid;grid-template-columns:35px minmax(0,1fr) 22px;align-items:center;gap:11px;min-height:64px;padding:9px 12px;border:1px solid #8c6947;background:rgba(255,242,210,.94);color:#27251e;text-align:left;box-shadow:3px 4px 0 rgba(35,31,22,.2);cursor:pointer}
  .route-list button>b{display:grid;place-items:center;width:31px;height:31px;border-radius:42% 48% 43% 50%;background:#a64430;color:#fff0cb;font:800 10px 'IBM Plex Mono',monospace;transform:rotate(-8deg)}
  .route-list button span{display:grid;gap:3px}.route-list button strong{font:900 18px/.95 'Barlow Condensed','Impact',sans-serif}.route-list button small{font-size:10px;color:#56614c}.route-list button>i{font-size:17px;font-style:normal;color:#9f442f}
  .briefing-content{display:flex;flex:1;min-height:0;flex-direction:column;justify-content:center;gap:clamp(10px,2vh,20px);padding:8px 0}
  .briefing-quote{position:relative;display:flex;min-height:0;flex:1;flex-direction:column;justify-content:space-between;gap:12px;padding:clamp(18px,5vw,28px);border:2px double var(--frame);outline:1px solid #d1b37e;outline-offset:-6px;background:var(--card);box-shadow:5px 6px 0 rgba(40,35,24,.22)}
  .briefing-mark{color:var(--accent);font:900 54px/.65 Georgia,serif}.briefing-quote blockquote{margin:auto 0;font:700 clamp(17px,4.8vw,23px)/1.4 'DM Sans',Arial,sans-serif;color:#26352a}
  .briefing-quote>div{display:grid;gap:4px;padding-top:10px;border-top:1px solid var(--frame);color:var(--green);font:700 9px/1.5 'IBM Plex Mono',monospace;letter-spacing:.08em}.briefing-quote small{color:#68715b;font-size:7px}
  .briefing-facts{display:grid;gap:6px;padding:11px 13px;border:1px solid var(--frame);background:rgba(255,245,218,.9);box-shadow:3px 4px 0 rgba(35,31,22,.18)}
  .briefing-facts>span{color:var(--accent);font:700 8px 'IBM Plex Mono',monospace;letter-spacing:.08em}.briefing-facts>p{margin:0;color:#344033;font-size:10px;line-height:1.4}.briefing-facts>div{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;margin-top:4px}
  .briefing-facts>div>span{display:grid;gap:2px;padding:6px 8px;background:rgba(192,172,125,.2)}.briefing-facts strong{font:900 24px/.9 'Barlow Condensed','Impact',sans-serif;color:var(--accent)}.briefing-facts small{color:#50604c;font:700 7px 'IBM Plex Mono',monospace;letter-spacing:.06em}
  .page-profile{background-image:linear-gradient(145deg,rgba(28,44,34,.9),rgba(47,38,27,.82)),url('/assets/nightclub/club-poster-bg.png');background-size:cover;background-position:center}
  .page-profile:after{opacity:.12;background-image:radial-gradient(#efd59c 1px,transparent 1px)}.page-profile:before{border-color:#c8a366}
  .mobile-profile-dossier{display:flex;justify-content:space-between;align-items:flex-start;padding-top:4px}.mobile-profile-crest{width:44px;height:54px;object-fit:contain;filter:drop-shadow(1px 2px 2px #0008)}
  .mobile-profile-content{display:flex;flex:1;min-height:0;flex-direction:column;justify-content:space-between;gap:10px;padding:clamp(8px,2vh,18px) 0;color:#fff0cb}.mobile-profile-content>span{font:700 8px 'IBM Plex Mono',monospace;letter-spacing:.1em}.mobile-profile-content h2{margin:0;font:900 clamp(46px,13vw,68px)/.8 'Barlow Condensed','Impact',sans-serif;text-transform:uppercase}.mobile-profile-content h2 em{color:#f2c978;font-style:normal}.mobile-profile-content>p{margin:0;padding:7px 9px;border-top:1px solid #f2d89b77;border-bottom:1px solid #f2d89b77;font:700 8px 'IBM Plex Mono',monospace;letter-spacing:.08em}.mobile-profile-content>p i{color:#f2c978;font-style:normal}
  .mobile-profile-portrait{position:relative;flex:1;min-height:0;overflow:hidden;border:2px solid #d0a76b;background:linear-gradient(180deg,#ab8b5d,#26382c);box-shadow:5px 6px 0 rgba(0,0,0,.3)}.mobile-profile-portrait img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;object-position:center bottom}.mobile-profile-portrait>span{position:absolute;left:8px;bottom:8px;padding:6px 8px;background:#f1d08d;color:#24231b;font:700 7px 'IBM Plex Mono',monospace}
  .page-profile .page-footer{color:#f1d79f;border-color:#d1b87e99}
  .page-journey .page-heading h2{color:var(--ink)}
  .journey-content{display:grid;grid-template-rows:repeat(3,minmax(0,1fr));flex:1;min-height:0;gap:8px;padding:10px 0}
  .journey-card{position:relative;display:flex;min-height:0;flex-direction:column;justify-content:center;gap:5px;overflow:hidden;padding:10px 12px;border:2px double var(--frame);outline:1px solid #d1b37e;outline-offset:-6px;background:var(--card);box-shadow:4px 5px 0 rgba(40,35,24,.2)}
  .journey-card--lead{background:#f6d294}.journey-card--summary{background:#d5dfc4}
  .journey-card>span{color:var(--green);font:700 7px 'IBM Plex Mono',monospace;letter-spacing:.08em}.journey-card h3{margin:3px 0 2px;font:900 clamp(19px,5.6vw,25px)/.9 'Barlow Condensed','Impact',sans-serif;text-transform:uppercase}.journey-card h3 em{color:var(--accent);font-style:normal}
  .journey-score{display:flex;justify-content:space-between;gap:8px;padding:3px 0;border-bottom:1px solid rgba(83,79,56,.24);font-size:9px;line-height:1.2}.journey-score b{font-weight:800;color:var(--accent)}
  .journey-card>p{margin:2px 0 0;font-size:8px;line-height:1.3;color:#41483b}.journey-counts{display:grid;grid-template-columns:auto 1fr auto 1fr;align-items:center;gap:3px 6px}.journey-counts strong{font:900 19px/.9 'Barlow Condensed','Impact',sans-serif;color:var(--accent)}.journey-counts small{font:700 6px/1.2 'IBM Plex Mono',monospace;color:#4f5a49;letter-spacing:.04em}
  .response-grid{display:flex;flex-direction:column;justify-content:stretch;gap:clamp(7px,1.2vh,11px)}.response-context{flex:none;padding:2px 0 6px;border-bottom:1px solid var(--frame)}.response-context>span,.gallery-context>span{color:var(--green);font:700 7px 'IBM Plex Mono',monospace;letter-spacing:.08em;text-transform:uppercase}.response-context h3{margin:5px 0 0;font:900 clamp(17px,5vw,23px)/.95 'Barlow Condensed','Impact',sans-serif;text-transform:uppercase}.response-context p{max-height:2.7em;overflow:hidden;margin:4px 0 0;color:#53604c;font-size:8px;line-height:1.35}
  .response-card{flex:1 1 0;min-height:0}.response-card p{max-height:6.2em;overflow:auto}
  .response-grid--short{justify-content:center}
  .response-grid--short .response-card{flex:1 1 0;min-height:0}
  .response-grid--short .response-emblem{width:45px;height:52px}
  .photo-grid{position:relative;grid-template-columns:repeat(2,minmax(0,1fr));grid-template-rows:auto repeat(2,minmax(0,1fr));gap:8px}.gallery-context{grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;gap:8px;padding:2px 0 5px;border-bottom:1px solid var(--frame)}.gallery-context p{margin:0;color:#4e5947;font-size:8px;text-align:right}
  .gallery-empty{grid-column:1/-1;display:grid;align-content:center;justify-items:center;gap:10px;min-height:0;padding:20px;border:2px double var(--frame);background:var(--card);text-align:center;box-shadow:4px 5px 0 rgba(44,39,27,.22)}.gallery-empty img{width:62px;height:74px;object-fit:contain}.gallery-empty strong{font:800 19px/.95 'Barlow Condensed','Impact',sans-serif;text-transform:uppercase}.gallery-empty span{color:#59624e;font:700 7px 'IBM Plex Mono',monospace;letter-spacing:.07em}
}
@media(max-width:700px){
  .page-hero .page-inner{min-width:0;width:100%;overflow:hidden}
  .mobile-hero-art{box-sizing:border-box;width:100%;max-width:100%;min-width:0;align-self:stretch;transform:none;box-shadow:3px 4px 0 #30271d}
  .mobile-hero-emblem{right:10px;top:10px;max-width:calc(100% - 20px)}
  .mobile-route-map{gap:8px;padding:8px 0}
  .route-atlas{position:relative;box-sizing:border-box;align-self:stretch;width:100%;min-width:0;flex:1 1 0;min-height:120px;overflow:hidden;border:2px solid #735333;outline:1px solid #e2c48b;outline-offset:-6px;background:linear-gradient(135deg,rgba(246,229,185,.64),rgba(169,178,137,.78)),url('/assets/nightclub/club-poster-bg.png') center/cover;box-shadow:4px 5px 0 rgba(35,31,22,.24)}
  .route-atlas svg{position:absolute;inset:0;width:100%;height:100%}
  .atlas-terrain{fill:#819074;fill-opacity:.32;stroke:#506148;stroke-opacity:.55;stroke-width:1.5}
  .atlas-contour{fill:none;stroke:#556748;stroke-opacity:.35;stroke-width:1}
  .atlas-wall{fill:none;stroke:#4b513b;stroke-width:3;stroke-dasharray:10 3}
  .atlas-route{fill:none;stroke:#a33f2c;stroke-width:3;stroke-dasharray:6 4}
  .atlas-stop{fill:#a33f2c;stroke:#fff1ce;stroke-width:3}
  .atlas-north{fill:#304837}
  .route-atlas-title,.route-map-caption{position:absolute;color:#263c2c;font:700 8px 'IBM Plex Mono',monospace;letter-spacing:.08em}
  .route-atlas-title{top:12px;left:12px}.route-atlas-title b{color:#a33f2c}.route-map-caption{right:12px;bottom:10px}
  .route-atlas .route-marker{position:absolute;display:flex;align-items:center;gap:4px;padding:4px 6px;background:#f7e7bf;border:1px solid #745536;color:#263c2c;box-shadow:2px 3px 0 #3a302344;font:700 8px 'IBM Plex Mono',monospace}
  .route-marker b{display:grid;place-items:center;width:20px;height:20px;border-radius:50%;background:#a33f2c;color:#fff0d0}.route-marker small{font:inherit}
  .route-atlas .route-marker--maria{left:5%;bottom:13%;transform:rotate(-4deg)}
  .route-atlas .route-marker--rose{left:39%;top:40%;transform:rotate(3deg)}
  .route-atlas .route-marker--sina{right:4%;top:15%;transform:rotate(-3deg)}
  .route-map-note{margin-top:0;padding:7px 10px}
  .route-list{gap:6px}.route-list button{min-height:54px;padding:6px 10px}
  .briefing-facts{position:relative;overflow:hidden;border:2px double #87653e;outline:1px solid #d5b47a;outline-offset:-6px;background:linear-gradient(135deg,#f8e8c4,#e3d3ac);box-shadow:4px 5px 0 rgba(35,31,22,.22)}
  .briefing-facts-stamp{position:absolute;right:14px;top:10px;padding:5px;border:1px solid #a74b36;color:#a74b36;font:700 7px/1.1 'IBM Plex Mono',monospace;text-align:center;transform:rotate(8deg)}
  .briefing-facts>p{padding-right:48px}.briefing-facts>div>span{border:1px solid #ab9264;background:#f4dfae}.briefing-facts>div>span:nth-child(2){background:#d5dfc4}.briefing-facts>div>span:nth-child(3){background:#e9c8a7}.briefing-facts>div>span:nth-child(4){background:#e7d9b9}
  .mobile-hero-copy h1{color:#fff0cb;text-shadow:2px 3px 0 #17271f,4px 5px 0 #8b3d2d}
  .mobile-hero-copy h1 em{color:#f4cb79;-webkit-text-stroke:1px #17271f;text-shadow:3px 4px 0 #7e382a}
  .mobile-hero-copy>p{color:#fff2d2;text-shadow:0 1px 3px #18251f,0 0 8px #18251f}
  .mobile-hero-person{inset:8% 15% 0;width:70%;height:92%}
  .page-profile{background-image:linear-gradient(145deg,rgba(28,44,34,.82),rgba(47,38,27,.66)),url('/assets/nightclub/club-poster-bg.png')}
  .mobile-profile-portrait{background-image:linear-gradient(180deg,rgba(33,48,38,.12),rgba(24,36,28,.42)),url('/assets/nightclub/club-poster-bg.png');background-size:cover;background-position:center}
  .route-rings svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
  .route-rings path{fill:none;stroke:#a8432d;stroke-width:1.2;stroke-dasharray:2 2;filter:drop-shadow(0 1px #fff0cb)}
  .route-rings span.route-marker{position:absolute;z-index:1;right:auto;bottom:auto;display:grid;justify-items:center;gap:2px;min-width:44px;padding:4px 5px;border:1px solid #82613c;background:#fff0d2;color:#344436;box-shadow:2px 3px 0 rgba(35,31,22,.22);transform:rotate(-4deg)}
  .route-rings .route-marker b{display:grid;place-items:center;width:23px;height:23px;border-radius:45%;background:#a8432d;color:#fff0cb;font:800 8px 'IBM Plex Mono',monospace}
  .route-rings .route-marker small{color:#344436;font:700 6px 'IBM Plex Mono',monospace;letter-spacing:.06em}
  .route-rings .route-marker--maria{left:4%;bottom:10%}.route-rings .route-marker--rose{right:1%;top:41%;transform:rotate(4deg)}.route-rings .route-marker--sina{left:41%;top:1%}
  .route-rings span.route-map-caption{right:-2%;bottom:-3%;font-size:6px;letter-spacing:.08em}
  .route-map-note{position:relative;z-index:1;display:grid;grid-template-columns:1fr auto;gap:3px 8px;margin-top:auto;padding:9px 11px;border-top:1px solid #876844;border-bottom:1px solid #876844;background:rgba(245,230,194,.9);box-shadow:3px 4px 0 rgba(35,31,22,.16)}
  .route-map-note span,.route-map-note>b{color:#52614d;font:700 6px 'IBM Plex Mono',monospace;letter-spacing:.08em}
  .route-map-note strong{grid-column:1/-1;color:#2a3328;font:900 16px/.95 'Barlow Condensed','Impact',sans-serif;letter-spacing:.04em}
  .route-map-note strong i{color:#a8432d;font-style:normal;padding:0 3px}
  .route-list{margin-top:0}
  .mobile-scout-salute{display:grid;justify-items:center;gap:6px;margin-top:14px}
  .mobile-scout-salute button{display:inline-flex;align-items:center;gap:8px;padding:8px 10px;border:1px solid #cfb375;background:#f5dfac;color:#22362a;font:700 8px 'IBM Plex Mono',monospace;letter-spacing:.07em}
  .mobile-scout-salute img{width:24px;height:28px;object-fit:contain}
  .mobile-scout-salute [role=status]{color:#e9d29c;font-size:10px;text-align:center}
  .closing-actions{justify-content:center}
  .closing-actions>span{flex-basis:100%;text-align:center;color:#e6cb91}
  .score-field-notes{display:grid;gap:4px;padding:8px 10px;border-left:3px solid var(--accent);background:rgba(255,245,218,.78);box-shadow:2px 3px 0 rgba(40,35,24,.14)}
  .score-field-notes>span{color:var(--green);font:700 7px/1.3 'IBM Plex Mono',monospace;letter-spacing:.08em}
  .score-field-notes p{margin:0;color:#384334;font-size:8px;line-height:1.3}
}
@media(max-width:700px){
  .page-hero{background-color:#e7ac55;background-image:radial-gradient(#8c632e66 1px,transparent 1px);background-size:5px 5px;color:#241e17}
  .page-hero:after{background-image:none}
  .page-hero .page-inner{gap:7px}
  .mobile-hero-copy{gap:7px;padding-top:4px}
  .mobile-hero-wordmark{display:block;width:120px;height:auto;padding:5px 7px;border:1px solid #493523;background:#fff0c8;box-shadow:3px 3px 0 #403024;transform:rotate(-2deg)}
  .mobile-hero-copy h1{font-size:clamp(46px,13vw,65px);color:#211b17;text-shadow:2px 3px 0 #f4d38b}
  .mobile-hero-copy h1 em{color:#fff0c8;-webkit-text-stroke:1px #30261d;text-shadow:3px 4px 0 #30261d}
  .mobile-hero-copy>p{color:#2b241b;text-shadow:none}
  .mobile-hero-record{padding-top:6px;border-top:1px solid #765832;color:#453722;font:700 7px/1.4 'IBM Plex Mono',monospace;letter-spacing:.06em}
  .mobile-hero-map-link{align-self:start;display:inline-flex;justify-content:space-between;gap:28px;padding:8px 11px;border:1px solid #2e251c;background:#a8432d;color:#fff1cf;box-shadow:3px 3px 0 #30251b;font:700 8px 'IBM Plex Mono',monospace}
  .page-hero .page-footer{color:#30281c;border-color:#80623c}
  .page-hero{background-image:radial-gradient(#8c632e66 1px,transparent 1px),repeating-linear-gradient(155deg,transparent 0 72px,rgba(255,231,167,.26) 73px 94px);background-size:5px 5px,auto}
  .page-hero .page-inner:before{position:absolute;right:-65px;top:10%;width:195px;height:195px;border:2px solid rgba(89,59,29,.25);border-radius:50%;box-shadow:0 0 0 14px rgba(255,231,167,.13),0 0 0 15px rgba(89,59,29,.2);content:'';pointer-events:none}
  .mobile-hero-copy{position:relative}
  .mobile-hero-copy:after{position:absolute;right:3px;top:5px;content:'NO. 001 / 2026';color:#523d24;font:700 7px 'IBM Plex Mono',monospace;letter-spacing:.08em}
  .mobile-hero-art{border:3px solid #29251c;outline:1px solid #f0d290;outline-offset:-7px;box-shadow:5px 5px 0 #352819}
  .mobile-hero-art:before{position:absolute;z-index:2;inset:10px;content:'';border:1px solid rgba(246,220,162,.42);pointer-events:none}
  .hero-art-index{position:absolute;z-index:3;left:12px;top:12px;padding:6px 8px;background:#203a2c;color:#f8e5b8;font:700 7px/1.4 'IBM Plex Mono',monospace;letter-spacing:.08em;box-shadow:2px 3px 0 #17251c}
  .hero-art-index b{color:#efc86f;font-size:10px}
  .hero-art-seal{position:absolute;z-index:2;right:12px;bottom:15%;display:grid;place-items:center;width:58px;height:58px;border:2px double #f4d494;border-radius:50%;background:#203a2cdd;color:#f8e5b8;font:700 6px/1.3 'IBM Plex Mono',monospace;text-align:center;transform:rotate(-12deg)}
  .hero-art-seal b{font-size:14px;color:#e1ad55}
  .hero-titan-sticker{position:absolute;z-index:3;right:5px;bottom:4px;width:clamp(72px,25%,115px);max-height:30%;object-fit:contain;object-position:right bottom;filter:drop-shadow(2px 3px 0 #30251b)}
  .mobile-hero-emblem{padding:4px;background:#203a2c;border:1px solid #e2c380;box-sizing:content-box}
  .page-hero .page-inner{gap:8px}
  .mobile-hero-copy{display:flex;flex-direction:column;gap:clamp(5px,1vh,9px);padding:0}
  .mobile-hero-copy:after{display:none}
  .hero-poster-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:2px 0 5px;border-bottom:2px solid #30271d}
  .hero-poster-header>span{color:#3d3220;font:700 7px/1.5 'IBM Plex Mono',monospace;text-align:right;letter-spacing:.08em}
  .mobile-hero-wordmark{width:clamp(105px,31vw,135px);padding:4px 6px}
  .mobile-hero-copy h1{font-size:clamp(44px,13.5vw,62px);line-height:.76;letter-spacing:-.04em;transform:rotate(-1deg);transform-origin:left center;margin:3px 0}
  .mobile-hero-record{padding:5px 0;border-top:1px solid #765832;border-bottom:1px solid #765832;font-size:7px}
  .mobile-hero-copy>p{font-size:clamp(11px,3vw,13px);line-height:1.35;max-width:34em}
  .hero-poster-actions{display:flex;align-items:stretch;gap:8px}
  .mobile-hero-recipient{display:grid;flex:1;min-width:0;gap:2px;padding:6px 9px;border-left:4px solid #a8432d;background:#20382b;line-height:1.1}
  .mobile-hero-recipient small{font-size:6px;color:#e6c78a}.mobile-hero-recipient b{overflow:hidden;font:800 clamp(14px,4.2vw,19px)/1 'Barlow Condensed','Impact',sans-serif;text-overflow:ellipsis;white-space:nowrap}.mobile-hero-recipient i{font-size:6px;letter-spacing:.05em}
  .mobile-hero-map-link{flex:none;align-self:stretch;align-items:center;gap:12px;padding:7px 10px;text-align:left;line-height:1.2}
  .mobile-hero-art{min-height:120px;flex:1 1 0}
  .mobile-hero-marquee{flex:none;padding:5px 0}
  /* The opening screen reads as a single theatrical poster. */
  .page-hero{padding:0;background:#1b3025}
  .page-hero .page-inner{position:relative;width:100%;height:100vh;height:100svh;overflow:hidden;display:block}
  .page-hero .mobile-hero-art{position:absolute;inset:0;width:100%;height:100%;min-height:0;border:0;outline:0;box-shadow:none}
  .page-hero .mobile-hero-art:before{inset:10px;border:1px solid rgba(245,213,149,.65);z-index:4}
  .page-hero .mobile-hero-art:after{z-index:2;background:linear-gradient(180deg,rgba(17,31,23,.78) 0%,rgba(19,31,23,.12) 27%,rgba(19,30,23,.03) 46%,rgba(20,30,23,.76) 68%,#17281f 100%)}
  .page-hero .mobile-hero-landscape{z-index:0;filter:saturate(.8) brightness(.84)}
  .page-hero .mobile-hero-person{z-index:1;inset:auto 3% 16%;width:94%;height:67%;object-position:center bottom}
  .page-hero .mobile-hero-copy{position:absolute;z-index:5;inset:0;display:block;padding:25px 24px 20px;pointer-events:none}
  .page-hero .hero-poster-header{position:absolute;top:26px;left:25px;right:25px;border-color:#ead39d80}
  .page-hero .hero-poster-header>span{color:#f8e5b9}
  .page-hero .mobile-hero-wordmark{width:128px;background:#f7e7c1}
  .page-hero .mobile-hero-copy h1{position:absolute;left:24px;right:20px;bottom:22%;margin:0;font-size:clamp(56px,17vw,84px);line-height:.76;color:#f9edce;text-shadow:3px 4px 0 #1a241a,5px 6px 0 #a8432d;transform:rotate(-2deg)}
  .page-hero .mobile-hero-copy h1 em{color:#efc776;-webkit-text-stroke:1px #1a241a;text-shadow:3px 4px 0 #1a241a}
  .page-hero .mobile-hero-record{position:absolute;top:88px;left:25px;right:25px;border-color:#e8cc9155;color:#f5dfac;font-size:7px}
  .page-hero .mobile-hero-copy>p{position:absolute;left:25px;right:25px;bottom:16%;max-width:310px;color:#fff1d0;font-size:11px;line-height:1.35;text-shadow:0 2px 4px #101b15}
  .page-hero .hero-poster-actions{position:absolute;left:25px;right:25px;bottom:6%;pointer-events:auto}
  .page-hero .mobile-hero-recipient{background:rgba(29,48,36,.9);border-color:#e7bd70}
  .page-hero .mobile-hero-map-link{background:#a8432d;border-color:#f2d291;box-shadow:3px 3px 0 #101a13}
  .page-hero .mobile-hero-marquee{display:none}
  .page-hero .page-footer{position:absolute;z-index:5;bottom:12px;left:25px;right:25px;margin:0;padding-top:5px;border-color:#d4bc8666;color:#efdaa9;font-size:6px}
  .page-hero .hero-art-index{top:122px;left:25px}
  .page-hero .mobile-hero-emblem{z-index:4;top:121px;right:25px}
  .page-hero .hero-art-seal{right:25px;bottom:37%}
  .page-hero .hero-titan-sticker{right:15px;bottom:14%;width:76px}
  .page-hero .mobile-hero-stamp{left:26px;bottom:37%;z-index:4}
  .page-closing{background:linear-gradient(105deg,rgba(20,37,30,.93),rgba(24,42,28,.83)),url('/assets/nightclub/club-poster-bg.png') center 58%/cover}
  .page-closing:after{background-image:none}
  .page-closing .page-inner{justify-content:space-between}
  .mobile-closing-content{display:flex;min-height:0;flex:1;flex-direction:column;justify-content:center;align-items:flex-start;padding:12px 4px}
  .page-closing h2{font-size:clamp(65px,18vw,90px);margin:clamp(14px,3vh,28px) 0}
  .page-closing p{margin:0;max-width:32ch;line-height:1.6}
  .mobile-scout-salute{align-self:flex-end;margin-top:clamp(18px,4vh,36px)}
  .mobile-scout-salute button{display:grid;justify-items:center;width:144px;gap:8px;padding:14px 10px;border:2px solid #e3c484;background:#26392d;color:#f9e5b4;box-shadow:5px 6px 0 #101b15;font:800 16px/1 'Barlow Condensed','Impact',sans-serif;text-align:center;transform:rotate(5deg)}
  .mobile-scout-salute img{width:45px;height:55px}
  .mobile-scout-salute button[aria-pressed="true"]{background:#a2412b}
  .closing-actions{justify-content:flex-start;margin-top:clamp(18px,4vh,36px)}
  .closing-actions>span{flex-basis:100%;text-align:left}
  .page-closing .page-footer{flex:none;margin-top:0}
}
@media(max-width:700px){
  .page-briefing,.page-responses{height:auto;min-height:100vh;min-height:100svh;overflow:visible}
  .report-reader{overflow-x:hidden}
  .page-briefing .page-ornament,.page-responses .page-ornament{display:none}
  .page-briefing .page-inner,.page-responses .page-inner{height:auto;min-height:calc(100vh - 34px);min-height:calc(100svh - 34px)}
  .briefing-content{min-height:0;flex:1 0 auto}
  .briefing-quote{flex:1 0 auto;overflow:visible}
  .briefing-quote blockquote{overflow-wrap:anywhere}
  .response-grid{flex:1 0 auto}
  .response-card,.response-grid--short .response-card{flex:1 0 auto;max-height:none;overflow:visible}
  .response-card p{max-height:none;overflow:visible;overflow-wrap:anywhere;white-space:pre-wrap}
  .photo-grid{grid-template-rows:auto repeat(2,minmax(0,1fr))}
  .photo-card{overflow:hidden}
  .photo-card img.image-unavailable{visibility:hidden}
  .photo-card.photo-unavailable:before{position:absolute;inset:6px 6px 25px;display:grid;place-items:center;content:'BUKA PRATINJAU ↗';background:#d9c9a4;color:#344638;font:700 9px 'IBM Plex Mono',monospace;letter-spacing:.06em;text-align:center}
  .page-hero:before,.page-map:before,.page-metrics:before,.page-photos:before,.page-profile:before,.page-journey:before,.page-closing:before{display:none}
  .page-hero,.page-map,.page-metrics,.page-photos,.page-profile,.page-journey,.page-closing{border-bottom:0}
  .page-hero .mobile-hero-art:before{display:none}
  .page-profile{background:linear-gradient(180deg,rgba(21,36,27,.8),rgba(24,36,27,.32) 40%,rgba(24,36,27,.92)),url('/assets/nightclub/club-poster-bg.png') center/cover}
  .page-profile .page-inner{gap:8px}
  .mobile-profile-dossier{position:relative;z-index:3;align-items:center;border-bottom:1px solid #ead39d88;padding:4px 0 10px}
  .mobile-profile-crest{width:36px;height:44px}
  .mobile-profile-content{position:relative;isolation:isolate;justify-content:flex-end;gap:10px;padding:12px 0;overflow:hidden}
  .mobile-profile-content:after{position:absolute;z-index:-1;inset:30% 0 0;content:'';background:linear-gradient(180deg,transparent,#192b20e8 78%);pointer-events:none}
  .mobile-profile-content>span,.mobile-profile-content h2,.mobile-profile-content>p{position:relative;z-index:2}
  .mobile-profile-content h2{font-size:clamp(48px,14vw,72px);text-shadow:3px 4px 0 #17261c,5px 6px 0 #a8432d;transform:rotate(-1deg);transform-origin:left}
  .mobile-profile-content>p{align-self:flex-start;background:#20382be8;padding:8px 10px;border:0;border-left:4px solid #e5bc72}
  .mobile-profile-portrait{position:absolute;z-index:-2;inset:0;width:100%;height:100%;border:0;background:none;box-shadow:none}
  .mobile-profile-portrait img{object-position:center bottom}
  .mobile-profile-portrait>span{left:8px;top:12px;bottom:auto;align-self:start;transform:rotate(-3deg)}
  .page-journey{background-image:linear-gradient(150deg,#1b3025e8,#344d3de0),url('/assets/nightclub/club-poster-bg.png');color:#f8e9c5}
  .page-journey .page-heading{border-color:#d8bf8a88}
  .page-journey .page-heading h2{color:#fff0cf;text-shadow:2px 3px 0 #182a20}
  .page-journey .page-heading h2 em{color:#edc274}
  .page-journey .page-footer{color:#e8d3a5;border-color:#d8bf8a88}
  .journey-card{border:0;outline:0;box-shadow:4px 4px 0 #14251caa;padding:10px 14px;border-left:5px solid #ad4a31}
  .journey-card--lead{background:#efd090}.journey-card--summary{background:#c8d4b5;border-left-color:#395f45}
  .journey-card h3{color:#21362a}.journey-card>span{letter-spacing:.1em}
  .journey-content{gap:10px;padding:12px 0}
  .journey-card{isolation:isolate;justify-content:center;gap:5px;padding:14px 16px 12px 19px;color:#1c3024;background:#f1e5c4;border-left:0;box-shadow:4px 5px 0 #101c16bb}
  .journey-card--lead{background:#f2d08a}.journey-card--summary{background:#cedabb}
  .journey-card:before{position:absolute;z-index:-1;right:9px;top:4px;content:'02';color:#263b2a;opacity:.08;font:900 clamp(76px,23vw,115px)/1 'Barlow Condensed','Impact',sans-serif;letter-spacing:-.07em}
  .journey-card--lead:before{content:'01'}.journey-card--summary:before{content:'03'}
  .journey-card:after{position:absolute;right:0;top:0;width:36px;height:36px;content:'';background:linear-gradient(135deg,transparent 49%,#a8432d 50%);opacity:.85}
  .journey-card>span{align-self:flex-start;max-width:calc(100% - 34px);padding:4px 7px;background:#213a2b;color:#fff2cf;font-size:7px;line-height:1.2}
  .journey-card h3{margin:4px 0;font-size:clamp(21px,6vw,28px);line-height:.9;color:#1b3024}
  .journey-card h3 em{color:#8b3024}
  .journey-score{position:relative;z-index:1;align-items:baseline;padding:3px 0;border-color:#59684a66;color:#1c3024;font-size:10px;font-weight:600;line-height:1.25}
  .journey-score span{min-width:0;color:#1c3024}.journey-score b{color:#7d2d22;font-size:11px}
  .journey-card>p{position:relative;z-index:1;color:#26392b;font-size:9px;line-height:1.35}
  .journey-counts strong{color:#7d2d22}.journey-counts small{color:#26392b;font-size:7px}
  .page-closing h2{transform:rotate(-2deg);transform-origin:left;text-shadow:3px 4px 0 #14251d,5px 6px 0 #9e422e}
  .page-closing .page-kicker{display:inline-block;padding:7px 10px;background:#a8432d;color:#fff1d0;box-shadow:3px 3px 0 #14251d}
  /* Expedition poster treatment across the mobile report. */
  .page-heading{border-bottom:2px solid #334c38;padding-bottom:12px}
  .page-heading h2{letter-spacing:-.025em;text-shadow:2px 3px 0 rgba(244,220,168,.9)}
  .page-heading h2 em{font-style:normal;color:#993b2b}
  .wall-tab{transform:rotate(-1deg);background:#a8432d;color:#fff3d3;box-shadow:3px 3px 0 #283c2d}
  .heading-mark{background:#efe2bf;border:1px solid #65543a;box-shadow:3px 3px 0 #283c2d66}
  .heading-mark span{color:#293d2e}
  .page-footer{color:#293d2e;border-color:#52644b;font-weight:700}
  .page-map .page-heading h2,.page-photos .page-heading h2,.page-responses .page-heading h2,.page-briefing .page-heading h2,.page-metrics .page-heading h2{color:#1d3025}
  .route-atlas{outline:0;border:2px solid #253a2d;box-shadow:5px 5px 0 #a8432d}
  .route-list button{background:#f5e5bf;border:0;border-left:5px solid #a8432d;box-shadow:3px 4px 0 #273a2c99;color:#1d3025}
  .route-list button small{color:#344a38}
  .briefing-quote{isolation:isolate;border:0;outline:0;border-left:5px solid #a8432d;background:#f5e6c4;box-shadow:5px 5px 0 #263a2c66}
  .briefing-quote:after{position:absolute;z-index:-1;right:12px;top:8px;content:'01';color:#263b2a;opacity:.08;font:900 100px/.9 'Barlow Condensed','Impact',sans-serif}
  .briefing-quote blockquote{position:relative;z-index:1;color:#1b3024}
  .briefing-facts{background:#e9d4a7;border:0;outline:0;border-left:5px solid #284737}
  .response-card{isolation:isolate;border:0;outline:0;border-left:4px solid #a8432d;background:#f7e9c9;box-shadow:4px 4px 0 #26392b55;transform:none!important}
  .response-card:nth-of-type(even){background:#e7e7cb;border-left-color:#365843}
  .response-card{padding:clamp(14px,4vw,19px);background-image:linear-gradient(145deg,rgba(255,248,226,.6),transparent 58%)}
  .response-card:before{display:block;position:absolute;z-index:-1;right:12px;top:12px;content:'✦';color:#a8432d;opacity:.24;font:900 42px/1 'Barlow Condensed','Impact',sans-serif}
  .response-card:after{right:8px;bottom:6px;color:#a8432d}
  .response-top{padding:0 0 7px;border-color:#74816a;color:#304c39}
  .response-top span:first-child{padding:3px 6px;background:#284335;color:#fff2d0}
  .response-card p{color:#1d3025}
  .response-emblem{opacity:.12}
  .gallery-context{border-color:#52644b}.gallery-context span,.gallery-context p{color:#293d2e}
  .photo-card{padding:6px;background:#f6e8c9;border:0;border-bottom:4px solid #a8432d;box-shadow:4px 4px 0 #26392b88;transform:none!important}
  .photo-card:nth-of-type(even){border-bottom-color:#355b43}
  .photo-card span{color:#20382b}
  .metric-row{background:#f5e9cd;border:0;border-left:4px solid #a8432d;box-shadow:3px 3px 0 #26392b55;color:#20382b}
  .metric-title,.metric-row small{color:#20382b}
  .score-field-notes{background:#f4e4bf;color:#20382b}
  .score-field-notes p{color:#20382b}
  .response-context{padding:4px 0 9px;border-bottom:2px solid #36523e}
  .response-context>span,.gallery-context>span{display:inline-block;padding:4px 7px;background:#294436;color:#fff0cf;font-size:7px}
  .response-context h3{color:#1d3025;font-size:clamp(20px,5.5vw,27px);line-height:.95}
  .response-context p,.source-question{color:#304637}
  .page-photos .photo-card{position:relative;isolation:isolate}
  .page-photos .photo-card span{padding:7px 6px 4px;font-weight:700;letter-spacing:.06em}
  .page-photos .photo-card b{color:#8b3024}
  .page-metrics .score-summary{border:0;box-shadow:5px 5px 0 #182a20aa}
  .page-metrics .metric-row{position:relative;overflow:hidden}
  .page-metrics .metric-row:after{content:'✦';right:5px;top:1px;color:#a8432d;opacity:.1}
  .page-metrics .metric-title strong{color:#842e22}
  .page-metrics .metric-track span{background:#365b42}
  .page-metrics .score-field-notes{border-left:4px solid #a8432d;box-shadow:3px 3px 0 #26392b55}
  .page-map .route-map-note{background:#ead7ad;border:0;border-left:4px solid #a8432d;color:#20382b}
  .page-map .route-map-note span,.page-map .route-map-note b{color:#304637}
  .gallery-empty,.no-data-card{background:#f5e6c4;color:#20382b;border:0;border-left:5px solid #a8432d;box-shadow:4px 4px 0 #26392b66}
  .gallery-empty span,.no-data-card p{color:#304637}
  .response-card{display:grid;grid-template-columns:minmax(0,1fr) 48px;grid-template-rows:auto 1fr auto;gap:0 8px;min-height:134px;padding:0 0 0 14px;border:0;background:#f3e3be;box-shadow:5px 5px 0 #20372988}
  .response-card:nth-of-type(even){background:#d9e0c5}
  .response-card:before{display:none}
  .response-card:after{inset:0 0 0 auto;width:48px;height:auto;content:attr(data-record);display:flex;align-items:flex-start;justify-content:center;padding-top:47px;background:#294636;color:#efe0b8;font:900 24px/1 'Barlow Condensed','Impact',sans-serif;text-shadow:none;opacity:1}
  .response-top{grid-column:1;align-self:start;padding:11px 0 7px;border-bottom:1px solid #667b5c;color:#294636}
  .response-top span:first-child{padding:3px 6px;background:#a8432d;color:#fff1cf}
  .response-card p{grid-column:1;position:relative;z-index:1;align-self:center;margin:12px 0;color:#1c3024;font-size:clamp(13px,3.5vw,15px);line-height:1.45}
  .response-emblem{z-index:2;top:9px;right:7px;width:34px;height:40px;opacity:.9;transform:none;filter:drop-shadow(0 1px 1px #14251c)}
  .response-credit{grid-column:1;display:flex;justify-content:space-between;align-self:end;gap:6px;padding:6px 0 8px;border-top:1px solid #819078;color:#405640;font:700 6px/1.3 'IBM Plex Mono',monospace;letter-spacing:.06em}
  .response-credit span:last-child{color:#963b2c}
  .photo-card{background:#22392c;border:0;padding:5px 5px 0;box-shadow:5px 5px 0 #a8432d88}
  .photo-card:nth-of-type(even){border:0;box-shadow:5px 5px 0 #8d7042}
  .photo-card span{color:#f9e9c6;padding:8px 7px;font-size:8px;letter-spacing:.1em}.photo-card b{color:#f5c573}
  .photo-card img{filter:saturate(.85) contrast(1.05)}
  .metric-row{grid-template-rows:auto 1fr auto;gap:5px;background:#e7d8b4;border-left:0;border-top:4px solid #a8432d;padding:8px 9px;box-shadow:3px 3px 0 #26392b88}
  .metric-row:nth-child(even){background:#d0dcc1;border-top-color:#365b43}
  .metric-title strong{font-size:clamp(24px,6vw,32px);line-height:.8}
  .metric-row small{border-top:1px solid #79866d;padding-top:4px}
  .score-field-notes{border-left:0;border-top:4px solid #a8432d;background:#e6d1a5}
  .briefing-quote{background:linear-gradient(150deg,#f5e7c6,#e9d5a9);border-left:0;border-top:8px solid #a8432d;box-shadow:6px 6px 0 #20372988}
  .briefing-mark{align-self:flex-start;padding:8px 11px;background:#294636;color:#f5dfad}
}
@keyframes wall-drift{to{transform:translate3d(8px,-10px,0) rotate(3deg)}}
.photo-lightbox{position:fixed;z-index:1000;inset:0;display:grid;place-items:center;padding:18px;background:rgba(12,20,15,.94)}
.photo-lightbox-frame{display:flex;flex-direction:column;gap:12px;width:min(100%,920px);max-height:100%;padding:12px;border:2px solid #c7a05d;outline:1px solid #fff0c7;outline-offset:-7px;background:#20362a;box-shadow:8px 10px 0 rgba(0,0,0,.42)}
.photo-lightbox-head{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:8px 10px;color:#f5e4be;font:700 10px/1.4 'IBM Plex Mono',monospace;letter-spacing:.08em;text-transform:uppercase}
.photo-lightbox-head button{flex:none;padding:8px 10px;border:1px solid #e2bf78;background:#a8432d;color:#fff0cd;font:inherit;cursor:pointer}
.photo-lightbox-frame>img{display:block;max-width:100%;width:auto;height:auto;max-height:calc(100vh - 130px);max-height:calc(100svh - 130px);margin:auto;object-fit:contain;background:#121b16}
.photo-lightbox-frame>p{margin:0;padding:6px 10px 2px;border-top:1px solid rgba(232,201,139,.45);color:#d8c28f;font:700 8px/1.5 'IBM Plex Mono',monospace;letter-spacing:.1em;text-transform:uppercase}
@media(prefers-reduced-motion:reduce){.report-reader *{scroll-behavior:auto!important;animation-duration:.01ms!important;animation-iteration-count:1!important;transition-duration:.01ms!important}}
</style>
