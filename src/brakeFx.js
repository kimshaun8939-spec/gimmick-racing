// 달아오르는 브레이크 (feelFx 3): 세게 밟을수록 디스크가 붉게 → 주황으로, 떼면 몇 초에 걸쳐 식음 + 고속 급브레이크의 낮은 소리.
//   바퀴는 이미 '바퀴 하나 = 재질 하나'로 묶여 있으므로(carBody_wheels.js), 그 셰이더의 디스크 부분에만 빛을 더함 → 그림 호출이 안 늘어남.
//   차마다 재질이 따로라서 온도도 차마다 따로.
import { follow } from './fxAudio.js';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

export function createBrakeFx({ audio }) {
  const heats = new WeakMap(); // 모델 → { value: 온도 0~1.2 }
  let loop = null, groan = 0;

  /** 처음 그리기 전에 부르면 셰이더가 불러오는 화면에서 같이 준비됨 */
  function attach(model) {
    if (!model?.root || heats.has(model)) return heats.get(model);
    const heat = { value: 0 }, seen = new Set();
    model.root.traverse((o) => {
      const m = o.material;
      if (!o.userData.wheelBlur || !m || Array.isArray(m) || seen.has(m)) return;
      seen.add(m);
      const role = o.geometry.attributes.wheelSurface, p = o.geometry.attributes.position, radius = { value: 0.18 };
      if (role) { let m2 = 0; for (let i = 0; i < p.count; i++) if (role.getZ(i) === 2) m2 = Math.max(m2, p.getY(i) ** 2 + p.getZ(i) ** 2); if (m2) radius.value = Math.sqrt(m2); }
      const before = m.onBeforeCompile, key = m.customProgramCacheKey;
      m.onBeforeCompile = function (sh, r) {
        before.call(this, sh, r);
        sh.uniforms.brakeHeat = heat;
        sh.uniforms.brakeR = radius;
        // 디스크(역할 2)는 가운데 점과 테두리 점만 있으므로 반지름을 이어받아 고리 모양으로 빛남
        sh.vertexShader = 'varying float vDiscR; uniform float brakeR;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvDiscR=length(position.yz)/brakeR;');
        sh.fragmentShader = 'varying float vDiscR; uniform float brakeHeat;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          if(vWheelSurface.z>1.5&&vWheelSurface.z<2.5&&brakeHeat>.02){
            float ring=smoothstep(.3,.55,vDiscR)*(1.-smoothstep(.8,1.,vDiscR)*.6);
            float hot=smoothstep(.12,1.,brakeHeat);
            totalEmissiveRadiance+=mix(vec3(.42,.006,.001),vec3(1.25,.17,.012),hot*hot)*hot*ring;
            diffuseColor.a=mix(diffuseColor.a,1.,hot*ring*.7);
          }`);
      };
      m.customProgramCacheKey = function () { return key.call(this) + '|brakeHeat2'; };
      m.needsUpdate = true;
    });
    heats.set(model, heat);
    heat.found = seen.size;
    return heat;
  }
  function warm(car, model, dt) {
    const h = attach(model);
    if (!h) return 0;
    const v = Math.abs(car.speed || 0), on = car.grounded && car.mode !== 'boat' && !car.flying ? clamp(car.brk || 0) : 0;
    h.value += on * Math.pow(v / 50, 1.4) * 1.5 * dt - h.value * (0.32 + v * 0.004) * dt;
    h.value = clamp(h.value, 0, 1.15);
    return h.value;
  }

  return {
    attach, heatOf: (model) => heats.get(model)?.value ?? 0,
    update(dt, car, model, others, n) {
      const heat = warm(car, model, dt);
      for (let i = 0; i < n; i++) warm(others[i].car, others[i].model, dt);
      // 고속 급브레이크: 낮게 '구우우' (90 km/h 아래로 내려가면 사라짐)
      const v = Math.abs(car.speed || 0), hard = clamp(((car.brk || 0) - 0.55) / 0.45);
      const want = car.grounded && car.surface !== 'water' && !car.flying ? hard * clamp((v - 24) / 26) : 0;
      groan += (want - groan) * (1 - Math.exp(-(want > groan ? 9 : 12) * dt));
      if ((groan > 0.01 || loop) && audio.ready()) {
        if (!loop) {
          const out = audio.gain(0, audio.out), c = audio.ctx;
          const low = audio.filter('lowpass', 240, 0.9, audio.gain(0.9, out));
          audio.loop(low, 0.9);
          const am = audio.gain(0.6, audio.filter('bandpass', 185, 2.4, audio.gain(0.5, out)));
          const saw = c.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = 62; saw.connect(am); saw.start();
          const lfo = c.createOscillator(); lfo.frequency.value = 17; lfo.connect(audio.gain(0.35, am.gain)); lfo.start();
          loop = { out, low, saw, lfo };
        }
        const t = audio.ctx.currentTime, k = clamp(v / 70);
        follow(loop.out.gain, groan < 0.01 ? 0 : 0.2 * groan, t, 0.04);
        follow(loop.low.frequency, 150 + 210 * k, t, 0.06);
        follow(loop.saw.frequency, 40 + 42 * k, t, 0.06);
        follow(loop.lfo.frequency, 9 + 16 * k, t, 0.06);
      }
      return heat;
    },
    reset(models) { groan = 0; for (const m of models) { const h = heats.get(m); if (h) h.value = 0; } if (loop) follow(loop.out.gain, 0, audio.ctx.currentTime, 0.01); },
  };
}
