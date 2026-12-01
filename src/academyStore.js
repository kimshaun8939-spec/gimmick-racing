import { t } from './i18n.js';
// 드라이빙 아카데미: 레슨·라이선스 목록(글자만) + 내 메달·라이선스 저장 (2026-11-12)
//   홈 화면(home.js), 게임 속 아카데미(academy.js), 결과 화면 배지 등 어디서나 가볍게 불러 씀 (Three.js 안 씀)
//   저장: localStorage 'gimmick.academy' = { v: 1, lessons: { 레슨 id: { medal 0~3, pts 0~1, tries, at } }, licenses: { C: { at, car }, ... }, paid: { 보상 키: true } }
//   메달: 1 = 동 🥉, 2 = 은 🥈, 3 = 금 🥇 (성적표 점수 pts: ✓ = 2점, △ = 1점, ✗ = 0점을 만점으로 나눔)
//   아무것도 잠그지 않음 (레이스·차·맵은 그대로). 라이선스 보상 = 배지·색·XP
//   TODO(나중): 여러 기기 합치기 (레벨 gr_xp처럼 서버에 올려 합치기)는 아직 없음 → 지금은 이 브라우저에만
import { licenseBadge } from './academyArt.js'; // 라이선스 방패 그림 (Codex 담당 파일, 가져다 쓰기만)
const KEY = 'gimmick.academy';

/** 레슨 묶음 (홈 화면 칸 제목) */
export const GROUPS = [
  { id: 'basic', name: t("basics_braking_pedals"), icon: '🦶' },
  { id: 'corner', name: t("cornering"), icon: '↪️' },
  { id: 'race', name: t("racecraft"), icon: '🏁' },
  { id: 'special', name: t("transformations_special_techniques"), icon: '✨' },
];

/**
 * 레슨 (글자·맵만, 진행 코드는 academyLessons.js)
 *   map: 연습하는 맵, extra: 게임 주소에 더 붙일 것 (봇이 필요한 레슨 등), art: academyArt.js 그림 키
 */
export const LESSONS = [
  { id: 'brake', icon: '🛑', name: t("break_point_2"), short: t("when_and_how_hard_do_you"), group: 'basic', map: 'gp', art: 'brakePoint', mins: 2 },
  { id: 'trail', icon: '🎚️', name: t("trail_breaking"), short: t("start_bending_with_a_little_break"), group: 'basic', map: 'gp', art: 'trailBrake', mins: 2 },
  { id: 'lift', icon: '🦶', name: t("lift_off"), short: t("take_off_the_acceleration_for_a"), group: 'basic', map: 'gp', art: 'liftOff', mins: 2 },
  { id: 'late', icon: '↪️', name: t("break_late_and_accelerate_quickly"), short: t("the_long_straight_front_corner_is"), group: 'corner', map: 'gp', art: 'lateApex', mins: 2 },
  { id: 'chain', icon: '🔗', name: t("continuous_corner_connections"), short: t("thinking_of_two_corners_at_once"), group: 'corner', map: 'gp', art: 'chicane', mins: 3 },
  { id: 'kerb', icon: '🟥', name: t("writing_curb"), short: t("wide_the_road_from_red_to"), group: 'corner', map: 'gp', art: 'kerbs', mins: 2 },
  { id: 'slip', icon: '💨', name: t("slipstream"), short: t("it_sticks_close_to_the_back_2"), group: 'race', map: 'gp', art: 'slipstream', mins: 2, extra: { mode: 'race', bots: 1, botLevel: 'normal', intro: 0, tow: 0, drs: 0 } },
  { id: 'fly', icon: '✈️', name: t("flight_route_2"), short: t("runway_4_rings_landing_area"), group: 'special', map: 'gp', art: 'fly', mins: 2 },
  { id: 'boat', icon: '🚤', name: t("boat_waterway"), short: t("cut_off_the_water_in_advance"), group: 'special', map: 'sea', art: 'boat', mins: 2 },
];
/**
 * 숨긴 레슨 (목록·메달 개수·업적 '모든 레슨'에 안 셈): DRS는 2026-11-15에 게임에서 꺼 둠 (사용자 요청)
 *   레슨 코드(academyLessons.js RUN.drs)는 남김 → 주소 ?academy=drs로만 열림 (drs: 1 = 이 판만 DRS 켬)
 */
