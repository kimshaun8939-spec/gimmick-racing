// 자동차 물리 (아케이드 스타일, 벽과 천장 주행 지원).
// 화면 그리기와 분리되어 있어서, 같은 코드를 AI 차나 다른 플레이어 차에도 그대로 씁니다.
//
// 핵심 아이디어: 차가 자기만의 "위쪽(up)"과 "앞쪽(fwd)"을 가집니다.
// 땅에 붙어 있을 때 up은 바닥면의 방향과 같아서, 벽과 천장도 "기울어진 바닥"일 뿐입니다.
// 실제로 움직이는 방향은 fwd를 up 축으로 slip만큼 돌린 방향입니다 (slip = 미끄러짐).
//
// 운전 모델 (data/car.json에서 수치 조절)
//   - 엔진: 회전수(rpm)마다 힘이 다르고, 6단 기어 (자동/수동 T). 변속하는 동안은 힘이 끊김
//   - 페달·핸들: 키를 눌러도 서서히 끝까지 감 (확 꺾이지 않음)
//   - 타이어 한계: 저단에서 풀 가속 → 바퀴가 헛돎(휠스핀), 너무 빨리 꺾음 → 앞이 밀림(언더스티어),
//     뒤가 버티지 못함 → 꼬리가 돌아감(오버스티어, 반대로 핸들을 꺾어 잡아야 함)
//   - 무게 이동: 가속하면 뒤로 쏠려 앞이 가벼워지고, 브레이크를 밟으면 앞으로 쏠려 뒤가 가벼워짐
//   - 다운포스: 빠를수록 차가 눌려 접지력이 커짐. 공기 저항 때문에 최고 속도가 자연스럽게 정해짐
import * as THREE from 'three';
import { analyzeCorners } from './cornerInfo.js';
import { hitboxFor, constrainHitbox } from './carHitbox.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
// steerlock (2026-11-14): 벽·레일에 머리를 박은 채 벽 반대로 꺾으면, 고속 조향 한계(steerLat) 대신 느릴 때의 조향 속도로 머리를 진행 방향에 맞춤
//   (예전엔 40°로 박으면 1.4초 동안 진행 방향이 안 바뀌고 오히려 벽 쪽으로 끌렸음). &wallsteer=0 = 예전 그대로
const WALL_STEER = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('wallsteer') === '0');
// 비행 기술 (2026-11-15 fly2, 사용자 "비행 모드만의 특징이 없음"): 상승 기류·급강하 가속·부드러운 착지 (modes.fly.thermal·dive·flare).
//   사람·봇 같은 규칙, 통과 판정·점수 없음. &fly2=0 = 예전 비행 그대로
const FLY2 = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('fly2') === '0');
// nospin (2026-11-24, 사용자 "스핀은 모든 차에서 일어나지 않게, 대신 스핀이 일어나지 않을 정도로만 꺾이게"): car.json nospin. &spin=1 = 예전(스핀 가능)
const NOSPIN = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('spin') === '1');
// spin2 (2026-11-25, 사용자 장면 파일: 브레이크·액셀 뗌·다시 밟기 + 끝까지 꺾기에서 꼬리가 12~17°까지 흘러 머리가 초당 40~50° 돎 = '스핀처럼'):
//   미끄럼각 상한을 '지금 회전을 따라가는 데 필요한 각 × needMul + slipExtra'로 낮춤 (car.json spin2). &spin2=0 = 예전(nospin 한계만)
const SPIN2 = NOSPIN && !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('spin2') === '0');
const RUB_YAW_TAU = 0.065;
const _q = new THREE.Quaternion();
const _v = new THREE.Vector3();

// 복귀(R)하면 안 되는 곳 표 (트랙마다 한 번만 만듦): 1 = 루프·자석 도로·튜브·점프·점프대·파도 근처
const _respawnMasks = new WeakMap();
export function respawnMask(tr) {
  let bad = _respawnMasks.get(tr);
  if (bad) return bad;
  const S = tr.samples, M = S.length - 1, ds = tr.length / M;
  const mS = (m) => Math.max(1, Math.round(m / ds));
  bad = new Uint8Array(M);
  const mark = (i0, i1) => {
    for (let i = i0; i <= i1; i++) bad[((i % M) + M) % M] = 1;
  };
  for (let i = 0; i < M; i++) {
    const s = S[i];
    if (s.roll || s.magnet || s.gap) mark(i - mS(15), i + mS(15)); // 루프·자석 도로·끊긴 도로(협곡)
    if (tr.tubeK && tr.tubeK[i] > 0) mark(i - mS(10), i + mS(10)); // 자석 튜브 (네온)
  }
  for (const j of tr.jumps || []) if (j.lipI !== undefined && j.landI !== undefined) mark(j.lipI - mS(40), j.landI + mS(20)); // 점프 (달 협곡)
  for (const r of tr.ramps || []) if (r.t !== undefined) mark(Math.round(r.t * M) - mS(25), Math.round(r.t * M) + mS(45)); // 점프대 (네온)
  for (const w of tr.waves || []) {
    const i = w.s ? (w.s.i ?? Math.round(w.s.t * M)) : null; // 파도 점프 (바닷가)
    if (i !== null) mark(i - mS(15), i + mS((w.len || 16) + 40));
  }
  _respawnMasks.set(tr, bad);
  return bad;
}

/** x를 target 쪽으로 초당 rate만큼 이동 */
function approach(x, target, rate, dt) {
  return x < target ? Math.min(target, x + rate * dt) : Math.max(target, x - rate * dt);
}

/** 회전수에 따른 엔진 힘 비율 (표를 선형 보간) */
function torqueAt(curve, rpm) {
  if (rpm <= curve[0][0]) return curve[0][1];
  for (let i = 1; i < curve.length; i++) {
    if (rpm <= curve[i][0]) {
      const [r0, t0] = curve[i - 1], [r1, t1] = curve[i];
      return t0 + ((t1 - t0) * (rpm - r0)) / (r1 - r0);
    }
  }
  return curve[curve.length - 1][1];
}

