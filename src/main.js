import { t as translateText } from './i18n.js';
import { loadScreenMeta, loadScreenTips, loadScreenCar, loadScreenTrack, loadScreenCorners, loadScreenKeys } from './loadScreen.js';
import { gfxEnabled, mobileGraphics } from './gfxConfig.js';
// 게임 진입점: 씬 구성, 게임 루프, 레이스 진행(카운트다운 → 주행 → 완주)
//   주소에 ?map= 이 없으면 홈 화면(home.js)을 띄우고 게임은 시작하지 않음. ?map=<맵>&car=<차> 이면 바로 게임
//   ESC = 일시정지 메뉴(pauseMenu.js), 설정(settings.js)은 바꾸는 즉시 아래 applySettings로 적용
import { setMix, duckAudio } from './audioMix.js'; // 소리 크기 조절판: 다른 소리 파일보다 먼저 불러와야 함
import * as THREE from 'three';
import { Car } from './car.js';
import { createCarModel } from './carModel.js';
import { initCarLighting } from './carLighting.js';
import { createKeyboardInput, emptyControls } from './input.js';
import { touch } from './touch.js';
import { keybinds } from './keybinds.js';
import { COURSE_TIPS, showCourseGuide } from './courseGuide.js';
import { withAssistIntro } from './assistIntro.js'; // 첫 레이스 출발 전 '주행 도움이 켜져 있어요' 카드 (2026-11-15)
import { createHud } from './hud.js';
import { batchStatic, batchLocal } from './staticBatch.js';
import { prewarm } from './prewarm.js'; // 불러올 때 셰이더·모양 미리 올리기 (렉 줄이기 2)
import { createOffroadFx } from './offroadFx.js';
import { createEngineAudio, createEngineReflection, createOpponentAudio } from './engineAudio.js';
import { createAmbience } from './ambience.js';
import { createRacingLineFx } from './racingLineFx.js';
import { createKerbFx } from './kerbFx.js';
import { createCornerBeat } from './cornerBeat.js';
import { createBeatView } from './beatView.js';
import { createTransformSfx } from './transformFx.js';
import { createSpeedFx } from './speedFx.js';
import { createFeelFx } from './feelFx.js'; // 타이어 자국·불꽃·브레이크·스침 소리·순간 연출·음악 (&fxoff=..로 하나씩 끔)
import { createGpCorners } from './gpCorners.js';
import { settings, dialogOpen, graphicsBudget } from './settings.js';
import { createPauseMenu } from './pauseMenu.js';
import { records, weekendRecords, fmtTime } from './records.js';
import { recKey } from './mapVer.js';
import { loadMaps, loadRoster, setLast, raceUrl, homeUrl } from './gameData.js';
import { createOpponents, lookColor, syncGridModel } from './opponents.js';
import { createRaceSystem } from './raceSystem.js';
import { createGhost } from './ghost.js';
import { createSectors } from './sectors.js';
import { fastTrack } from './fastTrack.js';
import { champRace, recordRace, champStandings, champUrl } from './championship.js';
import { createReplay } from './replay.js';
import { createPhotoMode } from './photoMode.js';
import { createSceneSave } from './sceneSave.js';
import { createCamViews } from './camViews.js'; // 시점 바꾸기 (V 키): 기본·가까이·멀리·보닛·운전석 (2026-11-12)
// 백미러(mirror.js)는 없앰 (사용자 요청 2026-11-15 "뒤에 있는 차가 어디로 오는지 다 보이잖아") → 불러오지 않음. 예전 연결 .debug/main.before-nomirror.js
import { createCornerReport } from './cornerReport.js';
import { online } from './online.js';
import { liveGaps } from './standingsGap.js'; // 순위표 간격 순서 고침 (2026-11-14)
import { createItems } from './items.js'; // 아이템전 (?mode=item)
import { rushAllowed, RUSH_FORCED } from './rush.js'; // 러시 게이지
import { createMetaTracker } from './meta.js';
import './profile.js'; // 완주 이벤트(gimmick:raceDone)를 듣고 경험치 표시
import { ready as wheelReady, go as wheelGo } from './wheelTransition.js'; // 화면 전환 바퀴 (wheelfx)

const FIXED_DT = 1 / 120; // 물리는 항상 같은 간격으로 계산 (멀티플레이/리플레이 대비)

