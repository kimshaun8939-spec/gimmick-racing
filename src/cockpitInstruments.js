import * as THREE from 'three';

const W = 320, H = 144, ATLAS_W = 640, ATLAS_H = 272;
const PERIOD = 1 / 12;
const INK = '#edf5f9';
const MUTED = '#9aafb9';
const RED = '#ff6648';
const STATUS = { boat: 1, fly: 2, accel: 3 };

// 글자와 계기판 눈금은 한 번만 그린다. 주행 중에는 셰이더가 숫자·바늘·불빛을 표시한다.
const vertexShader = /* glsl */`
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */`
  varying vec2 vUv;
  uniform sampler2D atlas;
  uniform vec3 accent, ink, muted, dim, red, amber;
  uniform float speed, gear, rev, mph, status;

  vec3 readAtlas(vec2 uv) {
    return texture2D(atlas, vec2(uv.x / 640.0, 1.0 - uv.y / 272.0)).rgb;
  }

  float cell(vec2 p, vec2 center, vec2 size, vec2 origin, vec2 span) {
    vec2 q = (p - center) / size + 0.5;
    if (q.x < 0.0 || q.x > 1.0 || q.y < 0.0 || q.y > 1.0) return 0.0;
    return readAtlas(origin + vec2(0.5) + q * (span - vec2(1.0))).r;
  }

  float glyph(float id, vec2 p, vec2 center, float scale) {
    vec2 span = vec2(49.0, 84.0);
    return cell(p, center, span * scale, vec2(id * 49.0, 151.0), span);
  }

  float digits(vec2 p, vec2 center, float scale) {
    float stepX = 43.0 * scale;
    float shift = speed >= 100.0 ? stepX : speed >= 10.0 ? 0.5 * stepX : 0.0;
    float n = glyph(mod(speed, 10.0), p, center + vec2(shift, 0.0), scale);
    if (speed >= 10.0) n = max(n, glyph(mod(floor(speed / 10.0), 10.0), p, center + vec2(shift - stepX, 0.0), scale));
    if (speed >= 100.0) n = max(n, glyph(floor(speed / 100.0), p, center - vec2(stepX, 0.0), scale));
    return n;
  }

  float label(vec2 p, vec2 center) {
    return cell(p, center, vec2(100.0, 24.0), vec2(status * 100.0, 240.0), vec2(100.0, 24.0));
  }

  vec3 needle(vec3 rgb, vec2 p, vec2 center, float fraction) {
    float a = 3.14159265 * (0.75 + 1.5 * clamp(fraction, 0.0, 1.0));
    vec2 direction = vec2(cos(a), sin(a));
    vec2 d = p - center;
    float distance = length(d - direction * clamp(dot(d, direction), 0.0, 51.0));
    rgb = mix(rgb, red, 1.0 - smoothstep(0.75, 1.8, distance));
    return mix(rgb, muted, 1.0 - smoothstep(2.4, 3.4, length(d)));
  }

  void main() {
    vec2 p = vec2(vUv.x * 320.0, (1.0 - vUv.y) * 144.0);
    vec3 rgb = readAtlas(p + vec2(mph * 320.0, 0.0));
    #ifdef ANALOG
      rgb = needle(rgb, p, vec2(68.0, 72.0), speed / mix(300.0, 180.0, mph));
      rgb = needle(rgb, p, vec2(252.0, 72.0), rev);
      rgb = mix(rgb, ink, digits(p, vec2(160.0, 49.0), 0.40));
      rgb = mix(rgb, ink, glyph(gear, p, vec2(160.0, 93.0), 0.40));
      if (status > 0.0) rgb = mix(rgb, accent, label(p, vec2(160.0, 126.0)));
    #else
      rgb = mix(rgb, ink, digits(p, vec2(107.0, 75.0), 1.0));
      rgb = mix(rgb, accent, glyph(gear, p, vec2(261.0, 77.0), 0.81));
      rgb = mix(rgb, muted, label(p, vec2(161.0, 127.0)));
      if (p.y >= 15.0 && p.y < 26.0 && p.x >= 15.0) {
        float slot = (p.x - 15.0) / 21.0;
        float i = floor(slot);
        if (i < 14.0 && fract(slot) < 16.0 / 21.0) {
          rgb = i >= floor(rev * 14.0 + 0.5) ? dim : i > 11.0 ? red : i > 8.0 ? amber : accent;
        }
      }
    #endif
    gl_FragColor = vec4(rgb, 1.0);
    #include <colorspace_fragment>
  }
