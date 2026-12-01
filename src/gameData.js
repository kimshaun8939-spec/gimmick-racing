// 홈 화면·게임이 같이 쓰는 정보: 맵 목록(data/maps.json), 차 목록(carRoster.js), 마지막 선택, 맵 미리보기 그림
import { setMapVers } from './mapVer.js';
const LAST_KEY = 'gimmick.last'; // { map, car } 마지막으로 고른 맵·차

async function loadJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} 불러오기 실패`);
  return res.json();
}

// 맵 목록 (maps.json이 없거나 깨져도 게임은 되도록 기본값)
const FALLBACK_MAPS = [
  {
    "id": "starter",
    "file": "data/starter.json",
    "title": "변신 연습장",
    "subtitle": "한 바퀴에 가속 · 배 · 비행 · 점프를 다!",
    "desc": "처음 오신 분을 위한 짧고 넓은 코스. 출발 직선에서 가속 모드로 변신하고, 석호 물길에 들어가면 배, 활주로에서 날아올라 고리 두 개를 지나 착륙장에 내려요. 작은 점프대와 무지개 아치가 있는 기운 마지막 코너까지. 날기 싫으면 옆 땅길로 가도 돼요. 1.7 km · 2바퀴.",
    "tags": [
      "🔰 첫 레이스",
      "⚡ 가속 변신",
      "🚤 배 변신",
      "✈️ 비행 변신",
      "🦘 작은 점프",
      "🎡 놀이공원"
    ],
    "theme": [
      "#3fa9ff",
      "#0c3a66",
      "#ffd23f"
    ],
    "difficulty": 1,
    "length": 1686
  },
  {
    "id": "glacier",
    "file": "data/glacier.json",
    "title": "빙하 고속도로",
    "subtitle": "오로라 눈밭 고속 코스 · 시원하게 쭉쭉",
    "desc": "오로라가 춤추는 밤의 빙하 위를 달리는 빠른 코스. 길이 넓어서 긴 직선과 빠른 굽이는 마음껏 밟고, 직선 끝 제동 코너 4곳(출발 헤어핀·얼음 터널 끝·다리 뒤·마지막 코너)에서는 브레이크! 1 km 직선, 얼음 터널을 지나는 큰 내리막, 얼어붙은 강 위 다리. 2바퀴.",
    "tags": [
      "🏔️ 눈밭",
      "🌌 오로라",
      "💨 긴 직선",
      "🧊 얼음 터널",
      "🌉 빙하 다리"
    ],
    "theme": [
      "#1d4f7a",
      "#060d1c",
      "#7fffd4"
    ],
    "difficulty": 1
  },
  {
    "id": "sea",
    "file": "data/sea.json",
    "title": "노을 바닷가",
    "subtitle": "하얀 마을 · 절벽 · 바다 위 배 구간",
    "desc": "노을 진 항구에서 출발해 하얀 마을과 절벽 급커브를 지나, 큰 다리를 건너 등대섬으로. 바다에 들어가면 배로 변신해 부표 길·파도 점프·바다 동굴을 지나 해변으로 돌아와요. 2바퀴.",
    "tags": [
      "🌅 노을 바다",
      "🚤 배 변신",
      "🌊 파도 점프",
      "⛰️ 절벽 급커브",
      "🌉 큰 다리"
    ],
    "theme": [
      "#ff8a5c",
      "#2a1838",
      "#7fe3ff"
    ],
    "difficulty": 2
  },
  {
    "id": "jungle",
    "file": "data/jungle.json",
    "title": "정글 유적",
    "subtitle": "사원 문 + 용암 지하 세계",
    "desc": "울창한 정글의 피라미드 터널로 들어가면 용암이 끓는 지하 세계! 난간 없는 용암 길과, 용암이 빠졌을 때만 열리는 둑길 지름길이 있어요. 빙글빙글 도는 길을 지나 폭포 절벽으로 나와, 밧줄 다리와 둥실 뜨는 언덕, 동굴을 지나요. 2바퀴.",
    "tags": [
      "🌋 지하 세계로",
      "🌀 빙글빙글 길",
      "🌉 밧줄 다리",
      "🪨 둥실 언덕",
      "🦇 동굴",
      "🔥 용암 둑길"
    ],
    "theme": [
      "#2f6f25",
      "#1a0c06",
      "#ffb347"
    ],
    "difficulty": 2
  },
  {
    "id": "neon",
    "file": "data/neon.json",
    "title": "네온 도시",
    "subtitle": "비 내리는 밤의 미래 도시 코스",
    "desc": "네온 빌딩 숲 사이를 달리는 도시 코스. 빙글빙글 고가도로를 올라 다른 도로 위를 넘고, 빌딩을 뚫는 자석 터널에서 벽과 천장을 달리고, 포털 너머 지지직 차원의 둥실 언덕을 날아 도시로 돌아와요. 2바퀴.",
    "tags": [
      "🌃 밤의 도시",
      "🧲 벽·천장 터널",
      "⚡ 지지직 차원",
      "🟥 깜빡이는 길",
      "🪐 둥실 점프",
      "🌉 고가 교차"
    ],
    "theme": [
      "#2a0a4a",
      "#07051a",
      "#ff2f8e"
    ],
    "difficulty": 2
  },
  {
    "id": "quarry",
    "ver": 1,
    "file": "data/quarry.json",
    "title": "설화석 채석장",
    "subtitle": "움직이는 옆문 · 짧은 3바퀴 · 새벽 채석장",
    "desc": "반듯하게 깎은 흰 대리석 벽과 청록색 채석장 호수를 지나 세 바퀴를 달려요. 빨간 연석을 따라 연속 코너를 돌고, 오른쪽 지름길은 초록불과 남은 시간을 보고 고르세요. 왼쪽 바깥길은 언제나 열려 있어요. 1.82 km · 3바퀴.",
    "tags": ["움직이는 옆문", "연속 코너", "짧은 랩", "새벽 채석장"],
    "theme": ["#66537e", "#ad7363", "#f3d8b0"],
    "difficulty": 3,
    "length": 1822,
    "laps": 3
  },
  {
    "id": "mirage",
    "file": "data/mirage.json",
    "title": "신기루 협곡",
    "subtitle": "모래폭풍 속 안내등 · 협곡 벽 타기 · 오아시스",
    "desc": "붉은 바위 협곡을 달리며 비스듬한 벽을 타고 코너를 돌아요. 움직이는 모래폭풍 안에서는 청록색 안내등과 바닥 선이 길을 알려 줘요. 옆바람·뒷바람, 매끈한 모래 언덕, 태양 신전과 오아시스까지. 5.67 km · 2바퀴.",
    "tags": [
      "🏜️ 사막 협곡",
      "💠 모래폭풍 안내등",
      "⤴️ 협곡 벽 타기",
      "🌴 오아시스",
      "🎈 열기구"
    ],
    "theme": [
      "#c18b57",
      "#23576c",
      "#ffdc8c"
    ],
    "difficulty": 3,
    "length": 5671
  },
  {
    "id": "foundry",
    "file": "data/foundry.json",
    "title": "톱니바퀴 공장",
    "subtitle": "쇳물 공장 도시 · 교차 고가 · 움직이는 도로",
    "desc": "거대한 톱니와 쇳물이 흐르는 공장 도시를 달려요. 25 m 높이로 엇갈리는 고가도로, 비스듬히 기운 쇳물 그릇 코너, 긴 고가 내리막 끝과 적재장의 급브레이크 코너, 급커브와 지그재그, 빙글 도는 원판 길, 앞으로·뒤로 흐르는 벨트 길과 옆으로 미는 벨트. 머리 위 화물열차와 로봇팔도 움직여요. 5.95 km · 2바퀴.",
    "tags": [
      "⚙️ 움직이는 벨트 길",
      "🔄 빙글 도는 원판",
      "🌉 교차 고가",
      "🔥 쇳물 그릇 코너",
      "🚂 움직이는 공장"
    ],
    "theme": [
      "#a9793c",
      "#173f3f",
      "#ffdc91"
    ],
    "difficulty": 3,
    "length": 5952
  },
  {
    "id": "moon",
    "file": "data/moon.json",
    "title": "달 중력 기지",
    "subtitle": "둥실 멀리뛰기 지름길 + 거꾸로 고리",
    "desc": "지구가 뜬 검은 하늘 아래 달 기지를 도는 코스. 몸이 가벼워지는 구역에서는 협곡을 둥실 뛰어넘고, 몸이 무거워지는 내리막을 지나, 자석 고리 길에서 거꾸로 한 바퀴 돌아요. 2바퀴.",
    "tags": [
      "🚀 구덩이 멀리뛰기",
      "🌙 둥실 점프",
      "🔄 거꾸로 고리",
      "⬇️ 무거운 중력",
      "🛰️ 달 기지"
    ],
    "theme": [
      "#2b3350",
      "#05060c",
      "#c08cff"
    ],
    "difficulty": 3
  },
  {
    "id": "gp",
    "file": "data/grandprix.json",
    "title": "구름섬 그랑프리",
    "subtitle": "하늘 섬 + 우주 차원",
    "desc": "구름 위 섬들을 다리로 잇는 긴 그랑프리. 포털을 지나 우주를 달리고, 활주로에서는 비행기로 변신해 고리를 통과해요.",
    "tags": [
      "🌌 우주 차원",
      "✈️ 비행 루트",
      "🌉 다리",
      "🏁 긴 코스"
    ],
    "theme": [
      "#3b2b74",
      "#0e1030",
      "#9ad8ff"
    ],
    "difficulty": 3
  },
  {
    "id": "volcano",
    "file": "data/volcano.json",
    "title": "화산 지대",
    "subtitle": "낭떠러지 산길 · 용암 점프 · 아주 어려움",
    "desc": "불을 뿜는 화산을 지나는 아주 어려운 코스. 지그재그 급커브로 산을 올라, 양쪽이 낭떠러지인 칼날 능선을 달리고, 용암 협곡을 뛰어넘고 절벽에서 뛰어내려요. 길 끝 밖은 용암! 1바퀴 약 3분.",
    "tags": [
      "🌋 화산",
      "⛰️ 낭떠러지 산길",
      "🔥 용암 점프",
      "🪂 절벽 낙하",
      "💀 아주 어려움"
    ],
    "theme": [
      "#7a1e0c",
      "#140504",
      "#ff8a2a"
    ],
    "difficulty": 4
  }
];
// 누락된 카드도 같은 난이도 순서로 복구.
const EXTRA_MAPS = FALLBACK_MAPS.map(m => ({ ...m, extra: true }));
const MAP_ORDER = ["starter","glacier","sea","jungle","neon","quarry","mirage","foundry","moon","gp","volcano"];
let mapsPromise = null;
export function loadMaps() {
  if (!mapsPromise)
    mapsPromise = loadJSON('data/maps.json')
      .then((d) => (setMapVers(d.maps), d.maps)) // 코스 버전 (mapVer.js): 기록 키 'glacier@2'
      .catch(() => FALLBACK_MAPS)
      .then((list) => [...list, ...EXTRA_MAPS.filter((e) => !list.some((m) => m.id === e.id))].sort((a, b) => MAP_ORDER.indexOf(a.id) - MAP_ORDER.indexOf(b.id)));
  return mapsPromise;
}

/**
 * 차 등급(클래스): data/cars.json의 classes + 차마다 class. 없으면 빈 목록 (홈 화면이 등급 탭 없이 보여 줌)
 * @returns {Promise<{ classes: {id,name,desc,color}[], classOf: Record<string,string> }>}
 */
let classesPromise = null;
export function loadCarClasses() {
  if (!classesPromise)
    classesPromise = loadJSON('data/cars.json')
      .then((d) => ({
        classes: Array.isArray(d.classes) ? d.classes.filter((c) => c && c.id) : [],
        classOf: Object.fromEntries((d.cars || []).filter((c) => c && c.id).map((c) => [c.id, c.class || null])),
      }))
      .catch(() => ({ classes: [], classOf: {} }));
  return classesPromise;
}

// 차 목록: carRoster.js (차 담당 에이전트가 만듦). 불러오기 실패하면 기본 차 하나만
let rosterPromise = null;
export function loadRoster() {
  if (!rosterPromise) {
    rosterPromise = import('./carRoster.js').catch((err) => {
      console.warn('carRoster.js 불러오기 실패 → 기본 차만 사용', err);
      return {
        DEFAULT_CAR_ID: 'f1',
        async listCars() {
          return [{ id: 'f1', name: '블레이즈', tag: '경주 머신 · 균형형', desc: '기본 차', stats: { speed: 3, accel: 4, handling: 4, grip: 4, boost: 3 }, look: '#e8463a' }];
        },
        async loadCarConfig() {
          const cfg = await loadJSON('data/car.json');
          cfg.carId = 'f1';
          cfg.carName = '블레이즈';
          cfg.look = '#e8463a';
          return cfg;
        },
      };
    });
  }
  return rosterPromise;
}

export function getLast() {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) || '{}') || {};
  } catch {
    return {};
  }
}
export function setLast(v) {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ ...getLast(), ...v }));
  } catch {}
}

/**
 * 게임 주소: ?map=..&car=..(&그 밖에)
 *   extra: { mode: 'race' | 'time', tutorial: 1, room: 'ABCD', ... } (값이 null/undefined/''/false면 안 넣음)
 */
export function raceUrl(map, car, extra = {}) {
  const u = new URL(location.href);
  u.search = '';
  u.searchParams.set('map', map);
  if (car) u.searchParams.set('car', car);
  for (const [k, v] of Object.entries(extra || {})) if (v != null && v !== '' && v !== false) u.searchParams.set(k, String(v));
  return u.toString();
}

/** 레이스 방식: 주소의 mode 값, 화면 이름 */
export const RACE_MODES = [
  { id: 'race', icon: '🏁', name: '봇 레이스', desc: '봇들과 순위 경쟁' },
  { id: 'item', icon: '🎁', name: '파워업 레이스', desc: '아이템 상자를 먹고 부스터·로켓·방어막으로 싸우는 봇 레이스!' },
  { id: 'champ', icon: '🏆', name: '챔피언십', desc: '여러 맵 시즌 · 점수로 챔피언 경쟁' },
  { id: 'time', icon: '⏱️', name: '타임 어택', desc: '혼자 달리며 고스트와 기록 경쟁' },
  { id: 'net', icon: '🌐', name: '멀티플레이', desc: '친구와 방 코드로 같이 달리기' },
  { id: 'free', icon: '🧭', name: '자유 연습', desc: '혼자 편하게 (기록은 남아요)' },
];
/** 튜토리얼 주소 (그랑프리) */
export function tutorialUrl(car, extra = {}) {
  return raceUrl(extra.map || 'gp', car, { tutorial: 1, ...extra, map: undefined });
}
/** 홈 화면 주소 (page = 'car' | 'map' 이면 그 화면부터) */
export function homeUrl(page) {
  const u = new URL(location.href);
  u.search = '';
  if (page) u.searchParams.set('menu', page);
  return u.toString();
}

/** Catmull-Rom 닫힌 곡선 → 촘촘한 점 [x, y, z] (미리보기·길이 계산용) */
export function sampleOutline(data, perSeg = 12) {
  const s = data.scale || 1;
  const P = (data.points || []).map((p) => (p.length >= 3 ? [p[0] * s, p[1] * s, p[2] * s] : [p[0] * s, 0, p[1] * s]));
  const n = P.length;
  const out = [];
  if (n < 3) return out;
  for (let i = 0; i < n; i++) {
    const p0 = P[(i - 1 + n) % n], p1 = P[i], p2 = P[(i + 1) % n], p3 = P[(i + 2) % n];
    for (let k = 0; k < perSeg; k++) {
      const t = k / perSeg, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1]), f(p0[2], p1[2], p2[2], p3[2])]);
    }
  }
  return out;
}

export function outlineLength(pts) {
  let L = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    L += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  }
  return L;
}

/** 맵 미리보기 그림: 위에서 본 코스 모양 (빛나는 선 + 출발점) */
export function drawTrackThumb(canvas, pts, theme, opts = {}) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const [c1, c2, line] = theme || ['#2b3f6b', '#141c33', '#ffcf3f'];
  const bg = g.createLinearGradient(0, 0, W * 0.3, H);
  bg.addColorStop(0, c1);
  bg.addColorStop(1, c2);
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  // 잔잔한 격자
  g.strokeStyle = 'rgba(255,255,255,0.05)';
  g.lineWidth = 1;
  for (let x = 0; x < W; x += 18) (g.beginPath(), g.moveTo(x + 0.5, 0), g.lineTo(x + 0.5, H), g.stroke());
  for (let y = 0; y < H; y += 18) (g.beginPath(), g.moveTo(0, y + 0.5), g.lineTo(W, y + 0.5), g.stroke());
  if (!pts.length) return;
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[2]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minZ = Math.min(...zs), maxZ = Math.max(...zs);
  const pad = opts.pad ?? 18;
  const sc = Math.min((W - pad * 2) / (maxX - minX || 1), (H - pad * 2) / (maxZ - minZ || 1));
  const ox = (W - (maxX - minX) * sc) / 2, oz = (H - (maxZ - minZ) * sc) / 2;
  // 게임 미니맵과 같은 방향 (x 뒤집음)
  const to = (p) => [W - ox - (p[0] - minX) * sc, H - oz - (p[2] - minZ) * sc];
  g.lineJoin = g.lineCap = 'round';
  const path = () => {
    g.beginPath();
    pts.forEach((p, i) => {
      const [u, v] = to(p);
      i ? g.lineTo(u, v) : g.moveTo(u, v);
    });
    g.closePath();
  };
  path();
  g.strokeStyle = 'rgba(0,0,0,0.45)';
  g.lineWidth = 9;
  g.stroke();
  g.shadowColor = line;
  g.shadowBlur = 12;
  g.strokeStyle = line;
  g.lineWidth = 3.2;
  g.stroke();
  g.shadowBlur = 0;
  g.strokeStyle = 'rgba(255,255,255,0.85)';
  g.lineWidth = 1.1;
  g.stroke();
  // 출발점 (체크 무늬 깃발 점)
  const [sx, sy] = to(pts[0]);
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(sx, sy, 5, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#111';
  g.beginPath();
  g.arc(sx, sy, 2.4, 0, Math.PI * 2);
  g.fill();
}
