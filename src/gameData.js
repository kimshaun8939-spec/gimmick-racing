import { t, localized, registerMapNames } from './i18n.js';
// 홈 화면·게임이 같이 쓰는 정보: 맵 목록(data/maps.json), 차 목록(carRoster.js), 마지막 선택, 맵 미리보기 그림
import { setMapVers } from './mapVer.js';
const LAST_KEY = 'gimmick.last'; // { map, car } 마지막으로 고른 맵·차

async function loadJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(t("failed_to_load", { v0: url }));
  return res.json();
}

// 맵 목록 (maps.json이 없거나 깨져도 게임은 되도록 기본값)
const FALLBACK_MAPS = [
  {
    "id": "starter",
    "file": "data/starter.json",
    "title": t("transform_park"),
    "subtitle": t("accelerate_ship_fly_and_jump_in"),
    "desc": t("short_and_wide_courses_for_first"),
    "tags": [
      t("first_race"),
      t("accelerated_transformation"),
      t("pear_transformation"),
      t("flying_transformation"),
      t("small_jump"),
      t("amusement_park")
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
    "title": t("glacier_highway"),
    "subtitle": t("aurora_snow_field_high_speed_course"),
    "desc": t("a_fast_course_running_on_the"),
    "tags": [
      t("snow_field"),
      t("aurora"),
      t("long_straight_line"),
      t("ice_tunnel"),
      t("the_glacier_bridge")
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
    "title": t("sunset_coast"),
    "subtitle": t("the_white_village_the_cliff_the"),
    "desc": t("starting_from_the_sunset_port_passing"),
    "tags": [
      t("the_sunset_sea"),
      t("pear_transformation"),
      t("the_wave_jumps"),
      t("the_cliff_curve"),
      t("large_legs")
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
    "title": t("jungle_ruins"),
    "subtitle": t("temple_gate_lava_underworld"),
    "desc": t("enter_the_dense_jungle_pyramid_tunnel"),
    "tags": [
      t("to_the_underworld"),
      t("round_and_round_road"),
      t("rope_legs"),
      t("dungsil_hill"),
      t("cave"),
      t("lava_cadrome")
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
    "title": t("neon_city"),
    "subtitle": t("the_future_city_course_on_a"),
    "desc": t("a_city_course_running_through_the"),
    "tags": [
      t("city_of_the_night"),
      t("wall_and_ceiling_tunnels"),
      t("supportive_dimension"),
      t("the_blinking_road"),
      t("jumping_around"),
      t("overpass_crossing")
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
    "title": t("alabaster_quarry"),
    "subtitle": t("moving_side_door_short_3_laps"),
    "desc": t("it_runs_three_laps_through_the"),
    "tags": [t("moving_side_door"), t("continuous_corner"), t("short_wrap"), t("early_morning_quarry")],
    "theme": ["#66537e", "#ad7363", "#f3d8b0"],
    "difficulty": 3,
    "length": 1822,
    "laps": 3
  },
  {
    "id": "autumn",
    "ver": 1,
    "file": "data/autumn.json",
    "title": t("autumn_pass"),
    "subtitle": t("stone_axis_uphill_hairpin_maple_rock"),
    "desc": t("cross_the_valley_stone_bridge_and"),
    "tags": [
      t("fallen_leaves"),
      t("uphill_hairpin"),
      t("sudden_downhill_braking"),
      t("valley_stone_bridge")
    ],
    "theme": [
      "#583a2d",
      "#b65130",
      "#dca354"
    ],
    "difficulty": 3,
    "length": 2780,
    "laps": 2
  },
  {
    "id": "harbor",
    "ver": 1,
    "file": "data/harbor.json",
    "title": t("night_harbor"),
    "subtitle": t("crane_shortcut_wet_pier_waterway_bridge"),
    "desc": t("pass_on_a_straight_line_where"),
    "tags": [
      t("night_port"),
      t("crane_shortcut"),
      t("continuous_90_degree_corner"),
      t("pier_straight_line"),
      t("bridge_above_the_waterway")
    ],
    "theme": [
      "#19293e",
      "#101929",
      "#ffbe62"
    ],
    "difficulty": 3,
    "length": 2295,
    "laps": 2
  },
  {
    "id": "reef",
    "ver": 1,
    "file": "data/reef.json",
    "title": t("coral_reef_tunnel"),
    "subtitle": t("glass_tunnel_current_lane_undersea_base"),
    "desc": t("a_coral_colony_a_swarm_of"),
    "tags": [
      t("glass_tunnel"),
      t("current_lanes"),
      t("undersea_dome_city"),
      t("hairclip")
    ],
    "theme": [
      "#246e83",
      "#102c49",
      "#eca38f"
    ],
    "difficulty": 3,
    "length": 2920,
    "laps": 2
  },
  {
    "id": "blossom",
    "ver": 1,
    "file": "data/blossom.json",
    "title": t("blossom_riverside"),
    "subtitle": t("springtime_cherry_blossom_road_bridge_over"),
    "desc": t("at_the_right_side_of_the"),
    "tags": [
      t("cherry_blossom_road"),
      t("riverside_overtaking_straight_line"),
      t("arch_legs"),
      t("right_corner_corner"),
      t("the_shortcut_is_also_a_shortcut")
    ],
    "theme": [
      "#da9ab4",
      "#294b50",
      "#f5e0d6"
    ],
    "difficulty": 3,
    "length": 2826,
    "laps": 2
  },
  {
    "id": "skinight",
    "ver": 1,
    "file": "data/skinight.json",
    "title": t("midnight_ski_resort"),
    "subtitle": t("slopes_and_ski_jumping_shortcuts_to"),
    "desc": t("start_in_front_of_the_log"),
    "tags": [
      t("night_ski_resort"),
      t("jump_shortcut"),
      t("gondola"),
      t("a_hairpin_in_the_middle_of")
    ],
    "theme": [
      "#243b61",
      "#122237",
      "#ffbb76"
    ],
    "difficulty": 3,
    "length": 2541,
    "laps": 2
  },
  {
    "id": "rally",
    "ver": 1,
    "file": "data/rally.json",
    "title": t("dust_valley_rally"),
    "subtitle": t("red_gravel_road_farm_shortcut_old"),
    "desc": t("cross_the_old_railroad_bridge_in"),
    "tags": [
      t("packaging_soil_mixing"),
      t("farm_shortcut"),
      t("iron_bridge"),
      t("windmill_hairpins"),
      t("continuous_s_shape")
    ],
    "theme": [
      "#432e25",
      "#2e3426",
      "#dfae72"
    ],
    "difficulty": 3,
    "length": 3072,
    "laps": 2
  },
  {
    "id": "tropic",
    "ver": 1,
    "file": "data/tropic.json",
    "title": t("tropical_lagoon"),
    "subtitle": t("midday_beach_low_tide_sand_bar"),
    "desc": t("departing_from_the_white_sandy_beach"),
    "tags": [
      t("beach_straight_line"),
      t("the_low_tide_shortcut"),
      t("palm_tree_forest"),
      t("lighthouse_cliff"),
      t("port_hairpins")
    ],
    "theme": [
      "#167e88",
      "#165357",
      "#f8dcac"
    ],
    "difficulty": 3,
    "length": 2941,
    "laps": 2
  },
  {
    "id": "castle",
    "ver": 1,
    "file": "data/castle.json",
    "title": t("castle_village"),
    "subtitle": t("the_vineyard_is_straight_the_moat"),
    "desc": t("after_passing_the_vineyard_and_the"),
    "tags": [
      t("paving_stone_road"),
      t("the_gateway_shortcut"),
      t("moat_stone_bridge"),
      t("overtaking_the_square"),
      t("uphill_hairpin")
    ],
    "theme": [
      "#403d32",
      "#777d4e",
      "#d1b58d"
    ],
    "difficulty": 3,
    "length": 2704,
    "laps": 2
  },
  {
    "id": "roadworks",
    "ver": 1,
    "file": "data/roadworks.json",
    "title": t("highway_roadworks"),
    "subtitle": t("before_opening_overpass_lane_change_lower"),
    "desc": t("at_the_highway_construction_site_during"),
    "tags": [
      t("overpass"),
      t("yellow_temporary_lane"),
      t("lane_switching"),
      t("long_straight_line_2"),
      t("lower_hairpin")
    ],
    "theme": [
      "#263945",
      "#b18b5f",
      "#ef9c42"
    ],
    "difficulty": 3,
    "length": 3026,
    "laps": 2
  },
  {
    "id": "mirage",
    "file": "data/mirage.json",
    "title": t("mirage_canyon"),
    "subtitle": t("guide_lights_in_the_sandstorm_climbing"),
    "desc": t("run_through_the_red_rock_canyon"),
    "tags": [
      t("desert_canyon"),
      t("sandstorm_guidance_etc"),
      t("riding_the_canyon_wall"),
      t("oasis"),
      t("hot_air_balloon")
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
    "title": t("gearworks_foundry"),
    "subtitle": t("molten_iron_factory_city_cross_overpass"),
    "desc": t("run_through_the_factory_city_where"),
    "tags": [
      t("moving_belt_path"),
      t("the_round_circle"),
      t("cross_over_expensive"),
      t("connor_of_molten_iron"),
      t("moving_factory")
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
    "title": t("lunar_gravity_base"),
    "subtitle": t("long_run_long_jump_shortcut_upside"),
    "desc": t("a_course_around_the_moon_base"),
    "tags": [
      t("pit_long_jump"),
      t("jumping_around_2"),
      t("inverted_ring"),
      t("heavy_gravity"),
      t("moon_base")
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
    "title": t("cloud_island_grand_prix_2"),
    "subtitle": t("sky_island_universe_dimension"),
    "desc": t("a_long_grand_prix_that_connects"),
    "tags": [
      t("universe_dimensional"),
      t("flight_route"),
      t("legs"),
      t("long_course")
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
    "title": t("volcanic_zone"),
    "subtitle": t("the_cliff_mountain_path_lava_jumping"),
    "desc": t("a_very_difficult_course_that_passes"),
    "tags": [
      t("volcano"),
      t("a_cliff_mountain_road"),
      t("lava_jump"),
      t("falling_cliffs"),
      t("very_difficult")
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
const MAP_ORDER = ["starter","glacier","sea","jungle","neon","quarry","autumn","harbor","reef","blossom","skinight","rally","tropic","castle","roadworks","mirage","foundry","moon","gp","volcano"];
let mapsPromise = null;
export function loadMaps() {
  if (!mapsPromise)
    mapsPromise = loadJSON('data/maps.json')
      .then((d) => (setMapVers(d.maps), registerMapNames(d.maps), d.maps)) // 코스 버전 (mapVer.js): 기록 키 'glacier@2'
      .catch(() => FALLBACK_MAPS)
      .then((list) => [...list, ...EXTRA_MAPS.filter((e) => !list.some((m) => m.id === e.id))].sort((a, b) => MAP_ORDER.indexOf(a.id) - MAP_ORDER.indexOf(b.id)))
      .then((list) => list.map(localized));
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
        classes: Array.isArray(d.classes) ? d.classes.filter((c) => c && c.id).map(localized) : [],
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
      console.warn(t("failed_to_load_carroster_js_only"), err);
      return {
        DEFAULT_CAR_ID: 'f1',
        async listCars() {
          return [{ id: 'f1', name: t("blaze"), tag: t("race_car_all_rounder"), desc: t("basic_car"), stats: { speed: 3, accel: 4, handling: 4, grip: 4, boost: 3 }, look: '#e8463a' }];
        },
        async loadCarConfig() {
          const cfg = await loadJSON('data/car.json');
          cfg.carId = 'f1';
          cfg.carName = t("blaze");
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
  { id: 'race', icon: '🏁', name: t("race_vs_ai"), desc: t("ranked_competition_with_bots") },
  { id: 'item', icon: '🎁', name: t("power_up_race"), desc: t("a_bot_race_that_eats_an") },
  { id: 'champ', icon: '🏆', name: t("championship"), desc: t("competition_for_champions_with_multiple_map") },
  { id: 'time', icon: '⏱️', name: t("time_trial"), desc: t("running_alone_and_competing_for_records") },
  { id: 'net', icon: '🌐', name: t("multiplayer"), desc: t("running_with_a_friend_and_a") },
  { id: 'free', icon: '🧭', name: t("free_practice"), desc: t("alone_comfortably_the_record_remains") },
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
