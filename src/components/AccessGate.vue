<script setup>
import { ref } from 'vue'

const props = defineProps({ state: { type: String, required: true }, user: { type: Object, default: null }, serviceError: { type: Boolean, default: false }, reportError: { type: String, default: '' } })
const emit = defineEmits(['signed-in', 'signed-out', 'retry-report'])
const loginId = ref('')
const password = ref('')
const busy = ref(false)
const error = ref('')

async function signIn() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const response = await fetch('/api/session', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: loginId.value, password: password.value }), credentials: 'same-origin', cache: 'no-store' })
    password.value = ''
    if (response.status === 401) { error.value = 'ID atau password tidak sesuai.'; return }
    if (!response.ok) { error.value = 'Layanan akses belum tersedia. Coba lagi nanti.'; return }
    const result = await response.json()
    emit('signed-in', result.user)
  } catch { password.value = ''; error.value = 'Layanan akses belum tersedia. Coba lagi nanti.' }
  finally { busy.value = false }
}
async function signOut() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const response = await fetch('/api/session', { method: 'DELETE', credentials: 'same-origin', cache: 'no-store' })
    if (!response.ok) throw new Error('sign out failed')
    loginId.value = ''
    emit('signed-out')
  } catch { error.value = 'Tidak dapat keluar. Coba lagi.' }
  finally { busy.value = false }
}
</script>

<template>
  <main class="access-gate">
    <div class="access-panel">
      <div class="access-brand">
        <strong class="club-wordmark">NIGHTSHIFT</strong>
        <span>NIGHTSHIFT · PRIVATE ENTRY</span>
      </div>
      <div class="access-content">
        <div class="access-copy">
          <span class="access-kicker">18+ · NIGHTSHIFT / PRIVATE VENUE</span>
          <h1>YOUR NIGHT<br><em>STARTS HERE.</em></h1>
          <p v-if="state !== 'waiting'">Masukkan ID dan password untuk masuk ke ruang pribadimu.</p>
          <p v-else>Halo, {{ user?.displayName }}. Set list pribadimu sedang disiapkan.</p>
        </div>
        <div class="access-card">
          <span class="access-crest" aria-hidden="true">✳</span>
          <template v-if="state === 'checking'">
            <p role="status">Memeriksa akses…</p>
          </template>
          <template v-else-if="state === 'waiting'">
            <span class="access-label">GUEST FILE / {{ user?.role === 'member' ? 'NIGHT CREW' : user?.role }}</span>
            <h2>Set list belum siap.</h2>
            <p>{{ reportError || 'Data recap sedang dibaca dari arsip.' }}</p>
            <button type="button" :disabled="busy" @click="emit('retry-report')">RETRY CHECK ↻</button>
            <button type="button" :disabled="busy" @click="signOut">LEAVE ↗</button>
          </template>
          <form v-else @submit.prevent="signIn">
            <span class="access-label">GUEST LIST / CHECK-IN</span>
            <h2>Claim your entry.</h2>
            <label for="access-id">Guest ID</label>
            <input id="access-id" v-model.trim="loginId" type="text" autocomplete="username" autocapitalize="none" spellcheck="false" required minlength="3" maxlength="32" pattern="[A-Za-z0-9][A-Za-z0-9_-]{2,31}" placeholder="guest-001">
            <label for="access-password">Passcode</label>
            <input id="access-password" v-model="password" type="password" autocomplete="current-password" required maxlength="256">
            <p v-if="error || serviceError" class="access-error" role="alert">{{ error || 'Layanan akses belum tersedia. Coba lagi nanti.' }}</p>
            <button type="submit" :disabled="busy">{{ busy ? 'CHECKING THE LIST…' : 'ENTER THE ROOM ↗' }}</button>
          </form>
          <p v-if="state === 'waiting' && error" class="access-error" role="alert">{{ error }}</p>
        </div>
      </div>
      <div class="access-footer"><span>NO WALK-INS</span><span>AFTER HOURS · PRIVATE ENTRY</span></div>
    </div>
  </main>
</template>

<style scoped>
.access-gate{min-height:100vh;display:grid;place-items:center;padding:clamp(18px,5vw,60px);background:linear-gradient(110deg,#111b17ed,#28362bd9),url('/assets/nightclub/club-poster-bg.png') center/cover;color:#fff0ca;font-family:'DM Sans',sans-serif}
.access-panel{width:min(1100px,100%);padding:clamp(24px,4vw,60px);border:1px solid #b99155;outline:1px solid #7c6743;outline-offset:6px;background:#19271de8;box-shadow:0 18px 60px #0007}
.access-brand{display:flex;align-items:center;gap:20px;border-bottom:1px solid #b99a6966;padding-bottom:18px}.access-brand img{width:clamp(130px,18vw,210px);filter:brightness(0) invert(1) sepia(.25)}
.access-brand span,.access-kicker,.access-label,.access-footer{font:700 10px/1.5 'IBM Plex Mono',monospace;letter-spacing:.08em;color:#dfc38d}
.access-content{display:grid;grid-template-columns:1fr minmax(280px,.85fr);gap:clamp(25px,5vw,70px);align-items:center;padding:clamp(30px,6vh,75px) 0}
.access-copy h1{font:900 clamp(64px,8vw,120px)/.8 'Barlow Condensed',sans-serif;margin:22px 0;letter-spacing:-.02em;text-transform:uppercase}.access-copy h1 em{font-style:normal;color:#f1c778}.access-copy p,.access-card p{font-size:14px;line-height:1.6}
.access-card{position:relative;padding:clamp(24px,3vw,36px);border:2px solid #88603a;outline:1px solid #d4b57a;outline-offset:-7px;background:#f3e5c4;color:#24372a;box-shadow:6px 7px 0 #0c1711}.access-crest{width:46px;position:absolute;top:25px;right:25px}.access-label{color:#6b775e;display:block;padding-right:50px}.access-card h2{font:800 34px/.95 'Barlow Condensed',sans-serif;text-transform:uppercase;margin:18px 0 24px}.access-card form{display:grid;gap:8px}.access-card label{font-size:12px;font-weight:700;margin-top:8px}.access-card input{width:100%;min-height:44px;border:1px solid #9d926f;background:#fff9e9;padding:10px 12px;color:#1b2d20;font:inherit}.access-card input:focus-visible,.access-card button:focus-visible{outline:3px solid #98603b;outline-offset:2px}.access-card button{min-height:46px;margin-top:16px;padding:10px 16px;border:1px solid #1d2b20;background:#a5432e;color:#fff3d7;font:800 16px 'Barlow Condensed',sans-serif;text-transform:uppercase;cursor:pointer}.access-card button:disabled{opacity:.65;cursor:wait}.access-card .access-error{color:#8c291c;font-size:12px;margin:5px 0 0}.access-footer{display:flex;justify-content:space-between;gap:10px;border-top:1px solid #b99a6966;padding-top:16px}
@media(max-width:700px){.access-content{grid-template-columns:1fr;padding:28px 0;gap:20px}.access-copy h1{font-size:clamp(56px,16vw,76px);margin:12px 0}.access-copy p{margin-bottom:0}.access-brand{gap:10px}.access-brand span,.access-kicker,.access-footer{font-size:8px}.access-card h2{font-size:29px;margin:14px 0}.access-panel{padding:22px}}
</style>