`;

export function createCockpitInstruments(kind, accent) {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_W;
  canvas.height = ATLAS_H;
  const g = canvas.getContext('2d', { alpha: false });
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = false;
  texture.minFilter = THREE.LinearFilter;
  const analog = kind === 'analog';
  const color = value => ({ value: new THREE.Color(value) });
  const uniforms = {
    atlas: { value: texture }, accent: color(accent), ink: color(INK), muted: color(MUTED),
    red: color(RED), amber: color('#ffca58'), dim: color('#26333a'),
    speed: { value: 0 }, gear: { value: 0 }, rev: { value: 0 }, mph: { value: 0 }, status: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader,
    defines: analog ? { ANALOG: 1 } : {}, toneMapped: false });
  let elapsed = PERIOD, redline;

  function dial(x, max, caption, tach = false) {
    const y = 72;
    g.beginPath();
    g.arc(x, y, 59, 0, Math.PI * 2);
    g.fillStyle = '#10161b';
    g.fill();
    g.strokeStyle = '#849098';
    g.lineWidth = 2;
    g.stroke();
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * (.75 + 1.5 * i / 12), c = Math.cos(a), s = Math.sin(a);
      const major = i % 4 === 0;
      g.beginPath();
      g.moveTo(x + c * 54, y + s * 54);
      g.lineTo(x + c * (major ? 43 : 49), y + s * (major ? 43 : 49));
      g.lineWidth = major ? 2 : 1;
      g.strokeStyle = tach && i > 10 ? RED : INK;
      g.stroke();
      if (major) {
        g.fillStyle = INK;
        g.font = '600 12px monospace';
        g.fillText(String(Math.round(max * i / 12)), x + c * 34, y + s * 34);
      }
    }
    g.font = '600 12px monospace';
    g.fillStyle = MUTED;
    g.fillText(caption, x, y + 22);
  }

  function paintAtlas(limit) {
    g.fillStyle = '#000';
    g.fillRect(0, 0, ATLAS_W, ATLAS_H);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const mph of [false, true]) {
      g.save();
      if (mph) g.translate(W, 0);
      g.fillStyle = '#090e13';
      g.fillRect(0, 0, W, H);
      if (analog) {
        dial(68, mph ? 180 : 300, mph ? 'mph' : 'km/h');
        dial(252, limit / 1000, 'RPM ×1000', true);
      } else {
        g.lineWidth = 2;
        g.strokeStyle = '#26333a';
        g.strokeRect(3, 3, W - 6, H - 6);
        g.fillStyle = '#26333a';
        g.fillRect(15, 115, 290, 1);
        g.fillRect(211, 47, 1, 59);
      }
      g.font = analog ? '600 12px monospace' : '600 17px monospace';
      g.fillStyle = MUTED;
      g.fillText(mph ? 'mph' : 'km/h', analog ? 160 : 63, analog ? 65 : 128);
      if (!analog) g.fillText('GEAR', 261, 128);
      g.restore();
    }
    g.fillStyle = '#fff';
    g.font = '700 69px monospace';
    [...'0123456789R–'].forEach((letter,i) => g.fillText(letter, i*49+24.5, 190));
    g.font = analog ? '600 13px monospace' : '600 17px monospace';
    ['RPM','WATER','FLIGHT','ACCEL','DRAFT'].forEach((label,i) => g.fillText(label, i*100+50, 251));
    texture.needsUpdate = true;
  }

  return {
    material,
    dispose: () => texture.dispose(),
    update(car, dt, speedUnit) {
      const mph = speedUnit === 'mph' ? 1 : 0;
      const limit = car.cfg?.engine?.redline || 8000;
      const newFace = redline !== limit;
      elapsed += dt;
      if (elapsed < PERIOD && !newFace && uniforms.mph.value === mph) return false;
      elapsed %= PERIOD;
      if (newFace) {
        redline = limit;
        paintAtlas(limit);
      }
      const velocity = car.grounded ? Math.abs(car.forwardSpeed || 0) : car.vel.length();
      uniforms.speed.value = Math.min(999, Math.round(velocity * (mph ? 2.236936 : 3.6)));
      uniforms.gear.value = car.gear == null ? 11 : car.gear < 1 ? 10 : Math.min(9, car.gear);
      uniforms.rev.value = THREE.MathUtils.clamp((car.rpm || 0) / limit, 0, 1);
      uniforms.mph.value = mph;
      uniforms.status.value = STATUS[car.mode] || (car.draft > .2 ? 4 : 0);
      return true;
    },
  };
}
