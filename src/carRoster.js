import { t, localized, registerCarNames } from './i18n.js';
// 고를 수 있는 차 목록 (data/cars.json)
// 모든 차는 data/car.json(기본 성능)에서 시작하고, 차마다 tune에 적힌 값만 덮어씀
//   - 객체는 안쪽까지 합침, 배열(기어·토크 표 등)은 통째로 바꿈
// 사용법:
//   const cars = await listCars();            // 홈 화면 목록 [{ id, name, tag, desc, stats, look, class }]
//   const classes = await listClasses();      // 차 등급 [{ id, name, desc, color }] (C 루키 → B 스포츠 → A 레전드, 느린 등급부터)
//   const cfg = await loadCarConfig('muscle'); // 게임용 전체 설정 (car.json + tune, cfg.look, cfg.carId)
//   const model = createCarModel(cfg.look);

import { registerCars, applyPaint, getCostume, isCostumeUnlocked } from './unlocks.js';
import { applyCostume } from './carCostumes.js'; // 레벨 잠금·색 고르기
import { applyBuild, getBuild } from './parts.js'; // 부품 조립 (2026-11-15): opts.build를 줄 때만

export const DEFAULT_CAR_ID = 'f1';

const BASE_URL = new URL('../data/car.json', import.meta.url);
const ROSTER_URL = new URL('../data/cars.json', import.meta.url);

let basePromise = null;
let rosterPromise = null;

async function loadJSON(url) {
  const res = await fetch(url, { cache: 'no-cache' }); // 차 데이터를 고친 뒤 예전 파일이 캐시에 남지 않게 (서버에 바뀌었는지 물어봄)
  if (!res.ok) throw new Error(t("failed_to_load", { v0: url }));
  return res.json();
}

function loadBase() {
  if (!basePromise) basePromise = loadJSON(BASE_URL).catch((e) => ((basePromise = null), Promise.reject(e)));
  return basePromise;
}

function loadRoster() {
  if (!rosterPromise)
    rosterPromise = loadJSON(ROSTER_URL)
      .then((r) => {
        const cars = r.cars || [];
        registerCarNames(cars);
        registerCars(cars.map(localized));
        return r;
      })
      .catch((e) => ((rosterPromise = null), Promise.reject(e)));
  return rosterPromise;
}

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

/** 깊은 합치기: 객체는 안쪽까지 합치고, 배열·숫자·문자열은 덮어씀. 원본은 안 바뀜 */
export function deepMerge(base, over) {
  if (!isObj(base) || !isObj(over)) return clone(over === undefined ? base : over);
  const out = clone(base);
  for (const [k, v] of Object.entries(over)) {
    if (k.startsWith('_')) continue; // "_설명" 같은 메모는 건너뜀
    out[k] = isObj(v) && isObj(out[k]) ? deepMerge(out[k], v) : clone(v);
  }
  return out;
}

function findCar(roster, id) {
  const cars = roster.cars || [];
  return (
    cars.find((c) => c.id === id) ||
    cars.find((c) => c.id === (roster.default || DEFAULT_CAR_ID)) ||
    cars[0] ||
    null
  );
}

/** 100점 형식과 예전 1~5 형식을 함께 읽음. 로비의 기존 stats 값은 그대로 보존. */
export function statScore(stats, key) {
  const precise = stats?.score100?.[key];
  const value = Number.isFinite(precise) ? precise : Number(stats?.[key] || 0) * (stats?.scale === 100 ? 1 : 20);
  return Math.round(Math.max(0, Math.min(100, value)));
}

/** 홈 화면용 차 목록 (성능 값 tune은 빼고). class = 차 등급 id (listClasses 참고) */
export async function listCars() {
  const roster = await loadRoster();
  return (roster.cars || []).map(localized).map(({ id, name, tag, desc, stats, look, class: cls, unlockLevel }) => ({
    unlockLevel: Math.max(0, Number(unlockLevel) || 0), // 이 레벨부터 고를 수 있음 (0 = 처음부터)
    id,
    name,
    tag,
    desc,
    stats: { ...stats },
    look: clone(look) || {},
    class: cls || null,
  }));
}

/** 차 등급 목록 [{ id, name, desc, color }] — 느린 등급부터 (같은 등급끼리는 실력이 비슷하고, 등급이 오르면 확실히 빨라짐) */
export async function listClasses() {
  const roster = await loadRoster();
  return (roster.classes || []).map((c) => ({ ...localized(c) }));
}

/** 이 등급의 차 id 목록 (봇 고르기용). 등급이 없거나 모르면 모든 차 */
export async function carsInClass(classId) {
  const roster = await loadRoster();
  const all = roster.cars || [];
  const same = all.filter((c) => c.class === classId);
  return (same.length ? same : all).map((c) => c.id);
}

let playerLoaded = false;
async function stockConfig(id) {
  const [base, roster] = await Promise.all([loadBase(), loadRoster().catch(() => ({ cars: [] }))]);
  const entry = findCar(roster, id);
  const cfg = deepMerge(base, (entry && entry.tune) || {});
  cfg.carId = entry ? entry.id : DEFAULT_CAR_ID;
  cfg.carName = entry ? entry.name : '';
  cfg.carClass = (entry && entry.class) || null;
  cfg.look = clone(entry && entry.look) || { style: 'f1', body: '#e8463a' };
  return cfg;
}
/** 순정 설정 (색·조립 없음, '첫 호출 = 내 차' 표시도 안 건드림) — 능력치 계산(carStats.js)·균형 도구용 */
export const stockCarConfig = (id) => stockConfig(id);

/**
 * 차 하나의 전체 설정: car.json + 그 차의 tune. 모르는 id면 기본 차
 * 색(페인트): 이 페이지에서 맨 처음 부르는 것(= main.js의 내 차)에만 내가 고른 색을 입힘. 봇·고스트는 원래 색
 *   opts.paint: true = 꼭 입힘, false = 안 입힘
 *   opts.build (부품 조립, 2026-11-15): 'mine' = 이 차에 저장된 내 조립 (가진 부품만), 객체 { 칸: 부품 id } 또는 buildSig 문자열.
 *     주지 않으면 언제나 순정 (봇·친구 고스트·아카데미·튜토리얼). 주면 cfg.partsInfo { build, sig, ... }가 붙음 (parts.js applyBuild)
 *   강화 단계 (2026-11-15): 'mine'이면 내 단계(gimmick.partLv), 문자열 sig면 그 안의 단계('g15'), 객체면 opts.levels 또는 Lv1
 */
export async function loadCarConfig(id, opts = {}) {
  const first = !playerLoaded;
  playerLoaded = true;
  let cfg = await stockConfig(id);
  if (opts.build) {
    try {
      cfg = opts.build === 'mine' ? applyBuild(cfg, getBuild(cfg.carId), { levels: 'mine' }) : applyBuild(cfg, opts.build, { levels: opts.levels });
    } catch (e) {
      console.warn(t("failure_to_apply_parts_assembly_pure"), e);
    }
  }
  if (opts.paint === true || (first && opts.paint !== false)) {
    try {
      cfg.look = applyPaint(cfg.look, cfg.carId);
      const costume = getCostume(cfg.carId);
      if (costume && isCostumeUnlocked(cfg.carId, costume)) cfg.look = applyCostume({ ...cfg.look, carId: cfg.carId }, costume);
    } catch {}
  }
  return cfg;
}
