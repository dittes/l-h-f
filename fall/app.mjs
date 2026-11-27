// „Der neunte Anrufer“ — Exit-Game auf Basis von anruf.org.
// Anruf: Trystero (Signaling über Nostr), Medien direkt zwischen den Browsern, wie in ../index.html.
// Spiel: Ein Host arbeitet SCRIPT ab und schickt nach jeder Änderung den ganzen Spielstand an alle.
// Alle anderen zeigen nur an. Legt der Host auf, übernimmt die Person mit der kleinsten ID ab demselben Schritt.

import {joinRoom, selfId} from '../vendor/trystero.mjs'
import qrcode from '../vendor/qrcode.mjs'
import {APP_ID, DEFAULT_RELAYS, TURN, TURN_FALLBACK} from '../config.mjs'
import {CASE, NPCS, PAGES, PUZZLES, PING_NODES, CODES, ENDINGS, SCRIPT} from './story.mjs'

const $ = (s, el = document) => el.querySelector(s)
const h = (tag, attrs = {}, ...kids) => {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') el.className = v
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v)
  }
  for (const k of kids.flat()) if (k != null) el.append(k)
  return el
}
const qs = new URLSearchParams(location.search)
const RELAYS = qs.get('relay') ? [qs.get('relay')] : DEFAULT_RELAYS
const LIMIT = 8
const SPEED = qs.has('fast') ? .1 : 1   // ?fast: Zeiten ×0,1 zum Testen
const store = {
  get: (k, d) => { try { return localStorage.getItem('fall.' + k) ?? d } catch { return d } },
  set: (k, v) => { try { localStorage.setItem('fall.' + k, v) } catch {} }
}
const sess = {
  get: k => { try { return sessionStorage.getItem('fall.' + k) } catch { return null } },
  set: (k, v) => { try { sessionStorage.setItem('fall.' + k, v) } catch {} }
}
const cleanName = s => String(s || '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 24)
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]))
const CODENAMES = ['Falke', 'Nachtfalter', 'Kranich', 'Dohle', 'Uhu', 'Elster', 'Rabe', 'Reiher', 'Sperber', 'Kauz']
const randomSlug = () => {
  const a = ['nacht', 'nebel', 'funk', 'akte', 'spur', 'signal', 'echo', 'schatten']
  const b = ['falke', 'leitung', 'lampe', 'kanal', 'notiz', 'welle', 'zeuge', 'turm']
  const r = n => n[Math.floor(Math.random() * n.length)]
  return `${r(a)}-${r(b)}-${Math.random().toString(36).slice(2, 7)}`
}
let myName = cleanName(store.get('name', '')) || CODENAMES[Math.floor(Math.random() * CODENAMES.length)]

function toast(text, ms = 3200) {
  const t = h('div', {class: 'toast'}, text)
  $('#toasts').append(t)
  setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400) }, ms)
}
function fmtClock(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
const norm = s => String(s).toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '')
async function sha(s) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('fall0:' + s))
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('')
}
const fill = text => text.replace(/\{me\}/g, myName)
  .replace(/\{time\}/g, new Date().toLocaleTimeString('de-DE', {hour: '2-digit', minute: '2-digit'}) + ' Uhr')

function qrSvg(text) {
  const q = qrcode(0, 'M'); q.addData(text); q.make()
  const n = q.getModuleCount(); let d = ''
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`
  return `<svg viewBox="-2 -2 ${n + 4} ${n + 4}" shape-rendering="crispEdges"><rect x="-2" y="-2" width="${n + 4}" height="${n + 4}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`
}

/* =================== Töne (synthetisch, keine Dateien) =================== */
let actx = null
function audio() {
  try { actx ??= new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume() } catch {}
  return actx
}
function tone(freq, t0, dur, type = 'sine', vol = .12) {
  const a = audio(); if (!a) return
  const o = a.createOscillator(), g = a.createGain()
  o.type = type; o.frequency.value = freq
  g.gain.setValueAtTime(0, a.currentTime + t0)
  g.gain.linearRampToValueAtTime(vol, a.currentTime + t0 + .02)
  g.gain.exponentialRampToValueAtTime(.0001, a.currentTime + t0 + dur)
  o.connect(g).connect(a.destination); o.start(a.currentTime + t0); o.stop(a.currentTime + t0 + dur + .05)
}
function noise(dur, vol = .25, freq = 1800) {
  const a = audio(); if (!a) return
  const buf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate), d = buf.getChannelData(0)
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (Math.random() < .3 ? 1 : .2)
  const s = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain()
  s.buffer = buf; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = .7; g.gain.value = vol
  s.connect(f).connect(g).connect(a.destination); s.start()
}
const SFX = {
  join: () => { tone(523, 0, .25); tone(659, .1, .25); tone(784, .2, .4) },
  leave: () => { tone(659, 0, .25); tone(440, .12, .45) },
  knock: () => { [0, .18, .5].forEach(t => tone(90, t, .12, 'triangle', .5)) },
  ring: () => { for (let i = 0; i < 4; i++) { tone(880, i * .25, .1, 'square', .05); tone(1100, i * .25 + .08, .1, 'square', .05) } },
  glitch: () => { noise(.5, .35, 1200); tone(55, 0, .6, 'sawtooth', .08) },
  page: () => tone(1320, 0, .12, 'sine', .06),
  right: () => { tone(660, 0, .15); tone(990, .12, .35) },
  wrong: () => tone(140, 0, .35, 'square', .07),
  end: () => { tone(392, 0, .6); tone(494, .2, .6); tone(587, .4, 1.2) }
}