export const HIDDEN_LESSONS = [
  // 드리프트 레슨은 2026-11-15 드리프트 기능과 함께 없앰 (사용자 요청): 예전 메달 이름 표시용으로만 남김 (레슨 코드 없음 → ?academy=drift는 첫 레슨으로)
  { id: 'drift', icon: '🌀', name: t("drift_retired_lesson"), short: '', group: 'special', map: 'gp', art: 'drift', mins: 2, hidden: true, retired: true },
  { id: 'drs', icon: '🟩', name: 'DRS', short: t("the_hind_wings_open_within_1"), group: 'race', map: 'gp', art: 'drs', mins: 2, hidden: true, extra: { mode: 'race', bots: 1, botLevel: 'normal', intro: 0, tow: 0, drs: 1 } },
];
/** 시험에만 나오는 과제 (레슨 카드는 없음) */
export const EXAM_TASKS = {
  lap: { id: 'lap', icon: '⏱️', name: t("one_clean_turn"), short: t("one_round_of_the_glacier_highway"), map: 'glacier', art: 'lateApex' },
};
export const lessonMeta = (id) => LESSONS.find((l) => l.id === id) || EXAM_TASKS[id] || HIDDEN_LESSONS.find((l) => l.id === id) || null;

/**
 * 라이선스 시험: 과제 3개, 과제마다 기회 2번 (좋은 쪽), 모든 과제가 need 메달 이상이면 합격
 *   paint = unlocks.js PAINTS의 색 id (라이선스 색), xp = 처음 땄을 때 경험치
 */
export const LICENSES = [
  { id: 'C', name: t("c_license"), sub: t("basis"), color: '#e0a36b', tasks: ['brake', 'trail', 'lift'], need: 1, xp: 150, paint: 11, desc: t("i_know_how_to_use_brakes") },
  { id: 'B', name: t("b_license"), sub: t("corner"), color: '#cfdbe8', tasks: ['late', 'chain', 'kerb'], need: 2, xp: 250, paint: 12, desc: t("run_the_corner_quickly") },
  { id: 'A', name: t("a_license_2"), sub: t("race"), color: '#f3c74e', tasks: ['boat', 'fly', 'slip'], need: 2, xp: 400, paint: 13, desc: t("it_deals_with_race_skills_and") },
  { id: 'S', name: t("s_license"), sub: t("master"), color: '#d698ff', tasks: ['trail', 'chain', 'lap'], need: 3, xp: 700, paint: 14, desc: t("like_a_gold_medal_in_any") },
];
export const licenseMeta = (id) => LICENSES.find((l) => l.id === id) || null;
export const MEDALS = ['', '🥉', '🥈', '🥇'];
export const MEDAL_NAMES = [t("no_medals"), t("bronze"), t("silver_2"), t("gold_2")];
/** 메달마다 처음 받을 때 XP (올라간 만큼만 더 줌) */
const MEDAL_XP = [0, 40, 70, 120];

function load() {
  try {
    const j = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (j && typeof j === 'object') return { v: 1, lessons: j.lessons || {}, licenses: j.licenses || {}, paid: j.paid || {} };
  } catch {}
  return { v: 1, lessons: {}, licenses: {}, paid: {} };
}
function save(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
  try {
    window.dispatchEvent(new CustomEvent('gimmick:academy'));
  } catch {}
}

/** 성적표 줄(✓ △ ✗) → 점수 0~1 */
export function scoreRows(rows, respawn = false) {
  if (!rows || !rows.length) return 0;
  const p = rows.reduce((a, r) => a + (r.ok === 'ok' ? 2 : r.ok === 'meh' ? 1 : 0), 0) / (rows.length * 2);
  return respawn ? Math.min(p, 0.49) : p; // 길을 벗어나면 메달 없음
}
/** 점수 → 메달 (금 = 모두 ✓, 은 = 75% 이상, 동 = 50% 이상) */
export const medalFor = (pts) => (pts >= 0.999 ? 3 : pts >= 0.75 ? 2 : pts >= 0.5 ? 1 : 0);

