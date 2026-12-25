// 달리는 맛 (눈·귀) 모음 (2026-12-25, 사용자 요청 "주행할 때 시각적, 청각적 효과를 넣어서 더 재미있게")
//   1 tyre 타이어 자국·연기 / 2 scrape 긁힘 불꽃·쇳소리·쾅 / 3 brake 달아오르는 브레이크 / 4 pass 스치는 소리 / 5 moment 순간 연출 / 6 music 레이스 음악
//   주소 &fxoff=tyre,scrape 처럼 하나씩, &fxoff=all 이면 모두 끔 (= 고치기 전과 같음).
//   차의 값은 읽기만 하고 물리·봇·기록은 전혀 안 건드림. main.js가 매 프레임 update, 이벤트마다 event, 다시 시작 때 reset을 부름.
import { settings, graphicsTier } from './settings.js';
import { mobileGraphics } from './gfxConfig.js';
import { createParticles } from './fxParticles.js';
import { createFxAudio } from './fxAudio.js';
import { createTyreFx } from './tyreFx.js';
import { createScrapeFx, HOT, COOL } from './scrapeFx.js';
import { createBrakeFx } from './brakeFx.js';
import { createPassFx } from './passFx.js';
import { createMomentFx } from './momentFx.js';
import { createRaceMusic } from './raceMusic.js';

const NEAR = 45, NEAR_MAX = 3;

export function createFeelFx({ scene, track, mapName, car, model, race, raceSys, opponents, offroadFx, laps, online, params }) {
  const off = new Set((params.get('fxoff') || '').split(',').filter(Boolean)), all = off.has('all');
  const has = (k) => !all && !off.has(k);
  const parts = { tyre: has('tyre'), scrape: has('scrape'), brake: has('brake'), pass: has('pass'), moment: has('moment'), music: has('music') };
  const calm = () => !!settings.get('reducedMotion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
  const amount = () => Math.min(1.25, settings.get('speedFx') ?? 1) * (calm() ? 0.5 : 1) * [1, 0.7, 0.45][graphicsTier()];
  const small = mobileGraphics || settings.get('quality') === 'low';
  const audio = createFxAudio();
  const smoke = parts.tyre ? createParticles(scene, 'smoke', small ? 60 : 130) : null;
  const sparks = parts.scrape ? createParticles(scene, 'spark', small ? 110 : 260) : null;
  if (smoke) { smoke.density = 1; offroadFx.noTyreSmoke = true; } // 예전 뭉게 연기(하나마다 그림 호출 1번)를 대신함
  const tyre = parts.tyre ? createTyreFx({ scene, track: car.track, mapName, smoke, small }) : null;
  const scrape = parts.scrape ? createScrapeFx({ sparks, audio, power: amount }) : null;
  const brake = parts.brake ? createBrakeFx({ audio }) : null;
  const pass = parts.pass ? createPassFx({ track, audio }) : null;
  const moment = parts.moment ? createMomentFx({ audio, calm, solo: !online && !params.get('tutorial') && !params.get('academy') }) : null;
  const forced = params.get('music') === '1';
  const music = parts.music ? createRaceMusic({ mapName, volume: () => { const v = settings.get('musicVol') ?? 0; return forced && v <= 0 ? 0.6 : v; } }) : null;
  if (brake) {
    brake.attach(model);
    for (const e of opponents.entries) brake.attach(e.model);
    opponents.onChange((kind, e) => { if (kind === 'add') brake.attach(e.model); });
  }

  const events = new Set(), near = [], rivals = [];
  for (let i = 0; i < NEAR_MAX; i++) near.push({ car: null, view: null, model: null, box: null, d: 0 });
  for (let i = 0; i < 12; i++) rivals.push({ key: null, pos: null, vel: null });
  const spark = mapName === 'glacier' || mapName === 'moon' ? COOL : HOT;
  let nNear = 0, nRivals = 0, gap = 99, rear = false;

  function look() {
    nNear = nRivals = 0; gap = 99; rear = false;
    const limit = graphicsTier() === 2 ? 0 : NEAR_MAX, on = race.phase !== 'qualifying', speed = Math.max(8, car.vel.length());
    if (!on) return;
    for (const e of opponents.entries) {
      const v = e.remote ? e.renderView || e.view : e.car;
      if (!v?.pos || !v.vel) continue;
      if (nRivals < rivals.length) { const r = rivals[nRivals++]; r.key = e; r.pos = v.pos; r.vel = v.vel; }
      const d = v.pos.distanceTo(car.pos);
      gap = Math.min(gap, d / speed);
      if (d < 6.5 && Math.abs((v.pos.x - car.pos.x) * car.fwd.x + (v.pos.y - car.pos.y) * car.fwd.y + (v.pos.z - car.pos.z) * car.fwd.z) > 2.6) rear = true;
      if (!e.car || e.remote || d > NEAR || e.lod !== 'full' || !limit) continue;
      // 가까운 순서로 최대 3대
      let slot = -1;
      if (nNear < limit) slot = nNear++;
      else { let far = 0; for (let i = 1; i < nNear; i++) if (near[i].d > near[far].d) far = i; if (near[far].d > d) slot = far; }
      if (slot >= 0) { const s = near[slot]; s.car = e.car; s.view = e.car; s.model = e.model; s.box = e.model.normalBounds; s.d = d; }
    }
  }
  const st = { phase: '', lap: 1, laps, position: 1, clock: 0, cars: 1, speed: 0, gap: 99, last: false, rush: false };

  const api = {
    parts, tyre, scrape, brake, pass, moment, music, smoke, sparks, audio,
    /** car.events 하나 (비우기 전에) */
    event(e) { events.add(e); },
    update(dt, view) {
      if (all) { events.clear(); return; }
      look();
      const live = race.phase === 'racing' || race.phase === 'countdown';
      const power = amount();
      if (smoke) { smoke.density = power; smoke.update(dt); }
      if (sparks) sparks.update(dt);
      if (tyre && dt > 0) tyre.update(dt, car, view, model, near, nNear);
      if (scrape && dt > 0) scrape.update(dt, car, view, model.normalBounds, near, nNear, events, spark, rear);
      if (brake) brake.update(dt, car, model, near, nNear);
      if (pass) pass.update(dt, car, rivals, nRivals, !!scrape && scrape.level > 0.15, live);
      st.phase = race.phase; st.lap = race.lap; st.position = raceSys.me?.position || 1; st.clock = race.clock || race.time; st.cars = raceSys.active() ? opponents.entries.length + 1 : 1;
      st.speed = car.vel.length(); st.gap = gap; st.last = laps > 1 && race.lap >= laps; st.rush = !!car.rush?.active;
      if (moment) moment.update(dt, st);
      if (music) music.update(dt, st);
      events.clear();
    },
    camera(camera, view) { if (moment) moment.camera(camera, view); },
    /** 리플레이 동안 멈춘 불꽃·연기를 숨김 */
    hide(on) { smoke?.hide(on); sparks?.hide(on); },
    reset() {
      events.clear();
      tyre?.clear(); smoke?.clear(); sparks?.clear(); scrape?.reset(); pass?.reset(); moment?.reset(); music?.reset();
      brake?.reset([model, ...opponents.entries.map((e) => e.model)]);
    },
  };
  return api;
}