/** a를 up 축으로 돌려 b가 되는 각도 (부호 있음) */
function signedAngle(a, b, up) {
  const cross = _v.crossVectors(a, b);
  return Math.atan2(cross.dot(up), a.dot(b));
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(); // 레일 검사용 임시 벡터
const _wallSide = new THREE.Vector3(), _wallCorner = new THREE.Vector3();
// 땅 위 이동(매 스텝, 차마다)에 쓰는 임시 벡터 (렉 줄이기 2: 예전엔 스텝마다 새 벡터 7~8개 → 쓰레기 청소로 가끔 멈칫)
const _mv = new THREE.Vector3(), _md = new THREE.Vector3(), _org = new THREE.Vector3(), _dir = new THREE.Vector3(), _np = new THREE.Vector3(), _probe = new THREE.Vector3(), _down = new THREE.Vector3();

export class Car {
  /**
   * @param {object} cfg data/car.json
   * @param {object} track buildTrack()의 결과
   */
  constructor(cfg, track) {
    this.cfg = cfg;
    // 벽·레일도 차끼리 접촉과 같은 현재 변신 외곽을 읽는다.
    Object.defineProperty(this, 'hitbox', { get: () => hitboxFor(this) });
    hitboxFor(this);
    this.track = track;
    this.pos = new THREE.Vector3();
    this.up = WORLD_UP.clone();
    this.fwd = new THREE.Vector3(0, 0, 1);
    this.speed = 0; // 앞으로 +, 후진 -
    this.slip = 0; // 차가 바라보는 방향과 실제 이동 방향의 각도 차이
    this.vel = new THREE.Vector3(); // 3D 속도 (공중에서는 이게 실제 상태, 땅에서는 계산 결과)

    this.grounded = true;
    this.surface = 'ground';
    this.magnet = false;
    this.offroad = false;
    this.offK = 0; // 0~1 차 폭 중 잔디(도로 밖)에 걸친 비율 → 속도·접지력이 이만큼 부드럽게 줄어듦
    this.kerbK = 0; // 0~1 차 폭 중 연석 위 비율 (덜덜 울림, 접지력 조금 ↓)
    this.runoff = false; // 도로 밖이 잔디가 아니라 포장 갓길(다리 위)
    this.apexWatch = null; // 지나가는 중인 에이펙스 { ap, best }
    this.apexCombo = 0; // 에이펙스 연속 성공 수
    this.lastApexInfo = null; // HUD용 { perfect, combo }
    // 코너 탈출·연계 판정 (checkCorner)
    this.simT = 0; // 차 시뮬레이션 시간 (초) — 코너 시간 재기용
    this.apexHits = new Set(); // 이번에 성공한 에이펙스 번호 (코너 탈출 때 확인 후 지움)
    this.cornerPrevIdx = null;
    this.cornerStart = new Map(); // 코너 번호 → 들어간 시각
    this.cornerChain = 0; // 이어진 코너를 연달아 깔끔하게 돈 수
    this.chainLastK = -1; // 마지막으로 깔끔하게 돈 코너
    this.lastCornerInfo = null;
    this.airTime = 0;
    this.lastSafeT = 0;
    this.trackInfo = null;
    this.wasOnPad = false;

    // 부스트 (드리프트 기능은 2026-11-15에 없앰, 사용자 요청)
    this.boostTime = 0;

    // 변신
    // 부스터 (E): 무제한, 켜면 3초 동안 빨라지고 스파이크 장갑 모습으로 바뀜
    this.form = null; // null | 'spike' (부스터 사용 중)
    this.formTime = 0; // 부스터 남은 시간

    // 주행 모드 (1 일반 / 2 가속 / 3 배). 리스폰해도 그대로 유지
    this.mode = 'normal'; // 'normal' | 'accel' | 'boat' | 'fly'
    // 비행 모드 상태
    this.flying = false; // 비행기처럼 날고 있는 중
    this.pitch = 0; // 기수 각도 (+ 위)
    this.bank = 0; // 날개 기울기 (+ 오른쪽으로 기움)
    this.stallFall = 0; // 실속(너무 느림)으로 떨어지는 속도
    this.sink = 0; // 0~1 배 모드가 아닌데 물에 빠져 가라앉는 정도 (1이 되면 복귀)
    this.autoBoatFrom = null; // 물에 닿아 자동으로 배 모드가 됐을 때, 원래 모드
    this.autoFlyFrom = null; // 활주로에서 자동으로 비행 모드가 됐을 때, 원래 모드

    // 운전 (엔진, 기어, 페달, 타이어)
    this.manual = false; // 수동 변속
    this.gear = 1; // -1 = 후진
    this.rpm = cfg.engine.idleRpm;
    this.shiftTimer = 0; // 변속 중 (힘이 끊김)
    this.thr = 0; // 가속 페달 0~1 (서서히 밟힘)
    this.brk = 0; // 브레이크 페달 0~1
    this.steerIn = 0; // 핸들 -1~1 (서서히 꺾임)
    this.load = 0; // 무게 이동: + 뒤로 쏠림(가속), - 앞으로 쏠림(브레이크)
    this.yawRate = 0;
    this.wheelspin = 0; // 0~1 바퀴 헛돎
    this.spool = 0; // 0~1 터보 압력 (engine.turbo가 있는 차만: 밟고 잠깐 뒤에 힘이 붙음)
    this.understeer = 0; // 0~1 앞이 밀림
    this.sliding = 0; // 0~1 뒤가 미끄러짐
    this.limiter = false; // 회전수 한계에 닿음
    // 손맛 (2026-11-10 2라운드)
    this.itemBoostT = this.itemSlowT = 0; // 아이템전: 부스터·전기 충격 남은 시간 (items.js가 넣음)
    this.draft = 0; // 0~1 슬립스트림: 앞차 바로 뒤 (raceSystem이 매 스텝 밖에서 넣어 줌) → 공기 저항 ↓
    // 견인·슬링샷 (2026-11-12, raceSystem이 넣어 줌): tow 0~1 = 1등에게 많이 뒤처짐 → 공기 저항 ↓·최고 속도·힘 살짝 ↑ (cfg.tow)
    //   slingT = 슬링샷 남은 시간 (충전된 슬립스트림에서 옆으로 빠짐), assistDraft = 봇 따라잡기의 보이지 않는 슬립스트림 (예전 세기)
    this.tow = this.slingT = this.assistDraft = 0;
    // DRS (2026-11-12, src/drs.js가 넣어 줌): 0~1 = 뒷날개 윗판 열림 → 공기 저항 −drs.dragCut·최고 속도 +drs.topGain (cfg.drs)
    //   draftTrain = 슬립스트림 기차 (내 앞차도 그 앞차 뒤에 붙어 있으면 1, 셋째면 2) → 슬립스트림 효과 × (1 + draft.trainGain × draftTrain)
    this.drs = this.draftTrain = 0;
    this.latG = 0; // 옆 가속 (m/s², + = 오른쪽으로 도는 중) → 차체 기울기 (carModel)
    this.lonG = 0; // 앞뒤 가속 (m/s², + 가속, - 브레이크) → 차체 앞뒤 숙임
    this.tyreSlip = 0; // 0~1 타이어가 비명을 지르는 정도 (미끄러짐·헛돎·앞 밀림·바퀴 잠김) → 타이어 소리
    this.thrHeld = 0; // 가속 페달을 꽉 밟고 있던 시간 (리프트오프 감지)
    this.liftKick = 0; // 리프트오프 순간 1 → 0.45초 동안 0으로
    this.liftOff = 0; // 0~1 코너 중 액셀을 확 뗌 → 뒤가 가벼워져 꼬리가 살짝 돎
    this.launchTime = 0; // 완벽한 출발 효과 남은 시간
    this.launchSpin = 0; // 출발 실패(휠스핀) 남은 시간
    this.hitT = 0; // 세게 부딪힌 뒤 차가 자세를 되찾는 남은 시간 (이 동안은 꼬리가 더 돌아가지 않음)
    this.hitTurn = 0; // 예전 디버그 값 호환: 벽 충돌로 차 머리를 강제로 돌리지 않음
    this._wallNormal = null;
    this._departSpeed = 0;
    this._wallAt = -Infinity;
    this._impactGrip = false;
    this._recoverOn = false; // steerlock: 벽 반대로 꺾어 머리를 맞추는 중 (_recoverN = 그 벽 방향)

    // 화면 연출용 값
    this.forwardSpeed = 0;
    this.steerVisual = 0;
    this.events = []; // 'boost', 'land', 'bump', 'lava', 'booster', 'takeoff', 'modeChange' 등
  }

  get yaw() {
    return Math.atan2(this.fwd.x, this.fwd.z);
  }
  get right() {
    return new THREE.Vector3().crossVectors(this.fwd, this.up).normalize();
  }
  get moveDir() {
    return this.fwd.clone().applyAxisAngle(this.up, this.slip);
  }
  /** moveDir와 같지만 새 벡터를 안 만듦 (out에 넣음) */
  moveDirTo(out) {
    return out.copy(this.fwd).applyAxisAngle(this.up, this.slip);
  }
  /** 벽이나 천장을 달리는 중인가 */
  get onWall() {
    return this.grounded && this.up.y < 0.6;
  }

  /** 코스의 t 위치에 차를 놓습니다. */
  placeAt(t, lateral = 0) {
    this.resetCornerState();
    const s = this.track.sampleAt(t);
    this.pos.copy(s.pos).addScaledVector(s.right, lateral);
    const hit = this.track.castRay(new THREE.Vector3(this.pos.x, 30, this.pos.z), DOWN, 60);
    this.pos.y = hit ? hit.point.y : 0;
    this.up.copy(WORLD_UP);
    this.fwd.copy(s.tan);
    this.speed = 0;
    this.slip = 0;
    this.vel.set(0, 0, 0);
    this.grounded = true;
    this.surface = hit ? hit.surface : 'ground';
    this.magnet = this.surface === 'magnet';
    this.airTime = 0;
    this.boostTime = 0;
    this.form = null;
    this.formTime = 0;
    this.lastSafeT = t;
    this.gear = 1;
    this.rpm = this.cfg.engine.idleRpm;
    this.shiftTimer = 0;
    this.thr = this.brk = this.steerIn = 0;
    this.load = this.yawRate = 0;
    this.wheelspin = this.understeer = this.sliding = 0;
    this.spool = 0;
    this.latG = this.lonG = this.tyreSlip = this.thrHeld = this.liftKick = this.liftOff = 0;
    this.draft = 0;
    this.tow = this.slingT = this.assistDraft = 0;
    this.drs = this.draftTrain = 0;
    this.itemBoostT = this.itemSlowT = 0; // 아이템전: 부스터·전기 충격 남은 시간 (items.js가 넣음)
    if (this._pv) this._pv.set(0, 0, 0);
    this.launchTime = this.launchSpin = 0;
    this.hitT = this.hitTurn = 0;
    this._impactGrip = this._recoverOn = false;
    this._departSpeed = 0;
    this._rubAt = -Infinity;
    this._wallNormal = null;
    this._wallAt = -Infinity;
    this.jumpStall = 0; // 부정 출발로 시동 꺼진 남은 시간
    this.needRelease = false; // 부정 출발 뒤 W를 한 번 떼야 다시 출발
    this.sink = 0;
    this.forwardSpeed = 0;
    this.flying = false;
    this.pitch = this.bank = this.stallFall = this.forceSink = 0;
    this.forceLanding = false;
    // fly2: 상승 기류 세기(0~1)·기류가 밀어 올리는 속도, 급강하로 올라간 비행 최고 속도, 부드러운 착지 가속 남은 시간, 마지막 비행 착지 기록
    this.thermalK = this.thermalUp = this.diveCap = this.landKickT = this.diveK = this.flyAir = 0;
    this.lastFlyLanding = null;
    this.surgeT = this.surgeK = 0; // 배: 물살 가속 남은 시간·세기
    // 배 개편 (boat3 2026-11-15): 물살 레인 세기·남은 시간, 마지막 착수 기록 (카빙은 2026-11-15에 없앰)
    this.flowK = this.flowT = 0;
    this.lastLanding = null;
    this.swellK = null;
  }

  /**
   * 배 물살 가속 (2026-11-10): 부표 게이트·급류(seaGates.js)가 부름. sec초 동안 세기 k만큼 (modes.boat.surge)
   *   이미 더 센 가속 중이면 시간만 늘림
   */
  boatSurge(sec, k = 1) {
    if (!(sec > 0)) return;
    this.surgeK = this.surgeT > 0 ? Math.max(this.surgeK, k) : k;
    this.surgeT = Math.max(this.surgeT || 0, sec);
  }

  /**
   * 물살 레인 (boat3 2026-11-15): seaGates.js가 매 물리 스텝 '이 배가 물살 안에 있다'고 알려 줌 (k = 레인 세기, 0이면 없음)
   *   물이 배를 밀어 줌 = 최고 속도·추진력이 올라감 (modes.boat.current × currentGain). 0.1초 안에 다시 안 부르면 꺼짐
   */
  boatFlow(k) {
    if (!(k > 0)) return;
    this.flowK = k;
    this.flowT = 0.1;
  }

  /** 월드 좌표 (x, z)에 yaw 방향(라디안, 0 = +z)으로 차를 놓습니다. (테스트 맵의 자유 공간용) */
  placeAtPos(x, z, yaw) {
    this.placeAt(0, 0);
    this.pos.set(x, 0, z);
    const hit = this.track.castRay(new THREE.Vector3(x, 30, z), DOWN, 60);
    this.pos.y = hit ? hit.point.y : 0;
    this.surface = hit ? hit.surface : 'ground';
    this.magnet = this.surface === 'magnet';
    this.fwd.set(Math.sin(yaw), 0, Math.cos(yaw));
    this.safeSpots = [];
    this.safeClock = 0;
  }

  /** 마지막으로 안전했던 도로로 되돌리기 */
  respawn() {
    if (this.track.arena && this.safeSpots && this.safeSpots.length) {
      // 자유 공간: 1~1.5초 전에 서 있던 평지로
      const s = this.safeSpots[Math.max(0, this.safeSpots.length - 3)];
      this.placeAtPos(s.x, s.z, s.yaw);
    } else if (this.track.arena) {
      const sp = this.track.spawn;
      this.placeAtPos(sp.x, sp.z, sp.yaw);
    } else {
      this.respawnOnRoad();
    }
    this.events.push('respawn');
  }

  /**
   * 코스 위로 복귀 (2026-11-10 고침: 복귀하면 차 머리가 앞 코너와 안 맞던 문제)
   *   1) 자리: 마지막 안전 지점 30 m 뒤. 루프·자석 도로·튜브·점프 근처면 그 구간을 피함
   *      (이미 구간을 지나왔으면 구간이 끝난 바로 뒤로, 아니면 구간 앞으로)
   *   2) 옆 위치: 레이싱 라인 위 (연석에는 안 올라가게 도로 안쪽으로 줄임)
   *   3) 방향: 0.5초쯤 앞 레이싱 라인 점을 바라봄 → 앞 코너 쪽으로 이미 살짝 돌아가 있음
   *      차의 위(up) = 바닥 면 방향, 앞(fwd) = 그 면에 눕힌 방향 (예전엔 위를 늘 하늘로 해서 경사·뱅크에서 기울어 있었음)
   *   4) 속도: 레이싱 라인 속도의 80%로 굴러가며 시작 (예전과 같음)
   */
  /** 슬립스트림·기차·견인·슬링샷·DRS로 올라간 최고 속도 배수 (physics와 봇 목표 속도가 같이 씀; 봇은 noAssist = 마스터 보이지 않는 도움은 빼고, 예전 그대로) */
  aeroTopMul(noAssist = false) {
    const cfg = this.cfg, DR = cfg.draft || {}, TW = cfg.tow || {};
    const drK = Math.min(1, this.draft || 0), adK = noAssist ? 0 : Math.min(1, this.assistDraft || 0), twK = Math.min(1, this.tow || 0);
    const trK = 1 + Math.min(2, this.draftTrain || 0) * (DR.trainGain ?? 0);
    let m = 1;
    const top = Math.max(Math.min(DR.topMax ?? 1, drK * (DR.topGain ?? 0.04) * trK), adK * (DR.assistTopGain ?? 0.04)); // topMax = 기차까지 합친 슬립스트림 최고 속도 상한
    if (top > 0) m *= 1 + top;
    if (twK > 0) m *= 1 + (TW.topGain ?? 0) * twK;
    if (this.slingT > 0) m *= 1 + (DR.slingTop ?? 0.06);
    if (this.drs > 0) m *= 1 + (cfg.drs?.topGain ?? 0.04) * Math.min(1, this.drs);
    return this.rush ? this.rush.top(m, this.itemBoostT > 0 ? cfg.items?.boostTop ?? 1.22 : 1) : m; // 러시 게이지 (rush.js)
  }
  /** 지금 공기 저항 배수 (슬립스트림·기차·견인·DRS; 물리 step의 draftK와 같은 식). 봇 제동 계산용 (mastoff 2026-11-24) */
  dragMul() {
    const cfg = this.cfg, DR = cfg.draft || {}, TW = cfg.tow || {};
    const drK = Math.min(1, this.draft || 0), adK = Math.min(1, this.assistDraft || 0), twK = Math.min(1, this.tow || 0);
    const trK = 1 + Math.min(2, this.draftTrain || 0) * (DR.trainGain ?? 0);
    const drsK = this.drs > 0 ? 1 - (cfg.drs?.dragCut ?? 0.25) * Math.min(1, this.drs) : 1;
    return (1 - Math.min(0.75, Math.max(drK * (DR.dragCut ?? 0.3) * trK, adK * (DR.assistDragCut ?? 0.3)))) * (twK > 0 ? 1 - (TW.dragCut ?? 0) * twK : 1) * drsK;
  }

  respawnOnRoad() {
    const tr = this.track, S = tr.samples, M = S.length - 1, ds = tr.length / M;
    const line = tr.racingLine;
    const bad = respawnMask(tr);
    const wrap = (i) => ((i % M) + M) % M;
    const iSafe = wrap(Math.round(this.lastSafeT * M));
    let iPick = wrap(iSafe - Math.round(30 / ds));
    if (bad[iPick]) {
      // 마지막 안전 지점까지 앞으로 가며 처음 나오는 안전한 곳 (구간을 이미 지나온 경우)
      let found = -1;
      for (let k = 1, n = wrap(iSafe - iPick); k <= n; k++)
        if (!bad[wrap(iPick + k)]) {
          found = wrap(iPick + k);
          break;
        }
      // 없으면 뒤로 가며 구간 앞의 안전한 곳
      if (found < 0)
        for (let k = 1; k < M; k++)
          if (!bad[wrap(iPick - k)]) {
            found = wrap(iPick - k);
            break;
          }
      if (found >= 0) iPick = found;
    }
    const HW = tr.width / 2;
    const offAt = (i) => (line && line.offset ? THREE.MathUtils.clamp(line.offset[i % line.N] || 0, -(HW - 1.6), HW - 1.6) : 0);
    // 바닥이 없거나(끊긴 곳)·점프대·용암·자석이면 20 m씩 더 뒤로 (최대 6번)
    for (let tryN = 0; tryN < 6; tryN++) {
      this.placeAt(iPick / M, offAt(iPick));
      const ok = this.surface !== 'ramp' && this.surface !== 'lava' && this.surface !== 'magnet' && this.track.castRay(_v.copy(this.pos).addScaledVector(WORLD_UP, 1.5), DOWN, 3);
      if (ok) break;
      iPick = wrap(iPick - Math.round(20 / ds));
    }
    // 바닥 면 방향으로 차 세우기
    const ground = this.track.castRay(new THREE.Vector3().copy(this.pos).addScaledVector(WORLD_UP, 1.5), DOWN, 3);
    if (ground && ground.normal.y > 0.6) this.up.copy(ground.normal);
    // 굴러가는 출발 속도 (레이싱 라인 속도의 80%, 예전과 같음)
    const v = line ? 0.8 * this.lineSpeed(iPick % line.N) : 0;
    // 바라볼 곳: 약 0.5초 앞(12~30 m)의 레이싱 라인 점. 그 점이 루프·튜브 안이면 도로 방향 그대로
    const look = Math.round(THREE.MathUtils.clamp(v * 0.5, 12, 30) / ds);
    const j = wrap(iPick + look);
    const dir = new THREE.Vector3();
    if (line && !bad[j]) {
      const sj = S[j];
      dir.copy(sj.pos).addScaledVector(sj.right, offAt(j)).sub(this.pos);
    } else dir.copy(S[iPick].tan3 || S[iPick].tan);
    dir.addScaledVector(this.up, -dir.dot(this.up));
    if (dir.lengthSq() < 1e-6) dir.copy(S[iPick].tan).addScaledVector(this.up, -S[iPick].tan.dot(this.up));
    this.fwd.copy(dir.normalize());
    this.yawRate = 0;
    if (line && this.trackInfo) {
      this.speed = v;
      this.vel.copy(this.fwd).multiplyScalar(v);
      this.fitGear();
      this.spool = 0.7;
    }
  }

  /** 출발 전 공회전: W를 누르고 있으면 회전수가 올라가고, 떼면 내려감 */
  revEngine(dt, throttle) {
    const e = this.cfg.engine;
    this.thr = throttle ? 1 : 0;
    this.rpm = throttle ? Math.min(e.limiter, this.rpm + e.revRise * dt) : Math.max(e.idleRpm, this.rpm - e.revFall * dt);
  }

  /**
   * 빨간불 5개가 꺼지는 순간 (F1식 출발)
   *   W를 미리 누르고 있었으면 = 부정 출발 → 시동이 꺼져 멈춤. 최소 stallTime초 동안, 그리고 W를 한 번 뗐다가 다시 눌러야 출발
   *   불이 꺼진 뒤에 W를 누르면 정상 출발 (빨리 반응하면 perfectReaction → 완벽한 출발 보너스, main.js가 reactionLaunch 호출)
   */
  launch(throttleHeld) {
    const e = this.cfg.engine;
    this.launchSpin = 0;
    if (throttleHeld) {
      this.jumpStall = e.stallTime ?? 1.2;
      this.needRelease = true;
      this.rpm = 0;
      this.thr = 0;
      this.events.push('jumpStart');
    }
  }

  /** 불이 꺼진 뒤 처음 W를 누른 순간: 반응이 빠르면 완벽한 출발 */
  reactionLaunch(reaction) {
    const e = this.cfg.engine;
    if (reaction <= (e.perfectReaction ?? 0.3)) {
      this.launchTime = e.launchTime;
      this.events.push('perfectLaunch');
    }
  }

  /** 부정 출발로 시동이 꺼져 있는지 */
  get stalled() {
    return this.jumpStall > 0 || this.needRelease;
  }

  /** 페달과 핸들: 키보드는 0/1이지만 실제 값은 서서히 따라감 */
  updatePedals(dt, c) {
    const ic = this.cfg.input;
    this.thr = approach(this.thr, c.throttle, c.throttle > this.thr ? ic.throttleRise : ic.throttleFall, dt);
    this.brk = approach(this.brk, c.brake, c.brake > this.brk ? ic.brakeRise : ic.brakeFall, dt);
    // 같은 방향으로 더 꺾을 때는 천천히, 풀거나 반대로 꺾을 때는 빠르게 (빠를수록 더 천천히 꺾임)
    const more = c.steer !== 0 && Math.sign(c.steer) === Math.sign(this.steerIn || c.steer) && Math.abs(c.steer) > Math.abs(this.steerIn);
    // (배로 물 위에서는 빨라도 핸들이 느려지지 않음: 부표 게이트 사이를 빠르게 좌우로 누빌 수 있게, 2026-11-10)
    const fast = this.mode === 'boat' && this.surface === 'water' ? 0 : Math.min(1, Math.abs(this.speed) / this.cfg.maxSpeed);
    this.steerIn = approach(this.steerIn, c.steer, more ? ic.steerRise * (1 - (ic.steerRiseHighSpeed ?? 0.35) * fast) : ic.steerReturn, dt);
  }

  /** 주행 모드 바꾸기: 'normal' | 'accel' | 'boat' */
  setMode(mode, quiet = false) {
    if (mode !== 'normal' && !(this.cfg.modes[mode] && typeof this.cfg.modes[mode] === 'object')) return;
    if (mode === this.mode) return;
    this.mode = mode;
    if (!quiet) this.events.push('modeChange');
  }

  /** 기어별 레드라인 속도. 가속 모드는 기어가 길어져 최고 속도가 올라감 */
  gearSpeeds() {
    if (this.mode !== 'accel') return this.cfg.gears;
    return (this._accelGears ||= this.cfg.gears.map((g) => g * this.cfg.modes.accel.gearFactor));
  }

  /** 지금 속도에 맞는 기어로 바로 바꿈 (착지·복귀 직후: 변속을 여러 번 하느라 힘이 끊기지 않게) */
  fitGear() {
    const v = Math.max(0, this.speed), G = this.gearSpeeds(), e = this.cfg.engine;
    const i = G.findIndex((g) => g >= v * 1.15);
    this.gear = i < 0 ? G.length : i + 1;
    this.shiftTimer = 0;
    this.rpm = Math.max(e.idleRpm, Math.min(e.redline, (e.redline * v) / G[this.gear - 1]));
  }

  /** 기어 변속 (자동: 회전수를 보고 알아서, 수동: X 올림 / Z 내림) */
  updateGearbox(dt, c) {
    const e = this.cfg.engine, G = this.gearSpeeds();
    if (this.shiftTimer > 0) this.shiftTimer -= dt;
    if (this.gear < 1) return; // 후진 중
    const rpmIn = (g) => (e.redline * Math.abs(this.speed)) / G[g - 1];
    const shift = (g, time, ev) => {
      this.gear = g;
      this.shiftTimer = time;
      this.events.push(ev);
    };
    if (this.manual) {
      if (c.shiftUp && this.gear < G.length) {
        // 레드라인 근처에서 올리면 "완벽한 변속": 힘이 거의 안 끊기고 살짝 밀어줌
        const perfect = this.grounded && this.rpm >= e.redline * e.perfectShift && this.shiftTimer <= 0;
        shift(this.gear + 1, perfect ? e.perfectShiftTime : e.shiftTime, perfect ? 'perfectShift' : 'shift');
        if (perfect) this.speed += e.perfectShiftKick;
      }
      if (c.shiftDown && this.gear > 1) {
        if (rpmIn(this.gear - 1) > e.limiter * 1.03) this.events.push('overRev'); // 너무 빨라서 내리면 엔진이 터짐
        else shift(this.gear - 1, e.downShiftTime, 'shift');
      }
    } else if (this.shiftTimer <= 0 && this.grounded) {
      if (this.gear < G.length && this.rpm > e.redline * e.autoUp && this.thr > 0.2) shift(this.gear + 1, e.shiftTime, 'shift');
      else if (this.gear > 1 && rpmIn(this.gear) < e.redline * e.autoDown && rpmIn(this.gear - 1) < e.redline * 0.9) shift(this.gear - 1, e.downShiftTime, 'shift');
    }
  }

  /** 아이템에 맞음: 가던 방향 그대로 속도만 k배 (옆으로 밀지 않음 → 낭떠러지에서 안 떨어짐) */
  itemHit(k) {
    this.speed *= k;
    this.vel.multiplyScalar(k);
    this.itemBoostT = 0;
  }

  startBoost(seconds, minSpeedFactor = 1, fromBooster = false) {
    // E 부스터는 booster.enabled, 그 밖의 부스트(패드·고리)는 boostsEnabled로 켜고 끔
    if (!(fromBooster ? this.cfg.booster.enabled ?? true : this.cfg.boostsEnabled)) return;
    this.boostTime = Math.max(this.boostTime, seconds);
    this.speed = Math.max(this.speed, this.cfg.maxSpeed * minSpeedFactor);
    this.events.push('boost');
  }

  /** 부스터: 언제든 무제한. 3초 동안 빨라지고 스파이크 장갑 모습이 됨 (사용 중에 다시 누르면 3초로 다시 채움) */
  useBooster() {
    const b = this.cfg.booster;
    if (b.enabled === false) return;
    if (this.form === 'spike') return; // 부스터를 쓰는 중에는 다시 못 씀 (3초가 끝나거나 S로 끈 뒤에 다시)
    this.events.push('booster');
    this.form = 'spike';
    this.formTime = b.duration;
    this.startBoost(b.duration, b.minSpeedFactor, true);
  }

  /**
   * 그랑프리 가드레일 안쪽에 붙잡아 둠
   *   벽 충돌은 차 가운데에서 쏘는 레이 하나라서, 비스듬히 박으면 차 앞부분이 레일을 1 m 넘게 뚫고 들어갔음
   *   → 차마다 기본 모델에서 읽은 네 귀퉁이(바퀴·앞/뒷날개 포함) 중 하나라도 레일 선을 넘으면 그만큼 안쪽으로 밀고, 바깥으로 가는 속도는 없앰
   */
  keepInsideRail() {
    // 공중/비행 중에도 물리 시계에 맞춰 가속 외형 진행도를 갱신한다.
    const box = this.hitbox;
    constrainHitbox(this);
    const ti = this.trackInfo;
    if (!this.track.railLimit || !this.grounded || this.flying || !ti) return;
    const lim = this.track.railLimit(ti);
    if (lim == null) return;
    const s = ti.sample, sg = Math.sign(ti.lateral) || 1;
    if (Math.abs(ti.lateral) > lim + 1 || Math.abs(this.pos.y - s.pos.y) > 4) return; // 이미 훨씬 바깥(다른 도로 등)은 건드리지 않음
    const side = _v1.crossVectors(this.fwd, this.up).normalize();
    const outX = s.right.x * sg, outZ = s.right.z * sg;
    // 귀퉁이가 바깥쪽으로 얼마나 나가 있는지 (차 가운데 기준)
    const fo = this.fwd.x * outX + this.fwd.z * outZ, so = side.x * outX + side.z * outZ;
    const reach = Math.max(box.front * fo, -box.back * fo) + Math.abs(so) * box.half;
    const excess = Math.abs(ti.lateral) + reach - (lim - 0.05);
    if (excess <= 0) return;
    this.pos.x -= outX * excess;
    this.pos.z -= outZ * excess;
    const out = _v2.set(outX, 0, outZ);
    const v = this.moveDir.multiplyScalar(this.speed);
    const vn = v.dot(out);
    if (vn > 0) {
      v.addScaledVector(out, -vn);
      this.slowWallImpact(v, vn);
      if (vn > 8) this.events.push('bump');
      this.setVelocityOnSurface(v, Math.PI / 2);
      this.afterImpact(-vn, out.clone().negate());
      this.moveDirTo(this.vel).multiplyScalar(this.speed);
    }
  }

  /** 부스트(부스터 E·부스트 패드) 즉시 끄기 */
  cancelBoost() {
    if (this.boostTime <= 0 && this.form !== 'spike') return;
    this.boostTime = 0;
    if (this.form === 'spike') {
      this.form = null;
      this.formTime = 0;
      this.events.push('boosterEnd');
    }
    this.events.push('boostCancel');
  }

  /** (예전 에너지 큐브용) 이제 게이지가 없어서 아무 일도 하지 않음 */
  addCharge() {}

  /** 벽의 안쪽 속도만 없앤 뒤 호출. 핸들·요 속도·머리 방향은 그대로 둔다. */
  slowWallImpact(tangent, vn) {
    // Static contact only: reduce speed without changing heading or yaw.
    const speed = tangent.length();
    const loss = Math.abs(vn) * (this.cfg.impact?.wallImpact ?? 0);
    if (speed > 1e-8) tangent.multiplyScalar(Math.max(0, speed - loss) / speed);
  }

  afterImpact(vn, normal = null) {
    const I = this.cfg.impact;
    if (!I || this.flying) return;
    this.hitTurn = 0;
    this._impactGrip = true;
    if (normal) {
      (this._wallNormal || (this._wallNormal = new THREE.Vector3())).copy(normal);
      // 도로 접평면의 법선: 뱅크에서도 바닥에 붙은 속도만 제한한다.
      this._wallNormal.addScaledVector(this.up, -this._wallNormal.dot(this.up)).normalize();
      this._wallAt = this.simT;
      // steerlock: 벽에서 살짝 떨어져도(wallSliding 해제) 머리를 맞추는 동안 쓸 벽 방향
      (this._recoverN || (this._recoverN = new THREE.Vector3())).copy(this._wallNormal);
      this._recoverOn = true;
    }
    // 충돌로 생긴 큰 slip이 타이어의 꼬리 회전으로 바뀌는 것만 막는다.
    this.hitT = Math.max(this.hitT, I.recover ?? 0.7);
  }

  /** 방금 닿은 벽이 여전히 차 옆에 있는가. 벽 끝/핸들로 빠져나오면 해제한다. */
  wallSliding() {
    const n = this._wallNormal;
    if (!n || !this.grounded || this.flying) return false;
    const box = this.hitbox, gap = this.cfg.impact?.wallClearance ?? 0.18;
    const side = _wallSide.crossVectors(this.up, this.fwd).normalize();
    const along = -n.dot(this.fwd), across = -n.dot(side);
    const reach = Math.max(box.front * along, -box.back * along) + box.half * Math.abs(across);
    const hit = this.track.castRay(_org.copy(this.pos).addScaledVector(this.up, 0.6), _dir.copy(n).negate(), reach + gap);
    let near = hit && hit.normal.dot(n) > 0.7;
    const ti = this.trackInfo, lim = ti && this.track.railLimit?.(ti);
    if (!near && lim != null) {
      const sg = Math.sign(ti.lateral) || 1, r = ti.sample.right;
      const fo = this.fwd.dot(r) * sg, so = side.dot(r) * sg;
      const railReach = Math.max(box.front * fo, -box.back * fo) + box.half * Math.abs(so);
      near = -(r.x * n.x + r.z * n.z) * sg > 0.7 && Math.abs(this.pos.y - ti.sample.pos.y) < 4 && Math.abs(ti.lateral) + railReach > lim - gap;
    }
    if (near || this.simT - this._wallAt < 0.04) {
      this.hitT = Math.max(this.hitT, this.cfg.impact?.recover ?? 0.7);
      return true;
    }
    this._wallNormal = null;
    return false;
  }

  /**
   * 건물, 나무, 바리케이드 같은 물체에 부딪혔을 때 밀어내기.
   * normal: 물체에서 차 쪽을 향하는 수평 방향, depth: 겹친 깊이
   */
  applyPush(normal, depth) {
    this.pos.addScaledVector(normal, depth);
    const v = this.vel.clone();
    const vn = v.dot(normal);
    if (vn >= 0) return;
    v.addScaledVector(normal, -vn);
    if (vn < -8) this.events.push('bump');
    if (this.grounded) {
      this.setVelocityOnSurface(v, Math.PI / 2);
      this.afterImpact(vn, normal);
      this.vel.copy(this.moveDir).multiplyScalar(this.speed);
    } else {
      this.vel.copy(v);
    }
  }

  leaveGround(vel) {
    this.vel.copy(vel);
    this.grounded = false;
    this.airTime = 0;
  }

  /** 새 바닥 방향에 맞춰 차의 방향을 최소한으로 돌림 */
  alignTo(normal) {
    _q.setFromUnitVectors(this.up, normal);
    this.fwd.applyQuaternion(_q);
    this.up.copy(normal);
    this.fwd.addScaledVector(this.up, -this.fwd.dot(this.up)).normalize();
  }

  /** 3D 속도를 바닥 위의 speed와 slip으로 바꿈 */
  setVelocityOnSurface(v, maxSlip = 1.2) {
    const tangential = v.clone().addScaledVector(this.up, -v.dot(this.up));
    const s = tangential.length();
    if (s < 1e-4) {
      this.speed = 0;
      this.slip = 0;
      return;
    }
    tangential.divideScalar(s);
    let a = signedAngle(this.fwd, tangential, this.up);
    if (Math.abs(a) > Math.PI / 2) {
      // 뒤로 움직이는 중
      this.speed = -s;
      a = Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI));
    } else this.speed = s;
    this.slip = THREE.MathUtils.clamp(a, -maxSlip, maxSlip);
  }

  /**
   * @param {number} dt
   * @param {import('./input.js').ControlState} c
   */
  update(dt, c) {
    this.simT += dt;
    this.trackInfo = this.track.nearest(this.pos);
    this.keepInsideRail();

    if (this.form) {
      this.formTime -= dt;
      if (this.formTime <= 0) {
        this.form = null;
        this.formTime = 0;
        this.events.push('boosterEnd');
      }
    }
    if (c.booster) this.useBooster();
    // 앞으로 가는 중에 S(브레이크) → 부스터·부스트 패드 효과를 바로 끄고 평소처럼 감속
    if (c.brake > 0.2 && !c.booster && this.speed > 0.5 && (this.cfg.booster.cancelOnBrake ?? true)) this.cancelBoost();
    if (c.mode && this.cfg.modes.manualSelect) this.setMode(c.mode); // 지금은 자동 전환만 (manualSelect false)
    // 부정 출발: 시동 꺼짐 → W를 계속 누르고 있으면 그대로 서 있음
    if (this.jumpStall > 0) this.jumpStall -= dt;
    if (this.needRelease && !(c.throttle > 0)) this.needRelease = false;
    if (this.stalled) {
      c = { ...c, throttle: 0 };
      this.rpm = 0;
    }
    if (this.rush) this.rush.input(c);
    this.updatePedals(dt, c);
    this.updateGearbox(dt, c);
    if (this.launchTime > 0) this.launchTime -= dt;
    if (this.launchSpin > 0) this.launchSpin -= dt;
    if (this.hitT > 0) this.hitT -= dt;

    if (this.drivingFeel === 'new') this.feel2Beta = this.feel2Delta = 0;
    if (this.grounded) this.updateGround(dt, c);
    else this.updateAir(dt, c);

    if (this.boostTime > 0) this.boostTime -= dt;
    if (this.itemBoostT > 0) this.itemBoostT -= dt;
    if (this.slingT > 0) this.slingT -= dt;
    if (this.landKickT > 0) this.landKickT -= dt;
    if (this.itemSlowT > 0) this.itemSlowT -= dt;
    if (this.pos.y < -30 || (!this.grounded && this.airTime > 8)) this.respawn();

    // 차가 받는 가속 (옆·앞뒤): 차체 기울기·숙임 연출용. 복귀·착지 같은 순간 이동은 잘라 냄
    const pv = this._pv || (this._pv = this.vel.clone());
    if (dt > 0) {
      const ax = (this.vel.x - pv.x) / dt, ay = (this.vel.y - pv.y) / dt, az = (this.vel.z - pv.z) / dt;
      const r = this.right, onG = this.grounded && !this.flying;
      const lat = onG ? THREE.MathUtils.clamp(ax * r.x + ay * r.y + az * r.z, -40, 40) : 0;
      const lon = onG ? THREE.MathUtils.clamp(ax * this.fwd.x + ay * this.fwd.y + az * this.fwd.z, -45, 30) : 0;
      const k = 1 - Math.exp(-dt / 0.09);
      this.latG += (lat - this.latG) * k;
      this.lonG += (lon - this.lonG) * k;
    }
    pv.copy(this.vel);
    if (!this.grounded || this.flying || this.surface === 'water') this.tyreSlip = 0;

    this.forwardSpeed = this.speed;
    this.steerVisual = this.steerIn;
  }

  /**
   * nospin: 이 차가 스핀 없이 버틸 수 있는 최대 미끄럼각 (rad). tire.slipMax가 있으면 그 값,
   * 없으면 차 성격(tire.tuckMax = 파워·리프트오프로 꼬리가 흐르는 각도) + nospin.slipMargin, [slipMin, slipMaxCap] 안
   *   → 꼬리가 가벼운 차(머슬·버기·GT)는 조금 더 흐르고(약 23°), 안정한 차(프로토·카트)는 덜(약 14°)
   */
  spinSlipMax() {
    const t = this.cfg.tire, N = this.cfg.nospin || {};
    if (t.slipMax != null) return t.slipMax;
    return THREE.MathUtils.clamp((t.tuckMax ?? 0.2) + (N.slipMargin ?? 0.1), N.slipMin ?? 0.25, N.slipMaxCap ?? 0.42);
  }

  // main.js가 플레이어 인스턴스에만 켠다. 특수 도로·충돌 회복은 기존 경로.
  feel2Allowed() {
    if (this.drivingFeel !== 'new' || !this.cfg.feel2 || !this.grounded || this.magnet || this.form || this.hitT > 0 || this._impactGrip || this.wallSliding()) return false;
    if (this.mode !== 'normal' && this.mode !== 'accel') return false;
    const n = this.trackInfo, s = n?.sample, i = n?.index;
    return this.up.y > 0.8 && !s?.roll && !s?.magnet && !s?.gap && !(this.track.tubeK?.[i] > 0) && !respawnMask(this.track)[i];
  }

  // 속도별 조향비는 기존 코너 성능에 맞춤. 차 길이 약 65%를 축간거리로 쓴다.
  // yaw = v/L * tan(delta) * cos(beta), beta = atan(lr/L * tan(delta)).
  feel2Turn(dt, want, v, f, rubExit) {
    const F = this.cfg.feel2;
    if (!this._feel2Wheelbase) {
      const b = this.hitbox;
      this._feel2Wheelbase = Math.max(1.2, (b.front + b.back) * F.wheelbaseRatio);
    }
    const L = this._feel2Wheelbase;
    const signedV = Math.max(0.5, v) * Math.sign(f || 1);
    const delta = Math.atan(want * L / signedV);
    const beta = Math.atan(F.rearFraction * Math.tan(delta));
    const target = v / L * Math.sign(f || 1) * Math.tan(delta) * Math.cos(beta);
    const fast = THREE.MathUtils.clamp(v / this.cfg.maxSpeed, 0, 1);
    const tau = rubExit ? RUB_YAW_TAU : THREE.MathUtils.lerp(F.yawLow, F.yawHigh, fast);
    this.yawRate += (target - this.yawRate) * (1 - Math.exp(-dt / tau));
    this.feel2Delta = delta;
    // 저속에서는 뒷바퀴 쪽 회전축. 고속에서는 각도가 작아져 자연 미끄러짐을 남긴다.
    this.feel2Beta = -Math.atan(F.rearFraction * L * this.yawRate / (Math.max(2, Math.abs(f)) * Math.sign(f || 1))) * F.pivotGain;
    return this.yawRate;
  }

  updateGround(dt, c) {
    const cfg = this.cfg;
    const wallSlide = this.wallSliding();
    const departN = WALL_STEER && this._recoverOn ? this._recoverN : null;
    const departTi = this.trackInfo;
    const departLim = departTi && this.track.railLimit?.(departTi);
    const departSide = departTi ? Math.sign(departTi.lateral) * this.fwd.dot(departTi.sample.right) : 0;
    const departBox = this.hitbox;
    const departReach = Math.max(departBox.front * departSide, -departBox.back * departSide) +
      departBox.half * Math.abs(this.right.dot(departTi?.sample.right || this.right));
    const departNear = !!departN && (wallSlide || (departLim != null && this.hitT > 0 &&
      Math.abs(this.pos.y - departTi.sample.pos.y) < 4 &&
      Math.abs(departTi.lateral) + departReach > departLim - 0.8 &&
      -Math.sign(departTi.lateral) * departTi.sample.right.dot(departN) > 0.7));
    const departing = departNear && this.steerIn * this.right.dot(departN) > 0;

    // 벽이 끝나도 충돌로 생긴 옆 미끄럼이 가라앉기 전에는 꼬리 회전을 다시 켜지 않는다.
    if (this._impactGrip) {
      if (!wallSlide && !departing && Math.abs(this.slip) < 0.12) this._impactGrip = this._recoverOn = false;
      else this.hitT = Math.max(this.hitT, dt * 2);
    }
    const spike = this.form === 'spike';
    let f = this.speed;
    // 비행 모드: 충분히 빠를 때 Space로 이륙
    if (this.mode === 'fly' && c.climb && this.up.y > 0.7 && f >= cfg.modes.fly.takeoffSpeed && this.surface !== 'water' && this.flightAllowed()) {
      this.takeOff();
      return;
    }
    // 배 모드로 물 위: 엔진·타이어 대신 배처럼 움직임 (아래 이동·바닥 찾기는 같이 씀)
    motion: {
    if (this.mode === 'boat' && this.surface === 'water') {
      this.boatMotion(dt, c);
      f = this.speed;
      break motion;
    }
    const boosting = this.boostTime > 0;
    const M = cfg.modes;
    const accel = this.mode === 'accel', boatOnLand = this.mode === 'boat';
    let maxSpeed = cfg.maxSpeed * (boosting ? cfg.boost.speedFactor : 1) * (spike ? cfg.booster.speedFactor : 1);
    // 잔디: 차가 걸친 만큼 서서히 느려짐 (두 바퀴만 빠지면 조금, 완전히 나가면 많이). 포장 갓길은 덜 느려짐
    const offK = spike ? 0 : this.offK;
    const offSpeed = this.runoff ? cfg.offroad.runoffSpeedFactor ?? 0.85 : cfg.offroad.maxSpeedFactor;
    if (!boosting) maxSpeed *= 1 - (1 - offSpeed) * offK;
    if (accel) maxSpeed *= M.accel.speedFactor;
    if (boatOnLand && !boosting) maxSpeed *= M.boat.landSpeedFactor; // 배 바닥이 땅에 끌림
    // 활주로(비행 모드로 땅을 달리는 중): 비행 최고 속도까지 빠르게 줄임 (가속 모드로 너무 빨리 들어오면 이륙 뒤 고리 쪽으로 못 돎)
    // (착륙한 뒤 활주로 밖에서는 안 줄임: 착륙장에서 비행 최고 속도로 확 깎이지 않게)
    const flyGround = this.mode === 'fly' && M.fly && this.rwZoneLast > 0;
    // 슬립스트림: 최고 속도도 (추월 가능). 봇 따라잡기의 보이지 않는 슬립스트림(assistDraft)은 예전 세기 그대로, 둘 중 큰 쪽만
    //   견인(tow)·슬링샷(slingT)은 따로 곱함 (raceSystem이 넣어 줌, data/car.json draft·tow)
    const DR = cfg.draft || {}, TW = cfg.tow || {};
    const drK = Math.min(1, this.draft || 0), adK = Math.min(1, this.assistDraft || 0), twK = Math.min(1, this.tow || 0);
    if (!flyGround) maxSpeed *= this.aeroTopMul();
    // 아이템전: 부스터 = 최고 속도 ↑, 전기 충격 = 최고 속도 ↓ (items.js가 시간을 넣음)
    const IT = cfg.items || {};
    if (this.itemBoostT > 0 && !flyGround) maxSpeed *= IT.boostTop ?? 1.22;
    if (this.itemSlowT > 0) maxSpeed *= IT.shockTop ?? 0.75;
    // fly2 부드러운 착지 가속: 잠깐 최고 속도 +kickTop (급강하로 얻은 속도를 조금 더 오래 지킴)
    const FLK = this.landKickT > 0 && M.fly && M.fly.flare ? M.fly.flare : null;
    if (FLK && !flyGround) maxSpeed *= 1 + (FLK.kickTop ?? 0.05) * Math.min(1, this.landKickT / 0.3);
    if (flyGround) maxSpeed = Math.min(maxSpeed, M.fly.maxSpeed);
    const e = cfg.engine, G = this.gearSpeeds(), tire = cfg.tire;
    const v = Math.abs(f);

    // 타이어 한계: 다운포스(빠를수록 ↑), 노면(잔디 ↓, 스파이크 ↑), 무게 이동에 따라 달라짐
    const df = cfg.aero.downforce * Math.min(1.6, (v / cfg.maxSpeed) ** 2);
    const offGrip = this.runoff ? 0.9 : cfg.offroad.gripFactor;
    let surfGrip = (1 - (1 - offGrip) * offK) * (1 - (cfg.kerb?.gripLoss ?? 0) * this.kerbK);
    if (spike) surfGrip *= cfg.booster.gripFactor;
    if (accel) surfGrip *= M.accel.gripFactor; // 힘이 세진 만큼 타이어가 버거움
    if (boatOnLand) surfGrip *= M.boat.landGrip;
    const launchK = this.launchTime > 0 ? 1.5 : 1;
    // 구동 방식 (2026-11-10, 차마다 손맛): cfg.drivetrain
    //   'rwd' 뒷바퀴 굴림(기본): 가속하면 무게가 뒤로 쏠려 출발 접지↑, 바퀴가 헛돌면 꼬리가 미끄러짐(파워 오버스티어)
    //   'fwd' 앞바퀴 굴림: 가속하면 앞이 가벼워져 출발 접지↓, 헛돌면 앞이 밀림(언더스티어), 꼬리는 안정
    //   'awd' 네 바퀴 굴림: 출발 접지 ×awdTraction, 헛돌아도 앞뒤가 반씩만 흔들림
    const drv = cfg.drivetrain || 'rwd';
    const loadT = drv === 'fwd' ? 1 - tire.loadShift * this.load : drv === 'awd' ? 1 + 0.4 * tire.loadShift * this.load : 1 + tire.loadShift * this.load;
    const drvK = drv === 'awd' ? tire.awdTraction ?? 1.12 : 1;
    const tractionLimit = tire.traction * (1 + df) * loadT * drvK * surfGrip * launchK * (this.tyreTractionGrip ?? 1);
    const rearSpinK = drv === 'fwd' ? 0 : drv === 'awd' ? 0.5 : 1; // 헛돌 때 뒤가 약해지는 비율
    const frontSpinK = drv === 'fwd' ? 0.8 : drv === 'awd' ? 0.3 : 0; // 헛돌 때 앞이 밀리는 비율
    const brakeLimit = tire.brakeGrip * (1 + df) * surfGrip * (this.tyreBrakeGrip ?? 1);

    // --- 엔진 → 바퀴 (drive), 브레이크·저항 (dec) ---
    let drive = 0, dec = 0, brakeOver = 0;
    this.wheelspin = 0;
    this.limiter = false;
    const reverse = f < -0.5 || (f <= 0.5 && c.brake > 0 && !c.throttle);
    if (reverse) {
      this.gear = -1;
      if (c.brake && f > -cfg.maxReverse) drive -= cfg.reverseAccel * this.brk;
      if (this.thr > 0 && f < 0) dec += Math.min(cfg.brake, brakeLimit) * this.thr; // 후진 중 W = 브레이크
      this.rpm = e.idleRpm + (e.redline * 0.55 - e.idleRpm) * Math.min(1, v / cfg.maxReverse);
    } else {
      if (this.gear < 1) this.gear = 1;
      const g = this.gear;
      // towtop (2026-11-16): 견인·슬립스트림·DRS·아이템 부스터로 최고 속도가 오른 만큼 마지막 기어 회전수 한계도 같은 비율로 → 차마다 비례해서 빨라짐
      //   (예전엔 기어 설정이 같은 차들이 모두 마지막 기어 리미터 약 290 km/h에서 멈췄음). 견인 등이 없으면 1이라 예전과 같음
      const topBoost = g === G.length ? Math.max(1, this.aeroTopMul() * (this.itemBoostT > 0 ? cfg.items?.boostTop ?? 1.22 : 1)) : 1;
      const wheelRpm = (e.redline * v) / (G[g - 1] * topBoost);
      // 1단 저속에서는 클러치가 미끄러지며 회전수를 유지
      const clutchRpm = g === 1 ? e.idleRpm + (e.launchRpm - e.idleRpm) * this.thr : e.idleRpm;
      const target = Math.min(Math.max(wheelRpm, clutchRpm), e.limiter + 200);
      this.rpm = THREE.MathUtils.lerp(this.rpm, target, 1 - Math.exp(-18 * dt));
      this.limiter = wheelRpm >= e.limiter && !boosting;
      if (this.limiter) this.rpm = e.limiter - Math.random() * 500; // 회전수 한계: 힘이 끊기며 덜덜
      // 터보 (engine.turbo = { share, lag }): 힘의 share 비율이 터보 몫. 밟으면 lag초쯤 걸려 차오르고(터보 랙), 떼면 빨리 빠짐
      //   회전수가 낮으면 덜 참 → 코너에서 너무 떨어뜨리면 탈출이 굼뜸. 계속 밟고 있으면 100%라 속도 계획(lineCarModel)과 같음
      const tb = e.turbo;
      if (tb) {
        const tgt = this.thr * THREE.MathUtils.clamp((this.rpm - e.idleRpm) / (e.redline * 0.72 - e.idleRpm), 0, 1);
        this.spool += (tgt - this.spool) * (1 - Math.exp(-dt / (tgt > this.spool ? tb.lag : tb.lag * 0.35)));
      }
      const turboK = tb ? 1 - tb.share * (1 - this.spool) : 1;
      if (this.shiftTimer <= 0 && wheelRpm < e.limiter && this.thr > 0) {
        const modeK = accel ? M.accel.powerFactor : boatOnLand ? M.boat.landPowerFactor : 1;
        const towP = twK > 0 ? 1 + (TW.powerGain ?? 0) * twK : 1; // 견인: 힘 살짝 ↑ (타이어 한계는 그대로)
        const want = (this.thr * e.power * modeK * torqueAt(e.torque, this.rpm) * launchK * turboK * towP) / G[g - 1];
        if (want > tractionLimit) {
          // 타이어가 버티지 못함 → 바퀴가 헛돌며 힘이 새어 나감
          this.wheelspin = Math.min(1, ((want - tractionLimit) / tractionLimit) * 2.5);
          drive = tractionLimit * (1 - 0.12 * this.wheelspin);
        } else drive = want;
      }
      drive *= this.tyreDriveGrip ?? 1;
      if (this.launchSpin > 0 && this.thr > 0) {
        this.wheelspin = Math.max(this.wheelspin, 0.9);
        drive *= 0.45;
      }
      if (v > 0.5) dec += e.engineBrake * (1 - this.thr) * Math.min(1, this.rpm / e.redline); // 엔진 브레이크
      if (this.brk > 0 && f > 0) {
        dec += Math.min(cfg.brake * this.brk, brakeLimit);
        // 타이어 한계 가까이 밟음 → 바퀴가 잠기기 직전 '끼익' (소리만)
        if (v > 6) brakeOver = THREE.MathUtils.clamp(((cfg.brake * this.brk) / brakeLimit - 0.85) * 2.5, 0, 1);
      }
    }
    // 공기 저항 + 구름 저항. 슬립스트림(앞차 바로 뒤, car.draft 0~1)이면 공기 저항이 draft.dragCut만큼 줄어듦
    //   봇 따라잡기의 보이지 않는 슬립스트림(assistDraft)은 예전 세기(assistDragCut), 진짜 슬립스트림과 겹치면 큰 쪽만. 견인은 따로 곱함
    const trK = 1 + Math.min(2, this.draftTrain || 0) * (DR.trainGain ?? 0); // 슬립스트림 기차
    const drsK = this.drs > 0 ? 1 - (cfg.drs?.dragCut ?? 0.25) * Math.min(1, this.drs) : 1; // DRS
    const draftK = (1 - Math.min(0.75, Math.max(drK * (DR.dragCut ?? 0.3) * trK, adK * (DR.assistDragCut ?? 0.3)))) * (twK > 0 ? 1 - (TW.dragCut ?? 0) * twK : 1) * drsK;
    dec += cfg.aero.drag * v * v * draftK + cfg.aero.rolling;
    f += drive * dt;
    f = Math.sign(f) * Math.max(0, Math.abs(f) - dec * dt); // 저항은 속도를 0까지만 줄임
    // Once per step, including tangent-only contact. Release when steering away.
    if (wallSlide && !departing) f *= Math.exp(-(cfg.impact?.wallRub ?? 0) * dt);
    // 무게 이동: 가속 → 뒤로, 감속 → 앞으로 쏠림
    const accelNow = drive - dec * Math.sign(f || 1);
    this.load = THREE.MathUtils.lerp(this.load, THREE.MathUtils.clamp(accelNow / tire.loadAccel, -1, 1), 1 - Math.exp(-6 * dt));
    // 구동 바퀴가 쓰는 힘의 비율 (0~1): 타이어는 앞뒤로 쓰는 만큼 옆으로 버티는 힘이 줄어듦 (마찰원)
    const powerUse = drive > 0 ? Math.min(1, drive / Math.max(1, tractionLimit)) : 0;
    // 리프트오프: 빠른 코너에서 액셀을 꽉 밟고 있다가(0.6초 이상) 확 떼면 무게가 앞으로 쏠려 뒤가 순간 가벼워짐
    //   (코너 중에 W를 톡톡 끊어 밟는 것으로는 안 생김 → 키보드로 속도 맞추기는 그대로 편함). 0.45초 동안 줄어듦
    // steergrip: 쓰는 비율 = 지금 뒤 접지(다운포스·노면 포함, rearGrip 1.25 기준) 대비 (예전 = tire.lateral 고정값 대비)
    const latUse = THREE.MathUtils.clamp((Math.abs(this.yawRate) * v) / Math.max(1, STEER_OLD ? tire.lateral : (latBase(cfg) * (1 + df) * surfGrip * (tire.rearGrip ?? 1.25)) / 1.25), 0, 1);
    if (this.thr > 0.8) this.thrHeld = (this.thrHeld || 0) + dt;
    else if (this.thr < 0.3) {
      if (this.thrHeld > 0.6 && latUse > 0.5 && v > 15) this.liftKick = 1;
      this.thrHeld = 0;
    }
    this.liftKick = Math.max(0, (this.liftKick || 0) - dt / 0.45);
    this.liftOff = this.liftKick * THREE.MathUtils.clamp((latUse - 0.35) / 0.4, 0, 1);

    if (boosting && f < maxSpeed) f = Math.min(maxSpeed, f + cfg.boost.accel * dt);
    if (this.itemBoostT > 0 && f > -1 && f < maxSpeed) f = Math.min(maxSpeed, f + (IT.boostAccel ?? 16) * dt); // 아이템 부스터: 세게 밀어 줌
    if (this.slingT > 0 && f > 5 && f < maxSpeed && this.thr > 0.3) f = Math.min(maxSpeed, f + (DR.slingAccel ?? 6) * dt); // 슬링샷 (&slip=sling일 때만): 앞차 옆으로 튀어 나감
    // 슬립스트림 끌림 (2026-11-13 슬링샷 대신): 뒤에 붙어 있는 동안 바로 가속 +pullAccel × draft (기차면 더, 최고 속도 안에서)
    if (drK > 0 && DR.pullAccel && f > 5 && f < maxSpeed && this.thr > 0.3) f = Math.min(maxSpeed, f + DR.pullAccel * drK * trK * dt);
    if (this.rush) f = this.rush.shove(f, maxSpeed, dt); // 러시 게이지
    if (FLK && f > 5 && f < maxSpeed && this.thr > 0.3) f = Math.min(maxSpeed, f + (FLK.kickAccel ?? 5) * dt); // fly2 부드러운 착지 가속
    if (f > maxSpeed) f = THREE.MathUtils.lerp(f, maxSpeed, 1 - Math.exp(-(flyGround ? 5 : FLK ? FLK.keepRate ?? 0.8 : 2.5) * dt));
    if (offK > 0) f -= f * cfg.offroad.drag * offK * (this.runoff ? 0.3 : 1) * dt;
    // 일반 경사(자석 도로 아님)에서는 오르막에서 느려지고 내리막에서 빨라짐
    if (!this.magnet) f -= cfg.gravity * this.gravityScale() * this.moveDirTo(_md).y * 0.5 * dt;

    const feel2 = this.feel2Allowed();
    this.feel2Beta = 0;
    // 방향 전환
    const speedK = THREE.MathUtils.clamp(Math.abs(f) / 8, 0, 1);
    const vNow = Math.abs(f);
    // 빠를수록 핸들이 덜 먹음: 끝까지 꺾어도 옆 가속이 steerLat을 넘지 않음 (150 km/h에서 느릴 때의 약 절반)
    // 다운포스가 붙는 고속에서는 조금 더 돌 수 있고(steerLatDownforce), 브레이크로 앞이 눌리면 더 잘 돌고
    // 가속으로 앞이 들리면 덜 돎(steerLatLoad) → "천천히 들어가서 빨리 나오기", 코너 진입 때 브레이크를 살짝 남기기
    // 경사(뱅크) 코너 (2026-11-09): 도로가 도는 쪽으로 기울어 있으면 중력의 도로 방향 성분이 차를 안쪽으로 눌러 줌
    //   → 그만큼 옆 한계(m/s²)가 늘어남. 반대로 기울면 줄어듦 (자석 도로·벽은 제외)
    let bankLat = 0;
    if (cfg.bankGrip && !this.magnet && this.up.y > 0.8 && this.up.y < 0.9995) {
      const downSlopeRight = this.up.y * this.up.dot(this.right) - this.right.y; // 도로 면을 따라 내려가는 방향의 오른쪽 성분 (= sin 기울기, 오른쪽이 낮으면 +)
      const dir = Math.sign(this.steerIn * (f || 1)) || Math.sign(this.yawRate);
      bankLat = 9.81 * downSlopeRight * dir * cfg.bankGrip;
    }
    // brakecorners (2026-11-24): 옆 접지 = tire.lateral × tire.latScale(0.9, 모든 차 같게) — latBase(cfg). &grip=old = 예전(×1)
    const latB = latBase(cfg);
    const lat = Math.max(0.5 * latB, latB * (1 + df) * surfGrip * (this.tyreLateralGrip ?? 1) + bankLat * surfGrip); // 코너링 한계 (m/s², 경사 포함)
    // steergrip: 핸들 끝 = 지금 접지 한계(앞·뒤 중 약한 쪽, 무게 이동 포함, 브레이크 쪽 뒤 감소는 빼고)의 steerGripUse배 (steerLatCap과 같은 식)
    const sLold = cfg.steerLatOld ?? cfg.steerLat;
    const latCap = STEER_OLD ? Math.max(0.5 * sLold, sLold * (1 + (cfg.steerLatDownforce || 0) * df) * (1 - (cfg.steerLatLoad || 0) * this.load) * (this.tyreLateralGrip ?? 1) + bankLat)
      : (cfg.steerGripUse ?? 0.96) * lat * Math.min(1 - (cfg.steerLatLoad || 0) * this.load, tire.rearGrip * (1 + tire.loadShift * steerRearLoad(cfg, this.load)));
    const highK = Math.min(1, latCap / (cfg.steerRate * Math.max(1, vNow)));
    const fastK = THREE.MathUtils.clamp(vNow / cfg.maxSpeed, 0, 1);
    // 뒷바퀴 한계: 브레이크로 앞에 쏠리거나, 바퀴가 헛돌면 뒤가 약해짐
    //   + 파워 오버스티어: 뒷바퀴 굴림이 코너에서 힘을 많이 쓰면(powerUse) 뒤가 옆으로 덜 버팀 (tire.powerSlide)
    //   + 리프트오프 오버스티어: 코너에서 액셀을 확 떼면 잠깐 뒤가 가벼워짐 (tire.liftOff)
    //   (nospin: 아래 조향 한계에도 쓰려고 조향 앞에서 계산, 값은 예전과 같음)
    const powerSlide = (tire.powerSlide ?? 0.3) * rearSpinK * powerUse * powerUse;
    const rearCap = lat * tire.rearGrip * (1 + tire.loadShift * this.load) * (1 - tire.wheelspinSlide * rearSpinK * this.wheelspin) * (1 - (tire.capShare ?? 0.5) * Math.min(0.6, powerSlide + (tire.liftOff ?? 0.4) * this.liftOff));
    const NS = NOSPIN ? cfg.nospin || {} : null;
    const slip0 = this.slip; // nospin: 이 스텝 시작 때 미끄럼각 (이보다, 그리고 한계보다 더 커지는 회전은 막음)
    // 옆 차에서 벗어나려고 깊게 꺾으면 기존 코너 조향이 풀리기를 기다리지 않는다.
    // 접지·미끄럼각 한계와 벽에서의 회복은 그대로 적용한다.
    const rubExit = !wallSlide && !this._impactGrip && f > 12 && this.simT - this._rubAt < 0.22 &&
      Math.abs(c.steer) >= 0.95 && c.steer * (c.steer - this.steerIn) > 0.18 &&
      c.steer * this.right.dot(this._rubNormal) > 0.55;
    const steer = rubExit ? c.steer : this.steerIn;
    let turn;
    this.understeer = 0;
    {
      let want = steer * cfg.steerRate * speedK * highK * Math.sign(f || 1);
      // 앞바퀴 한계: 무게가 뒤로 쏠리면(가속 중) 앞이 가벼워져 덜 돎 → 언더스티어
      //   앞바퀴 굴림(fwd)은 헛돌면 앞이 더 밀림 (frontSpinK)
      //   앞바퀴 굴림은 코너에서 힘을 많이 쓰면 앞이 옆으로 덜 버팀 (tire.powerPush, 토크 언더스티어)
      const powerPush = (tire.powerPush ?? 0.25) * frontSpinK * powerUse * powerUse;
      const yawMax = vNow > 2 ? (lat * (1 - tire.loadShift * this.load) * (1 - tire.wheelspinSlide * frontSpinK * this.wheelspin) * (1 - powerPush)) / vNow : Infinity;
      if (Math.abs(want) > yawMax) {
        this.understeer = Math.min(1, (1 - yawMax / Math.abs(want)) * 1.6);
        want = Math.sign(want) * yawMax;
      }
      // nospin: 핸들로 도는 빠르기 ≤ 지금 뒷바퀴가 따라 돌 수 있는 빠르기 × rearUse (0.97 ≥ steerGripUse 0.96 → 무게 이동만으로는 핸들 한계(latCap)가 먼저라 그대로)
      //   (휠스핀·파워·리프트오프·브레이크로 뒤가 약해져도, 꺾는 만큼은 꼬리가 버틸 수 있는 데까지만 돎 → 핸들만으로는 꼬리가 안 돌아 나감)
      //   보통 땐 rearCap이 핸들 한계(latCap)보다 커서 아무 차이 없음. 사람·봇 같은 규칙
      if (NS && vNow > 2) {
        const rMax = ((NS.rearUse ?? 0.97) * rearCap) / vNow;
        if (Math.abs(want) > rMax) want = Math.sign(want) * rMax;
      }
      // 차체는 무게가 있어서 회전도 서서히 붙음
      // 빠를수록 차체가 묵직하게 늦게 돎
      const yawResp = rubExit ? 1 / RUB_YAW_TAU : tire.yawResponse * (1 - (tire.yawResponseHighSpeed || 0) * fastK);
      if (feel2) turn = this.feel2Turn(dt, want, vNow, f, rubExit);
      else {
        this.yawRate = THREE.MathUtils.lerp(this.yawRate, want, 1 - Math.exp(-yawResp * dt));
        turn = this.yawRate;
      }
    }
    let dYaw = -turn * dt;
    // 벽·레일·물체에 부딪힌 뒤 머리가 진행 방향과 어긋난 채(slip)일 때 그 어긋남을 줄이는 쪽으로 꺾으면(= 벽 반대로 꺾기)
    //   고속 조향 한계 대신 느릴 때의 조향 속도(steerRate × impact.steerRecover × 핸들)까지 머리가 돎.
    //   늘어난 몫은 yawRate에 넣지 않고 slip이 0이 될 때까지만 → 진행 방향과 나란해지면 끝, 넘쳐서 반대로 돌 일 없음(스핀 없음).
    //   핸들을 안 꺾으면 0 (벽이 차를 저절로 돌리지 않음), 사람·봇 같은 규칙.
    // 후진에서는 조향 회전과 타이어가 향하는 진행 방향이 함께 뒤집힌다.
    // 차 머리만 보면, 뒤로 벽에서 나오는 타이어까지 막아 접선에 붙잡아 두게 된다.
    const travelSign = Math.sign(f || 1);
    const steerFix = WALL_STEER && Math.abs(f) > 2 && (this._impactGrip || wallSlide) && Math.abs(this.slip) > 0.01 && this.steerIn * this.slip * travelSign < 0;
    if (steerFix) {
      const rec = (cfg.impact?.steerRecover ?? 1) * cfg.steerRate * speedK * Math.abs(this.steerIn) * dt;
      const room = Math.abs(this.slip) - Math.abs(dYaw);
      const extra = Math.min(Math.max(0, rec - Math.abs(dYaw)), Math.max(0, room));
      if (extra > 0) dYaw += Math.sign(this.slip) * extra;
    }
    // 벽 위에서는 중력 때문에 진행 방향이 점점 아래로 휨 (천장에서는 중력이 수직이라 영향 없음)
    if (this.magnet && this.up.y < 0.9 && f > 5 && !spike) {
      const gT = DOWN.clone().addScaledVector(this.up, -DOWN.dot(this.up)); // 벽면을 따라 아래로
      const side = gT.dot(this.right);
      dYaw -= (cfg.wallGravity * side / f) * dt;
    }
    // 연석 위: 빠를수록 차가 살짝 들썩이며 방향이 미세하게 흔들림
    if (this.kerbK > 0 && vNow > 8 && cfg.kerb) dYaw += (Math.random() - 0.5) * cfg.kerb.jitter * this.kerbK * Math.min(1, vNow / 30) * dt;
    this.fwd.applyAxisAngle(this.up, dYaw);
    this.slip -= dYaw; // 차는 돌았지만 이동 방향은 그대로 → 미끄러짐

    // 접지력: 이동 방향이 차 방향을 따라잡음
    if ((wallSlide && travelSign * this.fwd.dot(this._wallNormal) < -1e-5) || (steerFix && dYaw * this.slip > 0 && this._recoverOn && this._impactGrip && travelSign * this.fwd.dot(this._recoverN) < -1e-5)) {
      // (steerlock) 벽에서 살짝 떨어진 순간에도, 벽 반대로 꺾어 머리를 맞추는 동안은 타이어가 진행 방향을 벽 쪽으로 다시 끌지 않음
      // 전진은 차 앞, 후진은 차 뒤가 벽 안쪽을 향하는 동안 접지력이 이동 방향을 다시 벽 쪽으로 끌지 않게 한다.
      // 위의 조향 회전(dYaw)은 이미 적용됨. 벽 바깥을 향해 꺾으면 즉시 정상 접지로 돌아간다.
    } else {
      let grip = cfg.grip * (1 - 0.4 * offK);
      if (spike) grip *= cfg.booster.gripFactor;
      const natural = (feel2 ? this.slip - this.feel2Beta : this.slip) * (1 - Math.exp(-grip * dt));
      // 뒷바퀴 한계 rearCap (위 조향 앞에서 계산)
      const capStep = vNow > 2 ? (rearCap / vNow) * dt : Infinity;
      if (Math.abs(natural) > capStep) {
        // 뒤가 버티지 못함 → 꼬리가 바깥으로 돌아 차가 더 돌아감 (오버스티어)
        const sgn = Math.sign(this.slip);
        this.slip -= sgn * capStep;
        // swingFade [a, b]: 미끄러짐이 a rad를 넘으면 꼬리가 돌아가는 힘이 줄어 b rad에서 0
        //   (예전엔 미끄러짐이 클수록 더 세게 돌아서, 크게 미끄러지면 스스로 멈추지 못하고 계속 돌았음)
        const sf = tire.swingFade;
        let fade = this.hitT > 0 ? 0 : sf ? THREE.MathUtils.clamp((sf[1] - Math.abs(this.slip)) / (sf[1] - sf[0]), 0, 1) : 1;
        let swingMag = (Math.abs(natural) - capStep) * tire.rearSwing;
        if (NS) {
          // nospin: 꼬리 돌림은 미끄럼 한계(slipMax) 가까이 가면 0으로 줄고, 뒤가 진행 방향을 끌어오는 몫(capStep)의 swingCap배를 못 넘음
          //   → 핸들을 놓으면(회전 0) 미끄럼이 늘 줄어듦 = 스스로 잡힘 (예전엔 고속에서 손을 놓아도 꼬리 돌림이 더 커서 약 37°에 머물렀음)
          const L = this.spinSlipMax();
          fade = Math.min(fade, THREE.MathUtils.clamp((L - Math.abs(this.slip)) / ((NS.fadeZone ?? 0.35) * L), 0, 1));
          swingMag = Math.min(swingMag, (NS.swingCap ?? 0.6) * capStep);
        }
        const swing = -sgn * swingMag * fade;
        this.fwd.applyAxisAngle(this.up, swing);
        this.slip -= swing;
      } else this.slip -= natural;
      // 리프트오프·파워 오버스티어가 눈에 보이게: 뒤가 가벼워진 만큼 꼬리가 바깥으로 돌아 차 머리가 안쪽으로 더 돎
      //   (뒤 접지 한계는 여유가 커서 한계만 줄여서는 거의 안 느껴졌음). 세기 = 도는 속도 × (리프트오프 + 파워) × tire.tuck
      //   → 액셀을 확 떼거나 낮은 단에서 꽉 밟으면 꼬리가 살짝 흐르고 '끼익', 카운터로 잡거나 페달을 부드럽게 쓰면 안 흐름
      if (!(this.hitT > 0) && vNow > 6) {
        // 꼬리가 도는 건 미끄러짐이 tuckMax rad가 될 때까지만 (그 위로는 줄어듦) → 살짝 흐르고 스스로 잡힘, 계속 돌지는 않음
        //   리프트오프는 liftTuck배, tuckMax와 0.2 rad 중 작은 쪽까지 (크게 흐르면 봇·키보드가 못 잡음), 파워는 tuck배, tuckMax까지
        const liftK = Math.min(0.6, (tire.liftOff ?? 0.4) * this.liftOff);
        const sNow = this.slip * Math.sign(this.yawRate);
        const room = (m) => THREE.MathUtils.clamp((m - sNow) / (0.5 * m), 0, 1);
        const tm = tire.tuckMax ?? 0.2;
        const tuck = (liftK * (tire.liftTuck ?? 1.4) * room(Math.min(tm, 0.2)) + Math.min(0.55, powerSlide) * (tire.tuck ?? 1.4) * room(tm)) * this.yawRate;
        if (tuck) {
          const sw = -tuck * dt;
          this.fwd.applyAxisAngle(this.up, sw);
          this.slip -= sw;
        }
      }
      this.slip = THREE.MathUtils.clamp(this.slip, -1.3, 1.3);
    }
    // nospin: 이 스텝의 모든 회전(핸들·꼬리 돌림·파워/리프트오프·연석 흔들림) 뒤 미끄럼각이 한계(slipMax)와 시작 값 중 큰 쪽을 넘으면
    //   넘친 만큼 차 머리를 되돌림 = 차는 한계까지만 돌고 꼬리가 돌아 나가지 않음. 머리를 되돌린 만큼 회전 속도도 줄임(돌지 못한 몫).
    //   충돌로 이미 크게 미끄러진 경우(시작 값 > 한계)는 더 커지지만 않게 (줄어드는 것은 그대로)
    if (NS) {
      // (새 운전 감각 feel2는 저속에서 뒷바퀴 쪽 회전축 몫 feel2Beta를 뺀 미끄럼으로 봄 = 타이어가 실제로 미끄러지는 각)
      const b = feel2 ? this.feel2Beta : 0;
      const lim = Math.max(this.spinSlipMax(), Math.abs(slip0 - b)), a = Math.abs(this.slip - b);
      if (a > lim) {
        const sg = Math.sign(this.slip - b), e = a - lim;
        this.fwd.applyAxisAngle(this.up, sg * e);
        this.slip -= sg * e;
        if (Math.sign(this.yawRate) === sg) this.yawRate = sg * Math.max(0, Math.abs(this.yawRate) - e / dt);
        this.spinGuardT = (this.spinGuardT || 0) + dt; // 시험용: 막은 시간 합
      }
    }
    // spin2: 꼬리 흐름(오버스티어) 상한을 '필요한 만큼'으로. 핸들로 도는 빠르기(yawRate)를 진행 방향이 따라오려면 미끄럼 need가 있으면 되고
    //   (타이어가 진행 방향을 끌어오는 몫 1-exp(-grip·dt) 기준), 그보다 needMul배 + slipExtra(rad) 넘게 커지는 회전은 막음
    //   → 브레이크·액셀 뗌·파워로 뒤가 버거워도 꼬리가 바깥으로 흘러 머리가 휙 돌지 않고, 차는 뒤 타이어가 따라 돌 수 있는 만큼만 돎.
    //   진행 방향이 도는 빠르기(코너링 한계)·브레이크는 그대로 (막은 회전만큼 scrub으로 살짝 감속). 이미 큰 미끄럼(충돌 등)은 더 커지지만 않게 (nospin과 같음). 사람·봇 같은 규칙
    if (SPIN2 && cfg.spin2 && vNow > (cfg.spin2.minSpeed ?? 8)) {
      const S2 = cfg.spin2, b = feel2 ? this.feel2Beta : 0, a = this.slip - b, sg = Math.sign(a);
      const kG = 1 - Math.exp(-cfg.grip * (1 - 0.4 * offK) * (spike ? cfg.booster.gripFactor : 1) * dt);
      const need = Math.sign(this.yawRate) === sg ? (Math.abs(this.yawRate) * dt) / kG : 0;
      const lim = Math.max(Math.min(this.spinSlipMax(), need * (S2.needMul ?? 1.1) + (S2.slipExtra ?? 0.05)), Math.abs(slip0 - b));
      if (Math.abs(a) > lim) {
        const e = Math.abs(a) - lim;
        this.fwd.applyAxisAngle(this.up, sg * e);
        this.slip -= sg * e;
        // 막은 회전만큼 살짝 감속 (자세 제어가 바퀴를 잡아 꼬리를 잡는 느낌): 예전엔 꼬리가 흐르며 옆 미끄럼으로 깎이던 속도를
        //   막은 각 × scrub만큼 → 같은 입력이면 예전처럼 코너 안으로 들어감 (안 깎으면 더 빨라 넓게 밀려 벽에 닿았음)
        f -= f * Math.min(0.02, (S2.scrub ?? 0.6) * e);
        this.spin2T = (this.spin2T || 0) + dt; // 시험용: 막은 시간 합
      }
    }
    // wallstick2: preserve steering away from a wall while the nose realigns.
    // Work in the curved wall's frame: repeated tangent clipping must not reset
    // the driver's departure effort. Free driving and neutral impacts stay unchanged.
    if (departing && Math.abs(f) > 2) {
      const dir = this.moveDir.multiplyScalar(Math.sign(f));
      const vn = dir.dot(departN) * Math.abs(f);
      // Accumulate only the requested lateral acceleration; cap departure angle at 0.12 rad.
      const target = this._departSpeed = Math.min(Math.abs(f) * 0.12 * Math.abs(this.steerIn),
        Math.max(0, this._departSpeed || 0, vn) + Math.min(latCap, lat) * Math.abs(this.steerIn) * dt);
      if (vn < target) {
        const tangent = dir.addScaledVector(departN, -dir.dot(departN)).normalize();
        const angle = Math.asin(THREE.MathUtils.clamp(target / Math.abs(f), -0.95, 0.95));
        tangent.multiplyScalar(Math.cos(angle)).addScaledVector(departN, Math.sin(angle)).multiplyScalar(Math.sign(f));
        this.slip = Math.atan2(this.up.dot(_v.crossVectors(this.fwd, tangent)), this.fwd.dot(tangent));
      }
    } else this._departSpeed = 0;
    this.sliding = THREE.MathUtils.clamp((Math.abs(this.slip) - 0.12) / 0.35, 0, 1);
    {
      // 옆으로 미끄러지면 느려짐 (tire.slipDrag = 예전 drift.slipDrag 값 그대로)
      f -= (wallSlide ? 0 : f) * Math.abs(Math.sin(feel2 ? this.slip - this.feel2Beta : this.slip)) * (tire.slipDrag ?? 0.6) * dt;
    }
    // 타이어 소리 크기 (0~1): 가장 심한 것 하나. 잔디 위에서는 비명 대신 흙 소리(offroadFx)라 줄임
    {
      const sl = Math.max(this.sliding * 0.95, this.understeer * 0.6, this.wheelspin * 0.85, brakeOver * 0.7, this.liftOff * 0.5);
      const slip = sl * (1 - 0.85 * offK) * Math.min(1, vNow / 6) * (this.magnet ? 0.6 : 1);
      if (this.tyreSquealGain > 1) this.tyreWearSlip = slip;
      this.tyreSlip = Math.min(1, slip * (this.tyreSquealGain ?? 1));
    }
    this.speed = f;
    } // motion

    // --- 이동: 앞에 벽이 있는지 확인 ---
    let move = this.moveDirTo(_mv).multiplyScalar(f * dt);
    const dist = move.length();
    if (dist > 1e-6) {
      const origin = _org.copy(this.pos).addScaledVector(this.up, 0.6);
      const direction = _dir.copy(move).divideScalar(dist), box = this.hitbox;
      const side = _wallSide.crossVectors(this.up, this.fwd).normalize();
      // 가운데 레이의 고정 2 m 대신 차 상자가 이 방향으로 뻗은 길이.
      const along = direction.dot(this.fwd), across = direction.dot(side);
      const reach = Math.max(box.front * along, -box.back * along) + box.half * Math.abs(across);
      let wall = this.track.castRay(origin, direction, dist + reach);
      const boatW = this.mode === 'boat' && this.surface === 'water'; // (boat3) 배에게 물(파도 옆면)은 벽이 아님
      if (wall && (wall.normal.dot(this.up) >= 0.5 || (boatW && wall.surface === 'water'))) wall = null;
      // 얇은 기둥·벽 끝이 앞날개 옆을 통과하지 않도록 네 귀퉁이도 이동 거리만큼 검사.
      for (let i = 0; i < 4; i++) {
        _wallCorner.copy(origin).addScaledVector(this.fwd, i < 2 ? box.front : -box.back).addScaledVector(side, i % 2 ? box.half : -box.half);
        const cornerHit = this.track.castRay(_wallCorner, direction, dist + 0.02);
        if (cornerHit && cornerHit.normal.dot(this.up) < 0.5 && !(boatW && cornerHit.surface === 'water') && (!wall || cornerHit.distance < wall.distance)) wall = cornerHit;
      }
      if (wall && wall.normal.dot(this.up) < 0.5) {
        // 너무 가파른 면 = 벽. 들어가는 속도만 없애고 벽을 따라 미끄러짐
        const v = this.moveDir.multiplyScalar(f);
        const vn = v.dot(wall.normal);
        if (vn < 0) {
          v.addScaledVector(wall.normal, -vn);
          this.slowWallImpact(v, vn);
          if (vn < -8) this.events.push('bump');
          this.setVelocityOnSurface(v, Math.PI / 2);
          this.afterImpact(vn, wall.normal);
          move = this.moveDirTo(_mv).multiplyScalar(this.speed * dt);
        }
      }
    }
    const newPos = _np.copy(this.pos).add(move);

    // --- 바닥 찾기 (차 기준 아래 방향으로) ---
    const sticky = this.magnet;
    const probeUp = 1.5;
    const probeDown = sticky ? 2.5 : 0.7;
    const hit = this.track.castRay(_probe.copy(newPos).addScaledVector(this.up, probeUp), _down.copy(this.up).negate(), probeUp + probeDown);
    if (!hit) {
      // 바닥 끝(점프대 끝, 벽 끝)을 벗어남 → 공중으로
      this.pos.copy(newPos);
      const wasWater = this.surface === 'water';
      this.leaveGround(this.moveDir.multiplyScalar(this.speed));
      if (wasWater && this.mode === 'boat') this.swellLaunch();
      return;
    }
    const h = (hit.point.x - newPos.x) * this.up.x + (hit.point.y - newPos.y) * this.up.y + (hit.point.z - newPos.z) * this.up.z;
    if (h > cfg.stepHeight && this.mode === 'boat' && hit.surface === 'water' && this.track.swellAt) {
      // (boat3) 파도 옆면(물)이 앞에 높게 있음: 물이라 부딪혀 튕기지 않고 그 높이 그대로 지나감 (파도가 커지며 옆면이 가팔라짐)
      this.pos.copy(newPos);
      return;
    }
    if (h > cfg.stepHeight) {
      // 너무 높은 턱 → 못 올라감
      this.speed *= -0.3;
      this.events.push('bump');
      return;
    }
    this.pos.copy(hit.point);
    this.alignTo(hit.normal);
    this.surface = hit.surface;
    this.magnet = hit.surface === 'magnet';
    const nowSticky = this.magnet;

    // 벽/천장에 붙어 있으려면 자석 도로 + 최소 속도가 필요
    if (this.up.y < 0.35 && (!nowSticky || Math.abs(this.speed) < cfg.wallMinSpeed)) {
      this.leaveGround(this.moveDir.multiplyScalar(this.speed).addScaledVector(this.up, 2));
      this.events.push('fall');
      return;
    }

    // 노면 효과
    const edge = this.surface === 'ground' && this.track.edgeInfo ? this.track.edgeInfo(this.pos, this.trackInfo) : null;
    if (this.surface === 'water') (this.offK = 1), (this.kerbK = 0), (this.runoff = false);
    else if (edge) (this.offK = edge.off), (this.kerbK = edge.kerb), (this.runoff = edge.runoff);
    else (this.offK = this.surface === 'ground' && !this.track.isOnRoad(this.pos, this.trackInfo) ? 1 : 0), (this.kerbK = 0), (this.runoff = false);
    if (this.magnet) (this.offK = 0), (this.kerbK = 0);
    this.offroad = this.offK > 0.5 && !this.runoff;
    this.checkApex();
    this.checkCorner();
    // 물에 닿으면 자동으로 배 모드 (물에서 나오면 원래 모드로 돌아감)
    if (this.surface === 'water' && this.mode !== 'boat' && this.cfg.modes.boat.autoSwitch) {
      this.autoBoatFrom = this.mode;
      this.setMode('boat');
      this.events.push('autoBoat');
    } else if (this.surface !== 'water' && this.autoBoatFrom && this.mode === 'boat') {
      this.setMode(this.autoBoatFrom);
      this.autoBoatFrom = null;
    }
    if (this.mode !== 'boat') this.autoBoatFrom = null; // 직접 다른 모드를 고르면 자동 복귀 취소
    if (this.surface !== 'water') this.surgeT = this.flowK = this.flowT = 0; // 물살 가속은 물 위에서만
    // 활주로(그랑프리 비행 루트)에 들어서면 자동으로 비행 모드, 내려앉아 활주로 밖이면 원래 모드로
    if (this.track.runway && cfg.modes.fly.autoSwitch) {
      const zone = (this.rwZoneLast = this.runwayZone());
      if (zone === 2 && this.mode !== 'fly' && this.mode !== 'boat') {
        this.autoFlyFrom = this.mode;
        this.setMode('fly');
        this.events.push('autoFly');
      }
      // 비행 구역(활주로 → 고리 → 착륙장) 밖의 땅이면 바로 원래 모드로 (다시 이륙해서 끝까지 날아가는 것 막기)
      if (this.mode === 'fly' && zone === 0 && !this.flightAllowed()) {
        this.setMode(this.autoFlyFrom || 'normal');
        this.autoFlyFrom = null;
      }
      // 활주로 가장자리에서 잠깐 벗어난 것으로는 돌아가지 않게, 0.5초 이상 활주로 밖에서 땅을 달릴 때 원래 모드로
      this.offRunway = zone === 0 && !this.flying ? (this.offRunway || 0) + dt : 0;
      if (this.offRunway > 0.5 && this.autoFlyFrom && this.mode === 'fly') {
        this.setMode(this.autoFlyFrom);
        this.autoFlyFrom = null;
      }
    }
    if (this.mode !== 'fly') this.autoFlyFrom = null;
    // 땅 위: 일반 ↔ 가속 모드를 속도로 자동 전환 (오르는 기준 150, 내리는 기준 135 km/h로 달리해서 들락날락하지 않게)
    //   올라갈 때는 핸들이 거의 곧을 때만 (코너 한가운데서 힘이 갑자기 세지면 밀려 나감)
    //   내려갈 때는 속도만 봄 (예전엔 크게 꺾어도 내려가서 코너마다 1초 간격으로 바뀌었음), 바뀐 뒤 autoHold초는 그대로 유지
    const A = cfg.modes.accel;
    if (this.modeHold > 0) this.modeHold -= dt;
    if (A && A.autoSpeed && this.grounded && !this.autoBoatFrom && !this.autoFlyFrom && (this.mode === 'normal' || this.mode === 'accel') && !(this.modeHold > 0)) {
      const kmh = Math.abs(this.speed) * 3.6;
      const steer = Math.abs(this.steerIn || 0);
      if (this.mode === 'normal' && kmh >= A.autoSpeed && steer < (A.autoSteerMax ?? 0.2)) {
        this.setMode('accel', true);
        this.modeHold = A.autoHold ?? 1.5;
        this.events.push('autoAccel');
      } else if (this.mode === 'accel' && kmh < (A.autoSpeedOff ?? A.autoSpeed - 15)) {
        this.setMode('normal', true);
        this.modeHold = A.autoHold ?? 1.5;
        this.events.push('autoNormal');
      }
    }
    // 물: 배 모드가 아니면 가라앉다가 복귀 (autoSwitch를 끄면)
    if (this.surface === 'water' && this.mode !== 'boat') {
      if (this.sink === 0) this.events.push('splash');
      this.sink = Math.min(1, this.sink + dt / cfg.modes.boat.sinkTime);
      this.speed *= Math.exp(-2.5 * dt);
      if (this.sink >= 1) {
        this.events.push('sink');
        this.respawn();
        return;
      }
    } else this.sink = Math.max(0, this.sink - dt * 3);
    if (this.surface === 'lava' && !spike) {
      this.events.push('lava');
      this.respawn();
      return;
    }
    // 테스트 맵: 평지에 서 있으면 0.5초마다 복귀 지점 기록
    if (this.track.arena && this.up.y > 0.95 && this.surface === 'ground' && this.safeSpots) {
      this.safeClock -= dt;
      if (this.safeClock <= 0) {
        this.safeClock = 0.5;
        this.safeSpots.push({ x: this.pos.x, z: this.pos.z, yaw: this.yaw });
        if (this.safeSpots.length > 6) this.safeSpots.shift();
      }
    }
    // 복귀 지점은 본 도로 위에서만 기록 (지름길 위에서는 t가 정확하지 않음)
    if (this.up.y > 0.95 && this.trackInfo.dist < this.track.width / 2 + 1.6 && this.surface !== 'lava' && this.surface !== 'water' && this.surface !== 'ramp') this.lastSafeT = this.trackInfo.t;
    // 부스트 패드: 올라선 순간에만 발동 (S로 브레이크를 밟고 있으면 발동 안 함)
    const pad = this.track.boostPadAt(this.pos);
    const braking = this.brk > 0.2 && (this.cfg.booster.cancelOnBrake ?? true);
    if (pad && !this.wasOnPad && !braking) this.startBoost(pad.duration, 1.15);
    this.wasOnPad = !!pad;

    this.moveDirTo(this.vel).multiplyScalar(this.speed);
  }

  /**
   * 에이펙스: 코너 안쪽 끝(레이싱 라인이 연석에 붙는 곳)을 빠르게 스치면 성공.
   * 에이펙스 앞뒤 구간을 지나는 동안 가장 안쪽으로 붙은 거리와 속도를 기억했다가, 구간을 벗어날 때 판정
   */
  checkApex() {
    const line = this.track.racingLine, k = this.cfg.kerb;
    if (!line || !k || !this.trackInfo) return;
    if (!line.apexIndex) {
      // 지점 번호 → 에이펙스 (앞뒤 apexWindow m 안)
      line.apexIndex = new Int16Array(line.N).fill(-1);
      const w = Math.max(2, Math.round((k.apexWindow / this.track.length) * line.N));
      line.apexes.forEach((ap, n) => {
        for (let j = -w; j <= w; j++) line.apexIndex[(ap.i + j + line.N) % line.N] = n;
      });
    }
    const n = this.trackInfo.index < line.N ? line.apexIndex[this.trackInfo.index] : -1;
    const w = this.apexWatch;
    if (w && w.n !== n) {
      // 구간을 벗어남 → 판정
      const ap = line.apexes[w.n];
      const need = this.lineSpeed(ap.i);
      if (w.skip) {
        // 비행 모드로 지나감 (활주로 루트 등) → 판정 안 함, 연속 기록도 유지
        this.apexWatch = null;
        return;
      }
      const hwAp = this.track.halfWidthAt ? this.track.halfWidthAt(ap.i) : this.track.width / 2; // 도로 폭이 구간마다 다른 맵 (화산)
      const inside = w.best >= hwAp - k.apexReach; // 차 중심이 도로 끝에서 apexReach m 안 (안쪽 바퀴가 연석 위)
      const fast = w.speed >= need * k.apexSpeedRatio;
      if (inside && fast && w.n !== this.lastApexN) {
        const perfect = w.speed >= need * 0.97;
        this.apexCombo++;
        this.speed += perfect ? k.apexKick * 1.5 : k.apexKick;
        this.lastApexInfo = { perfect, combo: this.apexCombo };
        this.events.push(perfect ? 'apexPerfect' : 'apex');
        this.apexHits.add(w.n);
        this.lastApexN = w.n;
      } else if (w.n !== this.lastApexN) {
        if (this.apexCombo > 0 && inside === false) this.events.push('apexMiss');
        this.apexCombo = 0;
        this.lastApexN = w.n;
      }
      this.apexWatch = null;
    }
    if (n >= 0 && this.grounded) {
      const ap = line.apexes[n];
      const lat = this.trackInfo.lateral * ap.side; // + = 안쪽
      if (!this.apexWatch) this.apexWatch = { n, best: -Infinity, speed: 0, skip: false };
      if (this.mode === 'fly') this.apexWatch.skip = true;
      if (lat > this.apexWatch.best) {
        this.apexWatch.best = lat;
        this.apexWatch.speed = Math.abs(this.speed);
      }
    }
  }

  resetCornerState() {
    this.cornerPrevIdx = null;
    this.cornerStart.clear();
    this.apexHits.clear();
    this.cornerChain = 0;
    this.chainLastK = -1;
    this.exitStat = null;
  }

  /** 코너 정보 (cornerInfo.js). 처음 부를 때 계산 */
  get cornerInfo() {
    const line = this.track.racingLine;
    if (!line) return null;
    if (!this._cornerInfo) {
      this.lineSpeed(0);
      this._cornerInfo = analyzeCorners(line, this._lineProfile, this.track.length, { linkGap: this.cfg.corner?.linkGap });
    }
    return this._cornerInfo;
  }

  /**
   * 코너 탈출 판정: 코너의 탈출 지점을 지날 때
   *   좋은 탈출 = 라인에서 exitTol m 안 + 계획 속도의 exitSpeedRatio 이상 + 잔디 아님
   *   깔끔한 코너 = 에이펙스 성공 + 좋은 탈출 → 작은 가속 보너스(exitKick)
   *   연계 = 이어진 코너(cornerInfo의 linkedPrev)를 연달아 깔끔하게 → 보너스가 chainKick씩 커짐 (chainMax번까지)
   * 들어간 시각(startI)부터 탈출까지 걸린 시간도 재서 lastCornerInfo.time에 넣음 (HUD에서 내 기록과 비교)
   */
  checkCorner() {
    const k = this.cfg.corner;
    if (!k || !k.enabled || !this.trackInfo) return;
    const ci = this.cornerInfo;
    if (!ci || !ci.corners.length) return;
    const N = ci.N, idx = this.trackInfo.index % N;
    const prev = this.cornerPrevIdx;
    this.cornerPrevIdx = idx;
    if (prev == null) return;
    const d = (idx - prev + N) % N;
    if (d === 0 || d > 40) return; // 뒤로 가거나 순간이동(복귀)은 무시
    // 탈출 구간(마지막 에이펙스 ~ 탈출 지점): 브레이크를 밟았는지, 액셀을 얼마나 밟았는지
    // (속도 계획도 감속하는 곳 = 바로 다음 코너 브레이크 구간은 빼고 봄)
    const z = ci.exitZone[idx];
    if (z >= 0 && !this._lineProfile.brake[idx]) {
      const ez = this.exitStat && this.exitStat.k === z ? this.exitStat : (this.exitStat = { k: z, thr: 0, n: 0, brk: 0 });
      ez.thr += this.thr;
      ez.n++;
      ez.brk = Math.max(ez.brk, this.brk);
    }
    for (let s = 1; s <= d; s++) {
      const q = (prev + s) % N;
      const st = ci.startAt.get(q);
      if (st) this.cornerStart.set(st.k, this.simT);
      const c = ci.exitAt.get(q);
      if (c) this.judgeCorner(c, q);
    }
  }

  judgeCorner(c, q) {
    const k = this.cfg.corner, line = this.track.racingLine, ci = this._cornerInfo;
    const t0 = this.cornerStart.get(c.k);
    this.cornerStart.delete(c.k);
    const time = t0 != null && this.simT - t0 < 40 ? this.simT - t0 : null;
    const apexHit = c.apexes.some((a) => this.apexHits.has(a.n));
    for (const a of c.apexes) this.apexHits.delete(a.n);
    const ez = this.exitStat && this.exitStat.k === c.k ? this.exitStat : null;
    this.exitStat = null;
    // 코너 들어가는 걸 못 봤거나(복귀·출발 직후) 비행·배 모드로 지나가면 판정 안 함 (연계 기록은 그대로)
    if (t0 == null || this.mode === 'fly' || this.mode === 'boat' || !this.grounded) return;
    const latErr = Math.abs(this.trackInfo.lateral - line.offset[q]);
    const ratio = Math.abs(this.speed) / Math.max(1, this.lineSpeed(q));
    // 좋은 탈출 = 라인대로 바깥까지 쓰며 나옴 + 에이펙스 뒤로 브레이크 없이 액셀을 밟음 + 속도가 너무 느리지 않음
    const thrAvg = ez && ez.n ? ez.thr / ez.n : 1;
    const noBrake = !ez || ez.brk < 0.3; // 살짝 대는 정도(0.3 미만)는 봐줌
    const goodExit = latErr <= k.exitTol && noBrake && thrAvg >= k.exitThrottle && ratio >= k.exitSpeedRatio && this.offK < 0.5;
    const clean = apexHit && goodExit;
    const nc = ci.corners.length;
    let chain = 0, bonus = 0;
    const broke = !clean && this.cornerChain >= 2;
    if (clean) {
      chain = c.linkedPrev && this.chainLastK === (c.k - 1 + nc) % nc ? this.cornerChain + 1 : 1;
      this.cornerChain = chain;
      this.chainLastK = c.k;
      bonus = k.exitKick + k.chainKick * Math.min(chain - 1, k.chainMax);
    } else {
      this.cornerChain = 0;
      this.chainLastK = -1;
      if (goodExit) bonus = k.exitKick * 0.5;
    }
    if (bonus > 0 && this.speed > 0) this.speed += bonus;
    const next = ci.corners[(c.k + 1) % nc];
    this.lastCornerInfo = { num: c.num, k: c.k, clean, goodExit, apexHit, chain, broke, bonus, latErr, ratio, thrAvg, noBrake, time, nextLinked: next.linkedPrev, nextNum: next.num };
    this.events.push('corner');
  }

  /** 레이싱 라인 지점 i에서 이 차로 낼 수 있는 속도 (m/s). 처음 부를 때 계산 */
  lineSpeed(i) {
    const line = this.track.racingLine;
    if (!line) return this.cfg.maxSpeed;
    if (!this._lineProfile) this._lineProfile = line.profile(lineCarModel(this.cfg));
    return this._lineProfile.speed[i];
  }

  /**
   * 배가 물(파도) 위에서 공중으로 뜬 순간 (boat3 2026-11-15): 파도 경사면이면 뛰어오르는 힘 × modes.boat.swell.launch
   *   그때 파도 높이(0 = 골 ~ 1 = 꼭대기)를 swellK에 적어 둠 (시험·연출용)
   */
  swellLaunch() {
    const SW = this.cfg.modes.boat.swell;
    this.swellK = null;
    if (!SW || !this.track.swellAt) return;
    const sw = this.track.swellAt(this.pos.x, this.pos.z, 2);
    if (!sw) return;
    const wv = sw.wave;
    this.swellK = +((wv.k - wv.hMin) / Math.max(1e-3, wv.hMax - wv.hMin)).toFixed(2);
    if (this.vel.y > 0) this.vel.y *= SW.launch ?? 1;
  }

  /** 착수 직전: 내려오는 각도(수평 대비, rad)·뱃머리와 실제 진행 방향의 비뚤어짐(rad)·내려오는 속도 */
  splashInfo() {
    const vh = Math.hypot(this.vel.x, this.vel.z), vd = Math.max(0, -this.vel.y);
    const fh = Math.hypot(this.fwd.x, this.fwd.z) || 1;
    const yaw = vh > 1 ? Math.acos(THREE.MathUtils.clamp((this.fwd.x * this.vel.x + this.fwd.z * this.vel.z) / (fh * vh), -1, 1)) : 0;
    return { gamma: Math.atan2(vd, Math.max(1, vh)), yaw, vd, air: this.airTime };
  }

  /**
   * 배 착수 (boat3): 반듯하게(얕은 각도·뱃머리가 진행 방향) 내려앉으면 '깔끔한 착수' = 내려오던 힘 일부(keep)를 앞으로 + 짧은 물살 가속(공중 시간 비례).
   *   너무 가파르거나 비뚤게 내려앉으면 '뱃머리 박기' = 속도 손해(noseLoss × 심한 정도). 그 사이는 그냥 착수
   */
  splashDown(sp) {
    const SW = this.cfg.modes.boat.swell;
    if (!SW) return;
    const v0 = this.speed;
    let kind = 'ok';
    const nose = Math.max((sp.gamma - (SW.cleanAngle ?? 0.24)) / Math.max(1e-3, (SW.noseAngle ?? 0.36) - (SW.cleanAngle ?? 0.24)), (sp.yaw - (SW.cleanYaw ?? 0.14)) / Math.max(1e-3, (SW.noseYaw ?? 0.4) - (SW.cleanYaw ?? 0.14)));
    if (nose <= 0) {
      kind = 'clean';
      if (this.speed > 0) this.speed += sp.vd * (SW.keep ?? 0);
      const sec = (SW.surgeTime ?? 0.9) * Math.min(1, sp.air / (SW.surgeAir ?? 0.8));
      if (sec > 0.05) this.boatSurge(sec, SW.surgeK ?? 0.8);
      this.events.push('splashClean');
    } else if (nose >= 1) {
      kind = 'nose';
      const sev = Math.min(1, 0.5 + 0.5 * (nose - 1));
      this.speed *= 1 - (SW.noseLoss ?? 0.12) * sev;
      this.events.push('noseDive');
    }
    this.lastLanding = { t: this.simT, kind, gamma: +sp.gamma.toFixed(3), yaw: +sp.yaw.toFixed(3), air: +sp.air.toFixed(2), dv: +(this.speed - v0).toFixed(2), k: this.swellK };
  }

  /** 배 모드로 물 위: 프로펠러 추진 + 물 저항, 키(방향타)로 돌고 옆으로 잘 미끄러짐 */
  boatMotion(dt, c) {
    const cfg = this.cfg, b = cfg.modes.boat, e = cfg.engine;
    let f = this.speed;
    const boosting = this.boostTime > 0;
    let maxF = b.maxSpeed * (boosting ? cfg.boost.speedFactor : 1);
    let thrust = b.thrust;
    const IT = cfg.items || {};
    if (this.itemBoostT > 0) (maxF *= IT.boostTop ?? 1.22), (thrust += IT.boostAccel ?? 16); // 아이템 부스터 (물 위)
    if (this.itemSlowT > 0) maxF *= IT.shockTop ?? 0.75;
    if (this.rush) (maxF *= this.rush.top(1, this.itemBoostT > 0 ? IT.boostTop ?? 1.22 : 1)), (thrust += this.rush.push); // 러시 게이지 (물 위)
    // 물살 가속 (부표 게이트·급류): 잠깐 최고 속도·추진력이 올라감
    const SG = b.surge;
    if (this.surgeT > 0 && SG) {
      this.surgeT -= dt;
      const k = this.surgeK * Math.min(1, this.surgeT / 0.4 + 0.25); // 끝날 때 부드럽게
      maxF *= 1 + SG.speed * k;
      thrust += SG.thrust * k;
      if (this.thr <= 0) f += SG.thrust * 0.5 * k * dt; // 페달을 떼도 물살이 조금 밀어 줌
    } else this.surgeT = 0;
    // 물살 레인 (boat3): 레인 안이면 물이 밀어 줌 (modes.boat.current × currentGain × 레인 세기)
    const CU = b.current;
    if (this.flowT > 0 && CU) {
      this.flowT -= dt;
      const kf = this.flowK * (b.currentGain ?? 1);
      maxF *= 1 + CU.speed * kf;
      thrust += CU.thrust * kf;
      if (this.thr <= 0) f += CU.thrust * 0.5 * kf * dt;
    } else this.flowK = this.flowT = 0;
    // 파도 골 (boat3): 낮은 파도(골)에 올라타면 솟아오르는 물벽에 걸려 조금 느려짐 (꼭대기 쪽이면 없음)
    const SW = b.swell;
    if (SW && SW.punch && this.pos.y > 0.08 && this.track.swellAt) {
      const sw = this.track.swellAt(this.pos.x, this.pos.z, 0.5);
      if (sw) {
        const wv = sw.wave, kN = (wv.k - wv.hMin) / Math.max(1e-3, wv.hMax - wv.hMin);
        if (kN < 0.5) f -= SW.punch * (1 - kN * 2) * dt * Math.sign(f);
      }
    }
    // 추진: W 앞으로, S 브레이크 → 멈추면 뒤로
    if (this.thr > 0 && f > -0.5) f += this.thr * thrust * dt;
    if (this.brk > 0) {
      if (f > 0.5) f -= b.brake * this.brk * dt;
      else if (f > -b.maxReverse) f -= b.reverse * this.brk * dt;
    }
    if (boosting && f < maxF) f = Math.min(maxF, f + cfg.boost.accel * dt);
    // 물 저항 (속도² + 기본)
    const dec = b.drag * f * f + b.rolling;
    f = Math.sign(f) * Math.max(0, Math.abs(f) - dec * dt);
    if (f > maxF) f = THREE.MathUtils.lerp(f, maxF, 1 - Math.exp(-2 * dt));
    const v = Math.abs(f);

    // 방향타: 움직일 때만 돌고, 빠를수록 조금 덜 돎
    const rudder = THREE.MathUtils.clamp(v / 6, 0, 1) * (1 - 0.35 * Math.min(1, v / b.maxSpeed));
    const want = this.steerIn * b.turnRate * rudder * Math.sign(f || 1);
    this.yawRate = THREE.MathUtils.lerp(this.yawRate, want, 1 - Math.exp(-(b.yawResponse ?? 4) * dt));
    const dYaw = -this.yawRate * dt;
    this.fwd.applyAxisAngle(this.up, dYaw);
    this.slip -= dYaw; // 배는 옆으로 잘 미끄러짐 (천천히 진행 방향을 따라감)
    this.slip *= Math.exp(-b.grip * dt);
    this.slip = THREE.MathUtils.clamp(this.slip, -1.2, 1.2);
    f -= f * Math.abs(Math.sin(this.slip)) * 0.8 * dt;

    // 엔진: 프로펠러 부하라 속도보다 가속 페달을 더 따라감
    this.gear = f < -0.5 ? -1 : 1;
    const target = e.idleRpm + (e.redline - e.idleRpm) * THREE.MathUtils.clamp(0.45 * this.thr + 0.55 * (v / b.maxSpeed), 0, 1);
    this.rpm = THREE.MathUtils.lerp(this.rpm, target, 1 - Math.exp(-5 * dt));
    this.limiter = false;
    this.wheelspin = this.understeer = 0;
    this.sliding = THREE.MathUtils.clamp((Math.abs(this.slip) - 0.25) / 0.4, 0, 1);
    this.load = THREE.MathUtils.lerp(this.load, this.thr * 0.6 + (this.surgeT > 0 ? 0.3 : 0), 1 - Math.exp(-3 * dt)); // 뱃머리가 들림
    this.speed = f;
  }

  /**
   * 활주로 위치: 0 = 활주로 밖, 1 = 활주로 위 (아직 도로와 겹친 곳),
   * 2 = 도로에서 활주로 쪽으로 갈라져 활주로 방향으로 달리는 중 (여기서 자동으로 비행 모드)
   */
  runwayZone() {
    const rw = this.track.runway;
    const s0 = rw.samples[0];
    const dx = this.pos.x - s0.pos.x, dz = this.pos.z - s0.pos.z;
    const d = dx * s0.tan.x + dz * s0.tan.z;
    const lat = dx * s0.right.x + dz * s0.right.z;
    if (d < 0 || d > rw.end.dist + 3 || Math.abs(lat) > rw.half + 2 || Math.abs(this.pos.y - s0.pos.y) > 4) return 0;
    if (this.rwTrack !== this.track) {
      this.rwTrack = this.track;
      this.rwSide = Math.sign(this.track.nearest(rw.end.pos).lateral) || 1; // 활주로가 도로 어느 쪽으로 갈라지는지
    }
    const off = this.trackInfo.lateral * this.rwSide; // 도로 중심에서 활주로 쪽으로 얼마나 벗어났는지
    const along = this.fwd.x * s0.tan.x + this.fwd.z * s0.tan.z;
    return d > 16 && off > 2.2 && along > 0.85 ? 2 : 1;
  }

  /**
   * 여기서 날아도 되는지: 비행 구역 = 활주로 시작 → 고리들 → 착륙장 착지점을 잇는 선에서 옆으로 modes.fly.zoneRadius m 안
   *   (사용자 요청 2026-11-09: 비행 모드로 결승선까지 날아가는 게 사기 → 구역 밖에서는 무조건 땅으로)
   *   활주로가 없는 맵은 항상 true. 높이는 안 봄 (고리 사이에서 낮게 날아도 괜찮게)
   */
  flightAllowed() {
    const tr = this.track, R = this.cfg.modes.fly.zoneRadius;
    if (!tr.runway || !tr.skyPath || !tr.skyPath.length || !R) return true;
    const pts = (this._flyPts ||= [tr.runway.start.pos, ...tr.skyPath]);
    for (let k = 0; k < pts.length - 1; k++) {
      const a = pts[k], b = pts[k + 1];
      const abx = b.x - a.x, abz = b.z - a.z;
      const u = THREE.MathUtils.clamp(((this.pos.x - a.x) * abx + (this.pos.z - a.z) * abz) / (abx * abx + abz * abz || 1), 0, 1);
      if (Math.hypot(this.pos.x - (a.x + abx * u), this.pos.z - (a.z + abz * u)) < R) return true;
    }
    return false;
  }

  /** 이 자리의 중력 배수 (1 = 보통, 0.3 = 달처럼 가벼움, 1.5 = 무거움). 맵의 track.gravityAt(pos)가 없으면 1 */
  gravityScale() {
    const g = this.track.gravityAt ? this.track.gravityAt(this.pos) : 1;
    return Number.isFinite(g) ? g : 1;
  }

  /** 땅에서 날아오름 */
  takeOff() {
    this.flying = true;
    this.pitch = 0.22;
    this.bank = 0;
    this.stallFall = 0;
    this.thermalUp = this.thermalK = this.diveCap = this.diveK = 0;
    this.leaveGround(this.moveDir.multiplyScalar(this.speed).addScaledVector(WORLD_UP, 4));
    this.events.push('takeoff');
  }

  /**
   * 비행 모드: 비행기처럼 날기 (글라이더가 아님)
   *   W 추력, S 공기 브레이크, A/D 날개를 기울여 선회, Space 기수 올림(상승), Shift 기수 내림(하강)
   *   너무 느리면 실속해서 기수가 떨어지며 추락, 너무 높이 오르면 더 못 올라감
   */
  updateFlight(dt, c) {
    const cfg = this.cfg, F = cfg.modes.fly, e = cfg.engine;
    this.airTime = 0; // 날고 있는 동안은 "공중에 너무 오래" 복귀 없음
    this.flyAir = (this.flyAir || 0) + dt; // fly2: 이번 비행 시간 (활주로 끝에서 살짝 뛴 것은 착지 판정 안 함)
    // 강제 착륙으로 더해 둔 아래 속도는 빼고 잼 (안 빼면 매 스텝 속도가 불어남)
    //   (fly2) 상승 기류가 밀어 올린 속도도 빼고 잼 (안 빼면 기류 안에서 비행 속도가 불어남)
    const lift0 = this.thermalUp || 0;
    let s = this.forceSink || lift0 ? Math.hypot(this.vel.x, this.vel.y + (this.forceSink || 0) - lift0, this.vel.z) : this.vel.length();
    const boosting = this.boostTime > 0;
    let maxS = F.maxSpeed * (boosting ? cfg.boost.speedFactor : 1);
    // fly2 급강하 가속: 기수를 내리면(Shift) 비행 최고 속도가 dive.over m/s까지 올라감 → 높이를 속도로 바꿈.
    //   다시 수평이 되면 올라간 최고 속도는 초당 dive.fade m/s씩 내려옴 (그동안 공기 저항으로 서서히 느려짐)
    const DV = FLY2 && F.dive ? F.dive : null;
    //   기준은 실제로 내려가는 빠르기 (상승 기류 안에서 기수만 내리고 높이를 지키면 급강하가 아님 = 기류로 속도를 무한히 못 얻음)
    const sinkNet = DV ? Math.max(0, -(s * Math.sin(this.pitch) + lift0 - (this.stallFall || 0))) : 0;
    if (DV) {
      const dk = THREE.MathUtils.clamp(sinkNet / (Math.max(15, s) * Math.sin(F.pitchMax || 0.6)), 0, 1);
      this.diveK = dk;
      this.diveCap = Math.max(maxS + DV.over * dk, (this.diveCap || maxS) - (DV.fade ?? 4) * dt);
      maxS = Math.max(maxS, this.diveCap);
    }
    // 속도: 추력 - 공기 저항 - 브레이크 - 오르막 손해(내리막이면 이득)
    s += (this.thr * F.thrust - F.drag * s * s - this.brk * F.brake - F.climbDecel * Math.sin(this.pitch)) * dt;
    if (DV && sinkNet > 0) s += F.climbDecel * (sinkNet / Math.max(15, s)) * ((DV.gain ?? 1) - 1) * dt; // fly2: 실제로 내리꽂을 때 더 빨라짐
    if (boosting && s < maxS) s = Math.min(maxS, s + cfg.boost.accel * dt);
    if (s > maxS) s = THREE.MathUtils.lerp(s, maxS, 1 - Math.exp(-1.5 * dt));
    s = Math.max(0, s);

    // 선회: 날개를 기울인 만큼 돎
    this.bank = THREE.MathUtils.lerp(this.bank, this.steerIn * F.bankMax, 1 - Math.exp(-F.bankRate * dt));
    const turn = F.turnRate * (this.bank / F.bankMax) * THREE.MathUtils.clamp(s / F.minSpeed, 0.3, 1);
    let heading = Math.atan2(this.fwd.x, this.fwd.z) - turn * dt;

    // 비행 구역 밖: 강제 착륙 (Space 상승 무시, 기수를 내리고 속도를 줄이며 점점 더 빨리 내려감)
    const forced = !this.flightAllowed();
    if (forced && !this.forceLanding) this.events.push('forceLand');
    this.forceLanding = forced;
    this.forceSink = forced ? Math.min(F.forceSinkMax ?? 30, (this.forceSink || 0) + (F.forceSinkRate ?? 15) * dt) : 0;
    if (forced && s > F.takeoffSpeed) s = Math.max(F.takeoffSpeed, s - (F.forceBrake ?? F.brake) * dt); // 강제 착륙 감속 (forceBrake, 예전엔 brake 10으로 확 줄었음)
    // fly2 상승 기류: track.thermalAt(pos) 0~1 안에 있으면 위로 thermal.lift m/s까지 밀어 올림 (속도는 안 깎임 = 공짜 높이)
    const TH = FLY2 && F.thermal ? F.thermal : null;
    if (TH) {
      const tk = !forced && this.track.thermalAt ? this.track.thermalAt(this.pos) : 0;
      this.thermalK = tk;
      const want = (TH.lift ?? 12) * tk;
      this.thermalUp += (want - this.thermalUp) * (1 - Math.exp(-(want > this.thermalUp ? TH.rise ?? 2.5 : TH.fall ?? 1.6) * dt));
      if (tk > 0.2) this.stallFall *= Math.exp(-3 * dt); // 기류 안에서는 실속으로 떨어지던 것도 받쳐 줌
    } else this.thermalUp = this.thermalK = 0;
    // 기수: Space 위, Shift 아래, 둘 다 안 누르면 수평으로
    let pT = (c.climb && !forced ? F.pitchMax : 0) - (c.dive ? F.pitchMax : 0);
    if (forced) pT = Math.min(pT, -(F.forceDive ?? 0.5));
    const stall = s < F.minSpeed;
    if (stall) pT = Math.min(pT, -0.45); // 실속: 기수가 떨어짐
    if (this.pos.y > F.maxAltitude) pT = Math.min(pT, -0.15); // 너무 높음
    this.pitch = THREE.MathUtils.lerp(this.pitch, pT, 1 - Math.exp(-F.pitchRate * dt));
    this.stallFall = stall
      ? this.stallFall + F.stallFall * (1 - s / F.minSpeed) * dt
      : this.stallFall * Math.exp(-2 * dt);

    // 방향과 자세 (fwd에 기수 각도, up에 날개 기울기)
    const cp = Math.cos(this.pitch);
    this.fwd.set(Math.sin(heading) * cp, Math.sin(this.pitch), Math.cos(heading) * cp).normalize();
    const right0 = new THREE.Vector3().crossVectors(this.fwd, WORLD_UP).normalize();
    const up0 = new THREE.Vector3().crossVectors(right0, this.fwd).normalize();
    this.up.copy(up0).multiplyScalar(Math.cos(this.bank)).addScaledVector(right0, Math.sin(this.bank)).normalize();
    this.vel.copy(this.fwd).multiplyScalar(s);
    this.vel.y -= this.stallFall + (this.forceSink || 0);
    if (this.thermalUp) this.vel.y += this.thermalUp;

    this.speed = s;
    this.slip = 0;
    this.gear = Math.min(this.cfg.gears.length, Math.max(1, Math.ceil((s / F.maxSpeed) * this.cfg.gears.length)));
    const target = e.idleRpm + (e.redline - e.idleRpm) * THREE.MathUtils.clamp(0.4 * this.thr + 0.6 * (s / F.maxSpeed), 0, 1);
    this.rpm = THREE.MathUtils.lerp(this.rpm, target, 1 - Math.exp(-5 * dt));
    this.limiter = false;
  }

  updateAir(dt, c) {
    const cfg = this.cfg;
    // 비행 모드: 충분히 빠르면(또는 이미 날고 있으면) 비행기처럼
    const F = cfg.modes.fly;
    if (this.mode === 'fly' && (this.flying || Math.hypot(this.vel.x, this.vel.z) > F.minSpeed)) {
      if (!this.flying) {
        this.flying = true;
        this.pitch = Math.asin(THREE.MathUtils.clamp(this.vel.y / Math.max(1, this.vel.length()), -0.6, 0.6));
        this.bank = 0;
        this.stallFall = 0;
        this.events.push('takeoff');
      }
      this.wheelspin = this.understeer = this.sliding = 0;
      this.load *= Math.exp(-4 * dt);
      this.sink = 0;
      this.updateFlight(dt, c);
    } else {
      this.flying = false;
      this.updateFall(dt, c);
    }
    this.moveInAir(dt);
  }

  /** 비행이 아닌 공중: 중력으로 떨어짐 (점프대, 낭떠러지) */
  updateFall(dt, c) {
    const cfg = this.cfg;
    this.airTime += dt;
    // 공중: 바퀴가 떠서 엔진이 헛돎
    const e = cfg.engine;
    this.rpm = THREE.MathUtils.lerp(this.rpm, e.idleRpm + (e.limiter - e.idleRpm) * this.thr, 1 - Math.exp(-6 * dt));
    this.wheelspin = this.understeer = this.sliding = 0;
    this.load *= Math.exp(-4 * dt);
    this.sink = Math.max(0, this.sink - dt * 3);

    // 중력 (맵이 track.gravityAt(pos)를 주면 구역마다 배수: 달 기지 저중력 등)
    this.vel.y -= cfg.gravity * this.gravityScale() * dt;

    // 공중 조작: 살짝 방향 전환 (배가 파도에서 뜬 동안은 modes.boat.swell.airTurn배: 배는 공중에서 거의 못 돎 → 반듯하게 착수하기 쉬움, boat3)
    const SWa = this.mode === 'boat' && this.swellK != null ? cfg.modes.boat.swell : null;
    const turn = -c.steer * 0.8 * (SWa ? SWa.airTurn ?? 1 : 1) * dt;
    // nospin: 공중에서 핸들로 돌릴 수 있는 건 날아가는 방향과 airSlip(또는 이 차 slipMax) 각도까지만
    //   (예전엔 저중력·긴 점프에서 계속 돌려 옆·뒤로 착지 = 착지 스핀). 날아가는 방향 쪽으로 돌리는 건 그대로
    const NSa = NOSPIN ? this.cfg.nospin || {} : null;
    const hv = NSa ? _v1.set(this.vel.x, 0, this.vel.z) : null;
    const aB = hv && hv.lengthSq() > 9 ? signedAngle(_v2.copy(this.fwd).setY(0).normalize(), hv.normalize(), WORLD_UP) : null;
    this.fwd.applyAxisAngle(WORLD_UP, turn);
    if (aB != null) {
      const aA = signedAngle(_v2.copy(this.fwd).setY(0).normalize(), hv, WORLD_UP);
      const lim = Math.max(Math.max(NSa.airSlip ?? 0.35, this.spinSlipMax()), Math.abs(aB));
      if (Math.abs(aA) > lim) this.fwd.applyAxisAngle(WORLD_UP, Math.sign(aA) * (Math.abs(aA) - lim));
    }
    // 공기 저항: 초당 airDragPerSec 비율 (2026-11-10: 예전엔 물리 스텝(1/120초)마다 airDrag 0.2%씩이라 초당 21%나 줄었음
    //   → 점프·저중력에서 착지 속도가 30~40% 깎였음. 지금은 시간 기준 초당 약 5%). 파도에서 뜬 배는 × swell.airDrag (boat3)
    this.vel.multiplyScalar(Math.exp(-(cfg.airDragPerSec ?? 0.05) * (SWa ? SWa.airDrag ?? 1 : 1) * dt));

    // 공중에서 천천히 똑바로 돌아옴 (천장에서 떨어지면 뒤집힌 채로 회전)
    _q.setFromUnitVectors(this.up, WORLD_UP);
    _q.slerp(new THREE.Quaternion(), Math.exp(-3 * dt));
    this.fwd.applyQuaternion(_q);
    this.up.applyQuaternion(_q).normalize();
    this.fwd.addScaledVector(this.up, -this.fwd.dot(this.up)).normalize();
  }

  /** 공중 이동: 가는 길에 부딪히는 면이 있으면 착지하거나 튕겨남 */
  moveInAir(dt) {
    const cfg = this.cfg;
    // 이동: 가는 길에 부딪히는 면이 있는지 확인
    const step = this.vel.clone().multiplyScalar(dt);
    const len = step.length();
    let hit = null;
    if (len > 1e-6) {
      hit = this.track.castRay(this.pos.clone().addScaledVector(this.up, 0.3), step.clone().divideScalar(len), len + 0.35);
    }
    if (!hit && this.vel.dot(this.up) <= 0) {
      hit = this.track.castRay(this.pos.clone().addScaledVector(this.up, 0.5), this.up.clone().negate(), 0.55);
    }
    // (boat3) 배가 파도의 가파른 옆면(물)에 닿으면 튕기지 않고 지나감 (그 아래 바다·완만한 면에 내려앉음)
    if (hit && this.mode === 'boat' && hit.surface === 'water' && hit.normal.y <= 0.5 && this.track.swellAt) hit = null;
    if (hit && this.vel.dot(hit.normal) < 0) {
      const canLand = hit.surface === 'magnet' || hit.normal.y > 0.5;
      if (canLand) {
        const wasFlying = this.flying;
        let landS = 0, landHard = 0;
        if (this.flying) {
          // 비행 착지 (2026-11-10 고침: 예전엔 착지할 때 속도가 확 줄었음)
          //   예전: 내려오는 속도가 crashSpeed(22)를 넘으면 무조건 속도 ×0.45, 게다가 강제 착륙의 "억지로 끌어내리는 속도"(forceSink)까지
          //   내려오는 속도로 쳐서, 강제 착륙이나 Shift로 내려앉으면 거의 항상 쿵 → 180 km/h가 70 km/h로 떨어졌음
          //   지금: 억지로 끌어내린 속도는 빼고 재고, 아주 세게 내리꽂을 때만 조금(crashLoss까지) 잃음
          const F = cfg.modes.fly, fs = this.forceSink || 0;
          const descent = -this.vel.dot(hit.normal) - fs * Math.max(0, hit.normal.y);
          landS = Math.hypot(this.vel.x, this.vel.y + fs - (this.thermalUp || 0), this.vel.z); // 진짜 비행 속도 (끌어내린·기류가 올린 속도 뺌)
          const FL = FLY2 && F.flare ? F.flare : null;
          landHard = THREE.MathUtils.clamp((descent - (FL ? FL.crashSpeed ?? F.crashSpeed : F.crashSpeed)) / ((FL ? FL.crashRange : null) ?? F.crashRange ?? 20), 0, 1);
          if (landHard > 0) this.events.push('bump');
          // fly2 착지 판정: 내려오는 속도(descent)·도로와 어긋난 각도(yaw)·날개 기울기(bank)
          //   부드럽게 = descent ≤ soft + 도로와 나란함 + 날개 수평 → 속도 그대로 + 잠깐 착지 가속(landKickT)
          //   비뚤게 = yaw > yawBad → 옆으로 끌리며 손해 (skewLoss까지), 쿵 = 위 landHard
          this._flyLand = null;
          if (FL && (this.flyAir || 0) > (FL.minAir ?? 0.6)) {
            const ti = this.track.nearest(hit.point);
            const tan = ti && ti.sample ? ti.sample.tan : null;
            let yaw = 0;
            if (tan) {
              const fx = this.fwd.x, fz = this.fwd.z, fl = Math.hypot(fx, fz) || 1, tl = Math.hypot(tan.x, tan.z) || 1;
              yaw = Math.acos(THREE.MathUtils.clamp((fx * tan.x + fz * tan.z) / (fl * tl), -1, 1));
            }
            const bank = Math.abs(this.bank || 0);
            const q = landHard > 0 ? 'hard' : descent <= (FL.soft ?? 4) && yaw <= (FL.yawTol ?? 0.21) && bank <= (FL.bankTol ?? 0.35) ? 'soft' : 'ok';
            const skew = THREE.MathUtils.clamp((yaw - (FL.yawBad ?? 0.45)) / (FL.skewRange ?? 0.6), 0, 1);
            this._flyLand = { q, descent, yaw, bank, skew };
          }
          this.flying = false;
          this.pitch = this.bank = this.stallFall = 0;
          this.thermalUp = this.thermalK = this.diveCap = this.diveK = this.flyAir = 0;
          if (this.forceLanding && this.mode === 'fly') {
            this.setMode(this.autoFlyFrom || 'normal');
            this.autoFlyFrom = null;
          }
          this.forceLanding = false;
          this.forceSink = 0;
          // 날개 기울기를 풀고 바닥에 맞춤
          this.up.copy(WORLD_UP);
          this.fwd.setY(0).normalize();
        }
        // 배 착수 판정 (boat3): 땅에 닿기 전 속도로 내려오는 각도·비뚤어짐을 잼
        const splash = !wasFlying && this.mode === 'boat' && hit.surface === 'water' && this.airTime > 0.2 ? this.splashInfo() : null;
        this.pos.copy(hit.point);
        this.alignTo(hit.normal);
        this.setVelocityOnSurface(this.vel);
        if (splash) this.splashDown(splash);
        this.swellK = null;
        if (wasFlying) {
          // 땅과 나란한 속도 + 내려오던 속도의 대부분(landKeep)을 앞으로 이어 줌 → 부드럽게 내려앉으면 속도가 거의 그대로
          const F = cfg.modes.fly, tang = Math.max(0, this.speed);
          const keep = tang + Math.max(0, landS - tang) * (F.landKeep ?? 0.8);
          this.speed = Math.min(landS, keep) * (1 - (F.crashLoss ?? 0.35) * landHard);
          const fl = this._flyLand;
          if (fl) {
            const FL = F.flare;
            const v0 = this.speed;
            if (fl.q === 'soft') {
              this.speed = Math.max(this.speed, landS); // 부드러운 착지: 비행 속도 그대로
              this.landKickT = FL.kickSec ?? 1;
            }
            if (fl.skew > 0) this.speed *= 1 - (FL.skewLoss ?? 0.15) * fl.skew;
            this.lastFlyLanding = { ...fl, vIn: landS, vOut: this.speed, gain: this.speed - v0 };
            this.events.push(fl.q === 'soft' ? 'flySoft' : fl.q === 'hard' ? 'flyHard' : fl.skew > 0 ? 'flySkew' : 'flyLand');
            this._flyLand = null;
          }
          this.fitGear(); // 비행 중 기어(대충 정한 값)를 이 속도에 맞는 기어로 → 착지 뒤 변속을 여러 번 하느라 힘이 끊기지 않게
        }
        this.grounded = true;
        this.surface = hit.surface;
        this.magnet = hit.surface === 'magnet';
        if (this.airTime > 0.35) this.events.push('land');
        this.airTime = 0;
        return;
      }
      // 착지할 수 없는 가파른 일반 벽 → 튕겨남
      const vn = this.vel.dot(hit.normal);
      this.vel.addScaledVector(hit.normal, -vn * 1.3);
      if (this.flying) {
        // 날다가 벽에 부딪힘: 튕겨 나간 방향으로 기수를 돌리고 느려짐
        this.vel.multiplyScalar(0.6);
        this.fwd.copy(this.vel).setY(0).normalize();
      } else if (this.cfg.impact && vn < -this.cfg.impact.minSpeed) {
        // 점프 중에 벽에 튕김: 차 방향을 튕겨 나간 수평 방향 쪽으로 돌려 둠 (착지 후 빙글빙글 방지)
        const h = _v1.copy(this.vel).setY(0);
        const fh = _v2.copy(this.fwd).setY(0);
        if (h.lengthSq() > 1 && fh.lengthSq() > 1e-4) {
          h.normalize();
          fh.normalize();
          let a = signedAngle(fh, h, WORLD_UP);
          if (Math.abs(a) > Math.PI / 2) a -= Math.sign(a) * Math.PI; // 뒤로 튕기면 차 축만 맞춤
          this.fwd.applyAxisAngle(WORLD_UP, a * this.cfg.impact.align);
          this.hitT = Math.max(this.hitT, this.cfg.impact.recover);
        }
      }
      this.events.push('bump');
      return;
    }
    this.pos.add(step);
  }

  /** 네트워크 전송/리플레이용 상태 스냅샷 */
  snapshot() {
    return {
      pos: this.pos.toArray(), up: this.up.toArray(), fwd: this.fwd.toArray(), vel: this.vel.toArray(),
      speed: this.speed, slip: this.slip, grounded: this.grounded, gear: this.gear, rpm: this.rpm,
      boostTime: this.boostTime,
      form: this.form, formTime: this.formTime, mode: this.mode, sink: this.sink, flying: this.flying,
    };
  }
}