/* =================== Sprachausgabe (nur lokale Stimmen) =================== */
// Online-Stimmen (z. B. „Google Deutsch“ in Chrome) schicken den Text an einen Server. Deshalb nur localService.
let voiceOn = store.get('voice', '1') === '1'
let deVoice = null
function pickVoice() {
  const vs = speechSynthesis?.getVoices?.() || []
  deVoice = vs.find(v => v.localService && v.lang?.toLowerCase().startsWith('de')) || null
}
if ('speechSynthesis' in window) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice }
function speak(npc, text) {
  if (!('speechSynthesis' in window)) return
  speechSynthesis.cancel()
  if (!voiceOn || !deVoice) return
  const u = new SpeechSynthesisUtterance(text)
  u.voice = deVoice; u.lang = deVoice.lang
  const v = NPCS[npc]?.voice || {}
  u.pitch = v.pitch ?? 1; u.rate = v.rate ?? 1
  speechSynthesis.speak(u)
}
const sayDuration = (npc, text) => SPEED * (1100 + text.length * 62 / (NPCS[npc]?.voice?.rate || 1))

/* =================== Startseite =================== */
let slug = (location.hash.slice(1) || '').replace(/[^a-z0-9-]/gi, '').toLowerCase()
function setupHome() {
  $('#nameIn').value = myName
  const invited = !!slug
  document.body.dataset.invited = invited ? '1' : ''
  $('#goBtn').textContent = invited ? 'Dem Anruf beitreten' : 'Neuen Fall eröffnen'
  $('#homeLead').textContent = invited
    ? 'Du wurdest zur Nachtschicht gerufen. Jemand braucht deine Hilfe. Jetzt.'
    : 'Ein Exit-Game im Videoanruf. Für 2 bis 4 Personen, etwa 30 Minuten. Ohne Konto, ohne App, direkt im Browser.'
  $('#goBtn').addEventListener('click', () => {
    myName = cleanName($('#nameIn').value) || myName; store.set('name', myName)
    audio()
    if (!slug) { slug = randomSlug(); sess.set('host.' + slug, '1'); history.replaceState(null, '', '#' + slug) }
    enter()
  })
  $('#codeForm').addEventListener('submit', async e => {
    e.preventDefault()
    const k = CODES[await sha(norm($('#codeIn').value))]
    if (!k) { $('#codeOut').textContent = 'Dieser Code öffnet keine Akte.'; return }
    $('#codeOut').innerHTML = `<b>${esc(ENDINGS[k].title)}</b><br>${esc(ENDINGS[k].epilog)}`
  })
}
window.addEventListener('hashchange', () => location.reload())

/* =================== Anruf =================== */
const R = {room: null, stream: null, peers: new Map(), mic: true, cam: true, snap: null}
const peerOf = id => {
  let p = R.peers.get(id)
  if (!p) {
    p = {id, name: '…', mic: true, cam: false, host: false, joinedAt: Date.now()}
    p.tile = makeTile(p)
    R.peers.set(id, p)
    layout()
  }
  return p
}
let iceCache = null
async function getTurn() {
  if (iceCache) return iceCache
  if (TURN.apiKey && TURN.domain && !qs.get('relay')) {
    try {
      const res = await fetch(`https://${TURN.domain}/api/v1/turn/credentials?apiKey=${encodeURIComponent(TURN.apiKey)}`, {signal: AbortSignal.timeout?.(4000)})
      if (!res.ok) throw 0
      const list = await res.json()
      const turn = (Array.isArray(list) ? list : []).filter(s => [].concat(s.urls).some(u => /^turns?:/.test(u)))
      if (turn.length) return (iceCache = turn)
    } catch {}
  }
  return TURN_FALLBACK.length ? TURN_FALLBACK : null
}
async function getMedia() {
  if (qs.has('nomedia') || !navigator.mediaDevices?.getUserMedia) return new MediaStream()
  const audioC = {echoCancellation: true, noiseSuppression: true, autoGainControl: true}
  const videoC = {width: {ideal: 640}, height: {ideal: 480}, frameRate: {ideal: 24, max: 30}, facingMode: 'user'}
  try { return await navigator.mediaDevices.getUserMedia({audio: audioC, video: videoC}) } catch {}
  try { return await navigator.mediaDevices.getUserMedia({audio: audioC}) } catch {}
  toast('Ohne Kamera und Mikrofon. Du kannst trotzdem mitspielen und im Chat schreiben.', 5000)
  return new MediaStream()
}

