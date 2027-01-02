// 화면 아래 모아 둔 에너지: 막대가 차는 것이 아니라, 차에서 빛 알이 날아와 고임. 쓰면 다시 차로 빨려 올라감
import { clamp, lerp } from './core.js';

const UP = 74, H = 16, N = 34;
export class Reserve {
  constructor(box) {
    this.box = box; this.c = document.createElement('canvas'); this.g = this.c.getContext('2d'); box.append(this.c);
    this.p = Array.from({ length: N }, () => ({ k: 1 })); this.e = 0; this.was = 0; this.acc = 0; this.wave = 0; this.cols = ['#1f4dff', '#2f9dff', '#c8f4ff'];
  }
  set colors(c) { this.cols = c; }
  /** e 모은 양, left 쓰고 남은 양, min 쓸 수 있는 최소 */
  draw(e, left, min, dt, t) {
    const { c, g } = this, W = this.box.clientWidth, k = Math.min(2, devicePixelRatio || 1); if (!W) return;
    const cw = Math.round(W * k), ch = Math.round((UP + H + 8) * k); if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; }
    g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, W, UP + H + 8);
    const d = e - this.was; this.was = e; const spend = left > 0; if (Math.abs(d) < 0.3) this.acc += Math.max(0, d) * 130; if (spend) this.acc2 = (this.acc2 || 0) + 26 * dt;
    const fired = left > (this.left0 || 0) + 0.02; this.left0 = left; if (fired) this.lost = e; else if (d < -0.04) this.lost = Math.max(this.lost || 0, this.e); this.lost = Math.max(this.e, (this.lost || 0) - dt * 0.45); this.use = spend ? left : Math.max(0, (this.use || 0) - dt * 2); // 막느라 쓴 만큼은 잠깐 하얗게 남았다가 줄어듦
    this.e = lerp(this.e, e, 1 - Math.exp(-dt * (d < 0 ? 24 : 9))); this.wave = Math.max(0, this.wave - dt * 2.2); const x1 = this.e * W;
    while (this.acc > 1 || this.acc2 > 1) { const out = this.acc <= 1; out ? this.acc2-- : this.acc--; const q = this.p.find((q) => q.k >= 1); if (!q) break; Object.assign(q, { k: 0, out, x: W / 2 + (Math.random() - 0.5) * W * 0.5, a: (Math.random() - 0.5) * 60, r: 1.4 + Math.random() * 1.8, v: 2 + Math.random() * 1.2, to: Math.random() * 10 }); }
    const amp = 1.2 + 3.2 * this.wave, top = (x) => UP + 3 + Math.sin(x * 0.07 - t * 5) * amp * 0.5 + Math.sin(x * 0.19 + t * 7.3) * amp * 0.35, ready = e >= min;
    // 쓰고 있는 에너지: 위의 가는 줄. 아래 막대(모으는 양)와 따로 줄어듦
    if (this.use > 0.005) { const w = this.use * W, on = Math.min(1, this.use * 8); g.globalAlpha = 0.72 * on; g.fillStyle = '#0b1220'; g.beginPath(); g.roundRect(0, UP - 12, W, 6, 3); g.fill(); g.globalAlpha = on; g.fillStyle = this.cols[2]; g.shadowColor = this.cols[1]; g.shadowBlur = 8; g.beginPath(); g.roundRect(0, UP - 12, Math.max(6, w), 6, 3); g.fill(); g.shadowBlur = 0; g.font = '700 13px Pretendard, system-ui, sans-serif'; g.textBaseline = 'alphabetic'; g.lineWidth = 3; g.strokeStyle = '#0b1220b0'; g.strokeText('쓰는 중', 1, UP - 18); g.fillStyle = '#fff'; g.fillText('쓰는 중', 1, UP - 18); g.globalAlpha = 1; }
    if (this.lost > this.e + 0.01) { g.globalAlpha = 0.75; g.fillStyle = '#fff'; g.fillRect(this.e * W, UP + 3, (this.lost - this.e) * W, H - 3); g.globalAlpha = 1; }
    // 고인 에너지: 끝으로 갈수록 밝고 윗면이 출렁임
    if (x1 > 2) {
      const f = g.createLinearGradient(0, 0, Math.max(x1, 40), 0); f.addColorStop(0, this.cols[0]); f.addColorStop(0.72, this.cols[1]); f.addColorStop(1, this.cols[2]);
      g.globalAlpha = ready ? 1 : 0.55; g.shadowColor = this.cols[1]; g.shadowBlur = ready ? 4 + 5 * this.e + 4 * this.wave : 0; g.fillStyle = f; g.beginPath(); g.moveTo(3, UP + H); for (let x = 0; x <= x1; x += 6) g.lineTo(x, top(x)); g.lineTo(x1, top(x1)); g.quadraticCurveTo(x1 + 5 + 2 * this.wave, UP + H / 2 + 1, x1 - 1, UP + H); g.closePath(); g.fill(); g.shadowBlur = 0;
      g.save(); g.clip(); g.globalCompositeOperation = 'lighter'; g.strokeStyle = '#ffffff'; g.lineWidth = 1.4; for (let i = 0; i < 3; i++) { g.globalAlpha = (0.16 + 0.3 * this.e) * (ready ? 1 : 0.4); g.beginPath(); for (let x = 0; x <= x1; x += 7) g.lineTo(x, UP + 7 + i * 3.2 + Math.sin(x * 0.05 * (1 + i * 0.4) - t * (4 + i)) * 2.4); g.stroke(); } g.restore();
    }
    g.globalAlpha = 1; g.fillStyle = '#ffffff'; g.fillRect(min * W - 1, UP, 2, H + 3);
    g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    for (const q of this.p) { if (q.k >= 1) continue; q.k = Math.min(1, q.k + dt * q.v); const at = (u) => { const w = q.out ? 1 - u : u, s = w * w * (3 - 2 * w), bx = clamp((q.out ? this.use * W : x1) - q.to, 2, W - 2); return [lerp(q.x, bx, s) + Math.sin(w * Math.PI) * q.a, lerp(4, q.out ? UP - 9 : UP + 6, w * w)]; }; const [a, b] = at(q.k), [m, n] = at(Math.max(0, q.k - 0.16));
      g.globalAlpha = Math.sin(Math.min(1, q.k * 1.15) * Math.PI) * 0.6 + 0.35; const tail = g.createLinearGradient(m, n, a, b); tail.addColorStop(0, this.cols[1] + '00'); tail.addColorStop(1, this.cols[1]); g.strokeStyle = tail; g.lineWidth = q.r * 1.5; g.beginPath(); g.moveTo(m, n); g.lineTo(a, b); g.stroke(); g.fillStyle = this.cols[2]; g.beginPath(); g.arc(a, b, q.r * 0.9, 0, 7); g.fill(); if (q.k >= 1 && !q.out) this.wave = Math.min(1, this.wave + 0.3); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }
}