/**
 * 레이싱 라인 속도 계산에 쓰는 이 차의 대략적인 성능 (일반 모드 기준)
 *   aLat: 코너에서 버틸 수 있는 옆 가속, aAcc: 가속, aBrake: 감속 (속도에 따라 달라짐, m/s²)
 */
export function lineCarModel(cfg) {
  const df = (v) => cfg.aero.downforce * Math.min(1.6, (v / cfg.maxSpeed) ** 2);
  // 자동 가속 모드: autoSpeed 이상에서는 최고 속도·힘·기어가 늘고 접지력은 조금 줄어듦 → 속도 계획에도 반영
  const A = cfg.modes && cfg.modes.accel;
  const autoV = A && A.autoSpeed && !cfg.modes.manualSelect ? A.autoSpeed / 3.6 : Infinity;
  const hi = (v) => v >= autoV;
  return {
    vMax: autoV < Infinity ? cfg.maxSpeed * A.speedFactor : cfg.maxSpeed,
    // steergrip: 핸들 한계 = 접지 한계 × steerGripUse (차 물리와 같은 식, 무게 이동 0). &steer=old = 예전 min(steerLat 식, 타이어)
    aLat: (v) => 0.94 * (STEER_OLD ? (hi(v) ? A.gripFactor : 1) * Math.min(steerLatCap(cfg, v), latBase(cfg) * (1 + df(v))) : steerLatCap(cfg, v, 0, 0, hi(v) ? A.gripFactor : 1)),
    // 그 속도에 맞는 기어의 엔진 힘 (토크 약 0.9) − 공기·구름 저항, 타이어 한계 안에서
    aAcc: (v) => {
      const gears = hi(v) ? cfg.gears.map((g) => g * A.gearFactor) : cfg.gears;
      const G = gears.find((g) => g >= v * 1.06) ?? gears[gears.length - 1];
      const eng = (cfg.engine.power * 0.9 * (hi(v) ? A.powerFactor : 1)) / G - cfg.aero.drag * v * v - cfg.aero.rolling;
      // 구동 방식: 네 바퀴 굴림은 출발 접지↑, 앞바퀴 굴림은 가속 때 앞이 들려 약간↓ (car.js updateGround와 같은 효과를 대략)
      const drvK = cfg.drivetrain === 'awd' ? cfg.tire.awdTraction ?? 1.12 : cfg.drivetrain === 'fwd' ? 0.9 : 1;
      return Math.max(0.4, Math.min(cfg.tire.traction * drvK * (1 + df(v)) * (hi(v) ? A.gripFactor : 1), eng));
    },
    bankGrip: cfg.bankGrip || 0,
    // 물 위(배): 프로펠러 추진 − 물 저항, 방향타로 도는 옆 한계 (배는 옆으로 미끄러져서 이론값의 절반쯤만)
    boat: cfg.modes && cfg.modes.boat ? (() => {
      const b = cfg.modes.boat;
      return {
        vMax: Math.min(b.maxSpeed, Math.sqrt(Math.max(1, b.thrust - b.rolling) / b.drag)),
        aLat: (v) => Math.max(4, 0.5 * v * b.turnRate * (1 - 0.35 * Math.min(1, v / b.maxSpeed))),
        aAcc: (v) => Math.max(0.3, b.thrust - b.drag * v * v - b.rolling),
        aBrake: (v) => 0.85 * b.brake + b.drag * v * v + b.rolling,
      };
    })() : null,
    aBrake: (v) => 0.85 * Math.min(cfg.brake, cfg.tire.brakeGrip * (1 + df(v))) + cfg.aero.drag * v * v,
  };
}

