<script setup>
import { ref } from 'vue'
import { personalityDescription } from '../data/personality.js'

const props = defineProps({
  title: { type: String, required: true },
  name: { type: String, required: true },
  portrait: { type: String, default: '' },
  year: { type: [Number, String], default: 2026 },
  traits: { type: Array, required: true },
  respondents: { type: Number, required: true },
  folio: { type: String, default: '' }
})

const failedPortrait = ref('')
</script>

<template>
  <article class="cast-poster" :aria-label="title">
    <header class="cast-masthead">
      <span>Nightshift <b>✦</b> {{ year }}</span>
      <h2 v-if="folio">{{ title }}</h2>
      <h3 v-else>{{ title }}</h3>
    </header>

    <div class="cast-stage">
      <div class="cast-light-ring" aria-hidden="true"></div>
      <div v-if="portrait && failedPortrait !== portrait" class="cast-montage">
        <img class="cast-echo cast-echo--left" :src="portrait" alt="" aria-hidden="true" loading="lazy">
        <img class="cast-echo cast-echo--right" :src="portrait" alt="" aria-hidden="true" loading="lazy">
        <img class="cast-lead" :src="portrait" :alt="'Potret ' + name" loading="lazy" @error="failedPortrait = portrait">
      </div>
    </div>

    <div class="cast-billing">
      <p class="cast-name">{{ name }}</p>
      <p class="cast-synopsis">{{ personalityDescription(props.name, traits) }}</p>
      <ol class="cast-credits" aria-label="Karakter teratas dari polling">
        <li v-for="trait in traits" :key="trait.label">
          <strong>{{ trait.label }}</strong>
          <p>{{ trait.description }}</p>
          <small>{{ trait.count }} / {{ respondents }} memilih · {{ Math.round(trait.count / respondents * 100) }}%</small>
        </li>
      </ol>
      <footer v-if="folio" class="cast-folio">{{ folio }}</footer>
    </div>
  </article>
</template>

<style scoped>
.cast-poster {
  --cast-lime: #eeff93;
  --cast-violet: #d9b6ff;
  position: relative;
  isolation: isolate;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  min-height: 100vh;
  min-height: 100svh;
  margin: clamp(32px, 6vw, 84px) auto 0;
  color: #fff;
  background: #0a0611;
  overflow: hidden;
}

.cast-masthead {
  position: relative;
  z-index: 3;
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 14px;
  padding: 22px clamp(24px, 5vw, 74px);
  border-top: 3px solid var(--cast-lime);
  background: #0a0611;
  font: 700 11px/1.3 "IBM Plex Mono", monospace;
  letter-spacing: .1em;
  text-transform: uppercase;
}

.cast-masthead b { color: var(--cast-lime); }
.cast-masthead :is(h2,h3) { margin: 0; font: inherit; text-align: right; }

.cast-stage {
  position: relative;
  flex: 1 0 auto;
  min-height: clamp(350px, 53vw, 740px);
  background: url("../../assets/nightclub/character-stage.webp") center 55% / cover;
  overflow: hidden;
}