async function loadJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url} 불러오기 실패`);
  return res.json();
}

// 맵 선택: 주소 뒤에 ?map=gp(그랑프리) / ?map=sea(바닷가). 게임 안에서는 홈·Esc 메뉴에서 바꿈 (M 키는 2026-11-13에 없앰)
// (사용자 요청 2026-11-09: 연습 코스 main·운동장 stadium·테스트 맵 test는 없앰 → 데이터는 .debug/removed-maps/에 보관)
// 새 맵 3개 (2026-11-10 밤샘 작업): neon 네온 시티 / moon 달 중력 기지 / jungle 정글 유적 (차원 이동)
const MAPS = { starter: 'data/starter.json', glacier: 'data/glacier.json', sea: 'data/sea.json', jungle: 'data/jungle.json', neon: 'data/neon.json', quarry: 'data/quarry.json', autumn: 'data/autumn.json', harbor: 'data/harbor.json', reef: 'data/reef.json', blossom: 'data/blossom.json', skinight: 'data/skinight.json', rally: 'data/rally.json', tropic: 'data/tropic.json', castle: 'data/castle.json', roadworks: 'data/roadworks.json', mirage: 'data/mirage.json', foundry: 'data/foundry.json', moon: 'data/moon.json', gp: 'data/grandprix.json', volcano: 'data/volcano.json' };
const MAP_ORDER = Object.keys(MAPS);
// 새 맵 만드는 중 시험용 (2026-12-01): ?map=<id>&devmap=<id> 이면 data/<id>.json을 등록 없이 불러옴 (홈·시즌 목록에는 안 나옴)
{ const dv = new URLSearchParams(location.search).get('devmap'); if (dv && /^[a-z0-9]+$/.test(dv) && !MAPS[dv]) MAPS[dv] = 'data/' + dv + '.json'; }
const params = new URLSearchParams(location.search);
const mapParam = params.get('map');
// 레이스 방식: ?mode=race (AI 봇과 레이스) / ?mode=time (혼자 타임 어택 + 고스트) / 없음 = 예전처럼 혼자 달리기 (테스트가 그대로 돌게)
// 아이템전 (?mode=item): 봇 레이스와 똑같이 진행 + 아이템 (src/items.js). 온라인 방(?room=)에서도 됨 (사람끼리 아이템, 봇은 아이템 없음). 기록·고스트·순위표는 저장 안 함
const ITEM = params.get('mode') === 'item';
const MODE = ITEM ? 'race' : ['race', 'time'].includes(params.get('mode')) ? params.get('mode') : null;
// 온라인 레이스 (?room=코드): 봇 수·실력은 주소(&bots=N&botLevel=..)로 → 모든 사람이 같은 봇 (방 코드로 같은 씨앗)
const ONLINE = !!params.get('room');
// 실제 준비 단계마다 막대와 문구 갱신. 숨은 탭에서도 진행되도록 타이머를 함께 둠.
async function loadingStage(step, text) {
  const status = document.getElementById('ldStatus');
  const bar = document.getElementById('ldProgress');
  if (status) status.textContent = step ? step + '/5 · ' + text : text;
  if (bar && step) {
    bar.style.setProperty('--wheel-progress', [0, 10, 25, 45, 65, 85][step]);
    bar.style.setProperty('--wheel-speed', (1.4 - step * .1) + 's');
  }
  // 무거운 코스 계산 전에 이번 단계가 화면에 보일 틈을 줌.
  await new Promise((resolve) => {
    const fallback = setTimeout(resolve, 50);
    requestAnimationFrame(() => { clearTimeout(fallback); setTimeout(resolve, 0); });
  });
}
if (!mapParam) {
  const title = document.getElementById('ldMap');
  if (title) title.textContent = translateText('welcome_to_the_transform_racer');
  await loadingStage(0, translateText('loading_stage_home'));
  // 홈 화면 (차·맵 고르기). 출발하면 ?map=..&car=.. 주소로 새로 불러와서 아래 게임이 시작됨
  const { runHome } = await import('./home.js');
  await runHome();
  await new Promise(() => {}); // 홈 화면에서는 게임을 만들지 않음
}
let mapName = MAPS[mapParam] ? mapParam : 'gp';
await loadingStage(1, translateText('loading_stage_content'));
// 로딩 화면: 맵 이름·차 이름·팁
const mapsMeta = await loadMaps();
const mapMeta = () => mapsMeta.find((m) => m.id === mapName) || { title: mapName };
const LOAD_TIPS = [
  translateText("the_moment_5_red_lights_go", { v0: keybinds.label('throttle') }),
  translateText("press_to_pause_and_change_settings", { v0: keybinds.label('menu') }),
  translateText("apex_bonus_if_you_quickly_rub"),
  translateText("when_they_reach_the_sea_they"),
  translateText("you_can_turn_the_racing_line", { v0: keybinds.label('racingLine') }),
  translateText("when_you_get_off_the_road_2", { v0: keybinds.label('respawn') }),
  translateText("if_you_stick_right_behind_the_2"),
];
const ld = (id, text) => {
  const e = document.getElementById(id);
  if (e) e.textContent = text;
};
ld('ldMap', mapMeta().title);
loadScreenMeta(mapName, mapMeta());
const MAP_TIPS = {
  ...COURSE_TIPS,
  quarry: [translateText("read_the_distance_left_to_the"), translateText("the_number_above_the_side_door")],
  autumn: [translateText("there_are_fallen_leaves_on_the"), translateText("if_you_cross_the_ridge_it")],
  harbor: [translateText("catch_the_car_in_front_of"), translateText("if_the_crane_signal_is_yellow")],
  reef: [translateText("use_the_left_turquoise_arrow_to"), translateText("in_the_dome_square_you_can")],
  blossom: [translateText("it_is_about_582m_from_the"), translateText("3_55m_wide_and_run_in")],
  skinight: [translateText("check_the_speed_before_opening_with"), translateText("if_you_re_running_out_of")],
  rally: [translateText("if_you_use_the_brakes_and"), translateText("the_yellow_pile_in_front_of")],
  tropic: [translateText("if_you_want_to_pass_the"), translateText("when_the_orange_and_red_covers")],
  castle: [translateText("place_your_car_in_the_middle"), translateText("the_market_square_road_is_20m")],
  roadworks: [translateText("when_a_number_appears_on_the"), translateText("high_and_low_roads_intersect_after")],
  mirage: [translateText("in_the_sandstorm_follow_the_turquoise"), translateText("the_canyon_wall_ride_is_a"), translateText("the_wind_canyon_is_pushed_to"), translateText("the_speed_increases_on_the_ridge"), translateText("the_sandy_waves_continue_smoothly_don"), translateText("break_when_you_see_150_100")],
  foundry: [translateText("the_25_m_overpass_intersects_with"), translateText("mint_belt_accelerates_yellow_belt_slows"), translateText("the_original_plate_goes_fast_when"), translateText("the_corner_of_the_molten_iron"), translateText("slide_the_yellow_belt_on_the"), translateText("when_the_yellow_transverse_belt_is")],
  volcano: [translateText("if_you_see_a_red_ring"), translateText("the_curb_is_narrow_at_the")],
  glacier: [translateText("there_are_many_long_straight_lines"), translateText("4_long_straight_end_corners_start"), translateText("even_if_the_road_is_wide")],
};
const tipList = MAP_TIPS[mapName] || LOAD_TIPS;
loadScreenTips(MAP_TIPS[mapName], [...LOAD_TIPS, translateText("in_bot_races_auto_towing_helps"), translateText("rush_tip", { v0: keybinds.label('rush') })]);
loadScreenKeys(translateText("throttle_brake_steer", { v0: keybinds.label('throttle'), v1: keybinds.label('brake'), v2: keybinds.label('left'), v3: keybinds.label('right') }));
ld('ldTip', '💡 ' + (params.get('rookie') === '1' && mapName === 'starter'
  ? '한 바퀴에 변신을 다 해 봐요: 직선에서 가속 모드, 물길에서 배, 활주로에서 비행기!'
  : params.get('rookie') === '1' && mapName === 'glacier'
  ? '첫 직선에서 150 km/h를 넘기면 가속 모드로 변신해요. 코너에서는 빨간 라인을 보고 브레이크!'
  : tipList[Math.floor(Math.random() * tipList.length)]));
// 차: ?car=<id> (없으면 기본 차 = 테스트가 늘 같은 차로 돌게). 차 목록·성능은 carRoster.js
const carParam = params.get('car');
let carCfg;
let rosterMod = null; // 봇 차 설정 불러오기용
try {
  const roster = (rosterMod = await loadRoster());
  // 부품 조립 (2026-11-15): 내 차에만 내 조립을 넣음 (봇·고스트는 build를 안 넘겨 순정). 아카데미·튜토리얼·&parts=0이면 순정
  const partsOk = !params.get('academy') && !params.get('tutorial') && params.get('parts') !== '0';
  carCfg = await roster.loadCarConfig(carParam || roster.DEFAULT_CAR_ID || 'f1', partsOk ? { build: 'mine' } : {});
} catch (err) {
  console.warn('차 설정 불러오기 실패 → 기본 차', err);
  carCfg = await loadJSON('data/car.json');
}
const carId = carCfg.carId || carParam || 'f1';
const carName = carCfg.carName || carId;
// 부품 조립 표시 (부품 조립 1차 ⑤): 기록·고스트·온라인 순위표에 같이 남김. 봇·아카데미·튜토리얼·&parts=0 = 'stock'
const BUILD_SIG = (carCfg.partsInfo && carCfg.partsInfo.sig) || 'stock';
const partsMod = await import('./parts.js').catch(() => null); // 결과 화면 조립 이름용 (carRoster가 이미 불러온 모듈)
const buildText = (sig) => {
  const s = sig || 'stock';
  let short = '순정', summary = '순정';
  if (s !== 'stock') {
    try {
      short = partsMod ? partsMod.buildSummary(s, { short: true }) : s;
      summary = partsMod ? partsMod.buildSummary(s) : s;
    } catch {
      short = summary = s;
    }
  }
  // 화면 칩 글자: 부품 2개까지는 전체 이름('숏 기어'), 더 많으면 짧은 이름
  const label = s === 'stock' || s.split('.').length > 2 ? short : summary;
  return { sig: s, stock: s === 'stock', short, summary, label };
};
ld('ldCar', `🏎️ ${carName}`);
loadScreenCar((await rosterMod?.listCars())?.find(c => c.id === carId), carCfg, partsMod);
if (carParam) setLast({ map: mapName, car: carId });
// 부스터를 꺼 두면(car.json booster.enabled false) 화면 아래 부스터 버튼도 숨김
if (carCfg.booster && carCfg.booster.enabled === false) {
  const bb = document.getElementById('boosterBtn');
  if (bb) bb.style.display = 'none';
} // 홈에서 고른 것 기억 (주소에 차가 있을 때만)
let trackData;
try {
  trackData = await loadJSON(MAPS[mapName]);
} catch (err) {
  // 아직 없는 맵(만드는 중)이면 기본 코스로
  console.warn(err);
  mapName = 'gp';
  trackData = await loadJSON(MAPS.gp);
}
loadScreenTrack(trackData);
const FREE = !!trackData.pad; // 시험장: 카운트다운, 바퀴 수 없이 자유 주행
const mapTitle = mapMeta().title || trackData.name || mapName;
document.title = `${mapTitle} · 트랜스폼 레이서`;

// --- 렌더러와 씬 ---
const gfx2 = gfxEnabled(mapName);
const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !gfx2 && settings.get('quality') !== 'low' }); // 안티에일리어싱은 다음 시작부터 적용
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
initCarLighting(renderer, mapName); // 자동차 전용 반사. 풍경·광원·도시의 야경 반사는 그대로 둔다.

const scene = new THREE.Scene();
scene.background = new THREE.Color('#cfe7fb'); // 하늘은 scenery.js의 하늘 돔이 그림
scene.fog = new THREE.Fog('#cfe7fb', 260, 1150);

scene.add(new THREE.HemisphereLight('#dff1ff', '#4d6b3a', 1.1));
const sun = new THREE.DirectionalLight('#fff4e0', 2.2);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 300 });
sun.shadow.bias = -0.0005;
scene.add(sun, sun.target);
const SUN_OFFSET = new THREE.Vector3(60, 110, 40);

const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 3000);
const postFx = gfx2 ? (await import('./postFx.js')).createPostFx(renderer, scene, camera, () => settings.get('quality'), mapName) : null;
const drawScene = () => postFx && gfxEnabled(mapName) && !(settings.get('quality') === 'auto' && autoRes.postOff) ? postFx.render() : renderer.render(scene, camera);

// 아이패드 같은 4:3 화면: 세로 시야각을 그대로 두면 옆이 잘려 차가 크게 보임 → 16:10 기준 가로 시야를 지킴 (2026-12-02, 사용자 아이패드 사진)
//   아이폰·아이패드 앱 모드(상태 표시줄 반투명)에서는 화면 높이가 위 여백만큼 짧게 잡혀 아래에 띠가 생김 → 캔버스 실제 크기로
const WIDE_ASPECT = 1.6; // 16:10 노트북·16:9 모니터는 그대로, 그보다 네모난 화면(아이패드 4:3 등)만
function fovForAspect(f) {
  const a = camera.aspect;
  if (!(a > 0) || a >= WIDE_ASPECT) return f;
  const k = WIDE_ASPECT / Math.max(a, 1.2);
  return Math.min(f + 22, THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(f) / 2) * k)));
}
function resize() {
  const cv = renderer.domElement;
  const w = innerWidth, h = Math.max(innerHeight, cv.clientHeight || 0);
  renderer.setSize(w, h, false);
  postFx?.resize();
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (menuOpen()) drawScene(); // 일시정지 중에도 뒤 화면이 비지 않게
}
const menuOpen = () => !!(window.game && window.game.menu && window.game.menu.isOpen);
addEventListener('resize', resize);
resize();

// --- 게임 오브젝트 ---
// 맵 전용 모듈: 맵 json에 "module": "neonMap" 처럼 적으면 src/neonMap.js의 buildTrack/buildScenery/buildProps를 씀 (없는 함수는 기본 것)
const mapMod = trackData.module ? await import(`./${trackData.module}.js`) : null;
// 전용 코스가 주는 함수가 있으면 기본 코스·그랑프리 풍경은 지금 받지 않아요.
const [defaultTrack, defaultScenery, defaultProps] = await Promise.all([
  mapMod?.buildTrack ? null : import('./track.js'),
  mapMod?.buildScenery ? null : import('./scenery.js'),
  mapMod?.buildProps ? null : import('./props.js'),
]);
const sceneBeforeMap = new Set(scene.children); // 트랙·풍경이 새로 넣은 것만 묶어 그리기 대상 (staticBatch.js)
await loadingStage(2, translateText('loading_stage_road'));
performance.mark('load:start');
const track = mapMod && mapMod.buildTrack ? mapMod.buildTrack(trackData, scene) : defaultTrack.buildTrack(trackData, scene);
performance.mark('load:track');
await loadingStage(3, translateText('loading_stage_scenery'));
const scenery = mapMod && mapMod.buildScenery ? mapMod.buildScenery(track, scene) : defaultScenery.buildScenery(track, scene);
const staticRoots = scene.children.filter((c) => !sceneBeforeMap.has(c)); // 트랙 + 풍경 (소품·차는 빼고)
performance.mark('load:scenery');
await loadingStage(4, translateText('loading_stage_grid'));
const props = mapMod && mapMod.buildProps ? mapMod.buildProps(track, scene) : defaultProps.buildProps(track, scene);
performance.mark('load:props');
// 정적인 코스 표본의 정확한 최근접 탐색. 거리식/동점(앞 번호 우선)은
// 기존 9개 코스와 같다. 구간의 3D 범위 밖 거리만으로 확실히 먼 구간을
// 제외하므로, 교차 고가도로·코스 밖·복귀 지점도 전체 탐색과 같다.
function indexTrackNearest(track, squareHeightFirst = false) {
  const samples = track.samples, count = samples?.length - 1;
  if (!count || samples[count].t !== 1 || !samples[0].right) return;
  const original = track.nearest;
  function build(start, end) {
    const node = { start, end, minX: Infinity, minY: Infinity, minZ: Infinity, maxX: -Infinity, maxY: -Infinity, maxZ: -Infinity };
    for (let i = start; i < end; i++) {
      const p = samples[i].pos;
      node.minX = Math.min(node.minX, p.x); node.maxX = Math.max(node.maxX, p.x);
      node.minY = Math.min(node.minY, p.y); node.maxY = Math.max(node.maxY, p.y);
      node.minZ = Math.min(node.minZ, p.z); node.maxZ = Math.max(node.maxZ, p.z);
    }
    if (end - start > 16) {
      const mid = (start + end) >>> 1;
      node.left = build(start, mid); node.right = build(mid, end);
    }
    return node;
  }
  const tree = build(0, count);
  function distance(node, pos) {
    const dx = Math.max(0, node.minX - pos.x, pos.x - node.maxX);
    const dz = Math.max(0, node.minZ - pos.z, pos.z - node.maxZ);
    const dy = Math.max(0, node.minY - pos.y, pos.y - node.maxY);
    return dx ** 2 + dz ** 2 + 3 * dy * dy;
  }
  const stack = [], distances = [];
  track.nearest = function nearestIndexed(pos) {
    if (track.samples !== samples || samples.length !== count + 1) return original(pos);
    let best = Infinity, bi = 0, top = 1;
    stack[0] = tree; distances[0] = 0;
    while (top) {
      const bound = distances[--top], node = stack[top];
      // 부동소수점 경계는 보수적으로 검사. 같은 거리의 작은 번호도 남긴다.
      if (bound > best + Math.max(1e-9, best * 1e-14)) continue;
      if (node.left) {
        const a = distance(node.left, pos), b = distance(node.right, pos);
        if (a < b) {
          stack[top] = node.right; distances[top++] = b;
          stack[top] = node.left; distances[top++] = a;
        } else {
          stack[top] = node.left; distances[top++] = a;
          stack[top] = node.right; distances[top++] = b;
        }
      } else for (let i = node.start; i < node.end; i++) {
        const p = samples[i].pos, dy = p.y - pos.y;
        const d = (p.x - pos.x) ** 2 + (p.z - pos.z) ** 2 + (squareHeightFirst ? 3 * dy ** 2 : 3 * dy * dy);
        if (d < best || d === best && i < bi) { best = d; bi = i; }
      }
    }
    const sample = samples[bi], dx = pos.x - sample.pos.x, dz = pos.z - sample.pos.z;
    return { index: bi, t: bi / count, sample, dist: Math.hypot(dx, dz), lateral: dx * sample.right.x + dz * sample.right.z };
  };
}
// 이 표본은 맵 생성 뒤 움직이지 않음. 다른/추가 트랙은 원래 탐색을 유지.
if (params.get('nearestindex') !== '0' && ['starter', 'gp', 'sea', 'neon', 'moon', 'jungle', 'volcano', 'glacier', 'foundry', 'mirage', 'quarry'].includes(mapName)) indexTrackNearest(track, mapName === 'quarry');

// 차는 땅 찾기 레이를 삼각형 격자로 빠르게 하는 트랙을 씀 (fastTrack.js, 결과는 원래와 똑같음. ?fastray=0 이면 원래 방식)
const car = new Car(carCfg, params.get('fastray') === '0' ? track : fastTrack(track));
const model = createCarModel(carCfg.look || '#e8463a', { cockpit: true }); // 내 차에만 실내를 붙임
// 시점 바꾸기 (camViews.js): 1인칭에서 앞을 가리는 내 차 부품을 레이어로 나눠 둠 → 꼭 batchLocal 전에
const camViews = createCamViews({ camera, model, car, sun, cfg: () => CAM, unit: settings.values.unit });
const modelBatch = params.get('batch') === '0' ? null : batchLocal(model.root, { pbr: params.get('pbr') !== '0' }); // 차 부품 묶어 그리기 (움직이는 부품은 스스로 풂). pbr = 거칠기·금속·빛까지 구워 더 크게 묶음 (렉 줄이기 2, ?pbr=0 이면 끔)
scene.add(model.root);
const offroadFx = createOffroadFx(scene);
const engineAudio = createEngineAudio(carCfg.sound); // 차마다 엔진 소리 (cars.json tune.sound)
const engineReflection = createEngineReflection(track);
const opponentAudio = createOpponentAudio();
const ambienceAudio = createAmbience(mapName);
const lineFx = createRacingLineFx(scene, track, car); // 레이싱 라인 (L 키) + 에이펙스 알림
const kerbFx = createKerbFx(); // 연석 드르륵 소리·떨림
// 그랑프리: 브레이크 표시판(150/100/50)·코너 번호·에이펙스 표시 (레이싱 라인·속도 계획에서 자동 배치)
const corners = track.grandprix && lineFx.line ? createGpCorners(scene, track, car, scenery) : null;
/** 코너별 내 최고 기록 (브라우저에 기억). 맵 모양이 바뀌면(코너 수가 다르면) 새로 시작 */
loadScreenCorners(car.cornerInfo);
const cornerBest = (() => {
  const ci = car.cornerInfo;
  // 코스 버전 (mapver): 코스가 바뀐 맵은 'cornerBest:glacier@2:…' (ver 1 맵은 예전 키 그대로)
  const key = `cornerBest:${recKey(mapName)}:${ci ? ci.corners.length : 0}:${Math.round(track.length)}`;
  let best = {};
  try {
    best = JSON.parse(localStorage.getItem(key) || '{}') || {};
  } catch {}
  return {
    /** 지금까지의 내 최고 (코너 번호 → 초) 복사본: 레이스 시작 때 코너 분석 기준으로 */
    snapshot: () => ({ ...best }),
    /** 이번 기록 → 내 최고 기록과 차이 (처음이면 null). 더 빠르면 새 기록으로 저장 */
    delta(num, time) {
      if (time == null) return null;
      if (!canSaveRecords()) return null; // 테스트 자동 운전·튜토리얼 중에는 코너 기록을 비교·저장하지 않음
      const b = best[num];
      if (b == null || time < b) {
        best[num] = +time.toFixed(3);
        try {
          localStorage.setItem(key, JSON.stringify(best));
        } catch {}
      }
      return b == null ? null : time - b;
    },
  };
})();
const transformSfx = createTransformSfx(); // 변신할 때 기계 소리
const speedFx = createSpeedFx(scene, carCfg.speedFx); // 속도감: 바람 줄기, 화면 가장자리 속도선, 비네트, 바람 소리
const input = createKeyboardInput();
// 키 이름 (키 바꾸기 설정을 따름). input.keyName이 없으면 기본 글자
const keyLabel = (id, def) => {
  try {
    return (input.keyName && input.keyName(id)) || def;
  } catch {
    return def;
  }
};
performance.mark('load:mid');
const hud = createHud(track, mobileGraphics);
// --- 챔피언십 (?champ=1): 시즌 내내 같은 봇 (championship.js) ---
const CHAMP = MODE === 'race' && !ITEM && !ONLINE && !FREE && params.get('champ') ? champRace(mapName) : null;
// --- 상대 차·레이스 진행·고스트·구간 기록 ---
const opponents = createOpponents(scene, gridDisplayView); // 봇 + 온라인 상대 (game.opponents)
performance.mark('load:hud');
const weekendMod = MODE === 'race' && !ITEM && !ONLINE && !FREE && !params.has('champ') &&
  !params.has('tutorial') && !params.has('academy') && !params.has('rookie') && params.has('weekend') && params.get('weekend') !== '0'
  ? await import('./raceWeekend.js') : null;
const CHECKPOINTS = trackData.checkpoints || [0.25, 0.5, 0.6];
const weekendRules = weekendMod?.weekendRules(params.get('weekend'), track, car._lineProfile, trackData.laps);
const totalLaps = weekendRules?.laps ?? trackData.laps;
const raceWeekend = weekendMod?.createRaceWeekend({
  rules: weekendRules, track, scene, scenery, car, model, checkpoints: CHECKPOINTS,
  isMuted: () => engMuted, setQualifyingClock: time => props.setRaceClock?.(time ?? race.time),
});
const weekendKey = weekendMod?.weekendRecordKey(mapName, weekendRules);
const botCount = FREE ? 0 : ONLINE ? parseInt(params.get('bots'), 10) || 0 : CHAMP ? CHAMP.state.bots : MODE === 'race' ? settings.values.bots ?? 5 : 0;
const raceSys = await createRaceSystem({
  track, car, scenery, opponents, laps: totalLaps, weekend: raceWeekend, carId, carName, color: lookColor(carCfg.look),
  gridPlayerFront: model.normalBounds.front,
  botCount,
  botLevel: (ONLINE && params.get('botLevel')) || (CHAMP && CHAMP.state.level) || settings.values.botLevel || 'normal',
  seed: ONLINE ? params.get('room') : CHAMP ? 'champ' + CHAMP.state.seed : null,
  loadCarConfig: (id) => (rosterMod ? rosterMod.loadCarConfig(id) : Promise.resolve(carCfg)),
  rush: rushAllowed({ rivals: ONLINE || botCount > 0, practice: FREE || params.has('tutorial') || params.has('academy') }),
  offlineRace: MODE === 'race' && !ITEM && !ONLINE && !FREE && !params.get('tutorial') && !params.get('academy'), // learnA7: 봇 추월 계획·깜빡이는 길 안전 폭
});
// 코너 3박자·스침 (cornerBeat.js, 물리는 안 바꿈). &beat=0 = 끔
const beat = params.get('beat') === '0' ? null : createCornerBeat({ car, track, raceSys, opponents, view: createBeatView({ quiet: params.has('tutorial') || params.has('academy') }), lineRed: () => lineFx.rawColor === 'red' });
// 기록 비교 전에 이 맵에서 확정할 수 있는 옛 그리드 기록만 표시.
if (!FREE && !raceWeekend) records.classifyLegacy(mapName, track, trackData.laps);
const sectors = createSectors({ mapName: weekendKey ?? mapName, carId });
// 아이템전: 상자·아이템 (만들다 실패해도 레이스는 그대로 됨)
let items = null;
if (ITEM && !FREE) {
  try {
    items = createItems({ scene, track, car, raceSys, hud, keyLabel, online: ONLINE, opponents });
  } catch (err) {
    console.warn('아이템전 만들기 실패', err);
  }
}
performance.mark('load:race');
const carList = rosterMod ? await rosterMod.listCars().catch(() => []) : []; // 다른 차 고스트·기록 이름용
const carNameOf = (id) => (carList.find((c) => c.id === id) || {}).name || id;
const ghost = FREE || raceWeekend ? null : createGhost({ scene, track, carCfg, look: carCfg.look, mapName, carId, laps: trackData.laps, spawnT: 0.992, cars: carList, mode: recordMode(), build: BUILD_SIG });
// 온라인 순위표에서 고른 다른 사람 고스트: ?ghost=<사람 id>&ghostCar=<차>&ghostName=<이름> (같은 맵)
const FRIEND_GHOST = ghost && params.get('ghost') && online.enabled ? { id: params.get('ghost'), car: params.get('ghostCar') || carId, name: params.get('ghostName') || translateText('friend') } : null;
let friendGhostReady = Promise.resolve();
if (FRIEND_GHOST) {
  let pendingGhost = null;
  try {
    const pending = JSON.parse(sessionStorage.getItem('gimmick.friendGhost.pending') || 'null');
    sessionStorage.removeItem('gimmick.friendGhost.pending');
    if (pending && pending.map === mapName && pending.car === FRIEND_GHOST.car && pending.pid === FRIEND_GHOST.id && Date.now() - pending.at < 300000) pendingGhost = pending.json;
  } catch {}
  friendGhostReady = Promise.all([pendingGhost ? Promise.resolve(pendingGhost) : online.ghost(mapName, FRIEND_GHOST.car, FRIEND_GHOST.id), import('./carRoster.js').then((m) => m.loadCarConfig(FRIEND_GHOST.car))])
    .then(([json, cfg]) => {
      if (json && ghost.useFriend(json, cfg.look, FRIEND_GHOST.name)) {
        const fb = buildText(ghost.friendBuild);
        hud.toast(translateText("run_with_the_ghost", { v0: FRIEND_GHOST.name }) + (fb.stock ? '' : ` · 🔧 ${fb.short}`));
      }
      else hud.toast(translateText("this_ghost_doesn_t_match_the"));
    })
    .catch((err) => {
      console.warn('친구 고스트', err);
      hud.toast(translateText("couldn_t_call_ghost_internet_check"));
    });
}
const finishCbs = []; // raceCtl.onFinish
// 리플레이 (완주 뒤 결과 화면 "▶ 리플레이"): 모든 차를 1초에 15번 기록 → 다시 볼 때는 물리를 멈추고 replay.frame만
const replay = createReplay({
  scene, camera, track, car, model, opponents, scenery,
  progress: () => playerProgress(),
  openPhoto: (source) => photoMode.open(source),
  photoActive: () => photoMode.active,
  hooks: {
    animate(view, dt, replayTime) {
      track.animate(replayTime);
      scenery.animate(replayTime, dt, view); // 그랑프리 우주 차원 등: 보고 있는 차 기준
      props.animate(replayTime);
    },
    onStart() {
      feelFx.hide(true);
      duckAudio(true); // 엔진·효과음 잠시 끔
      if (ghost) ghost.hide();
    },
    onExit() {
      feelFx.hide(false);
      duckAudio(false);
      snapCamera();
    },
    worldKey() {
      // 그랑프리: 우주/구름섬이 바뀌면 TV 카메라 가림 검사 목록을 다시 만듦
      return scenery.space ? (scenery.space.inSpace ? 1 : 2) : 0;
    },
  },
});
// 코너 분석 (결과 화면): 코너마다 내 시간·문제 → 봇 최고(없으면 내 예전 최고)와 비교, 개선할 코너 TOP 3
const cornerRep = createCornerReport(carCfg);
// 화면 아래 모드/부스터 버튼: 누르면 그 키를 누른 것과 같음
for (const b of document.querySelectorAll('[data-key]')) {
  b.addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    input.press(b.dataset.key);
  });
}

// --- 레이스 진행 상태 ---
// 한 바퀴 인정용 체크포인트 (코스 위치 t). 맵 데이터에 "checkpoints"가 있으면 그것을 씀
// 기본값: 연습 코스의 지름길(0.66→0.94)로 가도 한 바퀴로 인정
const race = {
  phase: 'countdown', // qualifying | countdown | racing | finished
  countdown: 3,
  time: 0,
  lap: 1,
  lapStart: 0,
  lapTimes: [],
  best: Infinity,
  nextCp: 0,
  lastT: 0,
};
// 장면 저장 (F8, 2026-11-14): 직전 20초 모든 차·내 조작·봇 판단을 JSON으로 내려받음 → 개발자가 .debug/scene_play.js로 분석
const sceneSave = createSceneSave({ car, raceSys, race, hud, meta: { map: mapName, car: carId, carName, mode: MODE, item: ITEM, online: !!ONLINE } });

const metaRun = createMetaTracker({ phase: () => race.phase, level: () => raceSys.level, excluded: () => !!(FREE || params.get('academy') || params.get('tutorial')) });

const feelFx = createFeelFx({ scene, track, mapName, car, model, race, raceSys, opponents, offroadFx, laps: totalLaps, online: ONLINE, params });

function resetRace(weekendGrid = false) {
  feelFx.reset();
  race.feel2Used = false;
  metaRun.reset();
  if (replay.active) replay.stop();
  replay.reset();
  cornerRep.reset(raceWeekend ? null : cornerBest.snapshot());
  let startT = 0.992;
  if (FREE) car.placeAtPos(track.spawn.x, track.spawn.z, track.spawn.yaw);
  else if (raceSys.hasGrid()) startT = raceSys.placeGrid().t; // 봇 레이스·온라인: 2열 출발 그리드
  else car.placeAt(0.992, 0); // 출발선 바로 뒤
  props.reset();
  if (items) items.reset();
  race.doneSent = false;
  // F1식 출발 신호: 0.6초 뒤부터 빨간불이 0.7초마다 하나씩 → 5개 다 켜지면 0.7~2.3초(무작위) 기다렸다가 한꺼번에 꺼짐
  car.jumpStall = 0;
  car.needRelease = false;
  Object.assign(race, { lightsT: 0, lightsOutAt: 3.4 + 0.7 + Math.random() * 1.6, lights: 0, reaction: null, reactArmed: false });
  Object.assign(race, { phase: FREE ? 'racing' : 'countdown', countdown: 3.5, time: 0, clock: 0, lap: 1, lapStart: 0, lapTimes: [], nextCp: 0, lastT: startT, newLapRecord: false, assist: assistOn() });
  if (raceWeekend) {
    race.best = Infinity;
    if (weekendGrid) {
      raceWeekend.prepareRace(raceSys.bots);
    } else {
      raceSys.setWeekendGrid(null);
      race.lastT = raceWeekend.prepareQualifying();
      race.phase = 'qualifying';
      for (const b of raceSys.bots) {
        b.model.root.visible = b.proxy.visible = b.tag.sprite.visible = false;
        b.lod = null; // 레이스로 넘어가면 opponents.render가 다시 보이게 (예전엔 'full'로 남아 영영 숨었음)
      }
    }
  }
  sectors.reset();
  if (ghost) ghost.lapStart(car); // 레이스 전체 기록 새로 (출발 신호부터 결승까지 한 번에)
  hud.hideResults();
  snapCamera();
  if (race.phase === 'qualifying') {
    intro.on = gridRoll.active = false;
  } else {
    startIntro();
    resetGridRoll();
  }
}

// --- 출발 그리드 소개: 불이 켜지기 전에 카메라가 그리드 앞에서부터 차들을 한 대씩 훑고 내 차 뒤로 돌아옴 ---
//   봇 레이스에서 페이지를 처음 열었을 때만 (다시 시작 Enter에는 없음). 아무 키나 누르면 건너뜀. ?intro=0이면 끔
const LEVEL_NAME = { easy: '쉬움', normal: '중간', hard: '어려움', master: '마스터' };
const intro = { on: false, played: false, t: 0, dur: 0, keys: [], cards: [] };
const launchCover = document.querySelector('#loading[data-lx]');
const launchRig = launchCover?.querySelector('.lx-reduced') ? null : launchCover && window.__launchFx?.rig;
const launchPose = launchRig ? new THREE.PerspectiveCamera(launchRig.fov) : null;
const gridRig = window.__launchFx?.rig || { back: 8.4, height: 3.15, ahead: 4, aim: .8, fov: 50 };
const gridDuration = 1.42;
const gridRoll = { active: false, played: false, running: false, time: 0, pass: 0 };
const gridViews = new WeakMap();
const gridLook = new THREE.Vector3();
function resetGridRoll() {
  gridRoll.active = !FREE && raceSys.hasGrid() && !params.get('academy') && !params.get('tutorial')
    && !matchMedia('(prefers-reduced-motion: reduce)').matches && !gridRoll.played; // 굴러 들어오기는 처음 한 번만, 다시 시작하면 그리드에 서 있는 모습부터 (2026-12-02 사용자 요청)
  gridRoll.time = 0;
  gridRoll.running = false;
  gridRoll.pass++;
  if (gridRoll.active) {
    launchBlend = 0;
    hud.startLights(-1);
  }
}

function gridDisplayView(source, index, remotePacket, bumper) {
  if (!gridRoll.active || race.phase !== 'countdown' || index == null && !remotePacket) return null;
  let view = gridViews.get(source);
  if (!view) {
    view = Object.assign(Object.create(source), {
      pos: source.pos.clone(), vel: source.vel.clone(), _hitboxState: null, grounded: true,
    });
    gridViews.set(source, view);
  }
  // 같은 줄에서도 조금씩 다른 순간에 브레이크를 놓아요.
  const near = track.nearest(source.pos);
  const remoteIndex = Math.round(((1 - near.t) * track.length - 9) / 8);
  if (remotePacket && remoteIndex >= 0) raceSys.alignRemoteGridFront(remoteIndex, bumper);
  const duration = index === raceSys.playerGridIndex && !remotePacket ? gridDuration : 1.20 + ((index ?? Math.max(0, remoteIndex)) % 4) * .07;
  const u = Math.min(1, gridRoll.time / duration);
  const remaining = 1 - u;
  const distance = 7.25;
  const back = distance * remaining ** 2;
  view.gridPass = gridRoll.pass;
  view.gridDistance = distance - back;
  view.pos.copy(source.pos).addScaledVector(source.fwd, -back);
  const surface = near.sample?.up;
  if (surface && surface.y > .7) view.pos.y += back * source.fwd.dot(surface) / surface.y;
  view.forwardSpeed = view.speed = 2 * distance * remaining / duration;
  view.vel.copy(source.fwd).multiplyScalar(view.speed);
  view.latG = 0;
  view.lonG = -8 * Math.sin(Math.PI * THREE.MathUtils.smoothstep(u, .44, 1));
  return view;
}

function drawGridCamera(view) {
  if (camViews.effective !== 'chase') camViews.neutral();
  const chaseFov = camera.fov;
  const { back, height, ahead, aim, fov } = gridRig;
  const rise = intro.on ? THREE.MathUtils.smoothstep(gridRoll.time, .35, gridDuration) : 0;
  camera.position.copy(view.pos).addScaledVector(view.up, height + 10 * rise).addScaledVector(view.fwd, -back - 9 * rise);
  camera.up.copy(view.up);
  gridLook.copy(view.pos).addScaledVector(view.up, aim).addScaledVector(view.fwd, ahead + 14 * rise);
  camera.lookAt(gridLook);
  camera.fov = fov + 6 * rise;
  if (!intro.on) {
    // 소개 없이 시작하면 마지막에 기존 추격 카메라로 자연스럽게 붙여요.
    const chase = THREE.MathUtils.smoothstep(gridRoll.time, .75, gridDuration);
    camera.position.lerp(camPos, chase);
    camera.up.lerp(camUp, chase).normalize();
    gridLook.lerp(camLook, chase);
    camera.lookAt(gridLook);
    camera.fov = THREE.MathUtils.lerp(camera.fov, chaseFov, chase);
  }
  camera.updateProjectionMatrix();
}

function advanceGridRoll(dt) {
  if (ONLINE) {
    const net = window.game?.net;
    if (!race.hold || !net?.started) return;
    const hostNow = net.isHost ? performance.now() : net.link?.hostNow();
    if (!Number.isFinite(hostNow)) return;
    // 방장의 준비 시간에 맞춰 출발 신호가 시작되기 약 0.4초 전에 모두 멈춰요.
    gridRoll.time = Math.max(gridRoll.time, Math.min(gridDuration, (hostNow - net.startAt) / 1000 + 1.82));
  } else if (gridRoll.running) {
    gridRoll.time = Math.min(gridDuration, gridRoll.time + Math.min(dt, .12));
  }
  gridRoll.running = true;
  gridRoll.played = true;
}

function finishGridRoll() {
  if (intro.on) {
    const entry = { p: camera.position.clone(), l: gridLook.clone(), up: camera.up.clone(), fov: camera.fov, d: 0, card: null };
    if (intro.skipped) {
      intro.keys = [entry, { chase: true, d: .5, card: null }];
      intro.t = 0;
    } else {
      intro.keys[0] = entry;
      intro.keys[1].d = .65;
    }
    intro.dur = intro.keys.reduce((sum, k) => sum + k.d, 0);
  }
  gridRoll.active = false;
}
let launchBlend = 0;
function drawLaunchScene(manual) {
  // 차가 서 있고 카메라만 위로 올라가는 동안 첫 장면의 태양 그림자를 써요.
  const shadow = sun.shadow;
  if (manual || gridRoll.played || !launchRig || !intro.on || intro.t > intro.keys[1].d || !shadow.autoUpdate || !shadow.map) {
    drawScene();
    return;
  }
  shadow.autoUpdate = false;
  try {
    drawScene();
  } finally {
    shadow.autoUpdate = true;
  }
}
function setLaunchCamera() {
  const { back, height, ahead, aim, fov } = launchRig;
  const { pos, up, fwd } = gridDisplayView(renderCar, raceSys.playerGridIndex) || renderCar;
  const look = pos.clone().addScaledVector(up, aim).addScaledVector(fwd, ahead);
  launchPose.position.copy(pos).addScaledVector(up, height).addScaledVector(fwd, -back);
  launchPose.up.copy(up);
  launchPose.lookAt(look);
  applyLaunchPose();
  if (gridRoll.active) return;
  if (!intro.on) { launchBlend = .65; return; }
  // 차 뒤에서 출발해서 출발선 간판 위로 올라간 뒤 그리드 앞쪽으로 이동해요.
  const entry = { p: launchPose.position.clone(), l: look, up: up.clone(), fov, d: 0, card: null };
  const rise = { p: pos.clone().addScaledVector(up, 25).addScaledVector(fwd, -11), l: look.clone(), d: .66, card: null };
  const wide = intro.keys[0];
  wide.d = .85;
  intro.keys.unshift(entry, rise);
  intro.dur += rise.d + wide.d;
}
function applyLaunchPose() {
  camera.position.copy(launchPose.position);
  camera.up.copy(launchPose.up);
  camera.quaternion.copy(launchPose.quaternion);
  camera.fov = launchPose.fov;
  camera.updateProjectionMatrix();
}
function blendLaunchCamera(dt) {
  if (!launchBlend) return false;
  launchBlend = Math.max(0, launchBlend - dt);
  const u = launchBlend / .65;
  const k = u * u * (3 - 2 * u);
  camera.position.lerp(launchPose.position, k);
  camera.quaternion.slerp(launchPose.quaternion, k);
  camera.fov += (launchPose.fov - camera.fov) * k;
  camera.updateProjectionMatrix();
  return true;
}
const _ka = new THREE.Vector3(), _kb = new THREE.Vector3(), _kla = new THREE.Vector3(), _klb = new THREE.Vector3();
function startIntro() {
  intro.on = false;
  hud.intro(null);
  const g = window.game;
  if (intro.played || FREE || ONLINE || !raceSys.bots.length || params.get('intro') === '0' || params.get('tutorial') || params.get('academy')) return;
  if (g && g.car && (g.paused || g.controlsOverride)) return;
  intro.played = true;
  const order = raceSys.standings(); // 그리드 앞쪽 차부터
  const front = order[0].view;
  // 장면들: [위치, 보는 곳, 그 장면까지 걸리는 시간, 카드]
  const keys = [];
  keys.push({ p: front.pos.clone().addScaledVector(front.fwd, 38).addScaledVector(front.up, 13), l: order[Math.floor(order.length / 2)].view.pos.clone(), d: 0, card: null });
  order.forEach((e, i) => {
    const c = e.view;
    const side = (e.lateral || 0) >= 0 ? 1 : -1;
    keys.push({
      p: c.pos.clone().addScaledVector(c.fwd, 6.2).addScaledVector(c.right || c.fwd, side * 3.4).addScaledVector(c.up, 2.4),
      l: c.pos.clone().addScaledVector(c.up, 0.6).addScaledVector(c.fwd, 0.3),
      d: i === 0 ? 1.1 : 0.62,
      card: { pos: i + 1, name: e.name, carName: e.carName, color: e.color, isPlayer: !!e.isPlayer },
    });
  });
  keys.push({ chase: true, d: 1.1, card: null });
  intro.keys = keys;
  intro.dur = keys.reduce((a, k) => a + k.d, 0);
  intro.t = 0;
  intro.skipped = false;
  intro.on = true;
}
function skipIntro() {
  if (intro.on) {
    intro.skipped = true;
    intro.t = Math.max(intro.t, intro.dur - 0.5);
  }
}
window.addEventListener('keydown', skipIntro);
window.addEventListener('pointerdown', skipIntro);
// wheelout (2026-11-24, 사용자 "바퀴가 굴러가는데 경기 화면으로 넘어감"): 화면 전환 바퀴(#loading)가 아직 화면에 있으면
//   출발 신호·그리드 소개를 기다림 (바퀴가 끝나고 지워지면 시작). game.tick(manual) 테스트는 안 기다림, 바퀴가 이상하게 남아도 4초 뒤엔 안 기다림. &lsout=0 = 예전
const WHEEL_WAIT = params.get('lsout') !== '0' || !!document.getElementById('loading')?.dataset.lx;
let wheelOutAt = 0;
function wheelOnScreen(manual) {
  if (!WHEEL_WAIT || manual) return false;
  if (!document.querySelector('#loading.out')) return false; // 아직 불러오는 중이면 원래대로 (출발 신호는 불러오기가 끝난 뒤에만 흐름)
  if (!wheelOutAt) wheelOutAt = performance.now();
  return performance.now() - wheelOutAt < 4000;
}
/** 소개 카메라 (updateCamera 뒤에 덮어씀). 끝나면 false */
function applyIntro(dt) {
  if (!intro.on) return false;
  if (!wheelOnScreen(false)) intro.t += dt;
  if (intro.t >= intro.dur || race.phase !== 'countdown') {
    intro.on = false;
    hud.intro(null);
    return false;
  }
  let acc = 0, i = 1;
  while (i < intro.keys.length - 1 && acc + intro.keys[i].d < intro.t) acc += intro.keys[i++].d;
  const a = intro.keys[i - 1], b = intro.keys[i];
  const u = Math.min(1, (intro.t - acc) / b.d);
  const e = u * u * (3 - 2 * u);
  const pa = a.chase ? camPos : a.p, la = a.chase ? camLook : a.l;
  const pb = b.chase ? camPos : b.p, lb = b.chase ? camLook : b.l;
  _ka.lerpVectors(pa, pb, e);
  if (a.card && b.card) _ka.y += Math.sin(Math.PI * e) * 1.1;
  _kla.lerpVectors(la, lb, e);
  camera.position.copy(_ka);
  camera.up.copy(a.up || THREE.Object3D.DEFAULT_UP).lerp(b.chase ? camUp : THREE.Object3D.DEFAULT_UP, e).normalize();
  camera.lookAt(_kla);
  const fovA = a.fov ?? 60, fovB = b.chase ? camera.fov : b.fov ?? 60;
  camera.fov = THREE.MathUtils.lerp(fovA, fovB, e);
  camera.updateProjectionMatrix();
  const card = (e < 0.5 ? a.card : b.card) || null;
  hud.intro({
    title: mapTitle,
    sub: CHAMP ? `🏆 챔피언십 ${CHAMP.index + 1}/${CHAMP.total} 경기 · 봇 ${LEVEL_NAME[raceSys.level] || ''}` : `${ITEM ? '🎁 파워업 레이스' : '봇 레이스'} · ${raceSys.bots.length + 1}대 · ${LEVEL_NAME[raceSys.level] || ''} · ${trackData.laps}바퀴`,
    card,
    hint: '아무 키나 누르면 건너뛰기',
  });
  return true;
}

function updateLaps() {
  if (FREE) return; // 테스트 맵은 기록 없음
  // 지름길 위에서는 가장 가까운 코스 위치가 들쭉날쭉하므로 진행 판정을 멈춤
  if (track.onShortcut(car.pos)) {
    race.wrongWay = 0;
    return;
  }
  const t = car.trackInfo ? car.trackInfo.t : race.lastT;
  if (race.nextCp < CHECKPOINTS.length) {
    const cp = CHECKPOINTS[race.nextCp];
    if (t >= cp && t < cp + 0.1) race.nextCp++;
  } else if (race.lastT > 0.9 && t < 0.1) {
    // 출발선 통과 = 한 바퀴 완료
    const lapTime = race.time - race.lapStart;
    race.lapTimes.push(lapTime);
    race.lapStart = race.time;
    race.nextCp = 0;
    const isBest = lapTime < race.best;
    if (isBest) race.best = lapTime;
    // 구간 기록 (S3 닫기) · 고스트 (최고 랩이면 저장) · 레이스 순위표의 내 최고 랩
    const splits = sectors.lapDone(lapTime, race.time, canSaveRecords());
    // (고스트는 바퀴마다가 아니라 완주할 때 레이스 전체로 저장: showFinish)
    raceSys.playerLap(lapTime);
    if (settings.values.sectors ?? true) hud.lapSummary(race.lapTimes.length, lapTime, splits);
    // 내 기록 (맵 + 차마다, 브라우저에 저장). 자동 운전 테스트(game.paused) 중에는 저장 안 함
    let lapRecord = false;
    if (canSaveRecords()) {
      const prev = records.get(mapName, carId);
      if (records.saveLap(mapName, carId, lapTime, race.assist, recordMode(), BUILD_SIG)) {
        race.newLapRecord = true;
        lapRecord = !!(prev && prev.lap);
      }
    }
    if (race.lap >= totalLaps) {
      race.phase = 'finished';
      showFinish();
    } else {
      race.lap++;
      // 남은 바퀴 띠 알림 (마지막 바퀴는 크게)
      const left = totalLaps - race.lap + 1;
      if (left === 1) hud.banner(translateText("final_lap"), 'FINAL LAP', 'final', 2.6);
      else hud.banner(translateText("laps_left", { v0: left }), `LAP ${race.lap}/${totalLaps}`, 'laps', 2.2);
      if (lapRecord || isBest) hud.toast(lapRecord ? translateText("my_best_rap", { v0: fmtTime(lapTime) }) : translateText("new_record"));
    }
  }
  // 역주행 감지 (t가 계속 뒤로 가면)
  let d = t - race.lastT;
  if (d > 0.5) d -= 1;
  if (d < -0.5) d += 1;
  race.wrongWay = d < -0.0004 && car.forwardSpeed > 5 ? (race.wrongWay || 0) + 1 : 0;
  race.lastT = t;
}

/** 플레이어 레이스 진행 = 지난 바퀴 + 이번 바퀴 위치 (출발선 뒤 그리드는 음수) → 순위·구간·고스트 */
function playerProgress() {
  if (race.phase === 'finished') return totalLaps + (race.lastT < 0.5 ? race.lastT : 0);
  const t = race.lastT;
  return race.lap - 1 + (race.nextCp === 0 && t > 0.5 ? t - 1 : t);
}
/** 매 물리 스텝 (주행 중): 구간 경계·고스트 기록 */
function trackStep() {
  if (FREE || race.phase !== 'racing') return;
  const lapT = race.time - race.lapStart;
  const frac = playerProgress() - (race.lap - 1);
  sectors.step(frac, lapT, race.time);
  if (ghost) ghost.record(race.time, car, playerProgress()); // 레이스 전체 (바퀴가 바뀌어도 이어서)
}

// --- 카메라: 차의 위쪽 방향을 따라 함께 회전 (벽, 천장에서도 차 뒤에 붙어 있음) ---
const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();
const camFwd = new THREE.Vector3(0, 0, 1);
const camUp = new THREE.Vector3(0, 1, 0);
const CAM_BACK = 6.0, CAM_UP = 2.3;
// 속도감 카메라 (data/car.json "camera"): 빠를수록 시야가 넓어지고 조금 낮고 가깝게, 세게 가속하면 살짝 뒤로 밀렸다가 제자리
const CAM = {
  fovBase: 68, fovSpeed: 16, fovBooster: 7, fovKick: 0, boostPull: 0, fovRate: 3, fxFromKmh: 60, topKmh: 250,
  followLead: 0.75, speedBack: -0.5, speedUp: -0.3, accelPull: 0.05, accelPullMax: 0.8, brakePullMax: 0.45,
  lookAhead: 3, lookSlip: 0.5, buzz: 0.012, buzzFromKmh: 190,
  // 같은 쪽으로 오래 돌 때 쏠림 되돌리기 (camturn, 사용자 요청 2026-11-24): 처음 꺾을 땐 지금처럼 카메라가 옆으로 갔다가,
  //   쏠림이 turnWashMinDeg°보다 큰 채로 turnWashFrom초가 지나면 turnWashFull초까지 쏠림의 turnWash만큼을 천천히 없애 차 뒤로 돌아옴.
  //   반대로 꺾으면(S자) 바로 처음부터. 미끄러짐이 turnWashSlipFrom~To rad이면 점점 꺼짐(드리프트 모습 유지). turnWash 0 = 예전 그대로
  turnWash: 0, turnWashFrom: 0.4, turnWashFull: 1.7, turnWashMinDeg: 1.5, turnWashRise: 3, turnWashFall: 6, turnWashForget: 2,
  turnWashSlipFrom: 0.12, turnWashSlipTo: 0.3,
  // camfeel6 (사용자 피드백 2026-11-24 "위빙할 때 뚝뚝, 꺾을 때 이상함"): 문턱·타이머 없이 이어지는 필터만 쓰는 새 추격 방향.
  //   카메라 늦음 L = feelLag × (차 회전 속도를 feelLagT초 늦게 따라간 값) × 새로움 w
  //   새로움 = 같은 쪽으로 계속 돌면 feelWashT초로 줄어 feelKeep까지 (→ 몇 초에 걸쳐 차 뒤로 돌아옴), 회전이 줄거나 반대면 feelBackT초로 다시 1
  //   → 꺾기 시작하면 카메라가 차보다 늦게 돌아 차가 화면에서 돌아가 보이고, 핸들을 풀거나 반대로 꺾어도 반대쪽으로 넘어가지 않음.
  //   늦음은 feelMax(rad)까지 부드럽게(tanh). 방향은 목표 회전 속도를 미리 넣은 임계 감쇠 용수철(feelOmega)로 따라가고(회전 속도는 feelSmoothK로 매끈하게),
  //   위치·보는 점은 카메라 방향이 돈 만큼 차 둘레로 같이 돌린 뒤 따라감 → 계속 돌 때 용수철·위치 따라가기가 늦음을 더하지 않음 (늦음은 L 하나로만).
  //   &cam=old = camturn 전 예전 카메라
  feelLag: 0.5, feelLagT: 0.22, feelWashT: 1.2, feelBackT: 0.7, feelKeep: 0.3, feelMax: 0.2, feelOmega: 8, feelRateK: 25, feelSmoothK: 9, feelFirm: 0.35,
  ...(carCfg.camera || {}),
};
const cam = { sk: 0, acc: 0, pull: 0, prevSpeed: 0, boostK: 0, boostSlow: 0, fovAdd: 0, t: 0 };
/** 러시·부스터를 막 켠 순간만 솟았다가 약 1초에 사라지는 값 (빠른 값 − 느린 값) */
const boostKick = () => Math.max(0, cam.boostK - cam.boostSlow);
// 표시 자세에서만 계산: 물리/표시 보간의 이력에는 손대지 않음.
const chaseFeel = { yawVel: 0, side: 0, strength: 0, turn: 0, lastFwd: null, rf: 0, fresh: 1, fresh1: 1, rt: 0, lag: 0, target: null, dYaw: 0 };
// &cam=old: camturn(2026-11-24) 전 예전 추격 카메라 (turnWash는 그쪽에서만, game.camCfg.turnWash)
const CAM_OLD = params.get('cam') === 'old';
const _feelMove = new THREE.Vector3(), _feelX = new THREE.Vector3();
const signedYaw = (a, b, up) => Math.atan2(_feelX.crossVectors(a, b).dot(up), a.dot(b));
// 새 추격 방향 (camfeel6): camFwd를 목표 f 쪽으로. 모든 것이 이어지는 필터라 키를 떼고 누를 때 툭 튀지 않음.
//   k = 늦음 세기 (설정 '카메라 따라오기': 단단하게 feelFirm / 보통 1 / 부드럽게 1.5, 배 0.45배)
function chaseHeadingNew(car, f, dt, strength, k) {
  const cf = chaseFeel;
  // 미끄러질 때(드리프트)는 차가 실제로 가는 쪽을 조금 섞음 (예전과 같음, smoothK라 이어짐)
  _feelMove.copy(car.vel).addScaledVector(camUp, -car.vel.dot(camUp));
  if (car.forwardSpeed > 5 && _feelMove.lengthSq() > 25) {
    _feelMove.normalize();
    const slip = Math.acos(THREE.MathUtils.clamp(f.dot(_feelMove), -1, 1));
    f.lerp(_feelMove, strength * smoothK(slip, 0.06, 0.4) * 0.7).normalize();
  }
  const ddt = Math.max(dt, 1e-4);
  const a = 1 - Math.exp(-CAM.feelRateK * ddt);
  // 차 회전 속도 (표시 자세, 도로 면 기준) → 잡음만 거르고
  const last = cf.lastFwd || car.fwd;
  cf.turn += (signedYaw(last, car.fwd, camUp) / ddt - cf.turn) * a;
  // 늦음 = feelLag × (늦게 따라간 회전 속도 rf) × 새로움 w.  w = feelKeep + (1−feelKeep)·F
  //   F(새로움, 0~1): 같은 쪽으로 계속 돌면 feelWashT초로 줄고(→ 차 뒤로 돌아옴), 회전이 줄거나 반대로 바뀌면 feelBackT초로 1로 돌아감.
  //   F는 상태라 이어서 바뀌고, 늦음 = rf × w라서 rf가 0을 지날 때(S자·핸들 풀기)도 반대쪽으로 넘어가지 않고 매끈함
  cf.rf += (cf.turn - cf.rf) * (1 - Math.exp(-ddt / CAM.feelLagT));
  const qs = 0.05; // rad/s: '줄어듦' 판단이 부드럽게 바뀌는 폭
  const R = 0.5 + 0.5 * Math.tanh(cf.rf * (cf.rf * 0.85 - cf.turn) / (qs * qs)); // 1 = 회전이 줄거나 반대, 0 = 계속(또는 더) 돎
  { // 두 단계로 이어서 (F1 → F): F' = (위 단계 − F)·… 를 정확히 풀어 (프레임 길이와 상관없이 같음)
    //   계속 돌 때 F = (1 + t/τ)·e^(−t/τ), τ = feelWashT/2 → 처음 0.5초쯤은 늦음이 거의 그대로, 그 뒤 차 뒤로 천천히
    const ka = R / CAM.feelBackT, kb = (1 - R) / (CAM.feelWashT / 2);
    const eq1 = ka / (ka + kb);
    cf.fresh1 = eq1 + (cf.fresh1 - eq1) * Math.exp(-(ka + kb) * ddt);
    cf.fresh = cf.fresh1 + (cf.fresh - cf.fresh1) * Math.exp(-(ka + kb) * ddt);
  }
  const w = CAM.feelKeep + (1 - CAM.feelKeep) * cf.fresh;
  const lim = CAM.feelMax * Math.max(0.6, Math.min(1.3, k));
  const raw = CAM.feelLag * k * cf.rf * w;
  cf.lag = lim * Math.tanh(raw / lim);
  f.applyAxisAngle(camUp, -cf.lag);
  // 목표 방향의 회전 속도 (용수철에 미리 넣음)
  if (!cf.target) cf.target = f.clone();
  const step = signedYaw(cf.target, f, camUp);
  cf.rt += (step / ddt - cf.rt) * (1 - Math.exp(-CAM.feelSmoothK * ddt)); // 회전 시작·끝을 부드럽게 (세상 도는 빠르기가 툭 바뀌지 않게)
  cf.target.copy(f);
  // 임계 감쇠 용수철: 목표가 프레임 안에서 고르게 움직였다고 보고 작은 간격으로 적분 (느린 프레임에서도 같음)
  const om = CAM.feelOmega;
  const steps = Math.max(1, Math.ceil(dt / (1 / 240))), h = dt / steps;
  const base = signedYaw(camFwd, f, camUp);
  let moved = 0;
  for (let i = 0; i < steps; i++) {
    const e = base - moved - step * (1 - (i + 1) / steps);
    cf.yawVel += (om * om * e + 2 * om * (cf.rt - cf.yawVel)) * h;
    moved += cf.yawVel * h;
  }
  camFwd.applyAxisAngle(camUp, moved);
  cf.dYaw = moved;
  // 안전: 복귀처럼 갑자기 크게 벌어지면(정상 주행에선 안 생김) 0.5 rad 안으로
  const left = signedYaw(camFwd, f, camUp);
  if (Math.abs(left) > 0.5) { camFwd.applyAxisAngle(camUp, left - Math.sign(left) * 0.5); cf.yawVel = cf.rt; cf.dYaw += left - Math.sign(left) * 0.5; }
}
const chaseSide = new THREE.Vector3();
// camturn: 쏠림 되돌리기 상태 (w1·w2 = 쏠림 각을 두 번 늦게 따라간 값, hold = 같은 쪽으로 쏠려 있던 시간, on = 켜짐 정도, slipK = 미끄러짐 때문에 줄이는 정도)
const turnWashSt = { w1: 0, w2: 0, hold: 0, sign: 0, on: 0, slipK: 1, angle: 0 };
const _camOutPos = new THREE.Vector3(), _camOutLook = new THREE.Vector3(), _washRel = new THREE.Vector3(), _washF = new THREE.Vector3(), _washV = new THREE.Vector3();
function resetTurnWash() {
  turnWashSt.w1 = turnWashSt.w2 = turnWashSt.hold = turnWashSt.angle = 0;
  turnWashSt.sign = 0;
}
// 쏠림 각(차 앞 방향 → 차를 보는 방향, 위쪽 축 기준)을 재고, 카메라를 차 둘레로 얼마나 되돌릴지(rad) 돌려줌.
//   따라가기 상태(camPos·camLook·camFwd)는 건드리지 않고 화면에 쓰는 값만 돌리므로 되먹임이 없음. 모든 필터는 1−exp(−k·dt).
function turnWashAngle(car, dt, enabled) {
  const st = turnWashSt;
  st.on = THREE.MathUtils.lerp(st.on, enabled && CAM.turnWash > 0 ? 1 : 0, 1 - Math.exp(-4 * dt));
  _washRel.copy(car.pos).sub(camPos);
  _washRel.addScaledVector(camUp, -_washRel.dot(camUp));
  _washF.copy(car.fwd).addScaledVector(camUp, -car.fwd.dot(camUp));
  if (_washRel.lengthSq() < 1 || _washF.lengthSq() < 0.25) return (st.angle = 0);
  const raw = Math.atan2(_washV.crossVectors(_washF, _washRel).dot(camUp), _washF.dot(_washRel));
  if (car.grounded) { // 공중(점프)에서는 그대로 멈춰 둠
    const follow = (s, x) => s + (x - s) * (1 - Math.exp(-((Math.abs(x) > Math.abs(s) && x * s >= 0) ? CAM.turnWashRise : CAM.turnWashFall) * dt));
    st.w1 = follow(st.w1, raw);
    st.w2 = follow(st.w2, st.w1);
    // 쏠려 있는 시간: 기준(turnWashMinDeg°) 근처에서 늘고 줄기가 부드럽게 바뀜 (카메라 되돌림 속도가 툭 바뀌지 않게)
    const th = CAM.turnWashMinDeg * Math.PI / 180;
    if (Math.abs(raw) > th && Math.sign(raw) !== st.sign) { st.sign = Math.sign(raw); st.hold = 0; } // 반대로 꺾음 = 처음부터
    const on = smoothK(Math.abs(raw), th * 0.6, th * 1.4);
    st.hold = Math.max(0, st.hold + dt * (on - CAM.turnWashForget * (1 - on)));
    // 미끄러짐(드리프트)이 크면 되돌리지 않음: 차가 옆으로 틀어진 모습은 남김
    let slipK = 1;
    if (Math.abs(car.speed) > 3) {
      _washV.copy(car.vel).addScaledVector(camUp, -car.vel.dot(camUp));
      if (_washV.lengthSq() > 1) slipK = 1 - smoothK(_washV.angleTo(_washF), CAM.turnWashSlipFrom, CAM.turnWashSlipTo);
    }
    st.slipK = THREE.MathUtils.lerp(st.slipK, slipK, 1 - Math.exp(-6 * dt));
  }
  const q = CAM.turnWash * smoothK(st.hold, CAM.turnWashFrom, CAM.turnWashFull) * st.on * st.slipK;
  // 되돌리는 양 = 늦게 따라간 쏠림(w2)의 q배: 갑자기 바뀌는 것(새로 꺾기·미끄러짐)은 그대로 보이고 오래 남은 것만 빠짐.
  //   지금 쏠림과 같은 쪽, 지금 쏠림보다 크지 않게만(부드러운 최소: x²/(1+x⁸)^¼ ≤ x) → 반대쪽으로 넘어가 보이는 일 없고,
  //   쏠림이 0을 지나는 순간(S자·코너 출구)에도 카메라가 멈칫하지 않음 (0 근처에서는 되돌림도 0으로 매끈하게)
  const back = q * st.w2;
  if (!(back * raw > 0)) return (st.angle = 0);
  const x = Math.abs(raw / back);
  return (st.angle = -Math.sign(raw) * Math.abs(back) * (x * x) / Math.pow(1 + x ** 8, 0.25));
}

// 화면만 직전/현재 물리 상태 사이에 그림 (물리·충돌·기록은 원래 Car 그대로).
// 고주사율 화면의 60 제한은 1/120초 스텝 수가 매번 달라지므로 같은 alpha를 모든 차와 카메라에 사용.
const renderStates = new WeakMap();
const _poseBasis = new THREE.Matrix4(), _poseRight = new THREE.Vector3(), _poseQ = new THREE.Quaternion();
function pose() {
  return { pos: new THREE.Vector3(), vel: new THREE.Vector3(), q: new THREE.Quaternion(), speed: 0, forwardSpeed: 0 };
}
function readPose(p, source) {
  p.pos.copy(source.pos);
  p.vel.copy(source.vel);
  _poseRight.crossVectors(source.up, source.fwd).normalize();
  _poseBasis.makeBasis(_poseRight, source.up, source.fwd);
  p.q.setFromRotationMatrix(_poseBasis).normalize();
  p.speed = source.speed;
  p.forwardSpeed = source.forwardSpeed;
}
function copyPose(to, from) {
  to.pos.copy(from.pos); to.vel.copy(from.vel); to.q.copy(from.q);
  to.speed = from.speed; to.forwardSpeed = from.forwardSpeed;
}
function resetRenderState(s) {
  readPose(s.current, s.source);
  copyPose(s.previous, s.current);
  s.snap = true;
}
function renderState(source) {
  let s = renderStates.get(source);
  if (!s) {
    const view = Object.create(source);
    for (const k of ['pos', 'vel', 'fwd', 'up']) view[k] = source[k].clone();
    s = { source, view, previous: pose(), current: pose(), snap: true };
    renderStates.set(source, s);
    resetRenderState(s);
  }
  return s;
}
const playerRender = renderState(car);
const renderCar = playerRender.view;
const renderPoseList = [playerRender];
function physicalRenderStates() {
  renderPoseList.length = 1;
  for (const entry of opponents.entries) if (entry.car && !entry.remote) renderPoseList.push(renderState(entry.car));
  return renderPoseList;
}
function renderPose(s, alpha) {
  const { view, previous: p, current: c } = s;
  view.pos.lerpVectors(p.pos, c.pos, alpha);
  view.vel.lerpVectors(p.vel, c.vel, alpha);
  _poseQ.slerpQuaternions(p.q, c.q, alpha);
  view.fwd.set(0, 0, 1).applyQuaternion(_poseQ);
  view.up.set(0, 1, 0).applyQuaternion(_poseQ);
  view.speed = THREE.MathUtils.lerp(p.speed, c.speed, alpha);
  view.forwardSpeed = THREE.MathUtils.lerp(p.forwardSpeed, c.forwardSpeed, alpha);
  view.renderSnap = s.snap;
}
function renderDiscontinuity(s) {
  // R·용암·코스 밖 복귀와 외부 placeAt(튜토리얼 등): 두 위치 사이를 끌고 가지 않음.
  const limit = Math.max(3, s.current.vel.length() * FIXED_DT * 3);
  return s.current.pos.distanceToSquared(s.source.pos) > limit * limit || s.source.events.includes('respawn');
}
function sampleCameraAcceleration() {
  const a = car.grounded ? THREE.MathUtils.clamp((car.forwardSpeed - cam.prevSpeed) / FIXED_DT, -40, 25) : 0;
  cam.prevSpeed = car.forwardSpeed;
  // 액셀을 밟은 채 변속하는 짧은 동력 단절은 카메라를 앞뒤로 펌프질하지 않게 유지.
  // 페달을 떼거나 브레이크를 밟으면 즉시 실제 감속을 따라감.
  if (!(car.grounded && car.shiftTimer > 0 && car.thr > 0.2 && car.brk < 0.1)) {
    cam.acc = THREE.MathUtils.lerp(cam.acc, a, 1 - Math.exp(-3 * FIXED_DT));
  }
}

const _lookDir = new THREE.Vector3(), _lead = new THREE.Vector3();
const smoothK = (x, a, b) => {
  const t = THREE.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function cameraTarget(outPos, outLook) {
  const car = renderCar;
  // 차 바로 뒤, 낮게 붙어서 따라감 (CAM_BACK을 키우면 멀어짐). 빠를수록 조금 가깝고 낮게 (땅이 더 빨리 흘러 보임)
  //   시점(camViews.dist): 가까운 추격·먼 추격은 거리·높이·보는 곳에 배율
  const vk = camViews.dist;
  const back = (CAM_BACK + CAM.speedBack * cam.sk) * vk.back + cam.pull + CAM.boostPull * boostKick();
  const up = (CAM_UP + CAM.speedUp * cam.sk) * vk.up;
  outPos.copy(car.pos).addScaledVector(camFwd, -back).addScaledVector(camUp, up);
  chaseSide.crossVectors(camUp, camFwd).normalize();
  outPos.addScaledVector(chaseSide, chaseFeel.side);
  // 보는 곳: 빠를수록 조금 더 멀리, 미끄러질 때는 차가 실제로 가는 쪽을 조금 더 봄
  _lookDir.copy(camFwd);
  if (car.grounded && Math.abs(car.speed) > 3) {
    const md = car.moveDir.clone();
    md.addScaledVector(camUp, -md.dot(camUp)).normalize();
    _lookDir.lerp(md, CAM.lookSlip).normalize();
  }
  outLook.copy(car.pos).addScaledVector(_lookDir, (6 + CAM.lookAhead * cam.sk) * vk.look).addScaledVector(camUp, 1.0 * vk.lookUp);
}
function snapCamera(resetPoses = true) {
  if (resetPoses) {
    acc = 0;
    for (const s of physicalRenderStates()) { resetRenderState(s); renderPose(s, 1); }
  }
  const car = renderCar;
  camViews.snap();
  camFwd.copy(car.fwd);
  camUp.copy(car.up);
  cam.pull = cam.acc = 0;
  chaseFeel.yawVel = chaseFeel.side = chaseFeel.turn = 0;
  chaseFeel.rf = chaseFeel.rt = chaseFeel.lag = 0; chaseFeel.fresh = chaseFeel.fresh1 = 1;
  chaseFeel.target = null;
  chaseFeel.lastFwd = car.fwd.clone();
  resetTurnWash();
  cam.sk = smoothK(Math.abs(car.forwardSpeed) * 3.6, CAM.fxFromKmh, CAM.topKmh);
  cam.prevSpeed = car.forwardSpeed;
  cameraTarget(camPos, camLook);
  camera.position.copy(camPos);
  camera.up.copy(camUp);
  camera.lookAt(camLook);
}
function updateCamera(dt) {
  const car = renderCar;
  const tutCam = window.game?.tutorial;
  const special = intro.on || race.phase === 'finished' || window.game?.cameraOverride || tutCam?.phase === 'demo';
  const feel = settings.get('camFeel');
  const wanted = !special && !car.flying && car.mode !== 'fly' && !['bonnet', 'cockpit'].includes(camViews.view) ? (feel === 'firm' ? 0 : feel === 'soft' ? 0.6 : 0.3) : 0;
  chaseFeel.strength = THREE.MathUtils.lerp(chaseFeel.strength, wanted, 1 - Math.exp(-5 * dt));
  const strength = chaseFeel.strength * (car.mode === 'boat' ? 0.45 : 1);
  // 공중에서는 위쪽 방향을 세상 기준으로 천천히, 땅에서는 차 기준으로 빠르게
  camUp.lerp(car.up, 1 - Math.exp(-(car.grounded ? 5 : 2.5) * dt)).normalize();
  // 앞 방향은 차가 바라보는 방향을 부드럽게 따라감 (위쪽 방향과 직각으로 유지)
  const f = car.fwd.clone().addScaledVector(camUp, -car.fwd.dot(camUp)).normalize();
  chaseFeel.dYaw = 0;
  if (!CAM_OLD && camUp.y > 0.65 && f.lengthSq() > 0.5) {
    // 새 방식: 단단하게(0) → feelFirm, 보통(0.3) → 1, 부드럽게(0.6) → 1.5 (이어지게), 배 0.45배
    const s0 = chaseFeel.strength;
    const k = (s0 <= 0.3 ? CAM.feelFirm + (1 - CAM.feelFirm) * s0 / 0.3 : 1 + (s0 - 0.3) / 0.6) * (car.mode === 'boat' ? 0.45 : 1);
    chaseHeadingNew(car, f, dt, strength, k);
  } else if (CAM_OLD && strength > 0.001 && camUp.y > 0.65 && f.lengthSq() > 0.5) {
    // 도로 면 안의 각도만 지연. 감쇠 스프링을 작은 시간 간격으로 적분해 느린 프레임에서도 안정.
    const moving = car.vel.clone().addScaledVector(camUp, -car.vel.dot(camUp));
    if (car.forwardSpeed > 5 && moving.lengthSq() > 25) {
      moving.normalize();
      const slip = Math.acos(THREE.MathUtils.clamp(f.dot(moving), -1, 1));
      f.lerp(moving, strength * smoothK(slip, 0.06, 0.4) * 0.7).normalize();
    }
    // 코너 입구는 차가 먼저 돌고, 출구는 과감쇠로 출렁임 없이 뒤로 복귀.
    const last = chaseFeel.lastFwd || car.fwd;
    const turnRate = Math.atan2(chaseSide.crossVectors(last, car.fwd).dot(camUp), last.dot(car.fwd)) / Math.max(dt, 0.001);
    chaseFeel.turn = THREE.MathUtils.lerp(chaseFeel.turn, turnRate, 1 - Math.exp(-10 * dt));
    const lag = THREE.MathUtils.clamp(chaseFeel.turn * 0.6 * strength, -0.2 * strength, 0.2 * strength);
    f.applyAxisAngle(camUp, -lag);
    const omega = 18; // camfeel5: 사용자 '지금도 너무 많이 꺾여, 아주 많이 줄여봐' → 빨리 따라오게
    const steps = Math.max(1, Math.ceil(dt / (1 / 120))), h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const angle = Math.atan2(chaseSide.crossVectors(camFwd, f).dot(camUp), camFwd.dot(f));
      chaseFeel.yawVel += (omega * omega * angle - 2.2 * omega * chaseFeel.yawVel) * h;
      camFwd.applyAxisAngle(camUp, chaseFeel.yawVel * h);
    }
    // 회전 지연은 최대 약 26도: 급한 헤어핀에서도 앞길을 남김.
    const angle = Math.atan2(chaseSide.crossVectors(camFwd, f).dot(camUp), camFwd.dot(f));
    if (Math.abs(angle) > 0.2) {
      camFwd.applyAxisAngle(camUp, angle - Math.sign(angle) * 0.2);
      chaseFeel.yawVel = THREE.MathUtils.clamp(chaseFeel.yawVel, -1.5, 1.5);
    }
  } else {
    camFwd.lerp(f, 1 - Math.exp(-5 * dt));
    chaseFeel.yawVel = 0;
    chaseFeel.rf = chaseFeel.rt = chaseFeel.lag = 0; chaseFeel.fresh = chaseFeel.fresh1 = 1;
    chaseFeel.target = null;
  }
  if (!chaseFeel.lastFwd) chaseFeel.lastFwd = car.fwd.clone();
  chaseFeel.lastFwd.copy(car.fwd);
  if (CAM_OLD && strength <= 0.001) chaseFeel.turn = 0;
  const sideTarget = CAM_OLD ? -THREE.MathUtils.clamp(chaseFeel.yawVel * Math.abs(car.forwardSpeed) * 0.008, -0.06, 0.06) * strength
    : -0.06 * Math.tanh(chaseFeel.yawVel * Math.abs(car.forwardSpeed) * 0.008 / 0.06) * strength; // 새 방식: 한도에서 꺾이지 않게 tanh
  chaseFeel.side = THREE.MathUtils.lerp(chaseFeel.side, sideTarget, 1 - Math.exp(-6 * dt));
  camFwd.addScaledVector(camUp, -camFwd.dot(camUp)).normalize();

  // 속도 비율 (fxFromKmh → topKmh에서 0 → 1), 가속 쏠림
  const v = car.grounded ? Math.abs(car.forwardSpeed) : car.vel.length();
  const kmh = v * 3.6;
  cam.t += dt;
  cam.sk = THREE.MathUtils.lerp(cam.sk, smoothK(kmh, CAM.fxFromKmh, CAM.topKmh), 1 - Math.exp(-2 * dt));
  // 앞뒤 가속도 (부딪힘처럼 순간적으로 확 바뀐 속도는 잘라냄) → 세게 밟으면 카메라가 살짝 뒤로, 브레이크면 살짝 앞으로
  // 가속도는 고정 물리 스텝에서 측정 (렌더 간격의 1~3스텝 오차를 미분하지 않음).
  const pullGain = 1 + strength * 0.8;
  const pullT = THREE.MathUtils.clamp(cam.acc * CAM.accelPull * pullGain, -CAM.brakePullMax * pullGain, CAM.accelPullMax * pullGain);
  cam.pull = THREE.MathUtils.lerp(cam.pull, pullT, 1 - Math.exp(-3 * dt));

  const tPos = new THREE.Vector3(), tLook = new THREE.Vector3();
  cameraTarget(tPos, tLook);
  // 따라가기: 부드럽게 따라가되, 차 속도만큼 앞을 미리 겨냥해서(followLead) 빠를 때 카메라가 뒤로 처지지 않게
  //   (예전엔 209 km/h에서 카메라가 원래보다 7 m 넘게 뒤로 밀려 차가 작게 보이고 느리게 느껴졌음)
  _lead.copy(car.vel).multiplyScalar(CAM.followLead / 8);
  if (!car.grounded) _lead.y = 0;
  tPos.add(_lead);
  // 공중에서는 높이를 천천히 따라가서 점프가 더 높아 보이게
  // 새 방식: 카메라 방향이 이번 프레임에 돈 만큼 위치·보는 점도 차 둘레로 같이 돌린 뒤 따라감
  //   (예전엔 위치가 돌아가는 뒤쪽 자리를 8/초로 늦게 따라가서 계속 돌 때 약 0.12초 × 회전 속도만큼 더 쏠렸음)
  if (!CAM_OLD && chaseFeel.dYaw !== 0) {
    camPos.sub(car.pos).applyAxisAngle(camUp, chaseFeel.dYaw).add(car.pos);
    camLook.sub(car.pos).applyAxisAngle(camUp, chaseFeel.dYaw).add(car.pos);
  }
  const y = camPos.y;
  camPos.lerp(tPos, 1 - Math.exp(-8 * dt));
  if (!car.grounded) camPos.y = y + (tPos.y - y) * (1 - Math.exp(-2.5 * dt));
  tLook.addScaledVector(car.vel, CAM.followLead / 12);
  camLook.lerp(tLook, 1 - Math.exp(-12 * dt));
  // camturn: 같은 쪽으로 오래 돌면 카메라를 차 둘레로 조금씩 되돌려 차 뒤로 (화면에 쓰는 값만)
  const washAng = CAM_OLD ? turnWashAngle(car, dt, !special && !car.flying && car.mode !== 'fly' && camUp.y > 0.65) : 0;
  _camOutPos.copy(camPos);
  _camOutLook.copy(camLook);
  if (washAng !== 0) {
    _camOutPos.sub(car.pos).applyAxisAngle(camUp, washAng).add(car.pos);
    _camOutLook.sub(car.pos).applyAxisAngle(camUp, washAng).add(car.pos);
  }
  camera.position.copy(_camOutPos);
  camera.up.copy(camUp);
  camera.lookAt(_camOutLook);
  // 최고 속도 근처에서만 아주 작게 노면 떨림 (흔들림이 아니라 잔진동, 1 cm 정도)
  const buzzK = car.grounded && !car.flying ? smoothK(kmh, CAM.buzzFromKmh, CAM.topKmh + 20) : 0;
  if (buzzK > 0 && CAM.buzz > 0) camera.position.addScaledVector(camUp, CAM.buzz * buzzK * (Math.sin(cam.t * 83) * 0.6 + Math.sin(cam.t * 131 + 1.3) * 0.4));

  // 속도감: 빠를수록, 부스터일 때 시야각 넓어짐
  const boosting = car.boostTime > 0 || car.form === 'spike' || car.itemBoostT > 0;
  const boostTo = boosting ? 1 : car.rush?.k || 0;
  cam.boostK = THREE.MathUtils.lerp(cam.boostK, boostTo, 1 - Math.exp(-(boostTo > cam.boostK ? 10 : 3) * dt));
  cam.boostSlow = THREE.MathUtils.lerp(cam.boostSlow, boostTo, 1 - Math.exp(-1.5 * dt));
  const targetFov = CAM.fovBase + camViews.fovAdd + CAM.fovSpeed * cam.sk * camViews.fovSpeedK; // 시점마다 시야 조금씩 (1인칭은 빠를 때 덜 넓어짐)
  // 러시·부스터 몫은 천천히 따라가기(fovRate)를 거치지 않고 바로 더함 → 켜는 순간 확 넓어짐
  const fov = THREE.MathUtils.lerp(camera.fov - cam.fovAdd, fovForAspect(targetFov), 1 - Math.exp(-CAM.fovRate * dt));
  cam.fovAdd = (CAM.fovBooster * cam.boostK + CAM.fovKick * boostKick()) * camViews.fovSpeedK;
  camera.fov = fov + cam.fovAdd;
  camera.updateProjectionMatrix();
  // 시점 (camViews.js): 보닛·운전석이면 카메라를 차에 붙임. 그리드 소개·결과 화면·튜토리얼 시범·테스트 카메라에서는 기본 시점
  const tut = window.game && window.game.tutorial;
  camViews.apply(dt, { lock: intro.on || race.phase === 'finished' || !!(window.game && window.game.cameraOverride) || !!(tut && tut.phase === 'demo'), chaseLook: _camOutLook, shake: shakeK, unit: settings.values.unit });

  // 그림자가 차 주변에 생기도록 태양도 따라감
  sun.position.copy(car.pos).add(SUN_OFFSET);
  sun.target.position.copy(car.pos);
}

// --- 이벤트 → 연출 ---
const MODE_INFO = {
  normal: { name: '일반 모드', color: '#ffffff' },
  accel: { name: '가속 모드!', color: '#ff7a2e' },
  boat: { name: '배 모드!', color: '#3fb8ff' },
  fly: { name: '비행 모드!', color: '#9ad8ff' },
};
let lastFxMode = null, lastFxForm = null;
/** 모드·부스터 모습이 바뀌면 변신 소리 + 아래 모드 버튼이 살짝 커졌다 돌아옴 */
function checkModeChange() {
  if (lastFxMode !== null && car.mode !== lastFxMode) {
    transformSfx.play(car.mode !== 'normal');
    hud.modePulse(car.mode || 'normal');
  }
  if (lastFxForm !== null && car.form !== lastFxForm && car.form) transformSfx.play(true);
  lastFxMode = car.mode;
  lastFxForm = car.form;
}
function handleEvents() {
  raceSys.rush?.note(raceSys.me, car.events);
  for (const e of car.events) {
    metaRun.event(e, car);
    feelFx.event(e);
    // 카메라 흔들림은 예전의 절반쯤 (사용자 요청: 진동 줄이기)
    if (e === 'land') hud.shake(0.12);
    if (e === 'bump') hud.shake(0.2);
    if (e === 'lava') hud.toast(translateText("you_hit_lava"));
    if (e === 'booster') {
      hud.big(translateText("boost"), 0.7);
      hud.flash('#7dff6a', 0.35);
      hud.shake(0.12);
    }
    if (e === 'takeoff') hud.toast(document.body.classList.contains('touch-on') ? translateText("takeoff_rise_down_turn_left_screen") : translateText("takeoff_rises_falls", { v0: keyLabel('climb', 'Space'), v1: keyLabel('dive', 'Shift') }));
    if (e === 'forceLand') hud.toast(translateText("flight_zone_ends_here_landing_now"));
    if (e === 'smash') hud.shake(0.1);
    if (e === 'explode') {
      hud.shake(0.4);
      hud.flash('#ff9a3a', 0.35);
    }
    if (e === 'barricade') {
      hud.big(translateText("barrier_broken"), 0.7);
      hud.shake(0.3);
      hud.flash('#ffd21f', 0.4);
    }
    if (e === 'barricadeBlocked') hud.toast(translateText("if_you_hit_100_km_h"));
    if (e === 'perfectShift') hud.shiftFlash();
    if (e === 'overRev') hud.toast(translateText("the_number_of_revolutions_is_so"));
    if (e === 'perfectLaunch') {
      hud.big(translateText("perfect_start"), 0.9);
      hud.flash('#7dff6a', 0.5);
      if (race.reaction != null) hud.toast(translateText("reaction_seconds", { v0: race.reaction.toFixed(2) }));
    }
    if (e === 'jumpStart') {
      hud.big(translateText("jump_start"), 1.4);
      hud.flash('#ff3b30', 0.6);
      hud.toast(document.body.classList.contains('touch-on') ? translateText("i_stepped_on_before_the_light") : translateText("jump_start_release_then_press_it", { v0: keyLabel('throttle', 'W') }));
    }
    if (e === 'launchSpin') hud.toast(translateText("the_wheels_are_so_high_that"));
    // 모드가 바뀔 때: 큰 글자·화면 번쩍임 없이 차가 변신하는 모습(carModel) + 변신 소리 + 아래 버튼만 살짝 (아래 checkModeChange)
    if (e === 'splash') hud.toast(translateText("falling_into_the_water_ship_mode"));
    if (e === 'autoBoat') hud.toast(translateText("it_comes_into_contact_with_water"));
    if (e === 'autoFly') hud.toast(document.body.classList.contains('touch-on') ? translateText("runway_after_speeding_up_press_to") : translateText("runway_automatic_flight_mode_take_off", { v0: keyLabel('climb', 'Space') }));
    if (e === 'sink') hud.toast(document.body.classList.contains('touch-on') ? translateText("it_has_subsided_press_return_to") : translateText("it_has_subsided_back_on_the", { v0: keyLabel('respawn', 'R') }));
    if (e === 'apex' || e === 'apexPerfect') {
      if (!beat?.shown) lineFx.apex(car.lastApexInfo);
      if (corners) corners.apexHit(car.lastApexN);
    }
    // 코너 탈출 판정: "T3 깔끔한 코너 / 연계 ×2" + 내 최고 기록과 차이 (−0.12초 초록, +0.08초 빨강)
    if (e === 'corner') {
      const info = car.lastCornerInfo;
      if (race.phase === 'racing') cornerRep.add(info);
      const delta = cornerBest.delta(info.num, info.time);
      if (!beat?.exitText(info, delta)) lineFx.corner(info, delta);
    }
  }
  car.events.length = 0;
}

/** 물리 한 스텝: 차 → 건물/나무 충돌 → 소품 */
function stepWorld(controls) {
  if (race.phase === 'qualifying') {
    if (raceWeekend.stage !== 'qualifying') return;
    race.time += FIXED_DT;
    props.setRaceClock?.(race.time);
    car.update(FIXED_DT, controls);
    scenery.collideCar(car);
    raceWeekend.qualifyingStep(race.time);
    race.best = raceWeekend.qualifyingBest ?? Infinity;
    beat?.step(race.phase, race.time);
    return;
  }
  const nextClock = race.clock + (race.phase === 'countdown' ? 0 : FIXED_DT);
  props.setRaceClock?.(nextClock);
  if (car.drivingFeel === 'new' && race.phase === 'racing') race.feel2Used = true;
  if (race.phase === 'countdown') {
    // 출발 전: 차를 출발선에 묶어 둠. W로 올린 회전수(소리)는 그대로 두고, 바퀴로는 힘이 안 감
    const rpm = car.rpm, thr = car.thr;
    car.thr = 0;
    car.update(FIXED_DT, { ...controls, throttle: 0, brake: 0 });
    car.rpm = rpm;
    car.thr = thr;
    car.speed = 0;
    car.vel.x = car.vel.z = 0;
  } else if (raceWeekend && race.phase === 'racing') {
    const drive = raceWeekend.trafficInput(car, controls, FIXED_DT, nextClock, false);
    if (drive) car.update(FIXED_DT, drive);
    raceWeekend.afterDrive(car, FIXED_DT);
  } else car.update(FIXED_DT, controls);
  scenery.collideCar(car);
  props.update(FIXED_DT, car);
  // 봇 운전·차끼리 충돌·순위 기록 (봇·상대가 없으면 거의 아무것도 안 함)
  race.clock = nextClock; // 내가 완주한 뒤에도 흐르는 레이스 시계 (봇 완주 시간)
  raceSys.step(FIXED_DT, race.phase, race.clock, playerProgress());
  metaRun.sample(FIXED_DT, car, raceSys.me.position, opponents.entries.length + 1);
  if (items) items.step(FIXED_DT, race.phase !== 'countdown');
  beat?.step(race.phase, race.clock);
}

// --- 설정 적용 (settings.js: 홈·ESC 메뉴에서 바꾸면 바로 여기로) ---
const _shakeBase = new THREE.Vector3();
let shakeK = 1; // 화면 흔들림 세기 (0 끔 ~ 1 보통)
const FX_BASE = { ...speedFx.cfg };
const CAM_BASE = { fovBase: CAM.fovBase, fovSpeed: CAM.fovSpeed, fovBooster: CAM.fovBooster, fovKick: CAM.fovKick, boostPull: CAM.boostPull, buzz: CAM.buzz };
const fpsEl = document.getElementById('fps');
let engMuted = false;
function setModuleMute(m) {
  if (m !== engMuted) engMuted = engineAudio.toggleMute();
  kerbFx.setMuted(m);
  transformSfx.setMuted(m);
  speedFx.setMuted(m);
  if (items) items.setMuted(m);
}
/** 자동 품질은 해상도 다음으로 그림 호출도 줄임. 차/물리/봇 수는 유지.
 *  2026-11-14 (p0): 예전엔 로딩·출발 때 잠깐 느린 1초만으로 해상도를 내리고, 다시 올리려면 거의 완벽한 60이 8초 이어져야 해서
 *  보통 PC도 0.6배(흐림)에 갇혔음. 지금: 느린 프레임 몇 개는 빼고 재고(trimmed), 2초 이어서 느릴 때만,
 *  그리고 CPU(물리·봇·그림 호출)가 막는 경우엔 해상도를 안 내림(내려도 안 빨라짐) → 그림 호출 단계(tier)만. 저장 형식 v2(예전 저장값은 무시). */
const autoRes = { postOff: false, scale: 1, min: 0.55, tier: 0, workMs: 0, startAt: 0, acc: 0, frames: 0, slowT: 0, goodT: 0, cpuT: 0, resBlock: 0, probe: null, smallShadow: false, log: [], win: [], work: [], lastCost: 0, last: null };
try {
  const saved = JSON.parse(localStorage.getItem('gimmick.autoRes') || 'null');
  if (saved && saved.v === 2 && Number.isFinite(saved.scale) && saved.scale > 0) {
    autoRes.scale = Math.min(1, Math.max(autoRes.min, saved.scale * 1.1));
    autoRes.tier = Math.max(0, Math.min(2, saved.tier | 0));
    autoRes.smallShadow = autoRes.tier > 0 || (!!saved.smallShadow && autoRes.scale <= autoRes.min + 0.05);
  }
} catch {}
const saveAutoRes = () => {
  try {
    localStorage.setItem('gimmick.autoRes', JSON.stringify({ v: 2, scale: +autoRes.scale.toFixed(3), tier: autoRes.tier, smallShadow: autoRes.smallShadow }));
  } catch {}
};
function applyQuality(q) {
  const full = Math.min(devicePixelRatio, 2);
  graphicsBudget.tier = q === 'auto' ? autoRes.tier : q === 'low' ? 2 : q === 'medium' ? 1 : 0;
  const autoFull = Math.min(full, graphicsBudget.tier === 2 ? 1.45 : 2);
  const pr = q === 'low' ? Math.min(devicePixelRatio, 1) * 0.8 : q === 'medium' ? Math.min(devicePixelRatio, 1.25) : q === 'auto' ? Math.max(0.6, autoFull * autoRes.scale) : full;
  if (Math.abs(renderer.getPixelRatio() - pr) > 1e-3) {
    renderer.setPixelRatio(pr);
    resize();
  }
  sun.castShadow = q !== 'low' && !(q === 'auto' && autoRes.tier === 2);
  const size = q === 'high' || (q === 'auto' && !autoRes.smallShadow) ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== size) {
    sun.shadow.mapSize.set(size, size);
    if (sun.shadow.map) {
      sun.shadow.map.dispose();
      sun.shadow.map = null;
    }
  }
}
/** 1초씩 판단. 30 제한도 존중. 느린 프레임 5%(로딩 멈칫·GC)는 빼고 평균을 냄. */
function autoResTick(dt) {
  if (settings.values.quality !== 'auto' || dt <= 0 || document.hidden) return;
  if (!autoRes.startAt) autoRes.startAt = performance.now();
  if (performance.now() - autoRes.startAt < 3000) return;
  if (dt > 0.25) return; // 멈춘 뒤(메뉴·탭 전환·로딩) 첫 프레임은 판단에서 뺌
  autoRes.acc += dt;
  autoRes.win.push(dt);
  autoRes.work.push(autoRes.lastCost);
  if (autoRes.acc < 1) return;
  const iv = autoRes.win.slice().sort((x, y) => x - y);
  const keep = iv.slice(0, Math.max(1, Math.ceil(iv.length * 0.95)));
  const fps = keep.length / keep.reduce((x, y) => x + y, 0);
  const workAvg = autoRes.work.reduce((x, y) => x + y, 0) / Math.max(1, autoRes.work.length); // ms: 우리 코드(물리·봇·그림 호출 보내기)가 쓴 시간
  autoRes.acc = 0;
  autoRes.win.length = 0;
  autoRes.work.length = 0;
  const target = Math.min(settings.values.fpsCap || 60, 60);
  const frameMs = 1000 / fps;
  // CPU가 막음 = 한 프레임 시간 대부분을 JS가 씀 → 해상도를 내려도 거의 안 빨라짐 (그래픽카드는 놀고 있음)
  const cpuBound = workAvg > frameMs * 0.7;
  autoRes.last = { fps: +fps.toFixed(1), workMs: +workAvg.toFixed(1), cpuBound };
  let next = autoRes.scale, changed = false;
  if (autoRes.resBlock > 0) autoRes.resBlock--;
  // 해상도를 내린 뒤 2초 재 봄: 6% 넘게 안 빨라졌으면 해상도 탓이 아님 → 되돌리고 30초 동안 해상도는 안 내림
  if (autoRes.probe && ++autoRes.probe.n >= 2) {
    if (fps < autoRes.probe.fps * 1.06) {
      next = autoRes.probe.scale;
      autoRes.resBlock = 30;
      autoRes.slowT = 0;
    }
    autoRes.probe = null;
  } else if (autoRes.probe) {
    autoRes.last.probing = true;
  }
  if (autoRes.last.probing) {
    // 재 보는 중엔 다른 판단을 미룸
  } else if (fps < target * 0.88) {
    autoRes.goodT = 0;
    autoRes.slowT++;
    if (autoRes.slowT >= 2) {
      if (postFx && !autoRes.postOff) {
        autoRes.postOff = true; autoRes.slowT = 0; changed = true;
      } else if (!cpuBound && !autoRes.resBlock && autoRes.scale > autoRes.min + 0.01) {
        // 그래픽카드가 못 따라옴 → 해상도를 내림
        next = Math.max(autoRes.min, autoRes.scale * Math.max(0.75, Math.min(0.95, Math.sqrt(fps / (target * 0.9)))));
        autoRes.probe = { fps, scale: autoRes.scale, n: 0 };
        autoRes.cpuT = 0;
      } else if (autoRes.tier < 2 && fps < target * 0.8) {
        // CPU가 막거나 해상도가 이미 최저 → 그림 호출·그림자를 한 단계 줄임 (CPU 일이 줄어듦)
        autoRes.tier++;
        autoRes.smallShadow = true;
        autoRes.slowT = 0;
        changed = true;
      }
    }
  } else {
    autoRes.slowT = 0;
    if (fps >= target * 0.92) autoRes.goodT++;
    else autoRes.goodT = 0;
    if (autoRes.goodT >= 3) {
      if (autoRes.scale < 1) next = Math.min(1, autoRes.scale * 1.1);
      else if (autoRes.tier > 0 && workAvg > 0 && workAvg < 500 / target) {
        autoRes.tier--;
        autoRes.smallShadow = autoRes.tier > 0;
        changed = true;
      } else if (autoRes.smallShadow && workAvg > 0 && workAvg < 500 / target) {
        autoRes.smallShadow = false;
        changed = true;
      }
      autoRes.goodT = 0;
    }
  }
  // 해상도를 내렸는데 지금은 CPU가 막고 있음 = 낮은 해상도가 도움이 안 됨 → 3초 이어지면 다시 올림
  if (cpuBound && autoRes.scale < 1 && next >= autoRes.scale) {
    if (++autoRes.cpuT >= 3) {
      next = Math.min(1, autoRes.scale * 1.15);
      autoRes.cpuT = 0;
    }
  } else if (!cpuBound) autoRes.cpuT = 0;
  if (changed || Math.abs(next - autoRes.scale) > 1e-3) {
    autoRes.scale = next;
    autoRes.log.push([Math.round(elapsed), Math.round(fps), +next.toFixed(2), autoRes.tier, +workAvg.toFixed(1)]);
    if (autoRes.log.length > 40) autoRes.log.shift();
    applyQuality('auto');
    saveAutoRes();
  }
}
function applySettings(key) {
  const s = settings.values;
  car.drivingFeel = s.drivingFeel === 'new' ? 'new' : 'default';
  setMix({ master: s.masterVol, engine: s.engineVol, fx: s.fxVol, muted: s.muted });
  setModuleMute(!!s.muted);
  if (lineFx.line && lineFx.visible !== !!s.racingLine) lineFx.toggle();
  // 속도감 효과 세기: 바람 줄기·속도선·비네트 진하기 + 빠를 때 시야가 넓어지는 정도
  const k = s.speedFx;
  speedFx.cfg.streakOpacity = FX_BASE.streakOpacity * k;
  speedFx.cfg.lineOpacity = FX_BASE.lineOpacity * k;
  speedFx.cfg.vignette = FX_BASE.vignette * Math.min(1, k);
  speedFx.cfg.boosterVignette = FX_BASE.boosterVignette * Math.min(1, k);
  CAM.fovSpeed = CAM_BASE.fovSpeed * k;
  const calm = s.reducedMotion ? 0 : k; // 움직임 줄이기: 화면 번짐과 켜는 순간의 밀림은 끔
  speedFx.cfg.blur = FX_BASE.blur * calm;
  speedFx.cfg.boosterBlur = FX_BASE.boosterBlur * calm;
  CAM.fovBooster = CAM_BASE.fovBooster * k;
  CAM.fovKick = CAM_BASE.fovKick * calm;
  CAM.boostPull = CAM_BASE.boostPull * calm;
  CAM.fovBase = CAM_BASE.fovBase + s.fov;
  shakeK = s.shake;
  CAM.buzz = CAM_BASE.buzz * s.shake;
  hud.setUnit(s.unit);
  document.body.classList.toggle('noMinimap', !s.minimap);
  fpsEl.style.display = s.showFps ? 'block' : 'none';
  if (!key || key === 'gearbox') car.manual = s.gearbox === 'manual';
  if (!key || key === 'quality') applyQuality(s.quality);
  if (!key || key === 'camView') camViews.setView(s.camView || 'chase'); // 시점 (V 키로도)
  // 고스트 (설정 ghost: off | best | bot). 봇 레이스에서는 끔
  if (ghost && (!key || key === 'ghost')) ghost.setKind(MODE === 'race' ? 'off' : s.ghost ?? 'best');
  if (key && menuOpen()) drawScene(); // 메뉴 뒤 화면도 새 설정으로
}
settings.onChange((k) => applySettings(k));
applySettings();

// --- ESC 메뉴 (일시정지) ---
function goHome(page) {
  setLast({ map: mapName, car: carId });
  // wheelfx: 바퀴가 굴러 들어와 덮은 뒤 이동 (두 번 눌러도 한 번만)
  wheelGo(homeUrl(page), {
    title: translateText(page ? 'race_setup_title' : 'home_4'),
    status: translateText(page ? 'loading_garage_and_track' : 'returning_home'),
  });
}
const photoMode = createPhotoMode({
  renderer, scene, camera, track, scenery, model, opponents, mapName: mapTitle, carName,
  quality: () => settings.get('quality'),
  extraCars: () => [ghost?.model?.root],
  fromRace: () => !ONLINE && menu.isOpen && { view: car, time: race.time },
  showCar: () => camViews.neutral(),
  onClose: () => { input.clear(); last = performance.now(); drawScene(); },
});
const menu = createPauseMenu({
  onPhoto: () => photoMode.open(),
  getInfo: () => ({
    map: mapTitle, car: carName, free: FREE, online: ONLINE,
    lapText: `${Math.min(race.lap, totalLaps)} / ${totalLaps}`,
    time: race.time, best: race.best, record: (refRecord() || {}).race,
    phase: race.phase, lapTimes: race.lapTimes,
  }),
  onOpen() {
    duckAudio(true); // 소리 잠시 끔
    input.clear();
  },
  onClose() {
    duckAudio(false);
    input.clear(); // 메뉴에서 누른 Enter 등이 게임으로 새지 않게
    last = performance.now();
    acc = 0;
  },
  onRestart: () => resetRace(),
  onHome: goHome,
  isRacing: () => race.phase === 'racing' && race.time > 3,
});
window.addEventListener('keydown', (e) => {
  if (e.code !== 'Escape' || menu.isOpen || dialogOpen()) return;
  e.preventDefault();
  menu.open();
});
document.getElementById('menuBtn').addEventListener('click', (e) => {
  e.currentTarget.blur();
  menu.open();
});
// 창을 벗어나면 자동 일시정지 (진짜 키·마우스 입력이 한 번이라도 있었을 때만 → 자동 테스트에는 안 뜸)
let userActive = false;
const markUser = (e) => e.isTrusted && (userActive = true);
window.addEventListener('keydown', markUser, true);
window.addEventListener('pointerdown', markUser, true);
function autoPause() {
  if (ONLINE) return; // 온라인: 창을 벗어나도 멈추지 않음 (내 차만 멈추면 안 되니까)
  if (!userActive || !settings.get('autoPause') || menu.isOpen || race.phase === 'finished') return;
  if (window.game && window.game.paused) return;
  menu.open();
}
window.addEventListener('blur', autoPause);
document.addEventListener('visibilitychange', () => document.hidden && autoPause());

// --- 완주 결과 ---
// 운전 도움(브레이크·조향 도움)을 켰는지. 레이스 중 한 번이라도 켜면 race.assist = true → 결과·기록에 '도움 켬' 표시
function assistOn() {
  const v = settings.values;
  return (v.brakeAssist || 'off') !== 'off' || (v.steerAssist || 'off') !== 'off';
}
// 내 최고 기록 (이 맵 + 이 차의 완주 시간, 여러 바퀴면 합). 완주할 때만 바뀌므로 기억해 둠
// 기준 = 설정 ghost: 'car'(이 차 최고)면 이 차 기록 (없으면 맵 최고), 그 밖에는 맵 최고 (어느 차든) → { race, car }
let myRecordCache = null;
function refRecord() {
  if (raceWeekend) {
    const own = weekendRecords.get(weekendKey, carId);
    return own ? { race: own.race, car: carId, build: own.build } : null;
  }
  const mapBest = records.bestRaceOfMap(mapName);
  if (settings.values.ghost === 'car') {
    const own = records.get(mapName, carId);
    if (own && own.race) return { race: own.race, car: carId, build: own.raceBuild || 'stock' };
  }
  return mapBest ? { race: mapBest.race, car: mapBest.car, build: mapBest.build || 'stock' } : null;
}
let myRecordMode = null;
function myRecord() {
  // 설정(고스트: 맵 최고 / 이 차 최고)을 바꾸면 다시 계산
  if (myRecordCache === null || myRecordMode !== settings.values.ghost) {
    myRecordCache = refRecord() || 0;
    myRecordMode = settings.values.ghost;
  }
  return myRecordCache || null;
}
/** HUD 표시용: 다른 차 기록이면 그 차 이름 */
function recordNote(r) {
  return r && r.car !== carId ? carNameOf(r.car) : '';
}
/** 진짜 플레이인지 (테스트 자동 운전·튜토리얼 아님) */
function realPlay() {
  return !(window.game && (window.game.paused || window.game.controlsOverride || window.game.tutorial));
}
function withRivals() {
  return raceSys.active() || ONLINE; // 온라인 업로드·이 기기 저장이 같은 기준
}
function recordMode() {
  return ONLINE ? 'online' : MODE || 'solo';
}
function canSaveRecords() {
  // 테스트 자동 운전·튜토리얼(차를 순간이동시킴) 중에는 기록·고스트·구간 기록을 저장하지 않음
  // 아이템전·봇·온라인 상대가 있는 레이스도 비교 조건이 달라 저장 안 함
  return !raceWeekend && !ITEM && !withRivals() && !RUSH_FORCED && realPlay();
}
function showFinish() {
  raceWeekend?.finish();
  replay.markFinish(race.clock); // 리플레이는 완주 4초 뒤까지
  const total = race.lapTimes.reduce((a, b) => a + b, 0);
  // 최고 기록 비교 기준 = 설정 ghost (맵 최고 / 이 차 최고). 이 차 기록은 늘 따로 저장
  const ref = refRecord();
  const prevRace = ref && ref.race;
  const weekendResult = raceWeekend && { ...raceWeekend.summary, laps: totalLaps };
  const carRecord = raceWeekend ? realPlay() && weekendRecords.save(weekendKey, carId, {
    ...weekendResult, race: total, lap: race.best, build: BUILD_SIG, date: Date.now(),
  }) : canSaveRecords() ? records.saveRace(mapName, carId, total, race.lapTimes.length, race.assist, recordMode(), BUILD_SIG) : false;
  const newRace = carRecord && (!prevRace || total < prevRace);
  const prevNote = ref ? recordNote(ref) : '';
  myRecordCache = null;
  // 고스트: 레이스 전체(모든 바퀴)가 내 최고 완주보다 빠르면 저장
  if (ghost) ghost.raceDone(total, canSaveRecords());
  // 온라인 순위표에 올리기 (서버 설정이 있을 때, 내 온라인 기록보다 빠를 때만 서버가 바꿈)
  //   봇·온라인 상대와 같이 달린 레이스는 안 올림 (사용자 요청 2026-11-12: 슬립스트림·견인·몸싸움이 있어 혼자 달린 기록과 비교가 안 됨)
  const uploadOnline = !FREE && online.enabled && canSaveRecords() && !race.feel2Used;
  // 레이스 순위 (봇·온라인 상대가 있을 때)
  const position = raceSys.active() ? raceSys.playerFinished(race.clock, race.lapTimes, race.best) : null;
  const standings = raceSys.active() ? raceSys.results(race.clock) : null;
  race.resultsT = 0;
  // 완주 알림 (profile.js 경험치 등): 진짜 플레이일 때만, 한 번만
  if (!race.doneSent && realPlay() && !replay.active) {
    race.doneSent = true;
    try {
      const nCars = standings ? standings.length : 1;
      window.dispatchEvent(new CustomEvent('gimmick:raceDone', { detail: { map: mapName, car: carId, mode: ITEM ? 'item' : MODE || 'solo', place: position || 1, total: nCars, time: total } }));
    } catch (err) {
      console.warn(err);
    }
  }
  const showSec = settings.values.sectors ?? true;
  // 챔피언십: 이 경기 점수 저장 (한 번만) + 시즌 순위
  let champ = null;
  if (CHAMP && standings) {
    if (!race.champRec) race.champRec = recordRace(mapName, standings);
    const rec = race.champRec;
    if (rec) {
      const title = (id) => (mapsMeta.find((m) => m.id === id) || {}).title || id;
      champ = {
        no: rec.index + 1, total: rec.state.maps.length, final: rec.final, maps: rec.state.maps.map(title),
        next: rec.final ? null : title(rec.state.maps[rec.index + 1]),
        table: champStandings(rec.state).map((d, i) => ({ pos: i + 1, name: d.name, color: d.color, points: d.points, gained: rec.gained[d.id] || 0, isPlayer: d.isPlayer, wins: d.wins })),
      };
    }
  }
  for (const cb of finishCbs) {
    try {
      cb({ time: total, lapTimes: race.lapTimes.slice(), best: race.best, position, standings, ...(weekendResult ? { weekend: { ...weekendResult, pitEvents: raceWeekend.pitEvents } } : {}) });
    } catch (err) {
      console.warn(err);
    }
  }
  hud.showResults(race.lapTimes, race.best, {
    map: mapTitle, car: carName, newLap: race.newLapRecord, newRace, prevRace, prevNote, carRecord: carRecord && !newRace, hasNext: !!champ && !champ.final,
    build: buildText(BUILD_SIG), prevBuild: ref ? buildText(ref.build) : null,
    position, standings, sectorLaps: showSec ? sectors.laps : null, theoretical: showSec && race.lapTimes.length > 1 ? sectors.theoretical() : null,
    champ, weekend: weekendResult, assist: !!race.assist, noRestart: !!champ, meta: metaRun.summary(),
    replay: replay.has(), corners: !FREE && cornerRep.count ? cornerRep.summary(raceSys.active() ? raceSys.botCornerBest : null) : null, nextLabel: champ ? (champ.final ? translateText('season_finished_home') : translateText('season_next_race', { track: champ.next })) : undefined,
    onAction(a) {
      if (a === 'restart') {
        if (!ONLINE && !race.champRec) resetRace(); // 온라인·챔피언십(점수 저장 뒤)에서는 다시 하지 않음
      }
      else if (a === 'next' && champ) {
        const u = champ.final ? null : champUrl();
        if (u) wheelGo(u, { title: translateText('next_match'), sub: String(champ.next || '') });
        else goHome();
      }
      else if (a === 'replay') replay.start();
      else if (a === 'car') goHome('map');
      else if (a === 'home') goHome();
    },
  });
  if (uploadOnline) {
    hud.setOnline('🌐 온라인 순위표에 올리는 중…');
    const bestLap = Math.min(...race.lapTimes);
    online
      .submit({ map: mapName, car: carId, total, laps: race.lapTimes, bestLap, assist: !!race.assist, ghost: ghost ? ghost.lastRunJson : null, build: BUILD_SIG })
      .then((r) => {
        if (!r) return hud.setOnline('');
        if (r.needLogin || r.needNick) return hud.setOnline('🌐 홈 오른쪽 위 👤에서 이름과 비밀번호 4자리를 정하면 온라인 순위표에 올라가요');
        const where = `<b>${r.rank}위</b> / ${r.players}명`;
        // 조립 기록이면 짧게 표시 (서버가 조립을 아는 경우만), 순정 기록이 따로 갱신되면 순정 순위
        const tag = BUILD_SIG !== 'stock' && r.buildSaved !== false ? ' · 🔧 조립 기록' : '';
        const stockWhere = r.stock_rank ? ` · 순정만 <b>${r.stock_rank}위</b> / ${r.stock_players}명` : '';
        if (r.saved) hud.setOnline(`🌐 온라인 순위표에 올렸어요 · 이 맵 ${where}${tag}${BUILD_SIG === 'stock' ? stockWhere : ''}`);
        else if (r.stock_saved) hud.setOnline(`🌐 순정 기록을 올렸어요${stockWhere} · 내 최고 ${fmtTime(r.best)} (이 맵 ${where})`);
        else hud.setOnline(`🌐 온라인 내 최고 ${fmtTime(r.best)} · 이 맵 ${where}`);
      })
      .catch((err) => {
        console.warn('온라인 순위표', err);
        hud.setOnline('🌐 온라인 순위표에 못 올렸어요 (인터넷 확인)');
      });
  } else if (race.feel2Used) {
    hud.setOnline('🧪 새 운전 감각(시험)');
  } else if (!FREE && withRivals()) {
    const who = ONLINE ? '온라인 상대와' : '봇과';
    hud.setOnline(who + ' 함께 달린 기록은 내 기록·고스트' + (online.enabled ? '·온라인 순위표' : '') + '에 안 남아요');
  }
}

// --- 게임 루프 ---
let acc = 0;
let last = performance.now();
let capNext = 0; // 프레임 제한: 다음에 그릴 시각
let elapsed = 0;
let fpsFrames = 0, fpsT = performance.now();
// 가만히 있는 트랙·풍경 메시를 재질별로 묶어 그림 호출 수를 줄임 (모양은 그대로, 렉 줄이기). ?batch=0 이면 끔
await loadingStage(5, translateText('loading_stage_finish'));
const batcher = (() => {
  if (params.get('batch') === '0') return null;
  // 코스에서 먼 물체는 큰 칸으로 묶음 (멀리 있는 하늘 섬·산을 120 m 칸으로 자르면 조각만 많아짐)
  const pts = track.samples.filter((_, i) => i % Math.max(1, Math.floor(track.samples.length / 400)) === 0).map((s) => s.pos);
  const cellFor = (p) => {
    let d = Infinity;
    for (const q of pts) d = Math.min(d, (q.x - p.x) ** 2 + (q.z - p.z) ** 2);
    d = Math.sqrt(d);
    return d < 250 ? 120 : d < 800 ? 300 : 800;
  };
  return batchStatic(staticRoots, { debug: params.has('batchdebug'), cellFor });
})();
// 친구 차를 바꾸는 동안 재질을 버리면 compileAsync의 준비 확인이 끊길 수 있어요.
// 다운로드는 위에서 시작하고, 고스트 모델까지 준비한 뒤 셰이더를 만들어요.
await friendGhostReady;
raceWeekend?.bind(raceSys, order => {
  raceSys.setWeekendGrid(order);
  input.clear();
  acc = 0;
  resetRace(true);
});
resetRace();
if (launchRig) {
  camViews.neutral();
  car.trackInfo = track.nearest(car.pos); // 터널 아래 첫 화면부터 출발 지점의 주행선을 그려요.
  const gridView = gridDisplayView(renderCar, raceSys.playerGridIndex);
  if (gridView) syncGridModel(model, gridView, 1, 0);
  else model.sync(renderCar, 1, 0);
  sun.position.copy(car.pos).add(SUN_OFFSET);
  sun.target.position.copy(car.pos);
  setLaunchCamera();
}
// 미리 데우기 (렉 줄이기 2): 불러오는 화면 동안 모든 셰이더·모양을 그래픽카드에 올려 둠 → 처음 보이는 순간 멈칫하지 않음 (prewarm.js, ?prewarm=0 이면 끔)
// 반사 지도처럼 첫 animate에서 만들던 자원도 로딩 화면에서 먼저 준비.
if (scenery.prepare) await scenery.prepare(renderer);
if (params.get('prewarm') !== '0') {
  try {
    // 소개가 없는 터널은 바로 뒤의 첫 장면에서 후처리도 같이 준비해요.
    window.__prewarm = await prewarm(renderer, scene, camera, [], { shadowLight: settings.values.quality === 'auto' ? sun : null,
      postFx: launchRig && !intro.on ? null : postFx, singleUpload: !!launchRig,
      originals: batcher ? batcher.batches.flatMap(b => b.items.map(it => it.o)) : [] });
  } catch (e) {
    console.warn('미리 데우기 실패 (괜찮음)', e);
  }
}
// 첫 레이스(rookie=1)면 주행 도움 카드 → 닫히면 코스 첫 안내. 둘 중 하나라도 열려 있으면 courseGuide.open = true (출발 신호 멈춤)
const courseGuide = withAssistIntro(params, () => showCourseGuide({ map: mapName, title: mapTitle, mode: ITEM ? 'item' : MODE, championship: !!CHAMP, params,
  onClose() { input.clear(); last = performance.now(); acc = 0; }, onHome: () => goHome(),
}), () => { input.clear(); last = performance.now(); acc = 0; if (race.phase === 'countdown') race.assist = assistOn(); });

let rotationHeld = false;
const botViews = [];
const readMinimapRivals = () => raceSys.active() && race.phase !== 'qualifying' ? raceSys.dots() : null;
function frame(now, manual = false, launchPrimer = false) {
  // 프레임 제한 (설정): 너무 이르면 이번 화면은 건너뜀
  const cap = settings.values.fpsCap;
  // 다음 그릴 시각을 1/cap초씩 쌓아서 정함 (2026-11-12): 예전처럼 '지난 프레임에서 1/cap초'로 재면 144 Hz 화면에서 60 제한이 48 fps가 됐음
  if (!manual && cap) {
    const iv = 1000 / cap;
    if (now < capNext - 2) return requestAnimationFrame(frame);
    capNext = now - capNext > iv ? now + iv : capNext + iv;
  }
  const realDt = Math.max(0, (now - last) / 1000);
  const dt = Math.min(0.1, realDt); // 음수 방지 (game.tick 뒤 진짜 화면 프레임이 오면 시간이 거꾸로였음)
  last = now;
  const openingGrid = gridRoll.active && launchCover?.dataset.lxPhase === 'opening';
  if (!manual && launchCover?.isConnected && !openingGrid) {
    requestAnimationFrame(frame);
    return;
  }
  if (photoMode.active) {
    photoMode.frame(dt);
    if (!manual) requestAnimationFrame(frame);
    return;
  }
  if (window.game && window.game.paused) {
    engineAudio.update(car); // 일시정지 중엔 엔진 소리를 줄여 끔
    if (!manual) requestAnimationFrame(frame); // 테스트용 일시정지
    return;
  }
  const rotate = touch.rotationHold;
  if (rotate !== rotationHeld) {
    rotationHeld = rotate;
    duckAudio(rotate || menu.isOpen);
    input.clear();
    acc = 0;
  }
  // 첫 코스 설명과 회전 안내 동안 출발 신호·물리·봇도 기다림.
  if (courseGuide.open || rotate) {
    input.clear();
    acc = 0;
    if (!manual) requestAnimationFrame(frame);
    return;
  }
  // ESC 메뉴가 열려 있으면 모두 멈춤 (물리·시간·출발 신호). 화면은 마지막 장면 그대로
  //   온라인에서는 멈추지 않음 (다른 사람은 계속 달림): 내 차만 손을 뗀 채로 굴러감
  const menuHold = menu.isOpen;
  if (menuHold && !ONLINE) {
    if (!manual) requestAnimationFrame(frame);
    return;
  }
  // 리플레이 중: 물리·시간은 멈추고 기록만 다시 그림 (온라인이면 내 차는 그 자리에 멈춰 있음 = 이미 완주한 뒤)
  if (replay.active) {
    elapsed += dt;
    if (items) items.setVisible(false);
    camViews.neutral(); // 리플레이는 자기 카메라 (내 차 부품 모두 보이게)
    replay.frame(dt);
    props.setReplayClock?.(replay.state.t);
    drawScene();
    input.endFrame();
    if (!manual) requestAnimationFrame(frame);
    return;
  }
  const workStart = performance.now();
  elapsed += dt;
  if (!manual) autoResTick(realDt); // 자동 품질 (테스트용 game.tick은 빼고)
  if (settings.values.showFps) {
    fpsFrames++;
    if (now - fpsT >= 500) {
      fpsEl.textContent = `${Math.round((fpsFrames * 1000) / (now - fpsT))} FPS`;
      fpsFrames = 0;
      fpsT = now;
    }
  }

  if (!ONLINE && !(window.game && window.game.net) && !menuHold && !race.champRec && race.phase === 'finished' && input.wasPressed('Enter')) resetRace(); // Enter 다시 시작은 결과 화면에서만 (레이스 중 Enter로 처음으로 가는 것은 없앰, 사용자 요청 2026-11-13). 온라인에서는 막음
  // M 키(다음 맵으로)는 없앰 (사용자 요청 2026-11-13). 맵은 홈·Esc 메뉴에서 바꿈
  // (왼쪽 아래 조작법 안내·H 키는 없앰: 사용자 요청 2026-11-09)
  if (raceWeekend && !menuHold) {
    raceWeekend.handlePad();
    if (input.wasPressed('KeyP') && race.phase === 'racing') raceWeekend.requestPit();
  }
  if (input.wasPressed('KeyR') && (race.phase === 'qualifying' || race.phase === 'racing' && car.pit?.phase !== 'service')) car.respawn();
  if (input.wasPressed('F8')) sceneSave.save(); // 장면 저장
  if (input.wasPressed('KeyT')) {
    car.manual = !car.manual;
    settings.set('gearbox', car.manual ? 'manual' : 'auto'); // 설정에도 기억
    hud.toast(car.manual ? translateText("manual_shifting_raised_down", { v0: keyLabel('shiftUp', 'X'), v1: keyLabel('shiftDown', 'Z') }) : translateText("automatic_shifting"));
  }
  if (input.wasPressed('KeyN')) {
    settings.set('muted', !settings.get('muted')); // → applySettings가 모든 소리를 끄고 켬
    hud.toast(`${settings.get('muted') ? translateText("turn_off_the_sound_2") : translateText("turn_on_the_sound")} (${keyLabel('sound', 'N')})`);
  }
  if (input.wasPressed('KeyL')) {
    hud.toast(lineFx.toggle() ? translateText("racing_line_on") : translateText("turn_off_the_racing_line"));
    settings.set('racingLine', lineFx.visible);
  }
  // 시점 바꾸기 (V, 2026-11-12): 기본 → 가까운 추격 → 먼 추격 → 보닛 → 운전석. 결과 화면·튜토리얼 시범 중엔 그대로 (리플레이는 위에서 따로)
  if (input.actionPressed('camView') && !menuHold && race.phase !== 'finished' && !(window.game && window.game.tutorial && window.game.tutorial.phase === 'demo')) {
    const v = camViews.cycle();
    settings.set('camView', v.id);
    hud.toast(translateText("point_of_view_2", { v0: v.icon, v1: v.name, v2: document.body.classList.contains('touch-on') ? '' : ` (${keyLabel('camView', 'V')})` })); // 터치 조작 중엔 키 이름 안 보임
  }

  if (race.phase === 'countdown') {
    // 출발 전: 차는 움직이지 않음. 빨간불 5개가 꺼지는 순간 출발
    if (manual && !launchPrimer) gridRoll.active = false;
    const coverWaiting = wheelOnScreen(manual);
    if (gridRoll.active && !launchPrimer && (openingGrid || !coverWaiting)) advanceGridRoll(realDt);
    if (!race.hold && !intro.on && !coverWaiting) {
      if (!gridRoll.active) race.lightsT += dt;
      else if (!ONLINE) race.lightsT = Math.min(.59, race.lightsT + dt);
    } // 온라인: 모두 준비될 때까지 출발 신호를 멈춰 둠 (raceCtl.holdStart). 그리드 소개 중에도 멈춤
    race.countdown = race.lightsOutAt - race.lightsT;
    race.lights = Math.max(0, Math.min(5, Math.floor((race.lightsT - 0.6) / 0.7) + 1));
    const pre = input.read();
    car.revEngine(dt, pre.throttle); // 출발 전 공회전 소리 (밟고 있으면 불이 꺼질 때 시동이 꺼짐!)
    if (pre.mode && car.cfg.modes.manualSelect) car.setMode(pre.mode); // 수동 선택을 켜면 출발 전에도 모드 선택 가능
    if (race.countdown <= 0) {
      race.phase = 'racing';
      race.lights = 0;
      race.reactArmed = !pre.throttle;
      car.launch(pre.throttle > 0);
    }
  }
  // 불이 꺼진 뒤 처음 W를 누를 때까지 걸린 시간 = 반응 속도
  if (race.phase === 'racing' && race.reactArmed && input.read().throttle > 0) {
    race.reactArmed = false;
    race.reaction = race.time;
    car.reactionLaunch(race.time);
    // 첫 바퀴 고스트가 있으면 그 반응 속도도 같이 (고스트도 불이 꺼진 순간부터 자기 반응만큼 기다렸다 출발)
    const gr = ghost && ['best', 'car', 'friend'].includes(ghost.kind) ? ghost.startReaction : null;
    const grTxt = gr != null ? translateText('ghost_reaction_suffix', { v0: gr.toFixed(2) }) : '';
    if (race.time > (car.cfg.engine.perfectReaction ?? 0.3) || grTxt) hud.toast(translateText("reaction_seconds_2", { v0: race.time.toFixed(2), v1: grTxt }));
  }
  hud.startLights(race.phase === 'countdown' && !intro.on && !gridRoll.active ? race.lights : -1);

  const ctlOverride = window.game && window.game.controlsOverride; // 테스트용: 자동 운전 함수
  const controls = (race.phase === 'racing' || raceWeekend?.stage === 'qualifying') && !menuHold ? (ctlOverride ? ctlOverride() : input.read()) : emptyControls();
  if (race.phase === 'racing' && !race.assist && !ctlOverride && (assistOn() || (raceSys.towAssisted && raceSys.towAssisted()))) race.assist = true; // 레이스 중에 도움을 켜도 표시 (견인을 받아도: raceSystem 2026-11-12)
  if (items && controls.booster) items.usePlayer(); // 아이템전: 부스터 키 = 아이템 쓰기
  // 슬로 모션 (튜토리얼 시범 주행, 2026-11-12): game.timeScale(0.05~4, 기본 1)만큼 물리 시간을 늦춤. race.time은 물리 스텝마다 더하므로 기록 계산은 그대로
  const tsc = window.game && window.game.timeScale > 0 && window.game.timeScale !== 1 ? Math.min(4, Math.max(0.05, window.game.timeScale)) : 1;
  const poses = physicalRenderStates();
  for (const s of poses) {
    if (s.current.pos.distanceToSquared(s.source.pos) > 1e-12 || s.current.vel.distanceToSquared(s.source.vel) > 1e-12) {
      const jump = renderDiscontinuity(s);
      resetRenderState(s);
      s.snap = jump;
      if (s === playerRender) cam.prevSpeed = car.forwardSpeed;
    }
  }
  sceneSave.input(controls);
  if (!openingGrid || !launchCover?.isConnected) acc += dt * tsc;
  while (acc >= FIXED_DT) {
    for (const s of poses) copyPose(s.previous, s.current);
    stepWorld(controls);
    sampleCameraAcceleration();
    for (const s of poses) {
      const jump = renderDiscontinuity(s);
      readPose(s.current, s.source);
      if (jump) { copyPose(s.previous, s.current); s.snap = true; }
    }
    controls.booster = false; // 부스터, 변속 명령은 한 번만 전달
    controls.shiftUp = controls.shiftDown = false;
    controls.mode = null;
    if (race.phase === 'racing') {
      race.time += FIXED_DT;
      updateLaps();
      trackStep();
    }
    acc -= FIXED_DT;
  }
  handleEvents();
  if (race.phase !== 'qualifying') replay.sample(race.clock, race.phase); // 리플레이 기록 (1/15초마다)
  sceneSave.sample(); // 장면 저장(F8)용 직전 20초

  const renderAlpha = THREE.MathUtils.clamp(acc / FIXED_DT, 0, 1);
  for (const s of poses) renderPose(s, renderAlpha);
  if (playerRender.snap) snapCamera(false);
  const gridView = gridDisplayView(renderCar, raceSys.playerGridIndex);
  if (gridView) syncGridModel(model, gridView, dt * tsc, elapsed);
  else model.sync(renderCar, dt * tsc, elapsed);
  offroadFx.update(car, dt);
  lineFx.update(car);
  if (corners) corners.update(car, dt);
  kerbFx.update(car, dt);
  feelFx.update(dt * tsc, renderCar);
  checkModeChange();
  // 카메라·속도 효과는 게임 시간(dt × 슬로 배율)으로: 실제 dt로 따라가면 슬로 모션 때 차가 느린 것처럼 계산돼
  //   followLead(속도만큼 앞을 겨냥)가 따라가기 지연보다 커져서 카메라가 차에 바짝 붙었음 (2026-11-13 시범 고침)
  const camDt = dt * tsc;
  updateCamera(camDt);
  feelFx.camera(camera, renderCar);
  _shakeBase.copy(camera.position); // 화면 흔들림 세기(설정): 흔들기 전 위치를 기억해 두었다가 섞음
  offroadFx.shakeCamera(camera);
  if (camViews.effective !== 'cockpit') kerbFx.shakeCamera(camera, car);
  // 테스트용: 카메라 고정 (차 기준 오프셋)
  const co = window.game && window.game.cameraOverride;
  if (co) {
    camera.position.copy(car.pos).addScaledVector(car.right, co[0]).addScaledVector(car.up, co[1]).addScaledVector(car.fwd, co[2]);
    camera.up.copy(car.up);
    camera.lookAt(car.pos.clone().addScaledVector(car.up, 0.8));
    camera.fov = 45;
    camera.updateProjectionMatrix();
  }
  if (launchPrimer && launchPose) {
    applyLaunchPose();
    _shakeBase.copy(camera.position);
  } else if (gridView && !co) {
    drawGridCamera(gridView);
    _shakeBase.copy(camera.position);
  } else if (applyIntro(dt) || (!manual && !co && blendLaunchCamera(dt))) _shakeBase.copy(camera.position);
  if (!co && car.pit?.phase === 'service') camViews.neutral();
  raceWeekend?.render(co ? null : camera);
  if (car.pit?.phase === 'service') _shakeBase.copy(camera.position);
  hud.shakeCamera(camera, dt);
  const shk = shakeK * camViews.shakeMul; // 1인칭(보닛·운전석)은 흔들림을 줄임
  if (!co && shk !== 1) camera.position.lerpVectors(_shakeBase, camera.position, shk);
  if (!co) speedFx.update(renderCar, camera, camDt, camViews.effective === 'cockpit' ? 0.35 : 1);
  postFx?.setSpeedBlur(co ? 0 : speedFx.state.blurK, speedFx.state.fx, speedFx.state.fy);
  track.animate(elapsed);
  scenery.animate(elapsed, dt, car);
  props.animate(elapsed);
  // 봇·온라인 상대 모델 + 이름표, 고스트
  // 봇도 같은 물리 시각으로 표시. view만 잠깐 바꾸고 원본 Car는 건드리지 않음.
  // 온라인 상대는 opponents의 네트워크 보간을 그대로 사용.
  try {
    for (const e of opponents.entries) if (e.car && !e.remote) {
      botViews.push(e, e.view);
      e.view = renderState(e.car).view;
    }
    if (race.phase !== 'qualifying') raceSys.update(dt, elapsed, camera);
  } finally {
    for (let i = 0; i < botViews.length; i += 2) botViews[i].view = botViews[i + 1];
    botViews.length = 0;
  }
  if (gridRoll.active && gridRoll.time >= gridDuration) finishGridRoll();
  if (items) {
    items.setVisible(race.phase === 'racing' && !menuHold && !intro.on);
    items.update(dt, elapsed);
  }
  // 고스트는 기록 샘플 사이를 이미 보간함: 내 차와 같은 표시 시각(물리보다 최대 한 스텝 뒤).
  const renderDelay = race.phase === 'racing' ? FIXED_DT * (1 - renderAlpha) : 0;
  if (ghost) ghost.update(dt * tsc, elapsed, Math.max(0, race.time - race.lapStart - renderDelay), Math.max(0, race.time - renderDelay), camera, race.phase === 'racing' && ghost.kind !== 'off');
  // 순위 패널은 1초에 5번만 (글자 바꾸기가 무거움). 완주 뒤 결과표 순위도 봇이 들어오면 갱신
  race.hudT = (race.hudT || 0) + dt;
  if (race.hudT > 0.2) {
    race.hudT = 0;
    hud.race(raceSys.active() && !FREE && race.phase !== 'qualifying' ? liveGaps(raceSys.hudInfo(race.clock), raceSys.standings(), race.clock, totalLaps) : null); // 간격은 '지금' 기준으로 (standingsGap.js)
    if (race.phase === 'finished' && raceSys.active() && hud.resultsOpen) {
      race.resultsT = (race.resultsT || 0) + 0.2;
      if (race.resultsT > 0.6) {
        race.resultsT = 0;
        hud.updateStandings(raceSys.results(race.clock));
      }
    }
  }
  const showSectors = race.phase !== 'qualifying' && !FREE && (settings.values.sectors ?? true);
  // 레이스 알림: 이번 레이스 최고 랩 (봇 포함)
  if (raceSys.notices.length) {
    const many = raceSys.active() && !FREE;
    for (const n of raceSys.notices) if (many && race.phase === 'racing') hud.banner(translateText("race_s_best_wrap"), `${n.isPlayer ? translateText("you") : n.name} ${fmtTime(n.time)}`, 'fastest', 2.6);
    raceSys.notices.length = 0;
  }

  raceWeekend?.display(race.phase === 'racing');
  const record = myRecord();
  hud.update({
    label: race.phase === 'qualifying' ? translateText('qualifying_label') : FREE ? translateText('test_track_label') : null,
    lap: race.phase === 'qualifying' ? null : Math.min(race.lap, totalLaps),
    laps: race.phase === 'qualifying' ? null : totalLaps,
    time: race.time,
    best: race.best,
    record: record?.race, // 내 최고 기록 (완주 시간 = 모든 바퀴 합, 설정 ghost 기준)
    recordNote: recordNote(record),
    speed: Math.abs(car.forwardSpeed) * 3.6,
    cfg: carCfg,
    wrongWay: race.wrongWay > 60,
    carPos: car.pos,
    carYaw: car.yaw,
    mode: car.mode,
    flying: car.flying,
    altitude: car.pos.y,
    sink: car.sink,
    form: car.form,
    formTime: car.formTime,
    rpm: car.rpm,
    gear: car.gear,
    manual: car.manual,
    shifting: car.shiftTimer > 0,
    limiter: car.limiter,
    countdown: race.phase === 'countdown',
    wheelspin: car.wheelspin,
    understeer: car.understeer,
    sliding: car.sliding,
    brake: car.brk,
    readOthers: readMinimapRivals,
    draft: race.phase === 'racing' ? car.draft || 0 : 0,
    sectors: showSectors ? sectors.hud(race.phase === 'countdown' ? 0 : race.time - race.lapStart) : null,
    ghostDelta: ghost && ghost.kind !== 'off' && race.phase === 'racing' ? ghost.delta(playerProgress() - (race.lap - 1), race.time - race.lapStart, playerProgress(), race.time) : null,
    ghostLabel: ghost && ghost.kind === 'bot' ? '기본 봇' : ghost && ghost.kind === 'friend' ? ghost.friendName : ghost && ghost.otherCar ? `내 최고 · ${ghost.otherCar.name}` : '내 최고',
  });
  engineAudio.update(car, engineReflection(car));
  opponentAudio.update(car, race.phase === 'qualifying' ? [] : raceSys.bots, race.phase !== 'finished');
  ambienceAudio.update(car, race.phase !== 'finished');

  if (batcher) batcher.update();
  drawLaunchScene(manual);
  for (const s of poses) s.snap = false; // 표시 자세 순간이동 표시는 한 프레임만
  input.endFrame();
  if (!manual) {
    const cost = performance.now() - workStart;
    autoRes.lastCost = cost;
    autoRes.workMs = autoRes.workMs ? autoRes.workMs * 0.9 + cost * 0.1 : cost;
    requestAnimationFrame(frame);
  }
}
function drawFirstRaceFrame() {
  last = performance.now();
  if ((launchRig || gridRoll.active) && !courseGuide.open && !touch.rotationHold) frame(last, true, true);
  else {
    if (launchRig) {
      lineFx.update(car);
      raceSys.update(0, 0, camera);
      batcher?.update();
    }
    drawScene();
  }
}
const prepareGridView = launchRig && intro.on;
if (!prepareGridView) drawFirstRaceFrame();
// 디버그/테스트용 (브라우저 콘솔에서 사용 가능)
window.game = {
  car, race, track, scene, camera, model, renderer, postFx, scenery, props, mapName, offroadFx, engineAudio, lineFx, corners, kerbFx, beat, speedFx, feelFx, input, camCfg: CAM,
  carId, carName, carCfg, mapTitle, menu, settings, records, get batcher() { return batcher; }, autoRes, autoResTick: (dt) => autoResTick(dt),
  resetRace, raceWeekend,
  mode: MODE, itemMode: ITEM, items, opponents, raceSys, ghost, sectors, champ: CHAMP, intro, replay, photoMode, sceneSave, cornerRep, camViews,
  /**
   * 레이스 진행 조절 (온라인 레이스용, net 담당)
   *   holdStart(true) = 출발 신호를 멈춰 둠(모두 준비될 때까지), startCountdown({ wait }) = 처음부터 빨간불 시작
   *   onFinish(cb) = 내가 완주하면 cb({ time, lapTimes, best, position, standings })
   *   setGrid(index, total) = 내 그리드 칸 (0 = 맨 앞)
   */
  raceCtl: {
    holdStart(on) {
      race.hold = !!on;
      if (on && race.phase === 'countdown') race.lightsT = 0;
    },
    startCountdown(opts = {}) {
      resetRace();
      gridRoll.active = false; // 방장이 정한 같은 시각에 빨간불을 시작해요.
      race.hold = false;
      if (opts.wait != null) race.lightsOutAt = 3.4 + 0.7 + opts.wait; // 모두 같은 때 불이 꺼지게 (0~1.6초)
    },
    onFinish(cb) {
      finishCbs.push(cb);
    },
    setGrid(index, total, humans) {
      raceSys.setGrid(index, total, humans);
      if (race.phase === 'countdown') resetRace();
    },
    get phase() {
      return race.phase;
    },
    get time() {
      return race.time;
    },
    progress: () => playerProgress(),
  },
  /** 테스트용: 지금 화면(게임 + 속도선 레이어)을 한 장의 캔버스로 */
  grab(w = 640, h = 400) {
    drawScene();
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.drawImage(renderer.domElement, 0, 0, w, h);
    g.drawImage(speedFx.overlay, 0, 0, w, h);
    return c;
  },
  /** 테스트용: 화면 없이 레이스를 seconds초 진행 (controlsFn이 매 스텝 조작 명령을 줌) */
  simulate(seconds, controlsFn) {
    if (race.phase === 'qualifying') {
      for (let i = 0; i < seconds / FIXED_DT && raceWeekend.stage === 'qualifying'; i++) {
        stepWorld(controlsFn());
        car.events.length = 0;
      }
      return raceWeekend.qualifying;
    }
    race.phase = 'racing';
    for (let i = 0; i < seconds / FIXED_DT && race.phase === 'racing'; i++) {
      stepWorld(controlsFn());
      race.time += FIXED_DT;
      updateLaps();
      trackStep();
    }
    return { phase: race.phase, lap: race.lap, lapTimes: race.lapTimes.map((t) => t.toFixed(2)) };
  },
  /**
   * 테스트용: 여러 장면을 한 장의 이미지로 묶어 .debug/name.jpg로 저장.
   * frames: [{ setup(), cam: [오른쪽, 위, 앞] }, ...]
   */
  async contactSheet(name, frames, cols = 3, w = 420, h = 300) {
    const sheet = document.createElement('canvas');
    const rows = Math.ceil(frames.length / cols);
    sheet.width = cols * w;
    sheet.height = rows * h;
    const g = sheet.getContext('2d');
    speedFx.hide(); // 속도 연출(바람 줄기)은 카메라를 따로 옮기는 사진에서는 숨김
    frames.forEach((f, i) => {
      f.setup();
      model.sync(car, 1, elapsed);
      scenery.animate(elapsed, 0, car);
      props.animate(elapsed);
      camera.position.copy(car.pos).addScaledVector(car.right, (f.cam || [0, 5, -14])[0]).addScaledVector(car.up, (f.cam || [0, 5, -14])[1]).addScaledVector(car.fwd, (f.cam || [0, 5, -14])[2]);
      camera.up.copy(car.up);
      camera.lookAt(car.pos.clone().addScaledVector(car.up, 0.8));
      camera.fov = 45;
      if (f.look) {
        // 넓은 풍경용: 카메라 위치와 바라볼 곳을 직접 지정
        camera.position.fromArray(f.pos);
        camera.up.set(0, 1, 0);
        camera.lookAt(new THREE.Vector3().fromArray(f.look));
        camera.fov = 60;
      }
      camera.updateProjectionMatrix();
      sun.position.copy(car.pos).add(SUN_OFFSET);
      sun.target.position.copy(car.pos);
      drawScene();
      const cw = renderer.domElement.width, ch = renderer.domElement.height;
      const s = Math.max(w / cw, h / ch);
      g.drawImage(renderer.domElement, (cw - w / s) / 2, (ch - h / s) / 2, w / s, h / s, (i % cols) * w, Math.floor(i / cols) * h, w, h);
      g.fillStyle = '#000a';
      g.fillRect((i % cols) * w, Math.floor(i / cols) * h, w, 26);
      g.fillStyle = '#fff';
      g.font = 'bold 16px sans-serif';
      g.fillText(f.label || String(i), (i % cols) * w + 8, Math.floor(i / cols) * h + 19);
    });
    await fetch(`/__shot?name=${name}`, { method: 'POST', body: sheet.toDataURL('image/jpeg', 0.85) });
    return `.debug/${name}.jpg`;
  },
  /** 화면이 멈춰 있을 때도 현재 상태를 한 장 그려봄 */
  /** 테스트용: 창이 숨겨져 rAF가 멈췄을 때 게임 루프를 직접 seconds초 돌림 (출발 신호 등 확인용) */
  tick(seconds, fps = 60) {
    for (let i = 0; i < seconds * fps; i++) frame(last + 1000 / fps, true);
  },
  renderOnce() {
    speedFx.hide();
    model.sync(car, 1, elapsed);
    snapCamera();
    sun.position.copy(car.pos).add(SUN_OFFSET);
    sun.target.position.copy(car.pos);
    track.animate(elapsed);
    scenery.animate(elapsed, 0, car);
    props.animate(elapsed);
    drawScene();
  },
};
// 그리드 소개에서는 첫 장면을 그릴 때부터 풍경이 game.camera를 읽을 수 있게 해요.
if (prepareGridView) drawFirstRaceFrame();
document.getElementById('ldProgress')?.style.setProperty('--wheel-progress', 100);
ld('ldStatus', translateText('loading_stage_ready'));
wheelReady();
requestAnimationFrame(frame);
// 튜토리얼 (?tutorial=1, src/tutorial.js), 멀티플레이 (?room=코드, src/netRace.js): 주소에 있을 때만 불러옴
if (params.get('tutorial')) import('./tutorial.js').then((m) => m.startTutorial(window.game)).catch((e) => console.warn('튜토리얼 불러오기 실패', e));
// 드라이빙 아카데미 (?academy=<레슨> 또는 academy=exam, src/academy.js, 2026-11-12). academyStore.js도 스스로 시작하지만 여기서 바로 부름 (한 번만 켜짐)
else if (params.get('academy')) import('./academy.js').then((m) => m.startAcademy(window.game)).catch((e) => console.warn('아카데미 불러오기 실패', e));
if (params.get('room')) import('./netRace.js').then((m) => m.startNetRace(window.game, params)).catch((e) => console.warn('멀티플레이 불러오기 실패', e));
