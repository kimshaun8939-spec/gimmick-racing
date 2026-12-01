// 아이온 · 전기 콘셉트 · 고속 코너
import { coachwork } from './carBody_coachwork.js';

const shape = {
  square: 3.8,
  grilleBars: 1,
  deckVents: [[.687,-1.83,.59,.43,6]],
  sideBand: [.867,.335,-.28,1.30],
  shell: [[-2.47,.49,.26,.62],[-2.07,.67,.23,.68],[-1.25,.84,.21,.84],[-.36,.86,.20,.71],[.58,1.04,.22,.75],[1.54,1.08,.22,.87],[2.22,.94,.25,.57],[2.58,.47,.29,.41]],
  windshield: [0.95,0.646,0.57,0.24,1.25,0.35],
  backlight: [-1.47,0.655,0.49,-0.65,1.24,0.34],
  roofRise: 0.07,
  roof: "paint",
  pillar: 0.03,
  helmet: [0,1.01,-0.21],
  single: true,
  mirror: [0.86,0.833,0.66],
  door: [0.868,0.48,-0.16,1.23],
  headlight: [0.67,0.49,2.35,0.31,0.057,0.36],
  taillight: [0.35,0.564,0.34,0.045],
  vent: [0.61,0.62,-1.52,0.2,0.16],
  grille: [0,0.34,2.53,0.62,0.11],
  sill: 0.204,
  splitter: 1.36,
  wing: [0.777,1.13,0.32],
  tailDeck: 0.63,
  diffuser: 1.03,
  exhaust: [[-0.26,0.37,-2.46,0.053],[0.26,0.37,-2.46,0.053]],
  wheels: [1.5,-1.39,0.947,0.326,0.25],
  rearTrack: -0.215,
  hull: [0.87,0.75,0.96,0.11],
  motor: [0.32,0.25,-2.52],
  flightWing: [0.88,0.74,0.17],
  flightTail: [0,0.75,-1.18],
  lean: 0.034,
};

export function buildTrident(args) {
  return coachwork(args, shape);
}
