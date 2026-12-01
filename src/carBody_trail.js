// 로버 · 미니 오프로더 · 험한 길
import { coachwork } from './carBody_coachwork.js';

const shape = {
  square: 7.2,
  grilleBars: 7,
  verticalGrille: true,
  archTrim: true,
  roofRails: true,
  fog: [.37,.574,1.933,.052],
  sideBand: [.83,.64,-.04,1.11],
  shell: [[-1.93,0.733,0.43,1.03],[-1.72,0.85,0.395,1.1],[-0.97,0.9,0.37,1.12],[-0.31,0.82,0.355,1.11],[0.42,0.825,0.35,1.07],[1.02,0.908,0.37,1.02],[1.54,0.871,0.4,0.97],[1.89,0.745,0.44,0.91]],
  windshield: [0.68,1.016,0.66,0.39,1.75,0.63],
  backlight: [-1.77,1.01,0.665,-1.53,1.75,0.65],
  roofRise: 0.055,
  roof: "accent",
  pillar: 0.047,
  quarter: -0.52,
  helmet: [0,1.43,-0.2],
  mirror: [0.9,1.205,0.57],
  door: [.82,.80,-.04,1.00],
  headlight: [0.585,0.847,1.86,0.29,0.19,0.07],
  roundLamps: true,
  taillight: [0.57,0.855,0.15,0.19],
  vent: [0.58,0.995,1.09,0.24,0.081],
  grille: [0,0.78,1.904,0.68,0.25],
  sill: 0.36,
  splitter: 1.46,
  wing: [1.04,1.38,0.29],
  tailDeck: 1.024,
  diffuser: 1.31,
  exhaust: [[0.43,0.5,-1.93,0.065]],
  wheels: [1.13,-1.03,0.778,0.394,0.24],
  hull: [1.07,0.98,0.79,0.06],
  motor: [0.49,0.41,-1.96],
  flightWing: [0.84,1.01,0.13],
  flightTail: [0,1.1,-1.59],
  lean: 0.09,
};

export function buildTrail(args) {
  return coachwork(args, shape);
}
