// Map-owned visual presets; unknown maps never opt in implicitly.
import { settings } from './settings.js';
export const GFX_MAPS = new Set(['gp', 'moon', 'volcano', 'glacier', 'starter', 'sea', 'jungle', 'neon', 'mirage', 'foundry', 'quarry', 'autumn', 'harbor', 'reef', 'blossom', 'skinight', 'rally', 'tropic', 'castle', 'roadworks']);
export const MAP_GRADES = {
 gp: {contrast:1.002,saturation:1.004,vignette:.018,bloom:.025,cool:[1,1,1],warm:[1,1,1]},
 moon: {contrast:1.002,saturation:1,vignette:.015,bloom:.018,cool:[1,1,1],warm:[1,1,1]},
 volcano: {contrast:1.003,saturation:1.004,vignette:.02,bloom:.035,cool:[1,1,1],warm:[1,1,1]},
 mirage: {contrast:1.003,saturation:1.006,vignette:.025,bloom:.025,cool:[1,1,1],warm:[1.002,1,1]},
 quarry: {contrast:1.004,saturation:1.014,vignette:.016,bloom:.038,cool:[.996,1,1.004],warm:[1.003,1,.997]},
 autumn: {contrast:1.002,saturation:1.003,vignette:.016,bloom:.025,cool:[.998,1,1.002],warm:[1.002,1,.998]},
 harbor: {contrast:1.002,saturation:1.006,vignette:.012,bloom:.038,cool:[.999,1,1.002],warm:[1.002,1,.999]},
 reef: {contrast:1.003,saturation:1.005,vignette:.018,bloom:.026,cool:[.997,1.002,1.004],warm:[1.004,1.001,.997]},
 blossom: { contrast: 1.008, saturation: 1.015, vignette: .012, bloom: .018, cool: [.999, 1.002, 1.003], warm: [1.006, 1.002, .998] },
 skinight: {contrast:1.003,saturation:1.006,vignette:.016,bloom:.029,cool:[.997,1,1.004],warm:[1.004,1,.997]},
 rally: { contrast:1.003, saturation:1.007, vignette:.016, bloom:.022, cool:[.998,1,1.003], warm:[1.004,1,.997] },
 tropic: { contrast:1.003, saturation:1.006, vignette:.012, bloom:.018, cool:[.998,1.002,1.002], warm:[1.002,1,.998] },
 castle: { contrast:1.007, saturation:1.008, vignette:.014, bloom:.021, cool:[.996,1.001,1.004], warm:[1.005,1.002,.996] },
 roadworks: { contrast:1.003, saturation:1.008, vignette:.014, bloom:.018, cool:[.998,1,1.003], warm:[1.004,1,.997] },
 foundry: {contrast:1.004,saturation:1.006,vignette:.03,bloom:.07,cool:[1,1,1],warm:[1.003,1.001,1]},
 jungle: {contrast:1.003,saturation:1.006,vignette:.025,bloom:.025,cool:[1,1,1],warm:[1,1,1]},
 neon: {contrast:1.004,saturation:1.008,vignette:.025,bloom:.085,cool:[.999,1,1.002],warm:[1.001,1,1]},
 glacier: { contrast: 1.008, saturation: .995, vignette: .045, bloom: .11, cool: [.997,1,1.004], warm: [1.004,1.001,.998] },
 sea: {contrast:1.004,saturation:1.008,vignette:.025,bloom:.03,cool:[1,1,1],warm:[1.003,1.001,1]},
 starter: { contrast: 1.004, saturation: 1.008, vignette: .025, bloom: .055, cool: [1,1,1], warm: [1.002,1.001,1] }
};
export const NEUTRAL_GRADE = {contrast:1,saturation:1,vignette:0,bloom:0,cool:[1,1,1],warm:[1,1,1]};
// Coarse touch also covers tablets and mobile browsers in desktop-site mode.
export const mobileGraphics = typeof navigator !== 'undefined' && (
  navigator.userAgentData?.mobile === true || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.maxTouchPoints > 0 && globalThis.matchMedia?.('(pointer: coarse)').matches)
);

export function reducedGraphics(quality = settings.get('quality')) {
  return quality === 'low' || (mobileGraphics && quality === 'auto');
}

export function gfxEnabled(map = new URLSearchParams(location.search).get('map'), quality = settings.get('quality')) {
 const force = new URLSearchParams(location.search).get('gfx');
 return GFX_MAPS.has(map) && force !== '0' && (force === '2' || quality !== 'low');
}
