import { buildQuarryGate } from './quarryGate.js';
import { quarryMaterials } from './quarryScenery.js';

export function buildQuarryProps(track, scene) {
  const gate = buildQuarryGate(track, scene, quarryMaterials());
  track.quarryGate = gate;
  return {
    gate,
    setRaceClock: gate.setRaceClock,
    setReplayClock: gate.draw,
    reset: gate.reset,
    animate: () => gate.draw(),
    update() {},
  };
}
