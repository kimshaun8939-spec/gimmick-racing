import { t } from './i18n.js';
// 레이싱 라인 표시 (F1 게임의 주행 라인 보조처럼) + 에이펙스 알림
//
//   도로 위에 얇은 띠로 "가장 빠른 길"을 그립니다. 차 앞 약 170 m만 보이고, 색으로 알려 줍니다.
//     초록 = 계속 가속, 노랑 = 액셀을 떼거나 감속 준비, 빨강 = 지금 브레이크
//   L 키로 켜고 끔 (브라우저에 기억)
//   코너 안쪽 연석(에이펙스)을 빠르게 스치면 "에이펙스!" 표시 + 살짝 가속 (판정은 car.js의 checkApex)
import * as THREE from 'three';
import { latBase, lineCarModel, STEER_OLD, steerRearLoad } from './car.js';
import { createLineBrakeCue } from './brakeNeed.js';

const HALF = 0.5; // 띠 반폭 (m)
const LIFT = 0.07; // 도로 위로 띄우는 높이 (연석 0.02~0.04보다 위)
const AHEAD = 170, BEHIND = 12; // 보이는 범위 (m)
const GREEN = new THREE.Color('#38e86b'), YELLOW = new THREE.Color('#ffd23a'), RED = new THREE.Color('#ff3b30');
const steering = { latBase, steerRearLoad, oldSteering: STEER_OLD };

