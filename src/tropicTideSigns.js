import * as THREE from 'three';
import { board, box, texture } from './harborKit.js';

const posts = new THREE.MeshStandardMaterial({ color: '#244645', roughness: .83 });
const gaugeFill = new THREE.MeshBasicMaterial({ color: '#85e5e1', toneMapped: false });
const gaugeMark = new THREE.MeshBasicMaterial({ color: '#ffda8a', toneMapped: false });
const states = [
  { title: '썰물', direction: '오른쪽  모래톱', bg: '#144539', tint: '#b8f4bb', arrow: '↗' },
  { title: '물 차는 중', direction: '직진  본선 권장', bg: '#664315', tint: '#ffdb8b', arrow: '↑' },
  { title: '밀물', direction: '직진  본선 권장', bg: '#672e2a', tint: '#ffd0b1', arrow: '↑' },
];

function face({ title, direction, bg, tint, arrow }) {
  return texture(768, 256, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = tint;
    ctx.fillRect(12, 12, 150, h - 24);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '800 136px system-ui';
    ctx.fillStyle = bg;
    ctx.fillText(arrow, 87, 117);
    ctx.fillStyle = '#fff8ea';
    ctx.font = '800 84px system-ui';
    ctx.fillText(title, 453, 82, 520);
    ctx.fillStyle = tint;
    ctx.font = '750 55px system-ui';
    ctx.fillText(direction, 453, 184, 535);
    ctx.strokeStyle = tint;
    ctx.lineWidth = 8;
    ctx.strokeRect(9, 9, w - 18, h - 18);
  });
}

export function addTideSigns(track, parent, routeFrame) {
  const { tide } = track.data;
  const maps = states.map(face);
  let waterBar;
  const panels = [-80, -16].map((m, i) => {
    const s = track.sampleAt(tide.t0 + m / track.length);
    const p = routeFrame(parent, track, s, s.hw + (i ? 4.8 : 5.2));
    const width = i ? 6.75 : 7.65, height = i ? 2.4 : 2.67, y = i ? 3.43 : 3.68;
    for (const side of [-1, 1]) box(p, posts, side * width * .35, y * .5, 0, .21, y, .22);
    box(p, posts, 0, y, 0, width + .27, height + .24, .27);
    const sign = board(p, maps[0], 0, y, .147, width, height);
    sign.userData.noBatch = true;
    if (i) {
      const x = -width*.5-.64, bottom = 2.45;
      const ruler = texture(256, 512, (ctx, w, h) => {
        ctx.fillStyle = '#163e45'; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = '#d4ebd9'; ctx.lineWidth = 12; ctx.strokeRect(8, 8, w-16, h-16);
        ctx.fillStyle = '#fcf6dd'; ctx.textAlign = 'center'; ctx.font = '800 69px system-ui';
        ctx.fillText('수위', w/2, 96);
        for (const tick of [174, 252, 331, 410]) ctx.fillRect(166,tick,43,5);
      });
      box(p, posts, x, 3.47, 0, 1.25, 2.36, .26);
      board(p, ruler, x, 3.47, .143, 1.15, 2.28);
      waterBar = box(p, gaugeFill, x-.15, bottom, .16, .32, 1, .02);
      waterBar.userData.noBatch = true;
      box(p, gaugeMark, x, bottom + (tide.crest-.23)*1.35/.98, .18, .78, .044, .02);
    }
    return sign;
  });

  return time => {
    const state = track.lowTide(time) ? (track.lowTide(time + 7) ? 0 : 1) : 2;
    for (const sign of panels) sign.material.map = maps[state];
    const height = .025 + (track.tideLevel(time)-.23)*1.35/.98;
    waterBar.scale.y = height;
    waterBar.position.y = 2.45 + height/2;
    return state;
  };
}