.cast-stage::after {
  position: absolute;
  z-index: 2;
  inset: 0;
  content: "";
  pointer-events: none;
  background:
    linear-gradient(0deg, #0a0611 0%, #0a061183 15%, transparent 39%, transparent 87%, #0a0611a8 100%),
    linear-gradient(105deg, #adf23e33, transparent 42%, #c532ff3b);
}

.cast-light-ring {
  position: absolute;
  inset: 3% 9% 9%;
  border: 1px solid #efffc9a0;
  border-radius: 50%;
  box-shadow: 0 0 45px #b4ff7e55, inset 0 0 35px #df72ff44;
  transform: rotate(-10deg);
}

.cast-montage { position: absolute; inset: 0; }
.cast-montage img { position: absolute; display: block; object-fit: cover; object-position: center 35%; }

.cast-echo {
  top: 13%;
  width: 41%;
  height: 79%;
  opacity: .72;
  border-radius: 48% 48% 18% 18%;
  mask-image: linear-gradient(#000 56%, transparent 95%);
}

.cast-echo--left {
  left: -2%;
  transform: rotate(-11deg) scaleX(-1);
  filter: grayscale(1) sepia(1) hue-rotate(38deg) saturate(2.1);
}

.cast-echo--right {
  right: -2%;
  transform: rotate(11deg);
  filter: grayscale(1) sepia(1) hue-rotate(225deg) saturate(2.4);
}

.cast-lead {
  top: 2%;
  left: 23%;
  width: 54%;
  height: 96%;
  border-radius: 49% 49% 12% 12%;
  filter: contrast(1.06) saturate(.92);
  mask-image: radial-gradient(ellipse at 50% 36%, #000 42%, #000e 60%, transparent 83%);
}

.cast-billing {
  position: relative;
  z-index: 3;
  display: grid;
  gap: clamp(10px, 1.4vw, 20px);
  margin-top: clamp(-132px, -9vw, -65px);
  padding: 0 clamp(24px, 5vw, 74px) clamp(23px, 3vw, 46px);
  background: linear-gradient(transparent, #0a0611 39%);
  text-align: center;
}

.cast-name {
  margin: 0;
  color: var(--cast-lime);
  font: 400 clamp(60px, 12vw, 174px)/.94 "Anton", Impact, sans-serif;
  letter-spacing: -.02em;
  text-transform: uppercase;
  overflow-wrap: anywhere;
  text-shadow: 3px 4px #260d39, 0 0 40px #10051bc4;
}

.cast-synopsis {
  max-width: 59ch;
  margin: 0 auto;
  color: #fff;
  font: 600 clamp(15px, 1.5vw, 21px)/1.45 "Space Grotesk", sans-serif;
  text-shadow: none;
}

.cast-credits {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
  margin: 10px 0 0;
  padding: 17px 0 0;
  border-top: 1px solid #d9b6ff74;
  list-style: none;
}

.cast-credits li { min-width: 0; }
.cast-credits strong {
  display: block;
  color: var(--cast-violet);
  font: 400 clamp(18px, 2.2vw, 30px)/1.05 "Anton", Impact, sans-serif;
  text-transform: uppercase;
  overflow-wrap: anywhere;
}

.cast-credits li:first-child strong { color: var(--cast-lime); }
.cast-credits p {
  margin: 6px 0;
  color: #eee5f6;
  font: 500 14px/1.35 "Space Grotesk", sans-serif;
  text-shadow: none;
}

.cast-credits small, .cast-folio {
  color: #f3d9ff;
  font: 700 11px/1.35 "IBM Plex Mono", monospace;
}

.cast-folio { text-align: right; }

@media (max-width: 700px) {
  .cast-poster { margin: 0; }
  .cast-masthead { padding: 12px 17px; font-size: 9px; }
  .cast-stage { min-height: clamp(285px, 48svh, 460px); }
  .cast-echo { top: 17%; width: 47%; height: 72%; }
  .cast-echo--left { left: -10%; }
  .cast-echo--right { right: -10%; }
  .cast-lead { left: 12%; width: 76%; }
  .cast-billing { margin-top: -58px; padding: 0 17px 12px; gap: 8px; }
  .cast-name { font-size: clamp(45px, 15vw, 86px); }
  .cast-synopsis { font-size: 13px; }
  .cast-credits { grid-template-columns: 1fr; gap: 0; padding: 0; margin: 5px 0 0; }
  .cast-credits li {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: 3px 9px;
    padding: 8px 0;
    border-bottom: 1px solid #d9b6ff45;
    text-align: left;
    align-items: baseline;
  }
  .cast-credits strong { font-size: clamp(15px, 4.5vw, 23px); }
  .cast-credits p { grid-column: 1 / -1; grid-row: 2; margin: 0; font-size: 12px; }
  .cast-credits small { font-size: 9px; }
  .cast-folio { font-size: 9px; }
}
</style>