// steergrip (2026-11-23, 사용자 "이 속도에서 이 정도로 꺾으면 미끄러지지 않는 정도로 꺾이게"): 고속 조향 한계 = 그 차의 실제 옆 접지 한계
//   예전엔 핸들 한계(steerLat)가 타이어 접지(tire.lateral × (1 + 다운포스))와 따로 정한 숫자였음 → 이제 끝까지 꺾으면
//   지금 접지 한계(노면·가속 모드·경사·무게 이동 포함, 앞·뒤 중 약한 쪽)의 steerGripUse(0.96)배 = 핸들만으로는 안 미끄러짐.
//   브레이크·액셀·리프트오프로 뒤가 가벼워지는 미끄러짐(powerSlide·liftOff·휠스핀)은 그대로. &steer=old = 예전 steerLat 방식
export const STEER_OLD = typeof location !== 'undefined' && new URLSearchParams(location.search).get('steer') === 'old';
// brakecorners (2026-11-24, 사용자 "고속 코너가 너무 많고 접지 좋은 차는 브레이크를 안 밟아도 됨 → 차들이 전체적으로 덜 꺾이게"):
//   모든 차의 옆 접지(tire.lateral)에 car.json tire.latScale(0.9)을 똑같이 곱함 → 차끼리 비율·등급 차이는 그대로, 코너 속도만 약 5% 낮아짐.
//   브레이크(brakeGrip)·가속(traction)·다운포스는 그대로 → 브레이크로 줄여야 하는 코너가 늘어남. &grip=old = 예전(×1)
export const GRIP_OLD = typeof location !== 'undefined' && new URLSearchParams(location.search).get('grip') === 'old';
/** 옆 접지 기본값 (m/s²) = tire.lateral × tire.latScale */
export function latBase(cfg) {
  return cfg.tire.lateral * (GRIP_OLD ? 1 : cfg.tire.latScale ?? 1);
}
/** 다운포스 배수 (접지력 × (1 + df)) */
export function steerDf(cfg, v) {
  return cfg.aero.downforce * Math.min(1.6, (v / cfg.maxSpeed) ** 2);
}
/** 타이어 옆 접지 한계 (m/s², 노면·모드 배수 surf, 경사 몫 bankLat 포함) */
export function gripLat(cfg, v, surf = 1, bankLat = 0) {
  const L = latBase(cfg);
  return Math.max(0.5 * L, L * (1 + steerDf(cfg, v)) * surf + bankLat * surf);
}
/**
 * 핸들을 끝까지 꺾었을 때 낼 수 있는 옆 가속 (m/s²) = 고속 조향 한계. 사람·봇·속도 계획 모두 이 식.
 *   load = 무게 이동 (−1 브레이크 ~ +1 가속), bankLat = 경사 몫, surf = 노면·가속 모드 접지 배수
 *   새 방식: steerGripUse × min(앞 한계, 뒤 한계)  (앞 = 접지 × (1 − steerLatLoad·load), 뒤 = 접지 × rearGrip × (1 + loadShift·max(0, load)))
 *   (브레이크 쪽 뒤 하중 감소는 car.json steerBrakeRear 몫만 넣음: 지금 1 = 다 넣음(고속 브레이크 코너에서 꼬리 안 나감), 0 = 안 넣음)
 */
