// 이 코너에 브레이크가 정말 필요한가? (2026-11-13, 사용자 요청: "굳이 브레이크 안 밟고 가는 것이 빠른 구간에서 브레이크를 밟으라고 함")
//   지금 타는 차의 속도 계획(car._lineProfile = racingLine.profile(lineCarModel))은 '최대 브레이크'로 줄이는 계획이라
//   속도가 조금만 줄어도 '브레이크 구간'이 생김. 그런데 W만 떼도(엔진 브레이크 + 공기 저항) 그만큼 줄일 수 있으면 브레이크는 이득이 거의 없음.
//   → 같은 계획을 'W만 떼기(리프트)'의 감속으로 다시 계산해서, 코너마다 브레이크로 아끼는 시간(gain, 초)을 셈.
//   kind: 'brake' (브레이크가 확실히 이득, gain ≥ BRAKE_GAIN), 'lift' (W를 잠깐 떼면 됨(톡)), 'flat' (그대로 밟고 통과)
//   판단은 이 차 기준 (차를 바꾸면 cfg가 바뀌므로 그대로 따라감). 시험 `.debug/academy_test.js` brakeTable()

export const BRAKE_GAIN = 0.12; // 브레이크로 이만큼(초) 넘게 아끼면 '브레이크 코너'
export const LIFT_CORNER_DECEL = 1.2; // 코너에서 W를 뗄 때 타이어·구름 저항 보정 (m/s²)
export const LIFT_DROP = 1.5; // 계획 속도가 이만큼(m/s) 넘게 줄면 적어도 'W 떼기'

/** W를 뗐을 때 감속 (m/s², 엔진 브레이크 + 공기 저항 + 구름 저항). car.js updateGround와 같은 항목을 대략 (rpm은 레드라인의 75%로 봄) */
export function liftDecel(cfg) {
  const e = cfg.engine || {}, a = cfg.aero || {};
  const eb = (e.engineBrake ?? 3) * 0.75;
  // + 1.2 m/s²: 코너 들어가며 핸들을 꺾을 때 타이어가 긁히는 감속 + 구름 저항 (gp f1 실측: 꺾는 중 W 떼기 감속이 이 식보다 1~2.5 m/s² 큼, 2026-11-13)
  return (v) => eb + (a.drag || 0) * v * v + (a.rolling || 0) + LIFT_CORNER_DECEL;
}

/**
 * 속도 계획을 '리프트만'으로 다시 계산
 * @returns Float32Array 리프트 계획 속도 (계획 속도 이하)
 */
export function liftProfile(car, track) {
  const L = track.racingLine, N = L.N;
  const prof = car._lineProfile || (car.lineSpeed(0), car._lineProfile);
  const seg = L.seg || null, ds = track.length / N;
  const aL = liftDecel(car.cfg);
  const out = Float32Array.from(prof.speed);
  for (let lap = 0; lap < 2; lap++)
    for (let n = N - 1; n >= 0; n--) {
      const nx = (n + 1) % N, s = seg ? seg[n] : ds;
      out[n] = Math.min(out[n], Math.sqrt(out[nx] * out[nx] + 2 * aL(out[nx]) * s));
    }
  return out;
}

/**
 * 코너마다 브레이크 이득
 * @param corners car.cornerInfo.corners (k, apexI, brakeI, exitI …)
 * @returns Map(코너 → { gain 초, kind, vIn 계획 최고 km/h, vMin km/h, liftAt 리프트 계획에서 떼기 시작하는 지점 i })
 */