async function enter() {
  document.body.dataset.view = 'room'
  const [stream, turn] = await Promise.all([getMedia(), getTurn()])
  R.stream = stream
  R.mic = stream.getAudioTracks().length > 0
  R.cam = stream.getVideoTracks().length > 0
  R.self = {id: selfId, name: myName, self: true}
  R.self.tile = makeTile(R.self)
  setVideo(R.self, stream)
  syncDock(); layout()

  const room = joinRoom({appId: APP_ID, relayConfig: {urls: RELAYS, warnOnRelayFailure: false}, turnConfig: turn || []}, 'fall/' + slug, {
    onJoinError: d => console.warn('fall: join error', d)
  })
  R.room = room
  R.meta = room.makeAction('meta')
  R.game = room.makeAction('game')
  R.chat = room.makeAction('chat')
  R.meta.onMessage = (d, {peerId}) => {
    if (!d || typeof d !== 'object') return
    const p = peerOf(peerId)
    const n = cleanName(d.n) || 'Gast'
    if (p.name === '…') { toast(`${n} ist in der Leitung`); sysMsg(`${n} ist dazugekommen`) }
    p.name = n; p.mic = !!d.mic; p.cam = !!d.cam; p.host = !!d.host
    updateTile(p)
    G.onPeerMeta?.(p)
    renderLobby(); if (G.state) G.render()
  }
  R.game.onMessage = (d, {peerId}) => G.onMessage(d, peerId)
  R.chat.onMessage = (d, {peerId}) => {
    if (typeof d?.t !== 'string') return
    const t = d.t.slice(0, 500).trim(); if (!t) return
    addMsg(peerOf(peerId).name, t, false)
  }
  room.onPeerJoin = id => {
    const p = peerOf(id)
    if (R.peers.size >= LIMIT) toast('Die Leitung ist voll (max. 8).')
    if (R.stream.getTracks().length) room.addStream(R.stream, {target: id})
    sendMeta(id)
    G.onPeerJoin(p)
    SFX.join(); renderLobby()
  }
  room.onPeerLeave = id => {
    const p = R.peers.get(id); if (!p) return
    R.peers.delete(id)
    p.tile.classList.add('out'); setTimeout(() => { p.tile.remove(); layout() }, 350)
    if (p.name !== '…') { toast(`${p.name} hat aufgelegt`); sysMsg(`${p.name} hat aufgelegt`) }
    SFX.leave()
    G.onPeerLeave(id)
    renderLobby()
  }
  room.onPeerStream = (s, id) => { const p = peerOf(id); setVideo(p, s) }
  G.init()
}
function sendMeta(target) {
  try { R.meta?.send({n: myName, mic: R.mic, cam: R.cam, host: G.isHost()}, target ? {target} : undefined)?.catch?.(() => {}) } catch {}
}
function players() {
  // Alle echten Personen im Anruf, sortiert nach ID (für Rollen und Host-Wahl gleich auf allen Geräten)
  return [selfId, ...[...R.peers.values()].filter(p => p.name !== '…').map(p => p.id)].sort()
}
const nameOf = id => id === selfId ? myName : (R.peers.get(id)?.name || 'Gast')
const micOf = id => id === selfId ? R.mic : !!R.peers.get(id)?.mic

/* ---- Kacheln ---- */
const STAGE = () => $('#stage')
function makeTile(p) {
  const t = h('div', {class: 'tile' + (p.self ? ' me' : '') + (p.npc ? ' npc look-' + p.look : '')},
    h('div', {class: 'face'}, h('span', {class: 'ini'}, (p.ini || p.name || '?').slice(0, 2).toUpperCase())),
    p.npc ? h('canvas', {class: 'static', width: 160, height: 90}) : h('video', {autoplay: true, playsinline: true, muted: p.self || false}),
    h('div', {class: 'label'}, h('span', {class: 'nm'}, p.self ? `${p.name} (du)` : p.name), h('span', {class: 'role'}), h('span', {class: 'mut', title: 'stumm'}, '🔇')),
    p.npc ? h('div', {class: 'sub2'}, p.sub || '') : null
  )
  STAGE().append(t)
  requestAnimationFrame(() => t.classList.add('in'))
  return t
}
function setVideo(p, stream) {
  const v = $('video', p.tile); if (!v) return
  v.srcObject = stream
  if (p.self) v.muted = true
  v.play?.().catch(() => {})
  p.stream = stream
  updateTile(p)
}
function updateTile(p) {
  const t = p.tile; if (!t) return
  if (!p.self) $('.nm', t).textContent = p.name
  $('.ini', t).textContent = (p.name || '?').slice(0, 1).toUpperCase()
  const hasCam = p.self ? R.cam : p.cam && p.stream?.getVideoTracks().length
  t.classList.toggle('nocam', !hasCam)
  t.classList.toggle('muted', p.self ? !R.mic : !p.mic)
  const role = G.state?.roles?.[p.self ? selfId : p.id]
  $('.role', t).textContent = role ? (role === 'beide' ? 'Forensik + Archiv' : CASE.roles[role].name) : ''
}
function layout() {
  const n = STAGE().querySelectorAll('.tile:not(.out)').length
  const cols = n <= 1 ? 1 : n <= 4 ? 2 : 3
  STAGE().style.setProperty('--cols', innerWidth < 640 && n > 1 ? Math.min(cols, 2) : cols)
}
addEventListener('resize', layout)

/* ---- Dock ---- */
function syncDock() {
  $('#micBtn').setAttribute('aria-pressed', !R.mic)
  $('#micBtn .lb').textContent = R.mic ? 'Mikro an' : 'Stumm'
  $('#camBtn').setAttribute('aria-pressed', !R.cam)
  $('#camBtn .lb').textContent = R.cam ? 'Kamera an' : 'Kamera aus'
  $('#voiceBtn').setAttribute('aria-pressed', !voiceOn)
  $('#voiceBtn .lb').textContent = voiceOn ? 'Stimmen an' : 'Nur Untertitel'
  updateTile(R.self)
}
function setMic(on) {
  const tr = R.stream.getAudioTracks()
  if (on && !tr.length) { toast('Kein Mikrofon verfügbar.'); return }
  R.mic = on; tr.forEach(t => t.enabled = on); syncDock(); sendMeta(); G.onPeerMeta?.()
}
function setCam(on) {
  const tr = R.stream.getVideoTracks()
  if (on && !tr.length) { toast('Keine Kamera verfügbar.'); return }
  R.cam = on; tr.forEach(t => t.enabled = on); syncDock(); sendMeta()
}

/* ---- Chat ---- */
function addMsg(who, text, mine) {
  const m = h('div', {class: 'msg' + (mine ? ' mine' : '')}, h('b', {}, who), ' ', text)
  $('#msgs').append(m); $('#msgs').scrollTop = 1e9
  if (!mine && !document.body.classList.contains('chat-open')) { $('#chatBtn').classList.add('dot'); SFX.page() }
}
function sysMsg(text) { $('#msgs').append(h('div', {class: 'msg sys'}, text)); $('#msgs').scrollTop = 1e9 }

