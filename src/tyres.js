const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function createTyres(config, lapLength, lapSeconds) {
  const { wearPerLap = .194, minWearPerLap = .15, lateWear = .25,
    lateralLoss = .28, brakeLoss = .20, tractionLoss = .24, driveLoss = .79,
    squealGain = .20, warnHealth = .30, referenceSeconds = 52, referenceGain = 2.9 } = config || {};
  // 한 바퀴가 긴 코스는 1바퀴당 마모율을 낮춰 피트 한 번의 가치를 맞춘다.
  const lapScale = Math.min(2.2, Math.sqrt(lapSeconds / referenceSeconds));
  const minWear = minWearPerLap * clamp(Math.sqrt(lapSeconds / 140), 1, 1.25);
  const wearScale = Math.max(minWear, wearPerLap * (referenceSeconds / lapSeconds) ** .95);
  // 짧은 코스에서도 네 번째 바퀴를 버티는 손해가 피트 시간과 비교될 만큼 커진다.
  const lateRate = lateWear * clamp((referenceSeconds * 1.6 / lapSeconds) ** 1.2, 1, 2);
  const wear = [0, 0, 0, 0];
  const used = [0, 0, 0, 0];
  let age = 0;
  const wearAt = use => use < .68 ? use : 1 - .32 * Math.exp(-((use - .68) / .32));
  // 봇과 HUD에서 같은 랩 손해 추정식을 쓴다.
  const lapLoss = laps => {
    const extra = Math.max(0, laps - 1.65);
    const loss = referenceGain * lapScale * (laps + .88 * extra * extra);
    const threshold = lapSeconds * .20, tail = lapSeconds * .23;
    return loss <= threshold ? loss : threshold + tail * (1 - Math.exp(-(loss - threshold) / tail));
  };
  return {
    wear,
    lapLoss,
    get age() { return age; },
    get changeGain() { return lapLoss(age); },
    get health() { return 1 - wear.reduce((sum, w) => sum + w, 0) / 4; },
    get worn() { return this.health <= warnHealth; },
    reset(car) {
      age = 0;
      used.fill(0);
      wear.fill(0);
      this.applyGrip(car);
    },
    applyGrip(car) {
      const loss = 1 - this.health;
      car.tyreLateralGrip = 1 - loss * lateralLoss;
      car.tyreBrakeGrip = 1 - loss * brakeLoss;
      car.tyreTractionGrip = 1 - loss * tractionLoss;
      car.tyreDriveGrip = 1 - loss * driveLoss;
      car.tyreSquealGain = 1 + loss * squealGain;
    },
    step(car, dt) {
      if (car.pit && car.pit.phase !== 'road') return;
      const distance = Math.max(0, car.forwardSpeed) * dt;
      const lap = distance / lapLength;
      age += lap;
      const onRoad = car.grounded && !car.flying && car.surface !== 'water';
      const slip = clamp((car.tyreSquealGain > 1 ? car.tyreWearSlip : car.tyreSlip) || 0, 0, 1);
      const brake = clamp(car.brk || 0, 0, 1);
      const off = car.runoff ? 0 : clamp(car.offK || 0, 0, 1);
      const turn = clamp((car.latG || 0) / 2, -1, 1);
      const base = lap * wearScale * (onRoad ? 1 + .28 * slip + .17 * brake + .35 * off : 1);
      const late = lateRate * Math.max(0, age - 2.35) ** 2;
      for (let i = 0; i < 4; i++) {
        const load = onRoad ? 1 + .22 * turn * (i % 2 ? -1 : 1) + (i < 2 ? .16 : -.16) * brake : 1;
        used[i] += base * load;
        wear[i] = wearAt(used[i] + late);
      }
      this.applyGrip(car);
    },
  };
}
