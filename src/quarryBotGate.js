import { quarryGateState } from './quarryGate.js';

/** Decide at the fork, then keep that route until the merge. Times are in seconds. */
export function canUseQuarryGate(gate, raceClock, arrival, crossing, margin = 0.25) {
  if (![raceClock, arrival, crossing, margin].every(Number.isFinite) ||
      arrival < 0 || crossing <= 0 || margin < 0) return false;
  const atNose = quarryGateState(gate, raceClock + arrival);
  return atNose.open && atNose.remaining >= crossing + margin;
}
