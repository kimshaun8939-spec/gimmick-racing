const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));

export function createTyres(config) {
  const { lifeM = 11000, lateralLoss = .12, brakeLoss = .11 } = config || {};
  const wear = [0, 0, 0, 0];
  return {
    wear,
    get health() { return 1 - wear.reduce((sum, w) => sum + w, 0) / 4; },
    reset(car) {
      wear.fill(0);
      car.tyreLateralGrip = car.tyreBrakeGrip = 1;
    },
    step(car, dt) {
      if (!car.grounded || car.flying || car.surface === 'water') return;
      const distance = Math.abs(car.forwardSpeed) * dt;
      const slip = clamp(car.tyreSlip || 0, 0, 1);
      const brake = clamp(car.brk || 0, 0, 1);
      const off = car.runoff || car.pit?.inLane ? 0 : clamp(car.offK || 0, 0, 1);
      const turn = clamp((car.latG || 0) / 2, -1, 1);
      const base = distance / lifeM * (1 + .9 * slip + .42 * brake + .55 * off);
      for (let i = 0; i < 4; i++) {
        const load = 1 + .22 * turn * (i % 2 ? -1 : 1) + (i < 2 ? .16 : -.16) * brake;
        wear[i] = Math.min(1, wear[i] + base * load);
      }
      const loss = 1 - this.health;
      car.tyreLateralGrip = 1 - loss * lateralLoss;
      car.tyreBrakeGrip = 1 - loss * brakeLoss;
    },
  };
}
