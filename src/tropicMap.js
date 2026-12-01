export { buildTrack } from './tropicTrack.js';
export { buildScenery } from './tropicScenery.js';

export function buildProps(track) {
  let clock=0, replayClock=null;
  const setClock = seconds => {
    clock=seconds;
    replayClock=null;
    track.setRaceClock(seconds);
  };
  return {
    setRaceClock:setClock,
    setReplayClock(seconds) {
      replayClock=seconds;
      track.setRaceClock(seconds);
      track.drawTide?.(seconds,true);
    },
    reset() { setClock(0); },
    animate() {
      track.drawTide?.(replayClock??clock);
    },
    update() {},
  };
}