/* =================== Spiel =================== */
const G = {
  state: null,      // letzter Spielstand (vom Host)
  rt: {},           // Laufzeitdaten des aktuellen Schritts (nur beim Host)
  seen: {sub: 0, fx: 0, pages: new Set()},
  npcTiles: new Map(),
  timer: 0,

  isHost() { return this.state?.host === selfId },
  init() {
    if (sess.get('host.' + slug)) this.state = this.fresh()
    else {
      // Gast: Warten auf den Spielstand. Ist nach 6 s niemand da, kann man den Fall selbst eröffnen.
      setTimeout(() => { this.waitedLong = true; if (!this.state) renderLobby() }, 6000)
    }
    this.render(); renderLobby()
    clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 200)
    sendMeta()
  },
  fresh() {
    return {v: 1, phase: 'lobby', host: selfId, step: 0, stepAt: 0, roles: {}, names: {}, npcs: [], sub: null,
      pages: [], puzzle: null, solved: [], hints: {}, knock: null, voteOpen: false, votes: {}, ending: null,
      fxN: 0, fxq: [], startedAt: 0, endedAt: 0, waitMuted: false, tries: []}
  },
  claimHost() {
    this.state = this.state ? {...this.state, host: selfId} : this.fresh()
    sess.set('host.' + slug, '1')
    this.rt = {}
    this.commit()
    sendMeta()
  },
  commit() {
    this.state.v++
    this.render()
    try { R.game.send({t: 'state', s: this.state})?.catch?.(() => {}) } catch {}
  },
  send(msg) {
    if (this.isHost()) this.onMessage(msg, selfId)
    else try { R.game.send(msg, {target: this.state?.host})?.catch?.(() => {}) } catch {}
  },
  onPeerJoin(p) {
    if (this.isHost()) setTimeout(() => { try { R.game.send({t: 'state', s: this.state}, {target: p.id}) } catch {} }, 300)
  },
  onPeerMeta(p) {
    if (!this.isHost() || !p) return
    const s = this.state
    if (s.phase === 'play' && !s.roles[p.id]) { this.assignRoles(); this.commit() }
    else if (s.names[p.id] !== p.name) { s.names[p.id] = p.name; this.commit() }
  },
  onPeerLeave(id) {
    const s = this.state; if (!s) return
    if (s.host === id) {
      // Host weg: Wer jetzt die kleinste ID hat, macht ab demselben Schritt weiter.
      const next = players()[0]
      if (next === selfId) { this.claimHost(); toast('Die Einsatzleitung hat aufgelegt. Du leitest jetzt den Einsatz.', 4500) }
    } else if (this.isHost() && s.voteOpen) this.commit()
  },
  onMessage(d, from) {
    if (!d || typeof d !== 'object') return
    if (d.t === 'state') {
      const s = d.s; if (!s || typeof s !== 'object') return
      // Nur vom Host annehmen; bei Konflikt gewinnt der neuere Stand bzw. die kleinere Host-ID
      if (s.host !== from) return
      const cur = this.state
      if (cur && cur.host === selfId && from !== selfId) {
        if (cur.phase !== 'lobby' && s.phase === 'lobby') return
        if (cur.phase === s.phase && from > selfId) return
        sess.set('host.' + slug, '')
      }
      if (cur && cur.host === from && s.v <= cur.v) return
      this.state = s; this.render(); renderLobby(); sendMeta()
      return
    }
    if (!this.isHost()) return
    const s = this.state
    if (d.t === 'start' && s.phase === 'lobby') {
      s.phase = 'play'; s.startedAt = Date.now(); s.step = 0; s.stepAt = Date.now(); this.rt = {}
      this.assignRoles(); this.commit()
    } else if (d.t === 'answer' && s.puzzle && s.puzzle === d.p && typeof d.a === 'string') {
      const a = d.a.slice(0, 60)
      sha(norm(a)).then(hash => {
        if (this.state.puzzle !== d.p) return
        const ok = PUZZLES[d.p].hash.includes(hash)
        if (ok && !s.solved.includes(d.p)) s.solved.push(d.p)
        this.fx(ok ? 'right' : 'wrong')
        s.tries = [...s.tries.slice(-4), {by: nameOf(from), a, ok}]
        this.commit()
      })
    } else if (d.t === 'hint' && s.puzzle === d.p) {
      const n = s.hints[d.p] || 0
      if (n < PUZZLES[d.p].hints.length) { s.hints[d.p] = n + 1; this.commit() }
    } else if (d.t === 'admit' && s.knock) {
      this.rt.admitted = true
    } else if (d.t === 'deny' && s.knock) {
      s.knock = null; this.rt.retryAt = Date.now() + 7000; this.commit()
    } else if (d.t === 'vote' && s.voteOpen && ENDINGS[d.v]) {
      s.votes[from] = d.v; this.commit()
    } else if (d.t === 'restart') {
      this.state = {...this.fresh(), v: s.v + 1, fxN: s.fxN, subN: s.subN}; this.rt = {}; this.commit()
    }
  },
  assignRoles() {
    const s = this.state, ids = players()
    s.names = Object.fromEntries(ids.map(id => [id, nameOf(id)]))
    if (ids.length === 1) { s.roles = {[ids[0]]: 'beide'}; return }
    // Bestehende Rollen behalten, neue Personen auf die seltenere Rolle
    const roles = {}
    for (const id of ids) if (s.roles[id] && s.roles[id] !== 'beide') roles[id] = s.roles[id]
    for (const id of ids) if (!roles[id]) {
      const f = Object.values(roles).filter(r => r === 'forensik').length
      const a = Object.values(roles).filter(r => r === 'archiv').length
      roles[id] = f <= a ? 'forensik' : 'archiv'
    }
    s.roles = roles
  },
  fx(kind) { const s = this.state; s.fxN++; s.fxq = [...s.fxq.slice(-5), {n: s.fxN, kind}] },
  next() { this.state.step++; this.state.stepAt = Date.now(); this.rt = {} },
  say(npc, text) {
    const s = this.state
    s.subN = (s.subN || 0) + 1
    s.sub = {id: s.subN, npc, text}
    this.rt.until = Date.now() + sayDuration(npc, text)
  },
  allMuted() { return players().every(id => !micOf(id)) },

  // Host: aktuellen Schritt abarbeiten
  tick() {
    this.paintLive()
    const s = this.state
    if (!s || !this.isHost() || s.phase !== 'play') return
    const before = JSON.stringify(s)
    // Sofortige Schritte (join, unlock, …) in einem Durchlauf abarbeiten, auch wenn der Browser den Timer drosselt
    for (let guard = 0; guard < 30 && this.step1(s); guard++);
    if (JSON.stringify(s) !== before) this.commit()
  },
  step1(s) {
    const now = Date.now(), st = SCRIPT[s.step], rt = this.rt, at = s.step
    if (!st) return false
    const [kind, a, b] = st
    switch (kind) {
      case 'wait': if (now - s.stepAt >= a * SPEED) this.next(); break
      case 'snap': this.fx('snap'); this.next(); break
      case 'join': if (!s.npcs.includes(a)) s.npcs.push(a); this.fx('join'); this.next(); break
      case 'leave': s.npcs = s.npcs.filter(n => n !== a); s.sub = null; this.fx('leave'); this.next(); break
      case 'fx': this.fx(a); this.next(); break
      case 'unlock': if (!s.pages.includes(a)) s.pages.push(a); this.next(); break
      case 'puzzle': s.puzzle = a; this.next(); break
      case 'say':
        if (!rt.said) { rt.said = true; this.say(a, b) }
        else if (now > rt.until) this.next()
        break
      case 'solved':
        if (s.solved.includes(a)) { s.puzzle = null; s.sub = null; this.next(); break }
        if (b?.every && now - (rt.lastT || s.stepAt) > b.every * SPEED && (!rt.until || now > rt.until)) {
          rt.lastT = now; rt.ti = (rt.ti || 0)
          this.say(s.npcs.includes('neun') ? 'neun' : s.npcs[0], b.taunts[rt.ti++ % b.taunts.length])
        }
        break
      case 'knock':
        if (rt.admitted) { s.knock = null; this.next(); break }
        if (!s.knock && (!rt.retryAt || now > rt.retryAt)) { s.knock = a; this.fx('knock') }
        break
      case 'mutedSay': {
        const quiet = this.allMuted()
        s.waitMuted = !quiet
        if (quiet) {
          if (!rt.said) { rt.said = true; rt.warned = false; this.say(a, b) }
          else if (now > rt.until) { s.waitMuted = false; this.next() }
        } else if (rt.said && !rt.warned) {
          // Jemand hat mittendrin das Mikro angemacht: Möwe bricht ab und fängt nach der Stille neu an
          rt.said = false; rt.warned = true
          this.say(a, 'Jemand hört mit. Mikrofone aus.'); rt.until = 0
        }
        break
      }
      case 'vote': {
        s.voteOpen = true
        const ids = players(), votes = ids.map(id => s.votes[id]).filter(Boolean)
        if (votes.length >= ids.length) {
          const c = {licht: 0, still: 0}; votes.forEach(v => c[v]++)
          s.ending = c.licht > c.still ? 'licht' : c.still > c.licht ? 'still' : (s.votes[s.host] || 'licht')
          s.voteOpen = false; this.next()
        }
        break
      }
      case 'ending':
        s.phase = 'end'; s.endedAt = now; s.npcs = []; s.puzzle = null
        s.subN = (s.subN || 0) + 1
        s.sub = {id: s.subN, npc: null, text: ENDINGS[s.ending].text}
        this.fx('end'); this.next()
        break
    }
    return s.step !== at
  },

  /* ---- Anzeige: läuft auf allen Geräten aus dem Spielstand ---- */
  render() {
    const s = this.state
    document.body.dataset.phase = s?.phase || 'wait'
    if (!s) return
    const role = s.roles[selfId]
    document.body.dataset.role = role || ''
    $('#roleChip').textContent = role ? (role === 'beide' ? 'Forensik + Archiv' : CASE.roles[role].name) : 'Lobby'
    // NPC-Kacheln
    for (const [id, t] of this.npcTiles) if (!s.npcs.includes(id)) {
      this.npcTiles.delete(id); t.classList.add('out'); setTimeout(() => { t.remove(); layout() }, 350)
    }
    for (const id of s.npcs) if (!this.npcTiles.has(id)) {
      const n = NPCS[id]
      const t = makeTile({npc: true, name: n.name, ini: n.ini, look: n.look, sub: n.sub})
      t.dataset.npc = id
      if (id === 'neun') t.append(h('button', {class: 'info', title: 'Verbindungsdetails', onclick: () => t.classList.toggle('show-net')}, 'i'), h('div', {class: 'net'}))
      this.npcTiles.set(id, t)
    }
    layout()
    // Untertitel
    if (s.sub && s.sub.id !== this.seen.sub) {
      this.seen.sub = s.sub.id
      const text = fill(s.sub.text)
      const who = s.sub.npc ? NPCS[s.sub.npc].name : CASE.file
      $('#subs').replaceChildren(h('b', {}, who + ': '), text)
      $('#subs').classList.add('on')
      if (s.sub.npc) {
        speak(s.sub.npc, text)
        const t = this.npcTiles.get(s.sub.npc)
        if (t) { t.classList.add('speaking'); clearTimeout(t._sp); t._sp = setTimeout(() => t.classList.remove('speaking'), sayDuration(s.sub.npc, text)) }
      }
    } else if (!s.sub) $('#subs').classList.remove('on')
    // Effekte
    // Effekte: alle neuen abspielen (wer später dazukommt, bekommt keine alten)
    if (!this.seen.init) { this.seen.init = true; if (s.phase !== 'lobby') this.seen.fx = s.fxN }
    for (const f of s.fxq || []) if (f.n > this.seen.fx) this.playFx(f.kind)
    this.seen.fx = Math.max(this.seen.fx, s.fxN)
    renderDossier(s, role)
    renderPuzzle(s)
    renderKnock(s)
    renderVote(s)
    $('#muteWait').hidden = !s.waitMuted
    if (s.waitMuted) $('#muteWait b').textContent = `${players().filter(id => !micOf(id)).length}/${players().length} stumm`
    for (const p of [R.self, ...R.peers.values()]) updateTile(p)
    if (s.phase === 'end') renderEnd(s)
    else { $('#end').hidden = true; $('#end').dataset.done = '' }
    if (!s.pages.length) G.seen.pages.clear()
  },
  playFx(kind) {
    if (kind === 'snap') { takeSnap(); return }
    if (kind === 'mirror') { showMirror(); return }
    if (kind === 'glitch') { document.body.classList.remove('glitch'); void document.body.offsetWidth; document.body.classList.add('glitch'); setTimeout(() => document.body.classList.remove('glitch'), 900) }
    SFX[kind]?.()
  },
  // Live-Anzeigen: Statik auf NPC-Kacheln, Ping-Werte für die Forensik, Uhr
  paintLive() {
    const s = this.state
    if (s?.startedAt) $('#clock').textContent = fmtClock((s.endedAt || Date.now()) - s.startedAt)
    for (const t of this.npcTiles.values()) {
      const c = $('canvas', t); if (!c || document.hidden) continue
      const x = c.getContext('2d'), img = x.createImageData(c.width, c.height), dd = img.data
      const k = t.classList.contains('look-void') ? 60 : t.classList.contains('look-calm') ? 26 : 90
      for (let i = 0; i < dd.length; i += 4) { const v = Math.random() * k; dd[i] = dd[i + 1] = dd[i + 2] = v; dd[i + 3] = 255 }
      x.putImageData(img, 0, 0)
    }
    const net = $('.tile[data-npc=neun] .net')
    if (net && (!this._pingAt || Date.now() - this._pingAt > 800)) {
      this._pingAt = Date.now()
      const role = s?.roles[selfId]
      if (role !== 'forensik' && role !== 'beide') net.innerHTML = '<p>Messdaten verschlüsselt. Nur die Forensik kann sie lesen.</p>'
      else {
        this._hist ??= PING_NODES.map(() => [])
        net.innerHTML = '<p class="mono">Laufzeit zu den Knoten</p>' + PING_NODES.map(([name, min], i) => {
          const v = min + (Math.random() < .22 ? 0 : .3 + Math.random() * Math.random() * 5)
          const hist = this._hist[i]; hist.push(v); if (hist.length > 8) hist.shift()
          return `<div class="row"><span>${name}</span><b>${v.toFixed(1).replace('.', ',')} ms</b><i>${hist.slice(0, -1).map(x => x.toFixed(1).replace('.', ',')).join(' · ')}</i></div>`
        }).join('')
      }
    }
  }
}