function stripeTexture() {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 4;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 64, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.06, 'rgba(5,12,24,0.95)');
  grad.addColorStop(0.18, 'rgba(5,12,24,1)');
  grad.addColorStop(0.25, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,255,255,1)');
  grad.addColorStop(0.75, 'rgba(255,255,255,1)');
  grad.addColorStop(0.82, 'rgba(5,12,24,1)');
  grad.addColorStop(0.94, 'rgba(5,12,24,0.95)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createRacingLineFx(scene, track, car) {
  const popup = createApexPopup();
  const cornerPop = createCornerPopup();
  const line = track.racingLine;
  if (!line) return { update() {}, toggle: () => false, apex() {}, visible: false, line: null, nearColor: 'green' };
  const N = line.N;
  const prof = line.profile(lineCarModel(car.cfg));
  car._lineProfile = prof; // 에이펙스 판정도 같은 속도 계획을 씀
  const lineY = track.lineY || (() => 0);
  const water = (i) => (track.isWaterT ? track.isWaterT(i / N) : false);

  // 고리를 두 번 이어 붙인 띠 (어느 구간이든 drawRange 한 번으로 그릴 수 있게)
  const ROWS = 2 * N + 1;
  const pos = new Float32Array(ROWS * 2 * 3);
  const col = new Float32Array(ROWS * 2 * 4);
  const uv = new Float32Array(ROWS * 2 * 2);
  const W = (i) => ((i % N) + N) % N;
  let v = 0;
  for (let r = 0; r < ROWS; r++) {
    const i = W(r), a = W(i - 1), b = W(i + 1);
    let dx = line.x[b] - line.x[a], dz = line.z[b] - line.z[a];
    const l = Math.hypot(dx, dz) || 1;
    dx /= l;
    dz /= l;
    // 진행 방향의 오른쪽 = (-dz, dx)
    const nx = -dz, nz = dx;
    for (let k = 0; k < 2; k++) {
      const sgn = k === 0 ? -1 : 1;
      const o = (r * 2 + k) * 3;
      pos[o] = line.x[i] + nx * HALF * sgn;
      pos[o + 2] = line.z[i] + nz * HALF * sgn;
      pos[o + 1] = lineY(i, HALF * sgn) + LIFT;
      uv[(r * 2 + k) * 2] = k;
      uv[(r * 2 + k) * 2 + 1] = v;
    }
    v += line.seg[i] / 4;
  }
  const idx = new Uint32Array((ROWS - 1) * 6);
  for (let r = 0; r < ROWS - 1; r++) {
    const a = r * 2, b = a + 1, c = a + 2, d = a + 3;
    idx.set([a, c, b, b, c, d], r * 6);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const colAttr = new THREE.BufferAttribute(col, 4);
  colAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('color', colAttr);
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  const mat = new THREE.MeshBasicMaterial({
    map: stripeTexture(), vertexColors: true, transparent: true, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  scene.add(mesh);

  let visible = true;
  try {
    visible = localStorage.getItem('racingLine') !== 'off';
  } catch {}
  mesh.visible = visible;

  const ds = track.length / N;
  const back = Math.round(BEHIND / ds), ahead = Math.min(N - back - 1, Math.round(AHEAD / ds));
  const cue = createLineBrakeCue(track, car, steering);
  const wet = Uint8Array.from({ length: N }, (_, i) => water(i) ? 1 : 0);
  const tmp = new THREE.Color();
  let level = 0, end = 0, lastFrame = 0, lastIndex = -1, nearColor = 'green';
  let lastCar = null, lastSim = 0, lastRed = -Infinity;
  // linesteady 2026-12-03 (사용자 "레이싱 라인 색이 위치에 따라 계속 변함, 너무 심함"): 매 순간 계산한 색(raw)을 그대로 쓰지 않고
  //   더 급한 색은 잠깐(빨강 0.07초·노랑 0.12초) 이어질 때만 띄우고, 덜 급한 색으로는 한 단계씩(빨강→노랑 0.12초·노랑→초록 0.15초) 내려옴
  //   → 핸들을 톡톡 꺾거나 라인에서 조금 벗어날 때 초록·노랑·빨강이 번갈아 튀지 않음. &linesteady=0 = 예전
  const STEADY = !/[?&]linesteady=0/.test(globalThis.location?.search || '');
  const RANK = { green: 0, yellow: 1, red: 2 }, UP_HOLD = { yellow: 0.12, red: 0.07 }, DOWN_HOLD = { red: 0.12, yellow: 0.15 };
  let rawColor = 'green', rawPrev = 'green', rawSince = 0, shownSince = 0;

  function update(car) {
    const show = visible && car.grounded && !car.flying && car.trackInfo && car.trackInfo.dist < track.width + 8;
    mesh.visible = show;
    if (!show) {
      lastIndex = -1;
      lastRed = -Infinity;
      nearColor = 'green';
      return;
    }
    const ci = car.trackInfo.index % N;
    const start = W(ci - back); // 0 ≤ start < N, 끝은 2N 안
    const count = back + ahead;
    cue.update(car);
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastFrame) / 1000);
    const jump = Math.min(W(ci - lastIndex), W(lastIndex - ci));
    const sim = car.simT;
    const reset = lastCar !== car || lastIndex < 0 || sim < lastSim ||
      jump * ds > Math.max(12, car.speed * Math.max(dt, sim - lastSim) * 2);
    if (reset) lastRed = -Infinity;
    if (cue.urgency === 2) lastRed = sim;
    // 제동 신호는 즉시 띄우고, 빨강이 끝나면 잠깐 노랑을 거쳐 가속 신호를 준다.
    const raw = cue.urgency === 2 ? 'red' : cue.urgency > 0 || sim - lastRed < 0.22 ? 'yellow' : 'green';
    rawColor = raw;
    let color = raw;
    if (STEADY) {
      if (reset) {
        rawPrev = raw;
        rawSince = shownSince = sim;
      } else {
        if (raw !== rawPrev) {
          rawPrev = raw;
          rawSince = sim;
        }
        const held = sim - rawSince;
        color = nearColor;
        if (RANK[raw] > RANK[nearColor] && held >= UP_HOLD[raw]) color = raw;
        else if (RANK[raw] < RANK[nearColor] && held >= DOWN_HOLD[nearColor] && sim - shownSince >= DOWN_HOLD[nearColor]) color = nearColor === 'red' ? 'yellow' : 'green';
      }
    }
    const travel = Math.max(0, car.speed * Math.max(0, sim - lastSim));
    // 보이는 색이 계산한 색과 같으면 그 값을, 아직 붙잡고 있는 색이면 앞서 띄운 거리를 차가 간 만큼 줄여 씀
    const nextLevel = color === raw ? (color === 'yellow' ? Math.max(0.8, cue.urgency) : cue.urgency) : color === 'red' ? 2 : color === 'yellow' ? Math.max(0.8, Math.min(1, level || 0.8)) : 0;
    const nextEnd = color === 'green' ? 0 : color === raw ? Math.max(8, cue.end) : Math.max(8, (end || 8) - travel);
    if (color !== nearColor) shownSince = sim;
    if (color !== nearColor || reset) {
      // 페달을 바꿀 때 차 바로 앞 색도 같은 프레임에 바뀐다.
      level = nextLevel;
      end = nextEnd;
    } else {
      const mix = 1 - Math.exp(-dt * 24);
      level += (nextLevel - level) * mix;
      end += (nextEnd - end) * mix;
    }
    nearColor = color;
    lastCar = car;
    lastSim = sim;
    lastIndex = ci;
    lastFrame = now;
    let d = -back * ds;
    const fade = Math.max(6, car.speed * 0.24);
    for (let k = 0; k <= count; k++) {
      const r = start + k, i = r < N ? r : r - N;
      if (k === back) d = 0;
      const value = level * Math.max(0, Math.min(1, 1 - (d - end - 1) / fade));
      if (value > 1) tmp.copy(YELLOW).lerp(RED, value - 1);
      else tmp.copy(GREEN).lerp(YELLOW, value);
      // 차 바로 아래와 먼 끝은 흐리게
      let a = 0.94; // 밝은 눈·모래·빛나는 도로에서도 윤곽을 남김
      if (k < back + 4) a *= THREE.MathUtils.clamp((k - back + 4) / 8, 0, 1);
      a *= THREE.MathUtils.clamp((count - k) / (ahead * 0.3), 0, 1);
      if (wet[i]) a = 0;
      for (let s = 0; s < 2; s++) {
        const o = (r * 2 + s) * 4;
        col[o] = tmp.r;
        col[o + 1] = tmp.g;
        col[o + 2] = tmp.b;
        col[o + 3] = a;
      }
      d += line.seg[i];
    }
    colAttr.clearUpdateRanges();
    colAttr.addUpdateRange(start * 8, (count + 1) * 8);
    colAttr.needsUpdate = true;
    geo.setDrawRange(start * 6, count * 6);
  }

  return {
    line,
    profile: prof,
    /** 시험용: 매 순간 계산한 색 (붙잡기 전) */
    get rawColor() {
      return rawColor;
    },
    get nearColor() {
      return nearColor;
    },
    get visible() {
      return visible;
    },
    update,
    /** L 키: 켜기/끄기. 켜졌으면 true */
    toggle() {
      visible = !visible;
      try {
        localStorage.setItem('racingLine', visible ? 'on' : 'off');
      } catch {}
      return visible;
    },
    /** 에이펙스 성공 알림 */
    apex(info) {
      popup.show(info);
    },
    miss() {
      popup.miss();
    },
    /** 코너 탈출 알림 (car.lastCornerInfo, 내 최고 기록과 차이 초) */
    corner(info, delta) {
      cornerPop.show(info, delta);
    },
  };
}

/** 화면 위쪽 가운데에 잠깐 뜨는 "에이펙스!" 글자 */
function createApexPopup() {
  const el = document.createElement('div');
  el.className = 'racing-line-notice apex-notice';
  Object.assign(el.style, {
    position: 'fixed', left: '50%', top: '24%', transform: 'translate(-50%, 0) scale(1)', pointerEvents: 'none',
    font: '800 26px/1.1 system-ui, sans-serif', letterSpacing: '0.04em', color: '#ffd23a', textAlign: 'center',
    textShadow: '0 2px 0 #000a, 0 0 14px #0008', opacity: '0', transition: 'opacity 0.5s ease-out, transform 0.5s ease-out', zIndex: 3,
  });
  document.body.appendChild(el);
  let timer = 0;
  const flash = (html, color) => {
    el.innerHTML = html;
    el.style.color = color;
    el.style.transition = 'none';
    el.style.opacity = '1';
    el.style.transform = 'translate(-50%, 0) scale(1.18)';
    void el.offsetWidth;
    el.style.transition = 'opacity 0.6s ease-out 0.5s, transform 0.25s ease-out';
    el.style.transform = 'translate(-50%, 0) scale(1)';
    el.style.opacity = '0';
    clearTimeout(timer);
  };
  return {
    show({ perfect, combo }) {
      void combo; // 연속 수는 코너 탈출 알림의 '연계 ×n'으로 대신함
      flash(perfect ? t("perfect_apex") : t("apex_6"), perfect ? '#7dff6a' : '#ffd23a');
    },
    miss() {
      flash(`<span style="font-size:16px">${t("continuous_interruption")}</span>`, '#ffffffcc');
    },
  };
}

/**
 * 코너를 빠져나갈 때 에이펙스 글자 바로 아래에 작게 뜨는 한 줄
 *   [T3] 깔끔한 코너 · 연계 ×2   −0.12초
 * 깔끔한 코너 = 에이펙스 + 좋은 탈출, 연계 = 이어진 코너를 연달아 깔끔하게
 */
function createCornerPopup() {
  const el = document.createElement('div');
  el.className = 'racing-line-notice corner-notice';
  Object.assign(el.style, {
    position: 'fixed', left: '50%', top: 'calc(24% + 36px)', transform: 'translate(-50%, 0)', pointerEvents: 'none',
    font: '700 15px/1.2 system-ui, sans-serif', letterSpacing: '0.03em', color: '#fff', textAlign: 'center', whiteSpace: 'nowrap',
    textShadow: '0 1px 0 #000c, 0 0 8px #0009', opacity: '0', zIndex: 3,
  });
  document.body.appendChild(el);
  const fmt = (d) => t("s_2", { v0: d < 0 ? '−' : '+', v1: Math.abs(d).toFixed(2) });
  return {
    show(info, delta) {
      if (!info) return;
      let label = '';
      if (info.clean) label = info.chain >= 2 ? `<span style="color:#7dff6a">${t("linked", { v0: info.chain })}</span>` : `<span style="color:#7dff6a">${t("a_neat_corner")}</span>`;
      else if (info.goodExit) label = `<span style="color:#bfe9ff">${t("good_escape")}</span>`;
      else if (info.broke) label = `<span style="color:#ffffffaa">${t("disconnection")}</span>`;
      const d = delta == null || Math.abs(delta) < 0.005 ? '' : `<span style="margin-left:10px;color:${delta < 0 ? '#7dff6a' : '#ff6b5e'}">${fmt(delta)}</span>`;
      if (!label && !d) return;
      const tag = `<span style="display:inline-block;padding:1px 6px;margin-right:8px;border-radius:4px;background:#ffffff26;font-size:13px">T${info.num}</span>`;
      // 깔끔하게 돌았고 다음 코너가 바로 이어지면 "→ T4" (이어서 잘 돌면 연계)
      const next = info.clean && info.nextLinked && info.nextNum ? `<span style="margin-left:8px;color:#ffffff99;font-size:13px">→ T${info.nextNum}</span>` : '';
      el.innerHTML = tag + label + d + next;
      el.style.transition = 'none';
      el.style.opacity = '1';
      void el.offsetWidth;
      el.style.transition = 'opacity 0.5s ease-out 1.1s';
      el.style.opacity = '0';
    },
  };
}
