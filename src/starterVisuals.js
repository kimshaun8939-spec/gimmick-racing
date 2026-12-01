import * as THREE from 'three';
import { canvasTexture } from './moonTrack.js';

export const STARTER_COLORS = {
  ink: '#173041',
  white: '#edf3ef',
  accel: '#e79c32',
  water: '#007d7c',
  flight: '#366eb2',
};

export function starterSky(sun, horizon) {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      zenith: { value: new THREE.Color('#3187ca') },
      horizon: { value: horizon },
      sun: { value: sun },
    },
    vertexShader: `
      varying vec3 direction;
      void main() {
        direction = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        gl_Position = p.xyww;
      }
    `,
    fragmentShader: `
      uniform vec3 zenith, horizon, sun;
      varying vec3 direction;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float cloudNoise(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3. - 2. * f);
        return mix(mix(hash(i), hash(i + vec2(1., 0.)), f.x),
                   mix(hash(i + vec2(0., 1.)), hash(i + 1.), f.x), f.y);
      }
      void main() {
        vec3 d = normalize(direction);
        vec3 sky = mix(horizon, zenith, smoothstep(-.045, .69, d.y));
        float shine = max(dot(d, sun), 0.);
        sky += vec3(1., .81, .61) * (pow(shine, 11.) * .11 + pow(shine, 1800.) * 1.3);
        if (d.y > .025) {
          vec2 p = d.xz / (d.y + .24) * vec2(2.5, 3.5) + vec2(5., 2.);
          float n = cloudNoise(p) * .59 + cloudNoise(p * 2.08) * .27
                  + cloudNoise(p * 4.31) * .10 + cloudNoise(p * 9.17) * .04;
          float alpha = smoothstep(.57, .75, n) * smoothstep(.025, .18, d.y);
          vec3 cloud = mix(vec3(.61,.72,.81), vec3(1., .98, .91), smoothstep(.53,.78,n));
          sky = mix(sky, cloud, alpha * .76);
        }
        gl_FragColor = vec4(sky, 1.);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(2600, 24, 12), material);
  dome.name = 'starterSky';
  dome.renderOrder = -10;
  dome.frustumCulled = false;
  return dome;
}

export function styleStarterWater(track) {
  const material = track.waterMeshes[0]?.material;
  if (!material) return;
  material.color.set('#2c9ead');
  material.opacity = .82;
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = 'varying vec3 lagoonPoint;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `
      lagoonPoint = (modelMatrix * vec4(transformed, 1.)).xyz;
      #include <project_vertex>
    `);
    shader.fragmentShader = 'varying vec3 lagoonPoint;\n' + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
      vec3 viewRay = normalize(cameraPosition - lagoonPoint);
      vec2 xz = lagoonPoint.xz;
      float lightRipples = sin(xz.x * .63 + xz.y * .87 + sin(xz.x * .14 - xz.y * .2) * 2.);
      lightRipples *= sin(xz.x * -.37 + xz.y * 1.12 + sin(xz.x * .09 + xz.y * .16) * 2.);
      float distanceFade = 1. - smoothstep(18., 105., distance(cameraPosition, lagoonPoint));
      float skyReflection = pow(1. - max(viewRay.y, 0.), 4.);
      outgoingLight = mix(outgoingLight, vec3(.29, .48, .54), skyReflection * .24);
      outgoingLight += vec3(.12, .21, .22) * smoothstep(.67, .99, lightRipples) * distanceFade * .21;
      #include <opaque_fragment>
    `);
  };
  material.customProgramCacheKey = () => 'starterLagoon';
}

export function starterPortal(width, { title, subtitle, color, mark }) {
  const group = new THREE.Group();
  const dark = new THREE.MeshLambertMaterial({ color: STARTER_COLORS.ink });
  const trim = new THREE.MeshLambertMaterial({ color: STARTER_COLORS.white });
  const accent = new THREE.MeshLambertMaterial({ color });
  const box = (w, h, d, x, y, z, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
    mesh.position.set(x, y, z);
    group.add(mesh);
  };
  const beam = width + 2;
  const cap = 7.5;
  for (const sign of [-1, 1]) {
    const x = sign * width / 2;
    box(2.2, 2.4, 2.1, x, 0, 0, dark);
    box(0.88, cap + 1.4, 1.04, x, (cap - 1.4) / 2, 0, trim);
    box(0.35, cap + 0.3, 0.28, x, (cap - 0.3) / 2, -0.56, accent);
  }
  box(beam, 2.15, 1.18, 0, cap + 0.28, 0, dark);
  box(beam + 0.45, 0.22, 1.5, 0, cap + 1.42, 0, trim);
  box(beam, 0.12, 1.26, 0, cap - 0.83, 0, accent);
  const map = canvasTexture(768, 108, (ctx, w, h) => {
    ctx.fillStyle = STARTER_COLORS.ink;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 108, h);
    ctx.fillStyle = STARTER_COLORS.white;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 54px Arial';
    ctx.fillText(mark, 54, 59);
    ctx.font = '900 52px "Malgun Gothic", sans-serif';
    ctx.fillText(title, 435, 42);
    ctx.font = 'bold 23px Arial';
    ctx.fillText(subtitle, 435, 86);
  }, false);
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(17.5, width - 2), 1.96),
    new THREE.MeshBasicMaterial({ map }),
  );
  label.position.set(0, cap + 0.28, -0.6);
  label.rotation.y = Math.PI;
  group.add(label);
  return group;
}