export function brakeNeeds(car, track, corners) {
  const L = track.racingLine, N = L.N;
  const prof = car._lineProfile || (car.lineSpeed(0), car._lineProfile);
  const seg = L.seg || null, ds = track.length / N;
  const lift = liftProfile(car, track);
  const W = (i) => ((i % N) + N) % N;
  const out = new Map();
  corners.forEach((c, k) => {
    const p = corners[(k - 1 + corners.length) % corners.length];
    // 앞 코너 에이펙스 → 이 코너 에이펙스 (이 코너로 들어가는 구간 전체)
    const from = p === c ? W(c.apexI - Math.round(500 / ds)) : p.apexI;
    let tPlan = 0, tLift = 0, vIn = 0, vMin = Infinity, liftAt = null;
    for (let i = from, n = 0; n < N && i !== c.apexI; i = W(i + 1), n++) {
      const s = seg ? seg[i] : ds;
      tPlan += s / Math.max(1, prof.speed[i]);
      tLift += s / Math.max(1, lift[i]);
      vIn = Math.max(vIn, prof.speed[i]);
      if (liftAt == null && lift[i] < prof.speed[i] - 0.3) liftAt = i;
    }
    for (let i = c.apexI, n = 0; n < Math.round(40 / ds); i = W(i + 1), n++) vMin = Math.min(vMin, prof.speed[i]);
    const gain = tLift - tPlan;
    const drop = vIn - vMin;
    const kind = gain >= BRAKE_GAIN ? 'brake' : drop > LIFT_DROP ? 'lift' : 'flat';
    out.set(c, { gain: +gain.toFixed(3), kind, vIn: Math.round(vIn * 3.6), vMin: Math.round(vMin * 3.6), drop: +drop.toFixed(1), liftAt });
  });
  return out;
}

/**
 * '똑똑한' 속도 계획: 브레이크가 확실히 이득인 코너는 원래 계획(최대 브레이크), 나머지 코너로 들어가는 구간은 리프트 계획
 *   → 시범 운전과 목표 속도 칩이 씀. 에이펙스 판정 등은 원래 계획(car._lineProfile) 그대로
 * @returns { speed: Float32Array, noBrake: Uint8Array (1 = 이 구간은 W만 떼기), needs: Map(코너 k → need) } 또는 null (코너 정보 없음)
 */
export function smartProfile(car, track) {
  const prof = car._lineProfile || (car.lineSpeed(0), car._lineProfile);
  if (car._smartProf && car._smartProf.src === prof && car._smartProf.cfg === car.cfg) return car._smartProf;
  const ci = car.cornerInfo;
  if (!ci || !ci.corners || !ci.corners.length || !track.racingLine) return null;
  const L = track.racingLine, N = L.N, ds = track.length / N;
  const W = (i) => ((i % N) + N) % N;
  const lift = liftProfile(car, track);
  const needs = brakeNeeds(car, track, ci.corners);
  const speed = Float32Array.from(prof.speed);
  const noBrake = new Uint8Array(N);
  ci.corners.forEach((c, k) => {
    const n = needs.get(c);
    if (!n || n.kind === 'brake') return;
    const p = ci.corners[(k - 1 + ci.corners.length) % ci.corners.length];
    const from = p === c ? W(c.apexI - Math.round(500 / ds)) : p.apexI;
    for (let i = from, m = 0; m < N && i !== c.apexI; i = W(i + 1), m++) {
      speed[i] = Math.min(speed[i], lift[i]);
      noBrake[i] = 1;
    }
  });
  const byK = new Map();
  ci.corners.forEach((c) => byK.set(c.k, needs.get(c)));
  car._smartProf = { src: prof, cfg: car.cfg, speed, noBrake, needs: byK };
  return car._smartProf;
}
/** 코너 k의 브레이크 필요 정보 (없으면 null) */
export function needOf(car, track, c) {
  const sp = c && smartProfile(car, track);
  return sp ? sp.needs.get(c.k) || null : null;
}

/** 안내용 목표 속도 (튜토리얼·아카데미 '목표 km/h' 칩): 똑똑한 계획이 있으면 그것, 없으면 원래 계획 */
export function coachSpeed(car, track, idx) {
  const sp = smartProfile(car, track);
  if (sp) return sp.speed[((idx % sp.speed.length) + sp.speed.length) % sp.speed.length];
  return car.lineSpeed(idx);
}

// v² × 곡률 ≤ 옆 접지. 다운포스는 v²에 비례하다가 maxDf에서 멈춘다.
function cornerLimit(curve, grip, bank, df, maxDf, floor) {
  if (curve === 0) return Infinity;
  const atMax = (grip * (1 + maxDf) + bank) / curve;
  const rising = curve > grip * df ? (grip + bank) / (curve - grip * df) : Infinity;
  return Math.max(floor / curve, Math.min(atMax, rising));
}

// 제동 전후의 v² 관계를 풀어, 다음 점의 한계에서 이 점의 한계를 구한다.
function beforeLimit(next, distance, drag, decel) {
  return (next + distance * decel) / Math.max(0.5, 1 - distance * drag);
}