export function steerLatCap(cfg, v, load = 0, bankLat = 0, surf = 1) {
  if (STEER_OLD) {
    const sl = cfg.steerLatOld ?? cfg.steerLat;
    return Math.max(0.5 * sl, sl * (1 + (cfg.steerLatDownforce || 0) * steerDf(cfg, v)) * (1 - (cfg.steerLatLoad || 0) * load) + bankLat);
  }
  // 브레이크 쪽(load < 0)의 뒤 몫은 steerBrakeRear만큼 (0이면 앞 한계만 봄)
  return steerLatCapSafe(cfg, v, load, bankLat, surf, steerRearLoad(cfg, load));
}
/** 핸들 한계에 넣는 뒤 하중 (브레이크 쪽은 steerBrakeRear 몫만: 0 = 안 넣음, 1 = 다 넣음) */
export function steerRearLoad(cfg, load) {
  const k = cfg.steerBrakeRear === true ? 1 : +cfg.steerBrakeRear || 0;
  return load < 0 ? load * k : load;
}
/** 뒤 한계도 지금 무게 이동으로 보는 '안전한' 조향 한계 (봇 계획: 브레이크하며 꺾어도 꼬리가 안 나가는 만큼만) */
export function steerLatCapSafe(cfg, v, load = 0, bankLat = 0, surf = 1, rearLoad = load) {
  if (STEER_OLD) return steerLatCap(cfg, v, load, bankLat, surf);
  const t = cfg.tire, lat = gripLat(cfg, v, surf, bankLat);
  return (cfg.steerGripUse ?? 0.96) * lat * Math.min(1 - (cfg.steerLatLoad || 0) * load, (t.rearGrip ?? 1.25) * (1 + (t.loadShift || 0) * rearLoad));
}
/** 무게 이동을 가장 잘 썼을 때(살짝 브레이크) 낼 수 있는 조향 한계 = steerLatCap의 최대값 (마스터 봇 계획용) */
export function steerLatCapMax(cfg, v, surf = 1) {
  if (STEER_OLD) return steerLatCap(cfg, v, -1, 0, surf);
  const t = cfg.tire, a = cfg.steerLatLoad || 0, b = t.loadShift || 0, rg = t.rearGrip ?? 1.25;
  // 1 − a·L = rg·(1 + b·L) 인 L (음수 = 브레이크 쪽), −1 ~ 0 사이로
  const L = a + rg * b > 0 ? Math.max(-1, Math.min(0, (1 - rg) / (a + rg * b))) : 0;
  return steerLatCapSafe(cfg, v, L, 0, surf);
}
/** 조향 한계가 need(m/s²)가 되려면 필요한 무게 이동 (봇: 코너 전에 액셀을 덜 밟아 앞 하중 남기기) */
export function steerLoadFor(cfg, v, need, bankLat = 0, surf = 1) {
  const a = cfg.steerLatLoad || 0;
  if (!a) return 1;
  if (STEER_OLD) {
    const sl = cfg.steerLatOld ?? cfg.steerLat;
    return Math.max(-0.6, Math.min(1, (1 - (need - bankLat) / (sl * (1 + (cfg.steerLatDownforce || 0) * steerDf(cfg, v)))) / a));
  }
  const base = (cfg.steerGripUse ?? 0.96) * gripLat(cfg, v, surf); // surf = 가속 모드 접지 배수 (mastoff: 예전엔 빠져서 가속 모드에서 필요한 하중을 적게 봤음)
  const t = cfg.tire, b = t.loadShift || 0, rg = t.rearGrip ?? 1.25;
  const lo = a + rg * b > 0 ? Math.max(-1, Math.min(0, (1 - rg) / (a + rg * b))) : -0.6;
  return Math.max(Math.max(-0.6, lo), Math.min(1, (1 - (need - bankLat) / base) / a));
}
