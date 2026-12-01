// 내 기록 (브라우저에 저장): 맵 + 차마다 최고 랩, 최고 완주 기록
//   localStorage 'gimmick.records' = { 맵id: { 차id: { lap, race, laps, date, lapBuild, raceBuild } } }
//   부품 조립 (2026-11-15, 부품 조립 1차 ⑤): lapBuild·raceBuild = 그 기록을 낼 때의 조립 표시 (parts.js buildSig, 예 'g1.t2' / 'stock')
//     최고 기록은 조립과 상관없이 하나 (맵+차마다). 예전 기록(칸 없음) = 'stock'으로 읽음 — 지우거나 바꾸지 않음
//   코스 버전 (mapver, 2026-11-24): 모든 함수는 맵 id를 받고 안에서 저장 키 recKey(map)로 바꿈 (ver 1 맵 = 맵 id 그대로 = 예전과 같음)
//     코스가 바뀐 맵(maps.json ver 2 이상)은 'glacier@2' 칸에 새로 쌓이고, 예전 'glacier' 칸은 지우지 않음 → legacy()로만 보임
import { gridStart } from './ghostStart.js';
import { recKey, baseMap, keyVer, isCurrentKey } from './mapVer.js';
const KEY = 'gimmick.records';
const WEEKEND_KEY = 'gimmick.weekendRecords';

export const weekendRecords = {
  get(key, car) {
    try { return JSON.parse(localStorage.getItem(WEEKEND_KEY) || '{}')[key]?.[car] || null; }
    catch { return null; }
  },
  save(key, car, result) {
    if (!Number.isFinite(result.race) || !Number.isFinite(result.lap)) return false;
    try {
      const all = JSON.parse(localStorage.getItem(WEEKEND_KEY) || '{}') || {};
      const byCar = all[key] ||= {};
      const previous = byCar[car];
      const bestRace = !previous || result.race < previous.race;
      byCar[car] = { ...(bestRace ? result : previous), lap: Math.min(result.lap, previous?.lap ?? Infinity) };
      localStorage.setItem(WEEKEND_KEY, JSON.stringify(all));
      return bestRace;
    } catch { return false; }
  },
};

function readAll() {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}') || {};
  } catch {
    return {};
  }
}
function writeAll(all) {
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}

