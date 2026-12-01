// 벡터 · 랠리크로스 · 급코너 탈출
import { coachwork } from './carBody_coachwork.js';

const shape = {
  square: 5.3,
  grilleBars: 3,
  archTrim: true,
  fog: [.54,.537,2.276,.068],
  sideBand: [.906,.515,-.26,1.24],
  deckVents: [[.85,1.23,.44,.37,4]],
  shell: [[-2.14,0.84,0.35,0.89],[-1.83,0.98,0.28,0.97],[-1.16,1,0.275,0.99],[-0.57,0.912,0.26,0.97],[0.55,0.89,0.26,0.91],[1.25,0.98,0.28,0.82],[1.91,0.96,0.3,0.76],[2.25,0.79,0.36,0.69]],
  windshield: [0.93,0.84,0.74,0.38,1.55,0.65],
  backlight: [-1.96,0.87,0.73,-1.48,1.57,0.62],
  roofRise: 0.035,
  roof: "accent",
  pillar: 0.043,
  quarter: -0.67,
  helmet: [0,1.22,-0.35],
  mirror: [0.956,1.015,0.78],
  door: [0.896,0.665,-0.19,1.41],
  headlight: [0.65,0.716,2.17,0.34,0.113,0.12],
  taillight: [0.64,0.777,0.21,0.175],
  vent: [0.57,0.79,1.52,0.27,0.086],
  grille: [0,0.603,2.25,0.685,0.201],
  sill: 0.27,
  splitter: 1.47,
  wing: [1.02,1.45,0.36],
  tailDeck: 0.88,
  diffuser: 1.42,
  exhaust: [[0,0.402,-2.155,0.087]],
  wheels: [1.3,-1.18,0.851,0.353,0.255],
  hull: [1.01,0.93,0.84,0.11],
  motor: [0.5,0.34,-2.18],
  flightWing: [0.88,0.95,-0.14],
  flightTail: [0,1,-1.74],
  lean: 0.066,
};

export function buildCrossback(args) {
  return coachwork(args, shape);
}