/* ---- Kamera-Schnappschuss (bleibt im Browser) ---- */
function takeSnap() {
  const v = $('video', R.self.tile)
  if (!R.cam || !v?.videoWidth) return
  const c = document.createElement('canvas'); c.width = 320; c.height = Math.round(320 * v.videoHeight / v.videoWidth)
  const x = c.getContext('2d'); x.translate(c.width, 0); x.scale(-1, 1); x.drawImage(v, 0, 0, c.width, c.height)
  R.snap = c.toDataURL('image/jpeg', .7)
}
function showMirror() {
  SFX.glitch()
  const t = $('.tile[data-npc=neun]'); if (!t || !R.snap) return
  const img = h('img', {class: 'mirror', src: R.snap, alt: ''})
  t.append(img); setTimeout(() => img.remove(), 3200)
}

/* ---- Lobby ---- */
const inviteText = link => `Ich brauche deine Hilfe. Heute Nacht, nur wir, per Videoanruf. Sag niemandem davon.\n${link}`
function renderLobby() {
  const s = G.state, el = $('#lobby')
  const link = location.origin + location.pathname + '#' + slug
  $('#lobbyLink').textContent = link.replace(/^https?:\/\//, '')
  if ($('#lobbyQr').dataset.for !== link) { $('#lobbyQr').innerHTML = qrSvg(link); $('#lobbyQr').dataset.for = link }
  const ids = players()
  $('#lobbyPlayers').replaceChildren(...ids.map(id => h('li', {}, nameOf(id), id === selfId ? ' (du)' : '', s?.host === id ? h('small', {}, ' · Einsatzleitung') : '')))
  const host = G.isHost()
  $('#startBtn').hidden = !host
  $('#claimBtn').hidden = host || !!s || !G.waitedLong
  $('#lobbyWait').textContent = host ? (ids.length < 2
    ? 'Allein? Öffne den Link auf deinem Handy als zweites Gerät, oder starte allein mit beiden Akten.'
    : `${ids.length} in der Leitung. Ihr bekommt verschiedene Akten. Redet miteinander.`)
    : s ? 'Warte, bis die Einsatzleitung die Schicht beginnt …' : 'Verbinde mit der Leitung …'
  $('#startBtn').textContent = ids.length < 2 ? 'Allein beginnen' : 'Schicht beginnen'
  el.hidden = s && s.phase !== 'lobby'
}

/* ---- Akte ---- */
function renderDossier(s, role) {
  const vis = s.pages.filter(id => { const r = PAGES[id].role; return !r || role === 'beide' || r === role })
  const tabs = $('#tabs')
  const fresh = vis.filter(id => !G.seen.pages.has(id))
  if (fresh.length) {
    fresh.forEach(id => G.seen.pages.add(id))
    $('#akteBtn').classList.add('dot')
    if (G.seen.fx) { SFX.page(); toast(`Neu in deiner Akte: ${fresh.map(id => PAGES[id].title).join(', ')}`) }
    if (!G.activePage || !vis.includes(G.activePage)) G.activePage = fresh[0]
  }
  if (tabs.dataset.k !== vis.join() + '|' + G.activePage) {
    tabs.dataset.k = vis.join() + '|' + G.activePage
    tabs.replaceChildren(...vis.map(id => h('button', {class: 'tab', 'aria-selected': id === G.activePage,
      onclick: () => { G.activePage = id; renderDossier(G.state, G.state.roles[selfId]) }}, PAGES[id].title)))
    $('#page').innerHTML = G.activePage ? PAGES[G.activePage].html : '<p class="note">Noch keine Unterlagen. Warte auf die Einsatzleitung.</p>'
  }
}
function renderPuzzle(s) {
  const box = $('#puzzle'), p = s.puzzle && PUZZLES[s.puzzle]
  box.hidden = !p
  if (!p) { box.dataset.id = ''; return }
  if (box.dataset.id !== s.puzzle) {
    box.dataset.id = s.puzzle
    $('#pq').textContent = p.q; $('#pa').placeholder = p.ph; $('#pa').value = ''
    document.body.classList.add('akte-open')
  }
  const n = s.hints[s.puzzle] || 0
  $('#hints').replaceChildren(...p.hints.slice(0, n).map((x, i) => h('li', {}, h('b', {}, `Hinweis ${i + 1}: `), x)))
  $('#hintBtn').hidden = n >= p.hints.length
  $('#tries').replaceChildren(...s.tries.slice(-3).map(t => h('li', {class: t.ok ? 'ok' : ''}, `${t.by}: „${t.a}“ ${t.ok ? '✓' : '✗'}`)))
}
function renderKnock(s) {
  const k = $('#knock')
  k.hidden = !s.knock
  if (s.knock) $('#knockText').textContent = `${NPCS[s.knock].name} klopft an und möchte in den Anruf.`
}
function renderVote(s) {
  const v = $('#vote')
  v.hidden = !s.voteOpen
  if (!s.voteOpen) return
  const mine = s.votes[selfId]
  v.querySelectorAll('[data-v]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === mine))
  const ids = players()
  $('#voteCount').textContent = `${ids.filter(id => s.votes[id]).length} von ${ids.length} haben entschieden`
}

/* ---- Abschluss & Teilen ---- */
function renderEnd(s) {
  const e = ENDINGS[s.ending]; if (!e) return
  const box = $('#end')
  if (box.dataset.done === String(s.endedAt)) return
  box.dataset.done = String(s.endedAt)
  box.hidden = false
  $('#endTitle').textContent = e.title
  $('#endText').textContent = e.text
  const team = Object.values(s.names)
  const time = fmtClock(s.endedAt - s.startedAt)
  const canvas = drawFile({team, time, code: e.code})
  const img = $('#endImg'); img.src = canvas.toDataURL('image/png')
  const text = `Akte ${CASE.file} geschlossen. ${time} Minuten. Wir wissen jetzt, wer der neunte Anrufer ist. Ihr nicht.\n${location.origin + location.pathname}\n#DerNeunteAnrufer`
  $('#shareBtn').onclick = async () => {
    const blob = await new Promise(r => canvas.toBlob(r, 'image/png'))
    const file = new File([blob], 'akte-0-ns-1411.png', {type: 'image/png'})
    if (navigator.canShare?.({files: [file]})) { try { await navigator.share({files: [file], text}) } catch {} }
    else downloadBlob(blob)
  }
  $('#saveBtn').onclick = () => canvas.toBlob(downloadBlob, 'image/png')
  $('#copyBtn').onclick = () => navigator.clipboard?.writeText(text).then(() => toast('Text kopiert'), () => toast('Kopieren ging nicht.'))
}
function downloadBlob(blob) {
  const a = h('a', {href: URL.createObjectURL(blob), download: 'akte-0-ns-1411.png'}); a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
// Geschwärzte Akte als Bild (1080 × 1350). Verrät nichts über die Lösung, nur der Code öffnet den Epilog.
function drawFile({team, time, code}) {
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H
  const x = c.getContext('2d')
  const mono = 'ui-monospace, "SF Mono", Menlo, Consolas, monospace'
  const sans = 'ui-sans-serif, -apple-system, "Segoe UI", Roboto, Arial, sans-serif'
  x.fillStyle = '#e9e3d4'; x.fillRect(0, 0, W, H)
  for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(80,60,30,${Math.random() * .05})`; x.fillRect(Math.random() * W, Math.random() * H, 2, 2) }
  x.fillStyle = '#1a1814'
  x.font = `600 30px ${mono}`; x.fillText('DEZERNAT 0 · DIGITALE ERMITTLUNGEN', 80, 120)
  x.font = `500 26px ${mono}`; x.fillStyle = '#5b554a'; x.fillText(CASE.file + ' · ' + CASE.title.toUpperCase(), 80, 165)
  x.strokeStyle = '#1a1814'; x.lineWidth = 3; x.beginPath(); x.moveTo(80, 195); x.lineTo(W - 80, 195); x.stroke()
  x.fillStyle = '#1a1814'; x.font = `800 92px ${sans}`; x.fillText('Der neunte', 80, 330); x.fillText('Anrufer', 80, 430)
  x.font = `500 30px ${mono}`
  const rows = [['STATUS', 'GELÖST'], ['DAUER', time + ' MIN'], ['TEAM', team.join(', ').toUpperCase().slice(0, 40)], ['VERBLEIB L. B.', null], ['TEILNEHMER 9', null], ['AUSGANG', null]]
  rows.forEach(([k, v], i) => {
    const y = 540 + i * 74
    x.fillStyle = '#5b554a'; x.fillText(k, 80, y)
    if (v) { x.fillStyle = '#1a1814'; x.fillText(v, 420, y) }
    else { x.fillStyle = '#111'; x.fillRect(420, y - 30, 360 + ((i * 97) % 200), 40) }
  })
  x.fillStyle = '#1a1814'; x.font = `400 28px ${sans}`
  ;['Die Aufnahme vom 14.11.2023 enthält neun Stimmen.', 'Eine davon war nie eingeladen.'].forEach((l, i) => x.fillText(l, 80, 1030 + i * 42))
  for (let i = 0; i < 2; i++) { x.fillStyle = '#111'; x.fillRect(80, 1110 + i * 42 - 28, 600 - i * 170, 34) }
  // Stempel
  x.save(); x.translate(820, 360); x.rotate(-.22)
  x.strokeStyle = 'rgba(190,30,30,.85)'; x.fillStyle = 'rgba(190,30,30,.85)'; x.lineWidth = 7
  x.strokeRect(-170, -62, 340, 124); x.font = `800 50px ${mono}`; x.textAlign = 'center'; x.fillText('VERTRAULICH', 0, 18)
  x.restore()
  x.fillStyle = '#1a1814'; x.font = `600 30px ${mono}`
  x.fillText('FREIGABECODE: ' + code, 80, 1225)
  x.fillStyle = '#5b554a'; x.font = `500 26px ${mono}`
  x.fillText('anruf.org/fall · Code eingeben, Akte öffnen', 80, 1275)
  return c
}

/* =================== Bedienung =================== */
function bind() {
  $('#micBtn').onclick = () => setMic(!R.mic)
  $('#camBtn').onclick = () => setCam(!R.cam)
  $('#voiceBtn').onclick = () => { voiceOn = !voiceOn; store.set('voice', voiceOn ? '1' : '0'); if (!voiceOn) speechSynthesis?.cancel(); syncDock() }
  $('#akteBtn').onclick = () => { document.body.classList.toggle('akte-open'); document.body.classList.remove('chat-open'); $('#akteBtn').classList.remove('dot') }
  $('#chatBtn').onclick = () => { document.body.classList.toggle('chat-open'); document.body.classList.remove('akte-open'); $('#chatBtn').classList.remove('dot') }
  document.querySelectorAll('.close').forEach(b => b.onclick = () => document.body.classList.remove('akte-open', 'chat-open'))
  $('#leaveBtn').onclick = () => { if (confirm('Auflegen und den Fall verlassen?')) { R.room?.leave(); location.href = location.pathname } }
  $('#chatForm').onsubmit = e => {
    e.preventDefault()
    const t = $('#chatIn').value.trim(); if (!t) return
    $('#chatIn').value = ''
    addMsg(myName, t, true)
    try { R.chat.send({t})?.catch?.(() => {}) } catch {}
  }
  $('#startBtn').onclick = () => G.send({t: 'start'})
  $('#claimBtn').onclick = () => G.claimHost()
  $('#copyLink').onclick = () => navigator.clipboard?.writeText(location.href).then(() => toast('Link kopiert'))
  $('#inviteBtn').onclick = async () => {
    const text = inviteText(location.href)
    if (navigator.share) { try { await navigator.share({text}) } catch {} }
    else navigator.clipboard?.writeText(text).then(() => toast('Einladung kopiert. Schick sie per Messenger.'))
  }
  $('#puzzleForm').onsubmit = e => {
    e.preventDefault()
    const a = $('#pa').value.trim(); if (!a || !G.state?.puzzle) return
    $('#pa').value = ''
    G.send({t: 'answer', p: G.state.puzzle, a})
  }
  $('#hintBtn').onclick = () => G.state?.puzzle && G.send({t: 'hint', p: G.state.puzzle})
  $('#admitBtn').onclick = () => G.send({t: 'admit'})
  $('#denyBtn').onclick = () => G.send({t: 'deny'})
  document.querySelectorAll('#vote [data-v]').forEach(b => b.onclick = () => G.send({t: 'vote', v: b.dataset.v}))
  $('#againBtn').onclick = () => { $('#end').hidden = true; G.send({t: 'restart'}) }
  addEventListener('keydown', e => { if (e.key === 'Escape') document.body.classList.remove('akte-open', 'chat-open') })
  addEventListener('beforeunload', () => R.room?.leave())
}

setupHome()
bind()
