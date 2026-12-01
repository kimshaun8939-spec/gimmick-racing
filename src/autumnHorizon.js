import * as THREE from 'three';
import { autumnField } from './autumnGround.js';

const { lerp, smoothstep, clamp } = THREE.MathUtils;
const tau = Math.PI * 2;
const basinY = -111;

export function buildAutumnHorizon(group) {
  const basinColor = new THREE.Color('#9a7c66');
  const basin = new THREE.Mesh(new THREE.CircleGeometry(2630, 72), new THREE.MeshBasicMaterial({ color: basinColor, fog: false }));
  basin.rotation.x = -Math.PI / 2;
  basin.position.set(0, basinY - 1, -210);
  group.add(basin);

  const layers = [
    { radius: 850, span: 395, rise: 264, shadow: '#514840', maple: '#935b40', lit: '#a17a50', haze: '#b3947c' },
    { radius: 1110, span: 410, rise: 308, shadow: '#675459', maple: '#956e60', lit: '#ad8a74', haze: '#c6a28d' },
    { radius: 1430, span: 432, rise: 365, shadow: '#806b78', maple: '#a18381', lit: '#b7998c', haze: '#d2ad9a' },
    { radius: 1780, span: 440, rise: 435, shadow: '#9b8597', maple: '#b79695', lit: '#c5a59b', haze: '#e3bca8' },
  ];
  const rows = 18, segments = 320;
  const pos = new THREE.Vector3(), normal = new THREE.Vector3(), color = new THREE.Color(), sun = new THREE.Vector3(-.85, .48, -.31).normalize();
  const material = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
  for (const [layer, { radius, span, rise, shadow, maple, lit, haze }] of layers.entries()) {
    const positions = [], indices = [];
    for (let i = 0; i <= rows; i++) for (let j = 0; j <= segments; j++) {
      const d = i / rows, angle = j / segments * tau;
      const cx = Math.cos(angle), cz = Math.sin(angle);
      const shift = 253 * layer;
      const broad = autumnField(cx * 390 + shift, cz * 390, 131);
      const folds = autumnField(cx * 465, cz * 465 + shift, 47);
      const shape = autumnField(cx * 510 + shift - d * 88, cz * 510 + d * 95, 19);
      const r = radius + span * (d - .39) + 170 * (broad - .5) + 47 * (folds - .5);
      const crest = .33 + broad * .54 + folds * .26 + shape * .115;
      const ridge = Math.sin(Math.PI * d) ** lerp(2.1, 1.18, broad);
      positions.push(cx * r + 34 * layer, basinY + rise * ridge * crest, -210 + cz * r);
      if (i < rows && j < segments) {
        const a = i * (segments + 1) + j, b = a + segments + 1;
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const colors = [], shades = [shadow, maple, lit, haze].map(value => new THREE.Color(value));
    const normals = geometry.getAttribute('normal');
    for (let i = 0; i < normals.count; i++) {
      pos.fromArray(positions, i * 3);
      normal.fromBufferAttribute(normals, i);
      const light = clamp(.48 + normal.dot(sun) * .52, 0, 1);
      const grove = autumnField(pos.x, pos.z, 74) * .73 + autumnField(pos.x + 40, pos.z - 17, 22) * .27;
      const mist = (1 - smoothstep(pos.y, basinY + 10, basinY + 142)) * .75;
      color.copy(shades[0]).lerp(shades[1], smoothstep(grove, .28, .76) * .82)
        .lerp(shades[2], light * .38).lerp(shades[3], .08 + layer * .065 + mist * .67)
        .lerp(basinColor, (1 - smoothstep(pos.y, basinY, basinY + 32)) * (layer === 0 ? .76 : .46));
      colors.push(color.r, color.g, color.b);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.noBatch = true;
    group.add(mesh);
  }
}