// 제외된 옛 값은 원본에 남겨 두고, 비교·화면에는 유효한 기록만 전달.
export const STOCK_BUILD = 'stock';
const cleanBuild = (b) => (typeof b === 'string' && /^[a-z][0-9]{1,2}(\.[a-z][0-9]{1,2}){0,9}$/.test(b) ? b : STOCK_BUILD);
function comparable(v) {
  if (!v) return null;
  const result = { ...v };
  if (v.raceRivals) delete result.race;
  if (v.lapRivals) delete result.lap;
  // 조립 표시: 예전 기록은 칸이 없음 = 순정
  if (result.race) result.raceBuild = cleanBuild(v.raceBuild);
  else delete result.raceBuild;
  if (result.lap) result.lapBuild = cleanBuild(v.lapBuild);
  else delete result.lapBuild;
  return result;
}
export const records = {
  /** 지금 코스 기록만, 맵 id로 → { 맵id: { 차id: 기록 } } (예전 코스 칸은 빠짐) */
  all() {
    return Object.fromEntries(Object.entries(readAll()).filter(([key]) => isCurrentKey(key)).map(([key, cars]) => [baseMap(key),
      Object.fromEntries(Object.entries(cars || {}).map(([car, v]) => [car, comparable(v)]))]));
  },
  /** 예전 코스 기록 (코스가 바뀌기 전, 비교·순위에는 안 씀) → [{ ver, key, cars: { 차id: 기록 } }] 새 버전부터 */
  legacy(map) {
    return Object.entries(readAll())
      .filter(([key, cars]) => baseMap(key) === map && !isCurrentKey(key) && cars && typeof cars === 'object' && Object.keys(cars).length)
      .map(([key, cars]) => ({ ver: keyVer(key), key, cars: Object.fromEntries(Object.entries(cars).map(([car, v]) => [car, comparable(v)])) }))
      .sort((a, b) => b.ver - a.ver);
  },
  /** 저장된 기록이 하나라도 있나 (예전 코스 포함) */
  any() {
    return Object.keys(readAll()).length > 0;
  },
  /** 옛 기록과 같은 완주 고스트가 그리드에서 출발한 경우만 표시. 지우거나 추측하지 않음. */
  classifyLegacy(mapId, track, laps) {
    const map = recKey(mapId);
    const all = readAll();
    let changed = false;
    for (const [car, v] of Object.entries(all[map] || {})) {
      if (v.raceMode || v.raceRivals || !v.race) continue;
      // v2 완주, 옛 첫 바퀴, 1바퀴 맵의 옛 랩 고스트 순서로 확인.
      for (const suffix of ['.run', '.start', ...(laps === 1 ? [''] : [])]) {
        try {
          const g = JSON.parse(localStorage.getItem('gimmick.ghost.' + map + '.' + car + suffix) || 'null');
          if (!g || g.len !== Math.round(track.length)) continue;
          const total = g.v === 2 && g.laps === laps ? g.total : g.v === 1 && laps === 1 ? g.lap : null;
          if (!Number.isFinite(total) || Math.abs(total - v.race) > 0.002 || !gridStart(g, track)) continue;
          v.raceRivals = true;
          v.raceMode = 'race';
          v.raceExcludedReason = 'legacy-grid-start';
          // 한 바퀴 맵에서 완주와 같은 랩만 확정할 수 있음.
          if (laps === 1 && !v.lapMode && Math.abs(v.lap - total) <= 0.002) {
            v.lapRivals = true;
            v.lapMode = 'race';
          }
          changed = true;
          break;
        } catch {} // 고스트 없음·손상·다른 기록이면 그대로 둠
      }
    }
    if (changed) writeAll(all);
  },
  /** 이 맵 + 이 차의 기록 (없으면 null) */
  get(map, car) {
    const r = readAll()[recKey(map)];
    return comparable(r && r[car]);
  },
  /** 이 맵에서 가장 빠른 랩 (어느 차든) → { lap, car, build } */
  bestOfMap(map) {
    const r = readAll()[recKey(map)] || {};
    let best = null;
    for (const [car, v] of Object.entries(r)) if (!v.lapRivals && v.lap && (!best || v.lap < best.lap)) best = { lap: v.lap, car, build: cleanBuild(v.lapBuild) };
    return best;
  },
  /** 이 맵에서 가장 빠른 완주 기록 (어느 차든, 여러 바퀴면 합) → { race, car, build } */
  bestRaceOfMap(map) {
    const r = readAll()[recKey(map)] || {};
    let best = null;
    for (const [car, v] of Object.entries(r)) if (!v.raceRivals && v.race && (!best || v.race < best.race)) best = { race: v.race, car, build: cleanBuild(v.raceBuild) };
    return best;
  },
  /** 한 바퀴 기록 저장. 새 최고 기록이면 true (build = 조립 표시, 안 주면 'stock') */
  saveLap(map, car, lap, assist = false, mode = 'solo', build = STOCK_BUILD) {
    const all = readAll();
    const key = recKey(map);
    const m = (all[key] = all[key] || {});
    const v = (m[car] = m[car] || {});
    if (!v.lapRivals && v.lap && v.lap <= lap) return false;
    v.lap = +lap.toFixed(3);
    v.lapMode = mode;
    v.lapBuild = cleanBuild(build);
    delete v.lapRivals;
    v.lapAssist = !!assist; // 운전 도움을 켜고 낸 기록이면 true ('도움 켬' 표시용)
    v.date = Date.now();
    writeAll(all);
    return true;
  },
  /** 완주 기록 저장. 새 최고 기록이면 true (build = 조립 표시, 안 주면 'stock') */
  saveRace(map, car, total, laps, assist = false, mode = 'solo', build = STOCK_BUILD) {
    const all = readAll();
    const key = recKey(map);
    const m = (all[key] = all[key] || {});
    const v = (m[car] = m[car] || {});
    if (!v.raceRivals && v.race && v.race <= total) return false;
    v.race = +total.toFixed(3);
    v.raceMode = mode;
    v.raceBuild = cleanBuild(build);
    delete v.raceRivals;
    delete v.raceExcludedReason;
    v.laps = laps;
    v.raceAssist = !!assist;
    v.date = Date.now();
    writeAll(all);
    return true;
  },
  clear() {
    writeAll({});
  },
};

export { formatTime as fmtTime } from './i18n.js';
