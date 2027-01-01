// 노을 해안 그림: 모두 캔버스에 붓질하듯 그림. 건물·나무·소품은 그림 한 장(8x8칸)을 같이 씀 → 재질 하나로 합쳐 그릴 수 있음
import * as THREE from 'three';
import { rng, canvasTex } from './core.js';

const N = 8, S = 256, names = [], R = rng(1234);
export const T = {}; // 칸 이름 → 번호
const many = (n, f) => { for (let i = 0; i < n; i++) f(i); }, rr = (a, b) => a + R() * (b - a);
const line = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); };
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const blob = (g, c, x, y, a, b = a, r = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, a, b, r, 0, 7); g.fill(); };
const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.fill(); };
const arch = (g, c, x, y, w, h) => { g.fillStyle = c; g.beginPath(); g.moveTo(x, y + h); g.lineTo(x, y + w / 2); g.arc(x + w / 2, y + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, y + h); g.fill(); };
const text = (g, t, x, y, px, c, font = 'Pretendard,"Malgun Gothic",sans-serif', w = 800) => { g.font = `${w} ${px}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = c; g.fillText(t, x, y); };

/** 회벽 바탕: 얼룩·붓자국·물때 */
function plaster(g, base = '#f3ebdf') {
  rect(g, base, 0, 0, S, S);
  many(40, () => blob(g, R() < 0.5 ? '#ffffff14' : '#a98c7410', rr(0, S), rr(0, S), rr(14, 60), rr(8, 34), R() * 3));
  many(120, () => { const x = rr(0, S), y = rr(0, S); line(g, R() < 0.5 ? '#ffffff22' : '#8d73611a', rr(1, 3), [x, y], [x + rr(-5, 5), y + rr(6, 26)]); });
  many(5, () => { let x = rr(0, S), y = rr(0, S); const p = [[x, y]]; many(5, () => p.push([x += rr(-10, 10), y += rr(4, 12)])); line(g, '#7a62541e', 1, ...p); });
}
const pane = (g, e, x, y, w, h, lit, bars = 2) => {
  const k = g.createLinearGradient(x, y, x, y + h); if (lit) { k.addColorStop(0, '#ffcf7a'); k.addColorStop(1, '#ff9d45'); } else { k.addColorStop(0, '#5f6f95'); k.addColorStop(0.45, '#39466a'); k.addColorStop(1, '#2a3350'); }
  g.fillStyle = k; g.fillRect(x, y, w, h); if (!lit) poly(g, '#ffd6ae55', [x, y + h * 0.35], [x + w * 0.6, y], [x + w * 0.85, y], [x, y + h * 0.55]); else { rect(g, '#fff3c855', x + w * 0.1, y + h * 0.1, w * 0.3, h * 0.45); blob(g, '#b3552a66', x + w * 0.7, y + h * 0.85, w * 0.16, h * 0.2); }
  if (lit) { e.fillStyle = k; e.fillRect(x, y, w, h); }
  for (const q of [g, lit && e]) if (q) { for (let i = 1; i < bars; i++) rect(q, q === e ? '#000' : '#f8f2e8', x + w * i / bars - 2, y, 4, h); rect(q, q === e ? '#000' : '#f8f2e8', x, y + h * 0.45, w, 4); }
};
const shutter = (g, x, y, w, h, c, d) => { rect(g, '#00000030', x + 3, y + 5, w, h); rect(g, c, x, y, w, h); for (let k = y + 8; k < y + h - 6; k += 9) { rect(g, d, x + 5, k, w - 10, 3); rect(g, '#ffffff2a', x + 5, k + 3, w - 10, 1.5); } g.strokeStyle = d; g.lineWidth = 3; g.strokeRect(x + 1.5, y + 1.5, w - 3, h - 3); };
const flowers = (g, x, y, w, h = 18) => { many(26, () => blob(g, ['#4f7a3e', '#6b9448', '#3f6637'][Math.floor(R() * 3)], x + R() * w, y + R() * h, rr(4, 9), rr(3, 6))); many(22, () => blob(g, ['#ff5f8f', '#ff86b0', '#ffd0dc', '#f2487a'][Math.floor(R() * 4)], x + R() * w, y + R() * h - 3, rr(2.5, 5))); };
function window_(g, e, { x = 78, y = 62, w = 100, h = 128, lit, c, d, box, top }) {
  rect(g, '#6b55481f', x - 16, y + h + 4, w + 32, 34); rect(g, '#00000026', x - 8, y - 6, w + 16, h + 16); rect(g, '#fffaf0', x - 10, y - 10, w + 20, h + 20); pane(g, e, x, y, w, h, lit); rect(g, '#00000028', x, y, w, 9);
  if (top) { rect(g, '#fffaf0', x - 20, y - 24, w + 40, 12); rect(g, '#00000022', x - 20, y - 12, w + 40, 5); }
  if (c) { shutter(g, x - 54, y - 4, 42, h + 8, c, d); shutter(g, x + w + 12, y - 4, 42, h + 8, c, d); }
  rect(g, '#e6dccb', x - 14, y + h + 8, w + 28, 9); rect(g, '#00000024', x - 14, y + h + 17, w + 28, 4);
  if (box) { rect(g, '#9c5a3c', x - 6, y + h - 6, w + 12, 20); flowers(g, x - 8, y + h - 18, w + 16); }
}
const DRAW = {
  // ---- 벽 ----
  plaster: (g) => plaster(g),
  winBlue: (g, e) => { plaster(g); window_(g, e, { c: '#3f7fb5', d: '#2b5f92', box: true }); },
  winBlueLit: (g, e) => { plaster(g); window_(g, e, { c: '#3f7fb5', d: '#2b5f92', lit: true }); },
  winArch: (g, e) => { plaster(g); arch(g, '#00000022', 78, 56, 108, 144); arch(g, '#fffaf0', 72, 48, 112, 148); arch(g, '#34406a', 84, 60, 88, 130); arch(g, '#ffd6ae33', 84, 60, 40, 130); rect(g, '#f8f2e8', 126, 60, 4, 130); rect(g, '#f8f2e8', 84, 122, 88, 4); rect(g, '#e6dccb', 64, 194, 128, 9); flowers(g, 70, 178, 116); },
  balcony: (g, e) => { plaster(g); pane(g, e, 74, 40, 108, 176, true); g.strokeStyle = '#fffaf0'; g.lineWidth = 11; g.strokeRect(68, 34, 120, 186); rect(g, '#00000030', 26, 222, 204, 16); rect(g, '#f3eadb', 20, 210, 216, 14); for (let x = 26; x < 232; x += 13) rect(g, '#2b3350', x, 148, 3, 62); rect(g, '#2b3350', 22, 144, 212, 5); flowers(g, 30, 190, 70); flowers(g, 166, 190, 60); },
  doorBlue: (g, e) => { plaster(g); rect(g, '#fffaf0', 74, 60, 108, 196); rect(g, '#2f6fa8', 86, 72, 84, 184); for (const [x, y] of [[94, 84], [132, 84], [94, 166], [132, 166]]) { rect(g, '#245a8c', x, y, 30, 70); rect(g, '#5b9acb', x + 3, y + 3, 24, 4); } blob(g, '#ffd27a', 160, 166, 4); blob(g, '#ffdf9a', 206, 92, 10, 13); blob(e, '#ffc46a', 206, 92, 13, 16); flowers(g, 18, 214, 46, 30); rect(g, '#b5693f', 22, 232, 38, 24); rect(g, '#d8cbb8', 64, 248, 128, 8); },
  doorArch: (g, e) => { plaster(g); arch(g, '#cdbfa9', 56, 30, 144, 226); arch(g, '#70462d', 72, 48, 112, 208); for (let x = 86; x < 184; x += 14) line(g, '#573420', 3, [x, 60], [x, 256]); rect(g, '#573420', 126, 48, 4, 208); blob(g, '#e0b46a', 118, 170, 4); blob(g, '#e0b46a', 138, 170, 4); blob(g, '#ffe3a4', 220, 88, 9, 14); blob(e, '#ffbe62', 220, 88, 12, 17); },
  shop: (g, e) => { plaster(g); rect(g, '#6e4630', 14, 76, 228, 180); pane(g, e, 24, 92, 122, 112, true, 3); pane(g, e, 162, 92, 66, 156, true, 1); rect(g, '#8c5b3c', 24, 208, 122, 44); many(14, () => blob(g, ['#e0573c', '#f0a63a', '#7fa64a'][Math.floor(R() * 3)], rr(30, 140), rr(190, 204), 6)); rect(g, '#2d5b78', 14, 40, 228, 34); text(g, ['카페 노을', '빵집 등대', '바다 식당'][Math.floor(R() * 3)], 128, 58, 24, '#ffefcf'); rect(g, '#00000035', 14, 76, 228, 16); },
  // ---- 벽 2 ----
  winSmall: (g, e) => { plaster(g); window_(g, e, { x: 96, y: 84, w: 64, h: 76, lit: true }); },
  winGreen: (g, e) => { plaster(g); window_(g, e, { c: '#5f8f6b', d: '#46704f', box: true }); },
  winGreenLit: (g, e) => { plaster(g); window_(g, e, { c: '#5f8f6b', d: '#46704f', lit: true }); },
  shop2: (g, e) => { plaster(g); rect(g, '#2f5f66', 10, 70, 236, 186); pane(g, e, 22, 88, 212, 120, true, 4); rect(g, '#24494f', 22, 212, 212, 44); rect(g, '#f4e6c8', 10, 36, 236, 32); text(g, ['해안 상점', '꽃집 봄', '젤라또'][Math.floor(R() * 3)], 128, 53, 25, '#b3472f'); flowers(g, 20, 222, 210, 18); rect(g, '#00000035', 10, 70, 236, 16); },
  gateWood: (g) => { plaster(g); rect(g, '#c9bba6', 20, 50, 216, 206); rect(g, '#4f7f92', 32, 62, 192, 194); for (let x = 32; x < 224; x += 24) { rect(g, '#3c6677', x, 62, 3, 194); rect(g, '#7fa9b7', x + 4, 62, 2, 194); } rect(g, '#3c6677', 32, 150, 192, 8); rect(g, '#28333f', 120, 160, 16, 8); },
  hotel: (g, e) => { plaster(g, '#f6e7d0'); window_(g, e, { x: 82, y: 50, w: 92, h: 150, top: true }); rect(g, '#fffaf0', 0, 236, 256, 12); rect(g, '#00000026', 0, 248, 256, 6); },
  hotelLit: (g, e) => { plaster(g, '#f6e7d0'); window_(g, e, { x: 82, y: 50, w: 92, h: 150, top: true, lit: true }); rect(g, '#fffaf0', 0, 236, 256, 12); rect(g, '#00000026', 0, 248, 256, 6); },
  cornice: (g) => { plaster(g, '#f9efdf'); rect(g, '#fffaf0', 0, 0, 256, 60); rect(g, '#00000030', 0, 60, 256, 14); for (let x = 6; x < 256; x += 32) rect(g, '#dccdb7', x, 74, 18, 40); rect(g, '#00000022', 0, 114, 256, 8); },
  // ---- 지붕·돌 ----
  tile: (g) => { rect(g, '#b9583a', 0, 0, S, S); for (let y = 0; y < S; y += 32) for (let x = -16 + (y / 32 % 2) * 16; x < S; x += 32) { const c = ['#c9663f', '#bd5636', '#d77a4c', '#a84a30', '#c76b48', '#b45c40'][Math.floor(R() * 6)]; blob(g, '#5f261a', x + 16, y + 20, 17, 18); blob(g, c, x + 16, y + 14, 15, 17); blob(g, '#ffffff22', x + 12, y + 8, 5, 9); } },
  terrace: (g) => { rect(g, '#e6d8c6', 0, 0, S, S); for (let y = 0; y < S; y += 64) for (let x = 0; x < S; x += 64) rect(g, ['#ecdfce', '#dccbb6', '#e3d4c0'][Math.floor(R() * 3)], x + 2, y + 2, 60, 60); many(60, () => blob(g, '#8a725a12', rr(0, S), rr(0, S), rr(6, 30), rr(4, 16))); },
  stone: (g) => { rect(g, '#8a8084', 0, 0, S, S); for (let y = 0, j = 0; y < S; y += 32, j++) for (let x = -24 + (j % 2) * 20; x < S;) { const w = rr(30, 56), c = ['#cdc3b6', '#b9afa6', '#dcd2c3', '#a9a0a0', '#c6b9aa'][Math.floor(R() * 5)]; g.fillStyle = c; g.beginPath(); g.roundRect(x + 2, y + 2, w - 4, 28, 7); g.fill(); rect(g, '#ffffff22', x + 6, y + 4, w - 14, 4); rect(g, '#00000016', x + 6, y + 23, w - 12, 5); x += w; } },
  ashlar: (g) => { rect(g, '#b7a28c', 0, 0, S, S); for (let y = 0, j = 0; y < S; y += 64, j++) for (let x = -64 * (j % 2); x < S; x += 128) { rect(g, ['#d9c5aa', '#cdb799', '#e0cfb6', '#c9b292'][Math.floor(R() * 4)], x + 3, y + 3, 122, 58); rect(g, '#ffffff33', x + 3, y + 3, 122, 4); rect(g, '#6d554222', x + 3, y + 54, 122, 7); } many(50, () => blob(g, '#6b543f10', rr(0, S), rr(0, S), rr(8, 40), rr(6, 20))); },
  wood: (g) => { for (let y = 0; y < S; y += 32) { rect(g, ['#a3744c', '#b38257', '#946640', '#a97b55'][Math.floor(R() * 4)], 0, y, S, 32); many(9, () => { const k = y + rr(3, 29); line(g, '#5f3d2444', 1.5, [0, k], [rr(60, 200), k + rr(-2, 2)], [S, k]); }); rect(g, '#4a2f1d', 0, y + 30, S, 2); } },
  concrete: (g) => { rect(g, '#b8aca4', 0, 0, S, S); many(140, () => blob(g, R() < 0.5 ? '#ffffff10' : '#4a3f4612', rr(0, S), rr(0, S), rr(4, 40), rr(3, 20))); many(8, () => { const x = rr(0, S); rect(g, '#5a4a4018', x, 0, rr(6, 20), S); }); rect(g, '#6b5f5a', 0, 126, S, 3); },
  white: (g) => { rect(g, '#ffffff', 0, 0, S, S); },
  metal: (g) => { rect(g, '#ffffff', 0, 0, S, S); for (let x = 0; x < S; x += 32) { rect(g, '#00000030', x, 0, 10, S); rect(g, '#00000014', x + 10, 0, 8, S); } many(20, () => blob(g, '#7a3f2230', rr(0, S), rr(0, S), rr(3, 12), rr(6, 26))); },
  // ---- 잎 ----
  cypress: (g) => { rect(g, '#23402f', 0, 0, S, S); many(900, () => { const x = rr(0, S), y = rr(0, S); line(g, ['#2f5a3c', '#1c3628', '#44744a', '#5f8a52', '#294a33'][Math.floor(R() * 5)], rr(2, 5), [x, y], [x + rr(-5, 5), y - rr(8, 24)]); }); },
  bush: (g) => { rect(g, '#33552f', 0, 0, S, S); many(700, () => blob(g, ['#4b7a3c', '#3a6232', '#6f9a4a', '#8fb05a', '#2b4728'][Math.floor(R() * 5)], rr(0, S), rr(0, S), rr(4, 11), rr(3, 7), R() * 3)); },
  bougain: (g) => { rect(g, '#5b3f3a', 0, 0, S, S); many(260, () => blob(g, ['#4b7a3c', '#3a6232'][Math.floor(R() * 2)], rr(0, S), rr(0, S), rr(5, 11), rr(3, 7), R() * 3)); many(620, () => blob(g, ['#e0337f', '#ff5fa2', '#c9246c', '#ff8dc0', '#f0468f'][Math.floor(R() * 5)], rr(0, S), rr(0, S), rr(4, 9), rr(3, 7), R() * 3)); },
  frond: (g) => { haloed(g, '#3f6a35'); line(g, '#7a8a45', 7, [0, 128], [250, 128]); for (let x = 6; x < 250; x += 7) { const l = 118 * Math.sin(Math.PI * Math.min(1, (x + 40) / 290)) * (x > 200 ? (256 - x) / 56 : 1); for (const k of [-1, 1]) poly(g, ['#4f8040', '#3c6a35', '#6c9a4a', '#87ad55'][Math.floor(R() * 4)], [x - 4, 128], [x + 5, 128], [Math.min(254, x + l * 0.42), 128 + k * l]); } },
  trunk: (g) => { rect(g, '#8a6a4c', 0, 0, S, S); for (let y = 0; y < S; y += 21) { rect(g, '#5e442f', 0, y, S, 6); rect(g, '#a98560', 0, y + 7, S, 4); } many(80, () => line(g, '#4a352540', 2, [rr(0, S), rr(0, S)], [rr(0, S), rr(0, S)])); },
  grass: (g) => { haloed(g, '#7f8a45'); many(210, () => { const x = rr(6, 250), h = rr(60, 236) * Math.sin(Math.PI * x / 256) ** 0.5, k = x + rr(-26, 26); poly(g, ['#8f9a4c', '#a8a95a', '#6f8040', '#c2b56a', '#586f38'][Math.floor(R() * 5)], [x - 4, 256], [x + 4, 256], [k, 256 - h]); }); },
  ivy: (g) => { haloed(g, '#b03a72'); many(9, (i) => { let x = 14 + i * 28, y = 0; const h = rr(110, 250); while (y < h) { blob(g, R() < 0.35 ? '#4b7a3c' : ['#e0337f', '#ff5fa2', '#ff8dc0'][Math.floor(R() * 3)], x + rr(-14, 14), y, rr(7, 13), rr(5, 9), R() * 3); y += rr(3, 7); x += rr(-2, 2); } }); rect(g, '#d83a80', 0, 0, S, 12); },
  pine: (g) => { rect(g, '#2f4a33', 0, 0, S, S); many(1000, () => { const x = rr(0, S), y = rr(0, S), a = R() * 6.3; line(g, ['#3f6a41', '#5d8a4c', '#274230', '#7d9f58'][Math.floor(R() * 4)], 2.5, [x, y], [x + Math.cos(a) * 12, y + Math.sin(a) * 8]); }); },
  // ---- 오려 붙이는 것 ----
  crowd1: (g) => people(g), crowd2: (g) => people(g), crowd3: (g) => people(g),
  iron: (g) => { g.clearRect(0, 0, S, S); rect(g, '#27304a', 0, 14, S, 16); rect(g, '#27304a', 0, 218, S, 14); for (let x = 8; x < S; x += 32) { rect(g, '#27304a', x - 4, 14, 8, 242); g.strokeStyle = '#27304a'; g.lineWidth = 6; g.beginPath(); g.arc(x + 16, 62, 11, 0, 7); g.stroke(); } },
  balus: (g) => { haloed(g, '#e9dcc8'); rect(g, '#f6ecdc', 0, 0, S, 40); rect(g, '#00000024', 0, 40, S, 8); rect(g, '#e4d6c0', 0, 218, S, 38); for (let x = 16; x < S; x += 32) { poly(g, '#efe3d0', [x - 7, 44], [x + 7, 44], [x + 5, 80], [x + 13, 150], [x + 7, 218], [x - 7, 218], [x - 13, 150], [x - 5, 80]); poly(g, '#00000020', [x + 1, 48], [x + 7, 48], [x + 5, 80], [x + 13, 150], [x + 7, 218], [x + 1, 218]); } },
  net: (g) => { g.clearRect(0, 0, S, S); for (let i = -S; i < S * 2; i += 20) { line(g, '#c8b48a', 3, [i, 0], [i + S, S]); line(g, '#c8b48a', 3, [i, S], [i + S, 0]); } many(9, () => blob(g, '#ff8a3c', rr(10, 246), rr(10, 246), 9)); },
  truss: (g) => { g.clearRect(0, 0, S, S); rect(g, '#f4ead9', 0, 0, S, 22); rect(g, '#f4ead9', 0, 234, S, 22); line(g, '#f4ead9', 14, [0, 244], [128, 12], [256, 244]); line(g, '#00000030', 3, [6, 250], [132, 18]); rect(g, '#f4ead9', 120, 0, 16, S); },
  laundry: (g) => { haloed(g, '#efe7dc'); line(g, '#4a4050', 3, [0, 26], [128, 40], [256, 26]); [['#ffffff', 10, 46, 110], ['#e8674f', 62, 34, 72], ['#6fa6cf', 102, 40, 96], ['#ffe2a6', 148, 44, 80], ['#ffffff', 198, 46, 120]].forEach(([c, x, w, h]) => { poly(g, c, [x, 34], [x + w, 34], [x + w - 3, 34 + h], [x + 4, 30 + h]); rect(g, '#00000014', x + w * 0.55, 36, 6, h - 6); }); },
  bunting: (g) => { g.clearRect(0, 0, S, S); line(g, '#fff4e0', 4, [0, 20], [128, 34], [256, 20]); ['#ff6b57', '#ffd05c', '#4fb3c9', '#fff4e0', '#ff8fb5', '#6fbf8a'].forEach((c, i) => poly(g, c, [6 + i * 42, 24], [40 + i * 42, 26], [23 + i * 42, 92])); },
  // ---- 소품 ----
  awnRed: (g) => stripes(g, '#d8553f', '#fff3df'), awnBlue: (g) => stripes(g, '#3f86b5', '#fff8ea'), awnGold: (g) => stripes(g, '#e0a13c', '#fff8ea'),
  chevR: (g, e) => chevron(g, e, 1), chevL: (g, e) => chevron(g, e, -1),
  crate: (g) => { rect(g, '#b98a58', 0, 0, S, S); for (let y = 6; y < S; y += 62) { rect(g, '#d0a06a', 4, y, 248, 50); rect(g, '#00000030', 4, y + 50, 248, 8); } rect(g, '#8f6238', 0, 0, 26, S); rect(g, '#8f6238', 230, 0, 26, S); },
  hull: (g) => { rect(g, '#fbf4e8', 0, 0, S, S); rect(g, '#d5573f', 0, 60, S, 22); rect(g, '#2f6a94', 0, 92, S, 90); rect(g, '#00000018', 0, 182, S, 74); many(30, () => blob(g, '#7a4a3018', rr(0, S), rr(0, S), rr(4, 24), rr(2, 8))); },
  lamp: (g, e) => { rect(g, '#ffe7b0', 0, 0, S, S); rect(e, '#ffd08a', 0, 0, S, S); },
  // ---- 돌·땅 ----
  rock: (g) => { rect(g, '#b9b0a6', 0, 0, S, S); for (let y = 0; y < S; y += rr(14, 30)) { const p = [[0, y]]; for (let x = 32; x <= S; x += 32) p.push([x, y + rr(-7, 7)]); line(g, ['#8f8690', '#d8cfc2', '#a0968f', '#e6ddcf'][Math.floor(R() * 4)], rr(4, 13), ...p); } many(90, () => blob(g, R() < 0.5 ? '#ffffff12' : '#3a344a14', rr(0, S), rr(0, S), rr(6, 34), rr(4, 12))); many(16, () => { const x = rr(0, S), y = rr(0, S); line(g, '#4a445855', 2, [x, y], [x + rr(-12, 12), y + rr(20, 60)]); }); },
  light: (g) => { rect(g, '#fff6ea', 0, 0, S, S); rect(g, '#c9402f', 0, 128, S, 128); many(40, () => { const x = rr(0, S); line(g, '#6d4a3a18', rr(2, 6), [x, rr(0, 128)], [x, rr(128, 256)]); }); },
  clock: (g, e) => { plaster(g); blob(g, '#6e5340', 128, 128, 104); blob(g, '#fff3d4', 128, 128, 92); blob(e, '#e0b070', 128, 128, 92); many(12, (i) => { const a = i * Math.PI / 6; for (const q of [g, e]) line(q, q === e ? '#000' : '#3a2c28', 7, [128 + Math.cos(a) * 70, 128 + Math.sin(a) * 70], [128 + Math.cos(a) * 84, 128 + Math.sin(a) * 84]); }); for (const q of [g, e]) { line(q, q === e ? '#000' : '#3a2c28', 10, [128, 128], [170, 150]); line(q, q === e ? '#000' : '#3a2c28', 7, [128, 128], [128, 60]); } },
  farWall: (g, e) => { plaster(g); for (let y = 18; y < 240; y += 78) for (let x = 20; x < 230; x += 78) { const lit = R() < 0.45; rect(g, '#fffaf0', x - 5, y - 5, 48, 60); rect(g, lit ? '#ffb95e' : '#3c4768', x, y, 38, 50); if (lit) rect(e, '#ffab4e', x, y, 38, 50); rect(g, '#4f87b0', x - 16, y - 2, 12, 54); rect(g, '#4f87b0', x + 42, y - 2, 12, 54); } },
  glass: (g, e) => { const k = g.createLinearGradient(0, 0, 0, S); k.addColorStop(0, '#ffe2a8'); k.addColorStop(1, '#ff9a5a'); for (const q of [g, e]) { q.fillStyle = k; q.fillRect(0, 0, S, S); for (let x = 0; x <= S; x += 64) rect(q, q === e ? '#000' : '#fff6e6', x - 5, 0, 10, S); rect(q, q === e ? '#000' : '#fff6e6', 0, 120, S, 10); } },
  // ---- 돌담·광고판 ----
  arcade: (g, e) => { rect(g, '#e4d9ca', 0, 0, S, S); for (let y = 0, j = 0; y < S; y += 32, j++) for (let x = -32 * (j % 2); x < S; x += 64) { rect(g, ['#ece2d3', '#ddd0bf', '#f2e9dc', '#d6c9ba'][Math.floor(R() * 4)], x + 1.5, y + 1.5, 61, 29); rect(g, '#00000010', x + 2, y + 26, 60, 4); } for (const x of [22, 150]) { arch(g, '#fbf4e8', x - 10, 52, 104, 204); arch(g, '#4a4262', x, 64, 84, 192); arch(g, '#2f2a48', x + 12, 76, 72, 180); rect(g, '#6a5f78', x, 236, 84, 20); blob(g, '#ffd08a', x + 42, 118, 6, 9); blob(e, '#ffb860', x + 42, 118, 9, 13); for (const q of [g, e]) { const k = q.createRadialGradient(x + 42, 130, 4, x + 42, 130, 56); k.addColorStop(0, '#ffb05a90'); k.addColorStop(1, '#ffb05a00'); q.fillStyle = k; q.fillRect(x + 2, 84, 80, 120); } } rect(g, '#fbf4e8', 0, 0, S, 16); rect(g, '#00000026', 0, 16, S, 6); },
  vine: (g) => { rect(g, '#d8cec2', 0, 0, S, S); for (let y = 0, j = 0; y < S; y += 43, j++) for (let x = -40 * (j % 2); x < S; x += 80) { rect(g, ['#e0d6c9', '#cfc4b8', '#e9dfd1'][Math.floor(R() * 3)], x + 2, y + 2, 76, 39); } many(11, () => { let x = rr(0, S), y = 0; const h = rr(50, 210); while (y < h) { blob(g, ['#4b7a3c', '#3a6232', '#6f9a4a', '#8fb05a'][Math.floor(R() * 4)], x + rr(-16, 16), y, rr(7, 14), rr(5, 9), R() * 3); y += rr(3, 6); x += rr(-3, 3); } }); many(50, () => blob(g, ['#e0337f', '#ff8dc0', '#fff2e0'][Math.floor(R() * 3)], rr(0, S), rr(0, 70), 4, 3)); },
  ad1: (g, e) => ad(g, e, ['#20355e', '#3f86b5'], '#fff3df', '노을 해안', '바람을 타고 달려요', '#ff9a5a'),
  ad2: (g, e) => ad(g, e, ['#c8452f', '#f08a4a'], '#fff6e0', '볼트 에너지', '찌릿하게 시원하게', '#ffe07a'),
  ad3: (g, e) => ad(g, e, ['#1f6a70', '#58c0b4'], '#fff6e0', '갈매기 소다', '바다에서 온 한 모금', '#ffd05c'),
  ad4: (g, e) => ad(g, e, ['#5a2f7a', '#e0608f'], '#fff0e0', '기믹 레이싱', '노을 그랑프리', '#ffc46a'),
  buoy: (g) => { rect(g, '#ffffff', 0, 0, S, S); rect(g, '#e8553c', 0, 0, S, 64); rect(g, '#e8553c', 0, 128, S, 64); },
};
function haloed(g, c) { g.clearRect(0, 0, S, S); g.globalAlpha = 0.03; rect(g, c, 0, 0, S, S); g.globalAlpha = 1; } // 오려 낸 가장자리가 검게 번지지 않게
function stripes(g, a, b) { for (let x = 0, i = 0; x < S; x += 32, i++) rect(g, i % 2 ? b : a, x, 0, 32, S); rect(g, '#00000018', 0, 190, S, 66); many(20, () => blob(g, '#00000008', rr(0, S), rr(0, S), 30, 12)); }
function ad(g, e, [a, b], c, t, u, sun) { const k = g.createLinearGradient(0, 0, S, S); k.addColorStop(0, a); k.addColorStop(1, b); g.fillStyle = k; g.fillRect(0, 0, S, S); blob(g, sun, 196, 74, 46); for (let i = 0; i < 4; i++) { g.fillStyle = i % 2 ? '#ffffff30' : '#ffffff1c'; g.beginPath(); g.moveTo(0, 190 + i * 18); for (let x = 0; x <= S; x += 8) g.lineTo(x, 182 + i * 18 + Math.sin(x / 26 + i * 1.4) * 7); g.lineTo(S, S); g.lineTo(0, S); g.fill(); } text(g, t, 128, 122, 46, '#00000040', '"Black Han Sans",Pretendard,sans-serif', 400); text(g, t, 126, 118, 46, c, '"Black Han Sans",Pretendard,sans-serif', 400); text(g, u, 126, 160, 20, c); g.strokeStyle = '#fff6e8'; g.lineWidth = 10; g.strokeRect(5, 5, S - 10, S - 10); e.globalAlpha = 0.22; e.drawImage(g.canvas, 0, 0, 1, 1, 0, 0, 1, 1); e.fillStyle = '#ffdcb0'; e.fillRect(8, 8, S - 16, S - 16); e.globalAlpha = 1; }
function chevron(g, e, k) { rect(g, '#2a2436', 0, 0, S, S); rect(g, '#fff4e0', 8, 8, 240, 240); rect(g, '#d8452f', 18, 18, 220, 220); if (e) { rect(e, '#8a7a60', 8, 8, 240, 240); rect(e, '#8a2416', 18, 18, 220, 220); } for (const q of [g, e]) poly(q, q === e ? '#f0d8a8' : '#fff8ea', ...[[70, 40], [130, 40], [200, 128], [130, 216], [70, 216], [140, 128]].map(([x, y]) => [k > 0 ? x : S - x, y])); }
function people(g) {
  haloed(g, '#6b4a58'); const skin = ['#f0c19a', '#d99b70', '#a86f4c', '#f4cfae'], cl = ['#e8674f', '#ffd05c', '#4f9fc0', '#fff3e0', '#ff8fb5', '#5f9a70', '#8a6fc0', '#f09a4a'], pk = (a) => a[Math.floor(R() * a.length)];
  for (let i = 0; i < 6; i++) { const x = 24 + i * 42 + rr(-5, 5), h = rr(178, 232), y = S - h, c = pk(cl), s = pk(skin), up = R() < 0.55; rect(g, pk(['#3c4768', '#5a4636', '#e6dccb', '#2f3a4a']), x - 11, y + h * 0.55, 10, h * 0.45); rect(g, pk(['#3c4768', '#5a4636', '#2f3a4a']), x + 2, y + h * 0.55, 10, h * 0.45); g.fillStyle = c; g.beginPath(); g.roundRect(x - 16, y + 38, 32, h * 0.42, 9); g.fill(); rect(g, '#00000018', x + 4, y + 42, 11, h * 0.38); for (const k of [-1, 1]) line(g, s, 8, [x + k * 15, y + 48], up ? [x + k * 24, y + 14] : [x + k * 21, y + h * 0.42]); if (up) line(g, s, 8, [x + 24, y + 14], [x + 20, y - 8]); blob(g, s, x, y + 20, 12, 14); blob(g, pk(['#3a2620', '#6b4426', '#1f1a24', '#c98a4a']), x, y + 12, 13, 9); }
}
Object.keys(DRAW).forEach((k, i) => { T[k] = i; });

export function atlas() {
  const A = document.createElement('canvas'), E = document.createElement('canvas'); A.width = A.height = N * S; E.width = E.height = N * S / 2;
  const g = A.getContext('2d'), e = E.getContext('2d'); rect(e, '#000', 0, 0, E.width, E.height); e.scale(0.5, 0.5);
  for (const k in DRAW) { const i = T[k], x = i % N * S, y = Math.floor(i / N) * S; for (const q of [g, e]) { q.save(); q.beginPath(); q.rect(x, y, S, S); q.clip(); q.translate(x, y); } DRAW[k](g, e); g.restore(); e.restore(); }
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }; return { map: tex(A), glow: tex(E) };
}
/** 칸 안의 좌표 [u0, v0(아래), u1, v1(위)] */
export const cell = (i) => { const p = 3 / S, x = i % N, y = Math.floor(i / N); return [(x + p) / N, 1 - (y + 1 - p) / N, (x + 1 - p) / N, 1 - (y + p) / N]; };

/** 길바닥 그림 (가로 = 길 폭 전체, 세로 = 24 m) */
export function road(kind) {
  const W = 1024, H = 1024, r = rng(kind.length * 31 + 5), q = (a, b) => a + r() * (b - a);
  return canvasTex(W, H, (g) => {
    const wrap = (f) => { for (const d of [-H, 0, H]) { g.save(); g.translate(0, d); f(); g.restore(); } };
    const base = { asphalt: '#565062', village: '#8d7f80', deck: '#6b6470', cave: '#4b4658', harbor: '#77707a', beach: '#5f5766', plank: '#9a6f4c', stone: '#9d959a' }[kind]; rect(g, base, 0, 0, W, H);
    if (kind === 'village' || kind === 'stone') { const c = kind === 'stone' ? ['#aaa3a6', '#989196', '#bab2b0', '#a39a9c'] : ['#968888', '#85797c', '#a39391', '#7c7074', '#9a8a86']; for (let y = 0, j = 0; y < H; y += 32, j++) for (let x = -20 + (j % 2) * 22; x < W; x += 44) { const k = Math.floor(r() * c.length); g.fillStyle = '#00000024'; g.fillRect(x, y, 44, 32); g.fillStyle = c[k]; g.beginPath(); g.roundRect(x + 2, y + 2, 40, 28, 6); g.fill(); g.fillStyle = '#ffffff18'; g.fillRect(x + 6, y + 4, 30, 4); } }
    if (kind === 'plank') for (let y = 0; y < H; y += 32) { rect(g, ['#a77a54', '#98704d', '#b48660', '#8e6644'][Math.floor(r() * 4)], 0, y, W, 30); rect(g, '#3d2a1e', 0, y + 29, W, 3); for (let i = 0; i < 8; i++) { const k = y + q(3, 26); line(g, '#5d3f2840', 2, [0, k], [W * r(), k + q(-3, 3)], [W, k]); } for (const x of [40, 512, 984]) blob(g, '#3a2a22', x, y + 15, 4); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = r() < 0.5 ? '#ffffff0d' : '#0000001a'; g.fillRect(r() * W, r() * H, q(1, 4), q(1, 5)); }
    for (let i = 0; i < 26; i++) { const x = q(0, W), y = q(0, H), a = q(30, 150), b = q(20, 90), c = r() < 0.5 ? '#ffffff0a' : '#1d162410', d = r() * 3; wrap(() => blob(g, c, x, y, a, b, d)); }
    if (kind !== 'village' && kind !== 'stone' && kind !== 'plank') {
      for (let i = 0; i < 5; i++) { const x = q(60, W - 200), y = q(0, H), w = q(80, 200), h = q(60, 240); wrap(() => { rect(g, '#2d27362c', x, y, w, h); g.strokeStyle = '#2420303a'; g.lineWidth = 3; g.strokeRect(x, y, w, h); }); }
      for (let i = 0; i < 8; i++) { const p = [[q(0, W), q(0, H)]]; for (let k = 0; k < 7; k++) p.push([p[k][0] + q(-50, 50), p[k][1] + q(8, 50)]); wrap(() => line(g, '#211b2a66', 2.5, ...p)); }
    }
    if (kind === 'deck' || kind === 'harbor') for (let y = 0; y < H; y += 512) { rect(g, '#2e2836', 0, y, W, 7); rect(g, '#ffffff22', 0, y + 7, W, 3); }
    for (const x of [W * 0.3, W * 0.42, W * 0.6, W * 0.72]) { const k = g.createLinearGradient(x - 34, 0, x + 34, 0); k.addColorStop(0, '#17121e00'); k.addColorStop(0.5, '#17121e30'); k.addColorStop(1, '#17121e00'); g.fillStyle = k; g.fillRect(x - 34, 0, 68, H); } // 바퀴가 자주 지난 자리
    const wear = (x, y, w, h, c) => { rect(g, c, x, y, w, h); for (let i = 0; i < h / 7; i++) { g.fillStyle = base + 'b0'; g.fillRect(x + r() * w, y + r() * h, q(1, 6), q(1, 5)); } }, ln = kind === 'plank' ? '#f6e3c2' : '#fff1dc';
    wear(30, 0, 13, H, ln); wear(W - 43, 0, 13, H, ln);
    if (kind !== 'stone' && kind !== 'plank') for (const x of [1 / 3, 2 / 3]) for (const y of [0, 512]) wear(W * x - 5, y + 40, 10, 250, kind === 'beach' ? '#ffd27a' : ln);
    rect(g, '#ffffff0c', 0, 0, W, H / 2);
  }, true);
}
/** 비탈·풀밭에 곱하는 그림 */
export const ground = () => canvasTex(512, 512, (g, w, h) => { const r = rng(9); rect(g, '#d8d0c4', 0, 0, w, h); for (let i = 0; i < 260; i++) { const x = r() * w, y = r() * h, a = 10 + r() * 50, c = r() < 0.5 ? '#ffffff1e' : '#5a4a3a1a'; for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) blob(g, c, x + dx, y + dy, a, a * 0.6, r() * 0); } for (let i = 0; i < 2600; i++) { const x = r() * w, y = r() * h; line(g, r() < 0.5 ? '#ffffff38' : '#3a3a2030', 2, [x, y], [x + r() * 6 - 3, y - 4 - r() * 9]); } }, true);
export const rockTex = () => canvasTex(1024, 1024, (g, w, h) => {
  const r = rng(21), q = (a, b) => a + r() * (b - a); rect(g, '#cdc5bb', 0, 0, w, h);
  for (let i = 0; i < 240; i++) blob(g, r() < 0.5 ? '#fff4e222' : '#6e668014', r() * w, r() * h, q(40, 170), q(16, 70));
  for (let y = 0; y < h;) { const t = q(26, 90), a = q(4, 16), b = Math.floor(q(1, 4)), f = r() * 6, e = (x) => Math.sin(x / w * 6.2832 * b + f) * a + Math.sin(x / w * 6.2832 * 7 + f * 2) * 3.5; g.fillStyle = ['#7f788a2c', '#fff6e638', '#6a647c26', '#f2e4c82c'][Math.floor(r() * 4)]; for (const d of [-h, 0]) { g.beginPath(); g.moveTo(0, y + d + e(0)); for (let x = 0; x <= w; x += 16) g.lineTo(x, y + d + e(x)); for (let x = w; x >= 0; x -= 16) g.lineTo(x, y + d + t + e(x)); g.fill(); for (let x = 0; x < w; x += 16) if (r() < 0.72) { line(g, '#58506a5c', q(1.5, 4), [x, y + d + e(x)], [x + 16, y + d + e(x + 16)]); line(g, '#fff0d84a', 2, [x, y + d + e(x) + 4], [x + 16, y + d + e(x + 16) + 4]); } } y += t; }
  // 깨진 바위 면: 위쪽은 밝고 아래쪽은 그늘
  for (let i = 0; i < 420; i++) { const x = r() * w, y = r() * h, a = q(16, 62), b = q(12, 44), p = [[-a, q(-b, 0)], [q(-a, 0) * 0.5, -b], [a * q(0.5, 1), -b * q(0.3, 1)], [a, b * q(0, 0.7)], [q(-0.3, 0.5) * a, b]], t = r(); g.fillStyle = t < 0.5 ? '#fff2dc1c' : '#5c566c1c'; g.beginPath(); p.forEach(([u, v], k) => g[k ? 'lineTo' : 'moveTo'](x + u, y + v)); g.fill(); line(g, '#fff0dc40', 2.5, [x + p[0][0], y + p[0][1]], [x + p[1][0], y + p[1][1]]); line(g, '#4c465a5e', 3, [x + p[3][0], y + p[3][1]], [x + p[4][0], y + p[4][1]]); }
  for (let i = 0; i < 60; i++) { let x = r() * w, y = r() * h; for (let k = 0; k < 5; k++) { const u = x + q(-12, 12), v = y + q(14, 44); line(g, '#46405238', q(1.5, 3.5), [x, y], [u, v]); x = u; y = v; } }
}, true);
/** 샛길 표지판: 페인트칠한 나무판 */
export const sign = (name, need, color) => canvasTex(768, 224, (g, w, h) => { rect(g, '#6d4a34', 0, 0, w, h); rect(g, '#f8ecd6', 10, 10, w - 20, h - 20); const r = rng(name.length * 7 + 1); for (let i = 0; i < 60; i++) line(g, '#b08a6020', 3, [r() * w, r() * h], [r() * w, r() * h]); rect(g, color, 22, 22, w - 44, 16); rect(g, color, 22, h - 38, w - 44, 16); text(g, name, w / 2, need ? 90 : 112, 84, '#3a2836'); if (need) text(g, need === true ? '에너지로 점프' : need, w / 2, 154, 42, color); });