export function createLineBrakeCue(track, driver, { latBase, steerRearLoad, oldSteering }) {
  const line = track.racingLine, N = line.N, ds = track.length / N;
  const stride = Math.max(1, Math.round(3.2 / ds));
  const size = Math.ceil(N / stride) + 2;
  const distances = new Float32Array(size), times = new Float32Array(size);
  const brake = new Float32Array(size), lift = new Float32Array(size);
  const brakeLimit = new Float32Array(size), liftLimit = new Float32Array(size), throttleLimit = new Float32Array(size);
  const liftSpeed = new Float32Array(size), throttleSpeed = new Float32Array(size);
  const brakeSpeed = new Float32Array(size), tyres = new Float32Array(size), roadForce = new Float32Array(size);
  const recovery = new Float32Array(size);
  const brakeCorner = new Uint32Array(size), liftCorner = new Uint32Array(size);
  const point = new Uint32Array(size);
  const distance = new Float64Array(2 * N + 1);
  const curve = new Float32Array(N), bank = new Float32Array(N), grade = new Float32Array(N);
  const kerb = new Float32Array(N), outside = new Float32Array(N), water = new Uint8Array(N);
  const leftRoom = new Float32Array(N), rightRoom = new Float32Array(N);
  const tangentX = new Float32Array(N), tangentZ = new Float32Array(N);
  const cue = { urgency: 0, end: 0, target: -1, reason: '', update };
  for (let i = 0; i < N; i++) {
    distance[i + 1] = distance[i] + line.seg[i];
    const sample = track.samples?.[i] || track.sampleAt?.(i / N);
    if (!sample?.gap) curve[i] = line.curvature[i];
    if (!sample?.magnet && !sample?.roll) {
      bank[i] = 9.81 * Math.sin(sample?.bank || 0) * Math.sign(line.curvature[i]);
      // 캔트나 오르막에서 좌우로 움직이는 라인의 실제 높이 차를 쓴다.
      const rise = track.lineY ? track.lineY((i + 1) % N) - track.lineY(i) : 0;
      const slope = track.lineY ? rise / Math.hypot(line.seg[i], rise) : sample?.tan3?.y || 0;
      grade[i] = slope * (sample?.grav ?? 1) * 0.5;
    }
    const halfWidth = sample?.hw ?? track.width / 2;
    leftRoom[i] = halfWidth + (track.kerbAt?.(i, -1) ?? track.kerbWidth ?? 0) + line.offset[i];
    rightRoom[i] = halfWidth + (track.kerbAt?.(i, 1) ?? track.kerbWidth ?? 0) - line.offset[i];
    const edge = Math.abs(line.offset[i]);
    const kerbEnd = halfWidth + (track.kerbAt?.(i, Math.sign(line.offset[i])) ?? track.kerbWidth ?? 0);
    const bodyEdge = edge + 1;
    outside[i] = Math.max(0, Math.min(1, (bodyEdge - kerbEnd) / 2));
    kerb[i] = Math.max(0, Math.min(1, (bodyEdge - halfWidth) / 2)) - outside[i];
    const prev = (i + N - 1) % N, next = (i + 1) % N;
    const dx = line.x[next] - line.x[prev], dz = line.z[next] - line.z[prev];
    const norm = Math.hypot(dx, dz) || 1;
    tangentX[i] = dx / norm;
    tangentZ[i] = dz / norm;
    water[i] = track.isWaterT?.(i / N) ? 1 : 0;
  }
  for (let i = 1; i <= N; i++) distance[N + i] = distance[N] + distance[i];
  // 레슨에서 리프트로 분류한 코너에서는 작은 속도 차이를 허용한다.
  // 실제 접근 속도가 높으면 그 코너도 브레이크가 필요할 수 있다.
  const coastOnly = new Uint8Array(N);
  const corners = driver?.cornerInfo?.corners;
  if (corners?.length) {
    const needs = smartProfile(driver, track).needs;
    const radius = Math.min(Math.floor(N / 2), Math.round(45 / ds));
    const closest = new Int32Array(N).fill(radius + 1);
    for (const corner of corners) {
      const kind = needs.get(corner.k).kind;
      for (const anchor of [corner.minI, ...corner.apexes.map(apex => apex.i)]) {
        for (let offset = -radius; offset <= radius; offset++) {
          const i = (anchor + offset + N) % N, gap = Math.abs(offset);
          if (gap >= closest[i]) continue;
          closest[i] = gap;
          coastOnly[i] = kind === 'brake' ? 0 : 1;
        }
      }
    }
  }

  function update(car) {
    cue.urgency = cue.end = 0;
    cue.target = -1;
    cue.reason = '';
    const speed = car.speed;
    if (!car.trackInfo || speed <= 0.5 || !car.grounded || car.flying || car.surface === 'water') return;
    const { cfg } = car, { aero, engine, tire, modes } = cfg;
    const speedSq = speed * speed;
    const downforce = aero.downforce / (cfg.maxSpeed * cfg.maxSpeed);
    const maxDf = 1.6 * aero.downforce;
    const drag = aero.drag * car.dragMul();
    const drs = Math.max(0, Math.min(1, car.drs || 0));
    const brakingDrag = drag / (1 - drs * (cfg.drs?.dragCut ?? 0.25));
    const rpm = Math.max(engine.idleRpm / engine.redline, Math.min(1, car.rpm / engine.redline));
    const engineBrake = engine.engineBrake * rpm;
    const rolling = aero.rolling;
    const modeGrip = (car.mode === 'accel' ? modes.accel.gripFactor : car.mode === 'boat' ? modes.boat.landGrip : 1)
      * (car.form === 'spike' ? cfg.booster.gripFactor : 1);
    const wear = car.tyreLateralGrip ?? 1, brakeWear = car.tyreBrakeGrip ?? 1;
    const load = car.load || 0;
    const coastLoad = Math.max(-1, -(engineBrake + rolling + drag * speedSq) / tire.loadAccel);
    const lat = latBase(cfg), oldLat = cfg.steerLatOld ?? cfg.steerLat;
    const cornerSafety = 0.94; // 조향이 라인에 정확히 맞지 않을 때를 위한 여유
    const gripUse = cornerSafety * (cfg.steerGripUse ?? 0.96);
    const frontLoss = cfg.steerLatLoad || 0;
    const rearGrip = tire.rearGrip ?? 1.25;
    const kerbLoss = cfg.kerb?.gripLoss ?? 0;
    const off = car.form === 'spike' ? 0 : car.offK || 0;
    const offGripLoss = 1 - (car.runoff ? 0.9 : cfg.offroad.gripFactor);
    const offDrag = cfg.offroad.drag * (car.runoff ? 0.3 : 1);
    const gears = car.gearSpeeds(), topMul = car.aeroTopMul();
    const modeSpeed = car.mode === 'accel' ? modes.accel.speedFactor : 1;
    const power = 0.9 * engine.power * (car.mode === 'accel' ? modes.accel.powerFactor : 1)
      * (1 + (cfg.tow?.powerGain ?? 0) * (car.tow || 0));
    const pull = (cfg.draft?.pullAccel ?? 0) * (car.draft || 0) * (1 + Math.min(2, car.draftTrain || 0) * (cfg.draft?.trainGain ?? 0));
    const top = Math.min(cfg.maxSpeed * modeSpeed, gears[gears.length - 1] * engine.limiter / engine.redline) * topMul;
    const { brakeRise, brakeFall, throttleRise, throttleFall } = cfg.input;
    // DRS는 브레이크 페달이 30%를 넘으면 약 0.12초에 걸쳐 닫힌다.
    const drsCloseAt = Math.max(0, (0.3 - car.brk) / brakeRise);
    const currentGear = Math.min(gears.length - 1, Math.max(0, car.gear - 1));
    const gasLoad = Math.max(load, Math.min(1, Math.max(0, power / gears[currentGear] + pull - drag * speedSq - rolling) / tire.loadAccel));
    const start = car.trackInfo.index % N;
    if (water[start]) return;
    // 뒤 코너를 끌어오지 않도록 차가 지나간 샘플만큼 출발점을 보정한다.
    const sample = car.trackInfo.sample, tangent = sample?.tan;
    const shift = tangent ? (car.pos.x - sample.pos.x) * tangent.x + (car.pos.z - sample.pos.z) * tangent.z : 0;
    const latError = (car.trackInfo.lateral ?? line.offset[start]) - line.offset[start];
    const lookIndex = (start + Math.round(speed * 0.15 / ds)) % N;
    const headingError = Math.atan2(
      car.fwd.x * tangentZ[lookIndex] - car.fwd.z * tangentX[lookIndex],
      car.fwd.x * tangentX[lookIndex] + car.fwd.z * tangentZ[lookIndex],
    );
    const correction = (1.85 * Math.max(-0.3, Math.min(0.3, headingError)) - 0.16 * latError) / speed;
    const recoveryRange = Math.max(5, speed * 0.32);
    const steerDemand = Math.abs(-curve[lookIndex] + correction);
    const currentGrip = lat * modeGrip * wear * gripUse * (1 + Math.min(maxDf, downforce * speedSq));
    const straight = Math.abs(curve[start]) < 1 / 550;
    const nearEdge = Math.abs(latError) > 2.5 && Math.abs(headingError) > 0.12;
    const needsSteeringRoom = speed > 8 && (!straight || nearEdge) && (
      Math.abs(car.steerIn) > 0.78 || Math.abs(latError) > 0.9 || steerDemand * speedSq > currentGrip * 1.06
    );
    const baseBrake = Math.min(cfg.brake, tire.brakeGrip * modeGrip * brakeWear);
    const brakeLoad = Math.max(-1, coastLoad - baseBrake / tire.loadAccel);
    const horizon = Math.max(135, speed * 1.35 + speedSq / (2 * Math.max(5, baseBrake + drag * speedSq * 0.35)));
    const length = Math.min(size, 1 + Math.floor((N - 1) / stride));
    const firstStep = stride - start % stride;
    let last = 0, gas = speedSq, coast = speedSq, stopping = speedSq, time = 0, stopTime = 0;
    // 같은 도로 위에서 액셀 유지, 액셀 떼기, 즉시 최대 제동의 세 가지를 예측한다.
    for (let k = 0; k < length; k++) {
      const row = k === 0 ? start : start + firstStep + (k - 1) * stride;
      const i = row < N ? row : row - N;
      if (water[i]) break;
      const d = Math.max(0, distance[row] - distance[start] - shift);
      const live = Math.max(0, 1 - d / Math.max(8, speed * 0.35));
      const onDirt = Math.max(outside[i], off * live);
      const grip = modeGrip * (1 - offGripLoss * onDirt) * (1 - kerbLoss * Math.max(kerb[i], (car.kerbK || 0) * live));
      const bankLat = cfg.bankGrip ? bank[i] * cfg.bankGrip : 0;
      const liftLoad = coastLoad + (load - coastLoad) * live;
      const stopLoad = brakeLoad + (load - brakeLoad) * live;
      const accelLoad = gasLoad + (load - gasLoad) * live;
      const liftUse = gripUse * Math.min(1 - frontLoss * liftLoad, rearGrip * (1 + tire.loadShift * steerRearLoad(cfg, liftLoad)));
      const brakeUse = gripUse * Math.min(1 - frontLoss * stopLoad, rearGrip * (1 + tire.loadShift * steerRearLoad(cfg, stopLoad)));
      const gasUse = gripUse * Math.min(1 - frontLoss * accelLoad, rearGrip * (1 + tire.loadShift * accelLoad));
      const curv = Math.abs(curve[i]);
      // 지금 자세에서 필요한 조향은 차 바로 앞의 위험에만 쓴다.
      // 다음 코너까지 같은 방향 오차가 이어진다고 가정하지 않는다.
      recovery[k] = needsSteeringRoom && d < recoveryRange
        ? Math.max(curv, steerDemand * (1 - d / recoveryRange))
        : 0;
      if (oldSteering) {
        lift[k] = cornerLimit(curv, cornerSafety * oldLat * wear * (1 - frontLoss * liftLoad), cornerSafety * bankLat, downforce * cfg.steerLatDownforce, maxDf * cfg.steerLatDownforce, 0.5 * oldLat);
        brake[k] = cornerLimit(curv, cornerSafety * oldLat * wear * (1 - frontLoss * stopLoad), cornerSafety * bankLat, downforce * cfg.steerLatDownforce, maxDf * cfg.steerLatDownforce, 0.5 * oldLat);
        throttleLimit[k] = cornerLimit(curv, cornerSafety * oldLat * wear * (1 - frontLoss * accelLoad), cornerSafety * bankLat, downforce * cfg.steerLatDownforce, maxDf * cfg.steerLatDownforce, 0.5 * oldLat);
      } else {
        lift[k] = cornerLimit(curv, lat * grip * wear * liftUse, bankLat * grip * liftUse, downforce, maxDf, 0.5 * lat * liftUse);
        brake[k] = cornerLimit(curv, lat * grip * wear * brakeUse, bankLat * grip * brakeUse, downforce, maxDf, 0.5 * lat * brakeUse);
        throttleLimit[k] = cornerLimit(curv, lat * grip * wear * gasUse, bankLat * grip * gasUse, downforce, maxDf, 0.5 * lat * gasUse);
      }
      liftLimit[k] = lift[k];
      brakeLimit[k] = brake[k];
      if (coastOnly[i]) brake[k] = Infinity;
      brakeCorner[k] = liftCorner[k] = k;
      point[k] = i;
      tyres[k] = tire.brakeGrip * grip * brakeWear;
      roadForce[k] = rolling + cfg.gravity * grade[i] + offDrag * speed * onDirt;
      times[k] = time;
      distances[k] = d;
      liftSpeed[k] = coast;
      throttleSpeed[k] = gas;
      brakeSpeed[k] = stopping;
      last = k;
      if (d >= horizon && k > 0) break;
      const nextRow = row + (k === 0 ? firstStep : stride);
      const step = Math.max(0.05, distance[nextRow] - distance[start] - shift - d);
      const v = Math.sqrt(gas), vb = Math.sqrt(stopping);
      const dt = step / Math.max(5, v), dtBrake = step / Math.max(5, vb);
      let gear = currentGear;
      if (!car.manual) {
        while (gear > 0 && v < gears[gear - 1] * 0.82) gear--;
        while (gear + 1 < gears.length && v > gears[gear] * 0.94) gear++;
      }
      const resistance = roadForce[k];
      const drive = Math.min(tire.traction * (1 + Math.min(maxDf, downforce * gas)) * grip, power / gears[gear]) + pull;
      // 최고 속도는 액셀을 계속 밟는 경우의 가속 예측에만 쓰인다.
      const mid = time + dt * 0.5;
      const pedalGas = Math.min(1, car.thr + mid * throttleRise);
      const tailBrake = Math.max(0, car.brk - mid * brakeFall);
      const net = Math.min(
        pedalGas * drive - (1 - pedalGas) * engineBrake - Math.min(currentBrakeAt(k, gas), cfg.brake * tailBrake) - drag * gas - resistance,
        (top - v) * 2.5,
      );
      gas = Math.max(0, gas + 2 * step * net);
      const release = Math.max(0, car.thr - mid * throttleFall);
      coast = Math.max(0, coast + 2 * step * (
        release * (drive + engineBrake) - engineBrake - Math.min(currentBrakeAt(k, coast), cfg.brake * tailBrake) - drag * coast - resistance
      ));
      const midBrake = stopTime + dtBrake * 0.5;
      const pedal = Math.min(1, (car.brk || 0) + midBrake * brakeRise);
      const brakeForce = Math.min(cfg.brake * pedal, currentBrakeAt(k, stopping));
      const brakeRelease = Math.max(0, (car.thr || 0) - midBrake * throttleFall);
      const closing = drs > 0 ? Math.max(0, Math.min(1, (midBrake - drsCloseAt) / (0.12 * drs))) : 0;
      const stopDrag = drag + (brakingDrag - drag) * closing;
      stopping = Math.max(0, stopping + 2 * step * (brakeRelease * (drive + engineBrake) - brakeForce - engineBrake - stopDrag * stopping - resistance));
      time += dt;
      stopTime += dtBrake;
    }

    function currentBrakeAt(k, speedSq) {
      return tyres[k] * (1 + Math.min(maxDf, downforce * speedSq));
    }

    // 코너의 옆 접지 한계를 앞 구간으로 전달한다. 직선은 자체 속도 제한이 없다.
    for (let k = last - 1; k >= 0; k--) {
      const step = 2 * (distances[k + 1] - distances[k]);
      const coastForce = roadForce[k] + engineBrake;
      const tyre = tyres[k];
      const next = brake[k + 1];
      const allowed = Math.min(
        beforeLimit(next, step, brakingDrag, coastForce + Math.min(cfg.brake, tyre * (1 + maxDf))),
        beforeLimit(next, step, brakingDrag + tyre * downforce, coastForce + tyre),
      );
      if (allowed < brake[k]) {
        brake[k] = allowed;
        brakeCorner[k] = brakeCorner[k + 1];
      }
      const canLift = beforeLimit(lift[k + 1], step, drag, coastForce);
      if (canLift < lift[k]) {
        lift[k] = canLift;
        liftCorner[k] = liftCorner[k + 1];
      }
    }

    const liftLag = speed * (power / gears[currentGear] + engineBrake) * (car.thr || 0) ** 2 / throttleFall;
    const currentBrake = Math.min(cfg.brake, tyres[0] * (1 + Math.min(maxDf, downforce * speedSq)));
    // 실제 브레이크는 페달이 끝까지 움직이기 전에 타이어 한계에 닿을 수 있다.
    const pedalCap = currentBrake / cfg.brake;
    const padLag = speed * currentBrake * pedalCap / brakeRise;
    const brakeLag = padLag + liftLag;
    const padLeft = Math.max(0, 1 - (car.brk || 0) / pedalCap);
    const lagNow = padLag * padLeft ** 2 + liftLag;
    const safety = 2 * speed * currentBrake * 0.09;
    const WARN = 0.85;
    let brakeHelps;
    function roadOverrun(speeds, limits, timeLimit) {
      // 핸들로 라인을 따라가는 짧은 예측. 라인을 놓쳐도 도로 안이면 된다.
      let error = latError;
      let heading = Math.atan2(
        tangentX[start] * car.fwd.z - tangentZ[start] * car.fwd.x,
        tangentX[start] * car.fwd.x + tangentZ[start] * car.fwd.z,
      );
      let slip = -(car.slip || 0), yaw = car.yawRate || 0, elapsed = 0, overrun = 0;
      for (let k = 0; k < last && elapsed < timeLimit; k++) {
        const i = point[k], next = point[k + 1];
        const segment = distances[k + 1] - distances[k];
        if (segment <= 0) continue;
        const v = Math.sqrt(Math.max(1, (speeds[k] + speeds[k + 1]) * 0.5));
        const dt = Math.min(segment / v, timeLimit - elapsed);
        if (dt < 0.001) continue;
        const fraction = dt * v / segment;
        const bend = Math.atan2(
          tangentX[i] * tangentZ[next] - tangentZ[i] * tangentX[next],
          tangentX[i] * tangentX[next] + tangentZ[i] * tangentZ[next],
        ) * fraction;
        const curv = Math.abs(curve[i]);
        const cap = Math.min(cfg.steerRate, (curv > 0 ? curv * limits[k] : currentGrip) / (cornerSafety * v));
        const want = bend / dt - 3 * heading - 0.18 * error;
        const turn = Math.max(-cap, Math.min(cap, want));
        const response = tire.yawResponse * (1 - (tire.yawResponseHighSpeed || 0) * Math.min(1, v / cfg.maxSpeed));
        yaw += (turn - yaw) * (1 - Math.exp(-response * dt));
        const rotated = yaw * dt;
        slip = (slip - rotated) * Math.exp(-cfg.grip * dt);
        const endHeading = heading + rotated - bend;
        error += dt * v * Math.sin((heading + endHeading) * 0.5 + slip);
        heading = endHeading;
        elapsed += dt;
        const left = leftRoom[i] + (leftRoom[next] - leftRoom[i]) * fraction;
        const right = rightRoom[i] + (rightRoom[next] - rightRoom[i]) * fraction;
        overrun = Math.max(overrun, -left - error, error - right);
      }
      return overrun;
    }
    function brakeKeepsRoom() {
      // 작은 예측 오차를 넘고, 브레이크로 실제 여유가 생길 때만 빨강을 쓴다.
      const coast = roadOverrun(liftSpeed, liftLimit, 0.50);
      return coast > 1.5 && roadOverrun(brakeSpeed, brakeLimit, 0.50) <= 0.4;
    }
    let emergency = -1;
    let steeringLift = -1;
    for (let k = 0; k <= last; k++) {
      // 가장 느린 한 점만 보면 연속 코너의 앞 굽이를 건너뛸 수 있다.
      const gentle = coastOnly[point[k]];
      const tolerance = gentle ? 3 : 0.35;
      if (times[k] > WARN) break;
      const curv = Math.abs(curve[point[k]]);
      const steeringLimit = curv > 0 ? curv * liftLimit[k] : currentGrip;
      const wide = recovery[k] > curv && liftSpeed[k] * recovery[k] > steeringLimit * (gentle ? 1.14 : 1.05);
      const close = !straight || distances[k] < speed * 0.55;
      const tooFast = close && liftSpeed[k] > liftLimit[k] + 2 * tolerance * Math.sqrt(liftLimit[k]) &&
        brakeSpeed[k] > brakeLimit[k] - safety;
      if (!wide && !tooFast) continue;
      if (gentle && !(brakeHelps ??= brakeKeepsRoom())) {
        if (steeringLift < 0) steeringLift = k;
        continue;
      }
      emergency = k;
      cue.reason = gentle ? 'coast-road' : wide ? 'steering' : 'speed';
      break;
    }
    let brakeIn = Infinity, brakeEnd = 0;
    let liftIn = steeringLift < 0 ? Infinity : times[steeringLift];
    let liftEnd = steeringLift < 0 ? 0 : distances[steeringLift];
    if (emergency >= 0) {
      brakeIn = 0;
      brakeEnd = distances[emergency];
      cue.target = point[emergency];
    }
    let brakeTarget = cue.target, liftTarget = steeringLift < 0 ? -1 : point[steeringLift];
    // 표본 하나에서 살짝 넘는 정도면 탈출 가속을 막지 않는다.
    const throttleMargin = 0.9; // v²에서 약 0.45 m/s 차이
    for (let k = 0; k <= last && times[k] <= WARN; k++) {
      const b = brakeCorner[k], l = liftCorner[k];
      const needsBrake = !coastOnly[point[b]] && liftSpeed[b] > liftLimit[b] + 2 * Math.sqrt(liftLimit[b]) * 0.35;
      const canWait = brake[k] - throttleSpeed[k] - (k === 0 ? lagNow : brakeLag) - safety;
      if (needsBrake && brakeIn === Infinity && (canWait < 0 || (k === 0 && brakeSpeed[b] > brake[b]))) {
        // 직선에서 예상 제동이 목표에 닿으면 노랑을 유지한다. 샘플 사이의 작은 속도 차이는 허용한다.
        const hasRoom = straight && distances[b] > 0.65 * speed &&
          brakeSpeed[b] <= brakeLimit[b] + 1.2 * Math.sqrt(brakeLimit[b]);
        brakeIn = k === 0 ? (hasRoom ? 0.12 : 0) : (times[k - 1] + times[k]) * 0.5;
        brakeEnd = distances[b];
        brakeTarget = point[b];
      }
      if (times[k] < liftIn && throttleSpeed[l] > throttleLimit[l] + throttleMargin * Math.sqrt(throttleLimit[l]) &&
          throttleSpeed[k] + liftLag > lift[k]) {
        liftIn = times[k];
        liftEnd = distances[l];
        liftTarget = point[l];
      }
      if (times[k] < liftIn && throttleSpeed[k] > throttleLimit[k] + throttleMargin * Math.sqrt(throttleLimit[k])) {
        liftIn = times[k];
        liftEnd = distances[k];
        liftTarget = point[k];
      }
    }
    if (brakeIn === 0 || (brakeIn <= liftIn && brakeIn < WARN)) {
      cue.urgency = brakeIn === 0 ? 2 : 1 - brakeIn / WARN * 0.65;
      cue.end = brakeEnd;
      cue.target = brakeTarget;
      if (!cue.reason) cue.reason = brakeIn === 0 ? 'speed' : 'prepare';
    } else if (liftIn < WARN) {
      cue.urgency = 1 - liftIn / WARN * 0.65;
      cue.end = liftEnd;
      cue.target = liftTarget;
      cue.reason = 'lift';
    }
  }
  return cue;
}