export const academy = {
  all: load,
  medalOf: (id) => (load().lessons[id] || {}).medal || 0,
  lessonInfo: (id) => load().lessons[id] || null,
  /** 레슨 결과 저장 → { medal, best, improved, xp } (xp = 새로 줄 경험치, 메달이 올랐을 때만) */
  saveLesson(id, pts) {
    const s = load();
    const cur = s.lessons[id] || { medal: 0, pts: 0, tries: 0 };
    const medal = medalFor(pts);
    const before = cur.medal || 0;
    cur.tries = (cur.tries || 0) + 1;
    cur.pts = Math.max(cur.pts || 0, pts);
    cur.medal = Math.max(before, medal);
    cur.at = Date.now();
    s.lessons[id] = cur;
    const xp = medal > before ? MEDAL_XP[medal] - MEDAL_XP[before] : 0;
    save(s);
    return { medal, best: cur.medal, improved: medal > before, xp };
  },
  hasLicense: (lv) => !!load().licenses[lv],
  licenses: () => LICENSES.filter((l) => load().licenses[l.id]).map((l) => l.id),
  /** 가장 높은 라이선스 ('S' | 'A' | 'B' | 'C' | null) */
  top() {
    const have = load().licenses;
    for (const l of [...LICENSES].reverse()) if (have[l.id]) return l.id;
    return null;
  },
  /** 이 시험을 볼 수 있나 (앞 라이선스가 있어야 함; C는 언제나) */
  canTake(lv) {
    const i = LICENSES.findIndex((l) => l.id === lv);
    return i <= 0 || !!load().licenses[LICENSES[i - 1].id];
  },
  /** 라이선스 주기 → 처음이면 { xp, paint } 아니면 null */
  grantLicense(lv, car) {
    const s = load();
    const meta = licenseMeta(lv);
    if (!meta || s.licenses[lv]) return null;
    s.licenses[lv] = { at: Date.now(), car: car || null };
    save(s);
    return { xp: meta.xp, paint: meta.paint };
  },
  /** 레슨 메달 개수 { gold, silver, bronze, done, total } */
  summary() {
    const s = load();
    const out = { gold: 0, silver: 0, bronze: 0, done: 0, total: LESSONS.length };
    for (const l of LESSONS) {
      const m = (s.lessons[l.id] || {}).medal || 0;
      if (m) out.done++;
      if (m === 3) out.gold++;
      else if (m === 2) out.silver++;
      else if (m === 1) out.bronze++;
    }
    return out;
  },
  reset() {
    save({ v: 1, lessons: {}, licenses: {}, paid: {} });
  },
};

/** 라이선스 배지 (방패 그림 = academyArt.js licenseBadge) */
export function licenseChip(lv, size = 22) {
  const m = licenseMeta(lv);
  if (!m) return '';
  return `<span class="ac-lic" title="${t("driving_academy_3", { v0: m.name })}">${licenseBadge(lv, { size })}</span>`;
}

// 게임 화면에서 주소에 academy=…가 있으면 아카데미를 켬 (main.js 연결 전에도 되게; main.js가 먼저 켜면 startAcademy가 두 번 안 켬)
//   이 파일은 unlocks.js → carRoster.js를 거쳐 게임 페이지에서 늘 불려 옴
if (typeof window !== 'undefined' && typeof location !== 'undefined') {
  try {
    const q = new URLSearchParams(location.search);
    if (q.get('academy') && q.get('map') && !window.__academyBoot) {
      window.__academyBoot = true;
      let n = 0;
      const wait = () => {
        const g = window.game;
        if (g && g.car && g.track && g.race) {
          if (!g.tutorial) import('./academy.js').then((m) => m.startAcademy(g)).catch((e) => console.warn(t("failed_to_load_the_academy"), e));
          return;
        }
        if (++n < 600) setTimeout(wait, 100);
      };
      setTimeout(wait, 100);
    }
  } catch {}
}
