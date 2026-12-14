// ============ 共用工具 ============
const PALETTE = {
  skyTop: 0x8f86c9,
  skyMid: 0xc9b8e8,
  horizon: 0xffd9b0,
  snow: 0xf5f0fb,
  snowShadow: 0xd9d2ec,
  rail: 0x6a6a78,
  tie: 0x5a4a52,
  buildingColors: [0xb9a8c9, 0xc9a8a8, 0xa8b9c9, 0xd9c9b8, 0x9a8fb5, 0xc4b2c9, 0xb8a898],
  roofSnow: 0xffffff,
  windowLit: 0xffd27a,
  windowDark: 0x4a4460,
  gold: 0xffc93c,
  red: 0xd7262c,
  green: 0x1e7a3c,
};

function rand(a, b) { return a + Math.random() * (b - a); }
function randInt(a, b) { return Math.floor(rand(a, b + 1)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }

// 圓形漸層貼圖(雪點、光暈用)
function makeCircleSprite(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, inner);
  g.addColorStop(1, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

// 紅白斜條紋(拐杖糖)貼圖
function makeCandyTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#e02832';
  ctx.lineWidth = 18;
  for (let i = -128; i < 256; i += 44) {
    ctx.beginPath();
    ctx.moveTo(i, -8);
    ctx.lineTo(i + 136, 136);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// 三角楔形(雪坡)
function makeWedgeGeometry(w, h, l) {
  const hw = w / 2, hl = l / 2;
  // 低緣在 -z(迎面而來的方向),高緣在 +z
  const verts = new Float32Array([
    // 底面
    -hw, 0, -hl, hw, 0, -hl, hw, 0, hl,
    -hw, 0, -hl, hw, 0, hl, -hw, 0, hl,
    // 斜面
    -hw, 0, -hl, -hw, h, hl, hw, h, hl,
    -hw, 0, -hl, hw, h, hl, hw, 0, -hl,
    // 左側面
    -hw, 0, -hl, -hw, 0, hl, -hw, h, hl,
    // 右側面
    hw, 0, -hl, hw, h, hl, hw, 0, hl,
    // 背面(高緣)
    -hw, 0, hl, -hw, h, hl, hw, h, hl,
    -hw, 0, hl, hw, h, hl, hw, 0, hl,
  ]);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  geo.computeVertexNormals();
  return geo;
}

// ============ 音效(WebAudio 合成,無需外部檔案) ============
const Sfx = {
  ctx: null,
  muted: false,
  bgmTimer: null,
  init() {
    if (!this.ctx) {
      try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { }
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  },
  tone(freq, dur, type = 'sine', vol = 0.15, when = 0, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g).connect(this.ctx.destination);
    o.start(t0); o.stop(t0 + dur + 0.05);
  },
  noise(dur, vol = 0.2) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(g).connect(this.ctx.destination);
    src.start(t0);
  },
  coin() { this.tone(988, 0.08, 'sine', 0.12); this.tone(1319, 0.14, 'sine', 0.12, 0.07); },
  powerup() {
    this.tone(523, 0.1, 'triangle', 0.1);
    this.tone(784, 0.1, 'triangle', 0.1, 0.09);
    this.tone(1047, 0.18, 'triangle', 0.1, 0.18);
  },
  jump() { this.tone(280, 0.18, 'sine', 0.1, 0, 620); },
  roll() { this.tone(160, 0.12, 'square', 0.05, 0, 90); },
  crash() { this.noise(0.25, 0.25); this.tone(90, 0.3, 'sawtooth', 0.18, 0, 45); },
  chaseStart() {
    this.tone(196, 0.15, 'square', 0.08);
    this.tone(196, 0.15, 'square', 0.08, 0.18);
    this.tone(233, 0.3, 'square', 0.08, 0.36);
  },
  caught() {
    this.tone(330, 0.25, 'sawtooth', 0.12, 0, 180);
    this.tone(220, 0.3, 'sawtooth', 0.12, 0.22, 110);
    this.tone(110, 0.5, 'sawtooth', 0.12, 0.45, 55);
  },
  escaped() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.12, 'sine', 0.1, i * 0.09));
  },
  click() { this.tone(660, 0.06, 'sine', 0.08); },

  // 鈴兒響叮噹 BGM 循環
  bgmNotes() {
    const E = 329.63, G = 392.0, C = 261.63, D = 293.66, F = 349.23;
    return [
      [E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2],
      [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 4],
      [F, 1], [F, 1], [F, 1.5], [F, 0.5], [F, 1], [E, 1], [E, 1], [E, 0.5], [E, 0.5],
      [G, 1], [G, 1], [F, 1], [D, 1], [C, 4],
    ];
  },
  bgmStart() {
    if (!this.ctx || this.bgmTimer) return;
    const beat = 0.32;
    const scheduleLoop = () => {
      if (this.muted) { this.bgmTimer = setTimeout(scheduleLoop, 4000); return; }
      let t = 0.05;
      const notes = this.bgmNotes();
      for (const [f, b] of notes) {
        this.tone(f, b * beat * 0.9, 'triangle', 0.045, t);
        this.tone(f * 2, b * beat * 0.9, 'sine', 0.012, t);
        t += b * beat;
      }
      this.bgmTimer = setTimeout(scheduleLoop, t * 1000);
    };
    scheduleLoop();
  },
  bgmStop() {
    if (this.bgmTimer) { clearTimeout(this.bgmTimer); this.bgmTimer = null; }
  },
  setMuted(m) {
    this.muted = m;
    if (m) this.bgmStop(); else this.bgmStart();
  },
};