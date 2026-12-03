import { t } from './i18n.js';
// night-meta · 데이터만 있는 업적/상점. Three.js·서버 의존성 없음.
import { LESSONS } from './academyStore.js';
// 재화 3종 (upgradeB, 2026-11-15, 설계 .debug/design/upgrade-design.md 3장, API .debug/agents/wallet-contract.md)
export const CURRENCIES = {
  pit: { id: 'pit', name: t("pit_shards"), icon: '⬡', color: '#ff9f2e', short: t("feet"), use: t("cars_and_parts") },
  up: { id: 'up', name: t("upgrade_shards"), icon: '◆', color: '#4fd1ff', short: t("upgrade_2"), use: t("parts_reinforcement") },
  custom: { id: 'custom', name: t("style_shards"), icon: '✿', color: '#ff6fb5', short: t("style_shards_short"), use: t("color_costume_ceremony") },
};
export const CURRENCY_IDS = ['pit', 'up', 'custom'];
/** 'pit' | 'up' | 'custom' (별칭 'cu' → custom). 모르면 null */
export const currencyId = (k) => (k === 'cu' ? 'custom' : CURRENCIES[k] ? k : null);
export const currencyOf = (k) => CURRENCIES[currencyId(k)] || null;
/** 예전 이름 (화면 코드 호환): 피트 조각 */
export const COIN = { name: t("pit_shards"), icon: '⬡', short: 'PC' };
/** 지급표 (설계 3.2). 값 = { pit, up, custom } */
export const ECON = {
  welcome: { pit: 100 },                 // 처음 입장
  tutorial: { up: 30 },                  // 입문 튜토리얼 끝 (+ 숏 기어 선물은 parts.js)
  finishBase: { pit: 40, up: 6, custom: 3 }, finishPitPer30s: 10, finishPitMax: 60,
  place: { first: { pit: 30, up: 8 }, podium: { pit: 15, up: 4 }, other: { pit: 5, up: 2 } }, // 혼자 달리기 = other
  clean: { up: 3 },                      // 벽·복귀 없이 완주
  firstMap: { custom: 20 }, firstCar: { custom: 10 },
  achievement: [{ pit: 25, up: 8, custom: 8 }, { pit: 50, up: 15, custom: 20 }, { pit: 100, up: 30, custom: 50 }], // 동/은/금
  secret: { pit: 50, up: 20, custom: 50 },
  daily: [{ pit: 30, up: 15 }, { pit: 40, up: 20 }, { pit: 50, up: 25 }],
  weekly: [{ pit: 100, up: 40, custom: 60 }, { pit: 150, up: 60, custom: 90 }, { pit: 200, up: 80, custom: 120 }],
  playtime: [{pit:10,up:3},{pit:15,up:4},{pit:20,up:6,custom:5}],
  attendance: [1,2,3,4,5,6,7].map(day=>({pit:20,custom:day===7?35:8+2*day})),
  login: (streak) => ({ pit: 20, custom: 8 + 2 * Math.min(7, Math.max(1, streak)) }),
  levelUp: (lv, tierUp) => ({ pit: 40 + 10 * lv, up: 15, custom: 10 + (tierUp ? 40 : 0) }),
  levelUpMaxJump: 5,                     // 한 번에 5레벨 넘게 오르면(계정 합치기·서버 동기화) 레벨 업 보상 안 줌
  academy: { pit: [0, 20, 40, 60], up: [0, 10, 20, 35] }, // 레슨 최고 메달 동/은/금 (누적, 오른 만큼)
  license: { C: { up: 30, custom: 30 }, B: { up: 50, custom: 50 }, A: { up: 80, custom: 80 }, S: { up: 120, custom: 120 } },
  // 교환소 (exchange, 2026-11-15): 피트 조각 → 강화/커스텀 조각, 한 방향만. 한 번 = ⬡ pit개 → get개.
  //   레이스로 버는 비율(한 판 ⬡213 : ◆45 : ✿34)보다 조금 손해 = 남는 피트 조각을 쓰는 곳. 숫자만 바꾸면 화면·검사가 따라감
  exchange: { up: { pit: 100, get: 10 }, custom: { pit: 100, get: 12 } },
  exchangeTimes: [1, 5, 10],             // 화면 버튼 (×1·×5·×10)
  exchangeMaxTimes: 100,                 // meta.exchange 한 번에 최대 횟수
};
/** 차 가격 (설계 3.3): 시작 5대 무료, 나머지는 레벨이 되면 피트 조각으로 */
export const START_CARS = ['f1', 'gt', 'rally', 'buggy', 'kart'];
export const CAR_SHOP = {
  longtail: { level: 13, price: 1250 },
  trident: { level: 15, price: 1450 },
  crossback: { level: 7, price: 650 },
  targa: { level: 6, price: 575 },
  trail: { level: 4, price: 400 },
  notch: { level: 3, price: 300 },
  hatch: { level: 2, price: 250 }, cube: { level: 2, price: 300 }, roadster: { level: 3, price: 300 }, pickup: { level: 4, price: 350 }, scorpion: { level: 4, price: 400 },
  junior: { level: 5, price: 500 }, muscle: { level: 5, price: 500 }, midnight: { level: 6, price: 600 }, trophy: { level: 7, price: 600 }, blizzard: { level: 8, price: 700 },
  proto: { level: 9, price: 900 }, volt: { level: 10, price: 900 }, razor: { level: 11, price: 1100 }, hyper: { level: 12, price: 1200 }, rocket: { level: 13, price: 1200 }, nova: { level: 14, price: 1400 },
};
export const carShopPrice = (id) => (CAR_SHOP[id] ? CAR_SHOP[id].price : 0);
/** 상점에서 쓰는 재화 */
export const SHOP_CURRENCY = { car: 'pit', part: 'pit', costume: 'custom', paint: 'custom', celebration: 'custom' };
export const CATEGORIES = [ ['all',t("whole"),'✦'], ['drive',t("driving"),'🏎️'], ['race',t("race"),'🏁'], ['map',t("map_exploration"),'🗺️'], ['gimmick',t("gimmick"),'✨'], ['academy',t("academy"),'🎓'], ['collect',t("collection"),'🎨'], ['secret',t("hidden_achievements_2"),'🔮'] ];
const medals = [t("copper"),t("silver"),t("gold")];
export const ACHIEVEMENTS = [];
/** 없앤 기능의 업적 (2026-11-15 드리프트): 목록·개수엔 안 셈. 이미 받은 칭호를 계속 보여 주려고 meta.title()만 찾아봄 */
export const RETIRED_ACHIEVEMENTS = [];
function series(id, category, name, metric, goals, unit, icon, title, list = ACHIEVEMENTS) {
  goals.forEach((goal,i) => list.push({ id: id+'-'+(i+1), family:id, category, name:name+' '+['I','II','III'][i], metric, goal, unit, icon, tier:i+1, medal:medals[i], coins:ECON.achievement[i].pit, reward:{...ECON.achievement[i]}, xp:[25,60,140][i], title:i===2?title:null }));
}
series('road','drive',t("run_endlessly"),'distance',[5000,50000,250000],'m','🛣️',t("road_traveler"));
series('pace','drive',t("faster_than_the_wind"),'maxSpeed',[150,220,280],'km/h','⚡',t("speed_star"));
series('apex','drive',t("the_cornerstone_of_connor"),'apex',[10,100,500],t("times"),'↪',t("apex_craftsman"));
series('launch','drive',t("the_moment_the_light_goes_out"),'perfectLaunch',[1,10,30],t("times"),'🚦',t("lightning_reaction"));
series('finish','race',t("towards_the_checkers"),'races',[1,15,75],t("times"),'🏁',t("the_master_of_completion"));
series('podium','race',t("a_regular_at_the_podium"),'podiums',[1,10,40],t("times"),'🥈',t("podium_hunter"));
series('win','race',t("arriving_first"),'wins',[1,5,25],t("times"),'🏆',t("checker_champion"));
series('hard','race',t("a_real_winner"),'hardWins',[1,5,15],t("times"),'👑',t("master_breaker"));
// 드리프트를 없애면서 뺌 (2026-11-15, 사용자 요청): 예전에 받은 칭호만 남김
series('drift','gimmick',t("run_sideways_as_well"),'driftDistance',[200,2000,15000],'m','🌀',t("drift_maestro"), RETIRED_ACHIEVEMENTS);
series('sea','gimmick',t("racer_on_the_waves"),'boatDistance',[300,3000,20000],'m','🚤',t("the_wave_ruler"));
series('flight','gimmick',t("the_sky_is_also_a_circuit"),'flyDistance',[200,2000,12000],'m','✈️',t("sky_captain"));
series('form','gimmick',t("transformation_is_my_strength"),'transforms',[5,50,250],t("times"),'🔧',t("metamorphosis"));
// DRS를 끄면서 뺌 (2026-11-15): series('drs','gimmick','윙을 열어요','drsSeconds',[5,60,300],'초','🟩','오픈 윙');
series('draft','gimmick',t("wind_path"),'draftSeconds',[10,120,600],t("s"),'💨',t("wind_chaser"));
series('jump','gimmick',t("leave_the_ground"),'jumpSeconds',[3,30,180],t("s"),'🪽',t("air_time"));
series('lesson','academy',t("racing_of_learning"),'lessons',[1,6,LESSONS.length],t("dog"),'📖',t("driving_scholar"));
series('gold','academy',t("golden_transcript"),'goldLessons',[1,6,LESSONS.length],t("dog"),'🎓',t("academy_senior"));
series('collector','collect',t("your_own_garage"),'purchases',[1,5,15],t("dog"),'🎨',t("feet_curator"));
series('explorer','map',t("run_all_the_way"),'uniqueMaps',[2,5,8],t("place"),'🧭',t("world_tourer"));
for (const [id,name,icon] of [['glacier',t("glacier"),'❄️'],['sea',t("sunset_coast"),'🌊'],['jungle',t("jungle"),'🌿'],['neon',t("neon_city"),'🌃'],['foundry',t("the_tooth_factory"),'⚙️'],['moon',t("moon_base_2"),'🌙'],['gp',t("grand_prix"),'🌌'],['volcano',t("volcano_2"),'🌋']]) series('map-'+id,'map',t("achievement_track_name", { track: name }),'map:'+id,[1,5,20],t("times"),icon,name+` ${t("conqueror")}`);
for (const a of [
 {id:'secret-clean',name:t("a_flawless_journey"),metric:'cleanRaces',goal:1,hint:t("complete_the_race_without_wall_collisions"),title:t("clean_driver")},
 {id:'secret-triple',name:t("three_worlds"),metric:'threeForms',goal:1,hint:t("run_all_over_the_land_water"),title:t("triple_mode")},
 {id:'secret-comeback',name:t("don_t_give_up_until_the"),metric:'comebacks',goal:1,hint:t("try_to_be_last_and_then"),title:t("the_protagonist_of_the_comeback")},
 {id:'secret-s',name:t("master_s_proof"),metric:'licenseS',goal:1,hint:t("get_the_highest_license_from_the"),title:t("s_master")},
 {id:'secret-night',name:t("a_starry_run"),metric:'nightFinishes',goal:1,hint:t("try_finishing_between_10pm_and_5am"),title:t("night_racer")}
]) ACHIEVEMENTS.push({...a,category:'secret',family:a.id,unit:t("times"),icon:'🔮',tier:3,medal:t("gold"),coins:ECON.secret.pit,reward:{...ECON.secret},xp:100,secret:true});
// 드리프트 숨은 업적도 뺌 (2026-11-15): 칭호만 남김
RETIRED_ACHIEVEMENTS.push({id:'secret-exit',name:t("the_aesthetics_of_slip"),metric:'perfectDrifts',goal:5,title:t("sideways"),category:'secret',family:'secret-exit',unit:t("times"),icon:'🔮',tier:3,medal:t("gold"),secret:true,retired:true});
for (const a of RETIRED_ACHIEVEMENTS) a.retired = true;
// 월드 투어 금메달은 F1 클래식 복장도 증정. 레벨 조건은 유지되어 Lv5부터 착용.
ACHIEVEMENTS.find(a=>a.id==='explorer-3').costume='f1-heritage';
export const CELEBRATIONS = [
 {id:'stock',name:t("classic_checkers"),desc:t("a_neat_black_and_white_finish"),price:0,colors:['#ffffff','#9ca9bc'],icon:'🏁'},
 {id:'sunrise',name:t("golden_finish"),desc:t("golden_paper_flowers_and_rings_of"),price:60,colors:['#ffd45a','#ff975a','#fff1b0'],icon:'☀️'},
 {id:'aurora',name:t("aurora_finish"),desc:t("the_finish_line_dyed_with_mint"),price:110,colors:['#67f6c2','#b592ff','#8eeaff'],icon:'💠'},
 {id:'petal',name:t("cherry_blossom_finish"),desc:t("congratulations_on_finishing_with_pink_petals"),price:160,colors:['#ffb4da','#fff0f5','#ed71a8'],icon:'🌸'},
 {id:'cosmos',name:t("starlight"),desc:t("a_finish_with_starlight_pouring_in"),price:220,colors:['#bda6ff','#67d8ff','#ffffff'],icon:'🌌'}
];
// 커스텀 조각 가격 (upgradeB): 코스튬 60 + ⌈Lv/5⌉×40, 색 30 + Lv×5 (원래·빨강·파랑·라이선스 색 = 0), 세리머니는 CELEBRATIONS.price
export const costumePrice = c => 60 + Math.ceil((Number(c?.unlockLevel)||5)/5)*40;
export const paintPrice = p => !p || p.license || !p.level ? 0 : 30+Number(p.level)*5;
// 부품 조립 1차 (2026-11-15): 부품 가격(피트 조각)은 data/parts.json의 price (레벨이 되면 구매, 일부는 업적·아카데미로 바로 받음)
export const partPrice = p => Math.max(0, Math.round(Number(p?.price) || 0));
/** 상점 종류 [id, 이름, 아이콘] (meta.shop의 kind). 재화는 SHOP_CURRENCY */
export const SHOP_KINDS = [ ['car',t("car"),'🚗'], ['part',t("part"),'🔧'], ['costume',t("livery"),'✦'], ['paint',t("color_2"),'🎨'], ['celebration',t("ceremony"),'🏁'] ];
export const GOAL_POOLS = {
 daily:[
 {metric:'distance',goal:5000,name:t("today_s_drive"),unit:'m',icon:'🛣️'},
 {metric:'races',goal:2,name:t("two_checkers"),unit:t("times"),icon:'🏁'},
 {metric:'transforms',goal:6,name:t("today_s_transformation"),unit:t("times"),icon:'🔧'},
 {metric:'podiums',goal:1,name:t("standing_on_the_podium"),unit:t("times"),icon:'🥉'},
 {metric:'boatDistance',goal:800,name:t("walking_the_waves"),unit:'m',icon:'🚤'},
 {metric:'academySessions',goal:1,name:t("one_thing_to_learn_today"),unit:t("dog"),icon:'🎓'},
 {metric:'draftSeconds',goal:20,name:t("running_with_the_wind"),unit:t("s"),icon:'💨'},
 {metric:'apex',goal:12,name:t("connor_s_rhythm"),unit:t("times"),icon:'↪'}
 ],
 weekly:[
 {metric:'distance',goal:50000,name:t("weekly_road_trip"),unit:'m',icon:'🧭'},
 {metric:'races',goal:8,name:t("race_week"),unit:t("times"),icon:'🏁'},
 {metric:'podiums',goal:3,name:t("podium_collector"),unit:t("times"),icon:'🏆'},
 {metric:'transforms',goal:40,name:t("transformation_week"),unit:t("times"),icon:'🔧'},
 {metric:'boatDistance',goal:5000,name:t("coast_tour"),unit:'m',icon:'🌊'},
 {metric:'apex',goal:80,name:t("corner_master_class"),unit:t("times"),icon:'↪'}
 ]
};
