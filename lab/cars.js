// 고를 수 있는 차 두 대. tune: 성능, create: 모델. 이펙트는 energy.js가 id로 고름
import * as H from './heroCar.js';

/** base 에너지 없이 달리는 속도, top 에너지를 쓸 때 더 오르는 정도, last 오래가는 정도, fill 드리프트로 모으는 빠르기, drag 드리프트 중 잃는 속도, r0·r1 드리프트 반지름(끝까지 꺾음/안 꺾음), grip 에너지를 쓰는 동안 코너를 도는 힘 */
export const CARS = [
  { id: 'volt', name: '볼트', kind: '속도형', color: '#6fb4ff', line: '에너지를 터뜨리면 더 빠르고, 쓰는 동안 코너도 잘 돌아요.', wake: ['깨어날수록 더 빨라지고, 완전히 깨어나면 코너도 잘 돌아요.', { '최고 속도': 5, '깨어나는 속도': 3, '드리프트': 3, '코너 도는 힘': 5 }], bars: { '최고 속도': 5, '모으는 속도': 3, '드리프트': 3, '오래가는 힘': 3 }, tune: { base: 63, top: 1.1, last: 1, fill: 1, drag: 0.15, r0: 52, r1: 98, grip: 1.5 }, create: (o) => H.createVolt(o) },
  { id: 'ember', name: '엠버', kind: '드리프트형', color: '#ff8a3c', line: '더 좁게 미끄러지고 빨리 모아서, 에너지가 오래가요.', wake: ['더 좁게 미끄러지고 더 빨리 깨어나요.', { '최고 속도': 3, '깨어나는 속도': 5, '드리프트': 5, '코너 도는 힘': 4 }], bars: { '최고 속도': 3, '모으는 속도': 5, '드리프트': 5, '오래가는 힘': 4 }, tune: { base: 61, top: 0.9, last: 1.2, fill: 1.25, drag: 0.11, r0: 46, r1: 90, grip: 1.3 }, create: (o) => H.createEmber(o) },
];
export const carOf = (id) => CARS.find((c) => c.id === id) || CARS[0];
