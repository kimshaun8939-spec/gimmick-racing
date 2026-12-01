import { buildHarborGate } from './harborGate.js';
export { buildHarborTrack as buildTrack } from './harborTrack.js';
export { buildHarborScenery as buildScenery } from './harborScenery.js';

export function buildProps(track, scene) {
  const gate = buildHarborGate(track, scene);
  track.harborGate = gate;
  return {
    gate, setRaceClock: gate.setRaceClock, setReplayClock: gate.draw, reset: gate.reset,
    animate: () => gate.draw(), update() {},
  };
}
