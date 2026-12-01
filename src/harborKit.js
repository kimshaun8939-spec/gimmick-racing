import * as THREE from 'three';

const cube = new THREE.BoxGeometry(1, 1, 1);
const normal = (color, options = {}) => new THREE.MeshStandardMaterial({ color, roughness: .76, ...options });
export const steel = normal('#263741', { metalness: .27 });
export const dark = normal('#111d2a');
export const zinc = normal('#87999f', { metalness: .35 });
export const amber = normal('#cd9a43');
export const ivory = new THREE.MeshBasicMaterial({ color: '#ffe5b8', toneMapped: false });
export const ice = new THREE.MeshBasicMaterial({ color: '#d3efff', toneMapped: false });
const palette = ['#bf6448', '#387d91', '#68805e', '#ba9040', '#496b9d', '#82566b', '#9fa5a3',
  '#bfb6a3', '#285b58', '#9a5142'];

export function box(parent, mat, x, y, z, w, h, d) {
  const mesh = new THREE.Mesh(cube, mat);
  mesh.position.set(x, y, z);
  mesh.scale.set(w, h, d);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function beam(parent, mat, a, b, width, depth = width) {
  const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
  const center = start.clone().lerp(end, .5), dir = end.sub(start);
  const mesh = box(parent, mat, center.x, center.y, center.z, width, dir.length(), depth);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export function frame(parent, x, y, z, rotation = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = rotation;
  parent.add(group);
  return group;
}

export function texture(w, h, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const pen = canvas.getContext('2d');
  draw(pen, w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

export function board(parent, map, x, y, z, w, h) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

export function signTexture(heading, small, tint = '#ffcd77') {
  return texture(640, 192, (g, w, h) => {
    g.fillStyle = '#152434'; g.fillRect(0, 0, w, h);
    g.strokeStyle = tint; g.lineWidth = 8; g.strokeRect(4, 4, w - 8, h - 8);
    g.fillStyle = tint; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `800 ${small ? 82 : 130}px sans-serif`;
    g.fillText(heading, w / 2, small ? 75 : h / 2 + 3, w - 36);
    if (small) {
      g.fillStyle = '#e4edf0'; g.font = '600 30px sans-serif';
      g.fillText(small, w / 2, 146, w - 36);
    }
  });
}

let containers;
function containerFinishes() {
  const names = ['NORTHLINE', 'BLUE TIDE', 'MERIDIAN', 'KAI TERMINAL', 'PACIFIC LINK', 'NIGHT CARGO', 'PORT WORKS',
    'OCEAN RELAY', 'COASTAL', ''];
  return palette.map((color, n) => {
    const side = texture(768, 192, (g, w, h) => {
      g.fillStyle = color; g.fillRect(0, 0, w, h);
      for (let i = 1; i < 32; i++) {
        const x = i * 24;
        g.fillStyle = '#10182775'; g.fillRect(x, 8, 6, h - 16);
        g.fillStyle = '#f1dfc64a'; g.fillRect(x + 6, 8, 4, h - 16);
        g.fillStyle = '#1f233d22'; g.fillRect(x + 10, 8, 9, h - 16);
      }
      const stain = g.createLinearGradient(0, 0, 0, h);
      stain.addColorStop(0, '#0b101566'); stain.addColorStop(.47, '#080b0f00'); stain.addColorStop(1, '#251b2266');
      g.fillStyle = stain; g.fillRect(0, 0, w, h);
      g.fillStyle = '#111821bb'; g.fillRect(0, 0, w, 12); g.fillRect(0, h - 11, w, 11);
      g.fillRect(0, 0, 12, h); g.fillRect(w - 12, 0, 12, h);
      const seed = k => ((Math.imul((k + 19) ^ (n * 257), 1597334677) >>> 8) % 983) / 983;
      const stains = [22, 12, 4, 17, 8, 28, 35, 10, 5, 47][n];
      for (let i = 0; i < stains; i++) {
        const x = 13 + seed(i * 5) * (w - 29);
        const y = i % 3 ? 9 + seed(i * 5 + 1) ** 2 * 22 : 114 + seed(i * 5 + 1) * 58;
        const fall = 5 + seed(i * 5 + 2) ** 2 * (h - y - 12);
        const rust = g.createLinearGradient(0, y, 0, y + fall);
        rust.addColorStop(0, '#712b16ab'); rust.addColorStop(.35, '#8440227b'); rust.addColorStop(1, '#59371d00');
        g.fillStyle = rust;
        g.fillRect(x, y, 3 + seed(i * 5 + 3) * 18, fall);
        g.fillStyle = '#3f291a77';
        g.fillRect(x + 2, y, 2 + seed(i * 5 + 4) * 9, 2.5);
      }
      g.fillStyle = n === 7 ? '#32434ebd' : '#e6e4cfcc';
      g.font = `800 ${[39, 43, 31, 43, 36, 31, 29, 51, 33, 29][n]}px sans-serif`;
      g.fillText(names[n], [49, 303, 55, 289, 75, 384, 48, 94, 444, 15][n], n % 3 ? 113 : 82);
      g.font = '600 20px monospace'; g.fillText(`HBRU  82${n}14  45G1`, n % 2 ? 60 : 487, 49);
      g.fillStyle = '#d9b558'; g.fillRect(700, 94, 28, 36);
      g.fillStyle = '#1b2631'; for (let i = 0; i < 3; i++) g.fillRect(704, 99 + i * 7, 20, 2);
    });
    const end = texture(256, 224, (g, w, h) => {
      g.fillStyle = color; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#182331'; g.lineWidth = 11; g.strokeRect(5, 5, w - 10, h - 10);
      g.fillStyle = '#24313b'; g.fillRect(w / 2 - 3, 9, 6, h - 18);
      g.fillStyle = '#a5aeb0'; for (const x of [39, 103, 152, 213]) g.fillRect(x, 13, 5, 196);
      g.fillStyle = '#273843';
      for (const x of [39, 103, 152, 213]) for (const y of [28, 155, 194]) g.fillRect(x - 5, y, 16, 7);
      g.fillStyle = '#e7dfbf'; g.font = 'bold 15px monospace'; g.fillText(`HBRU ${880 + n}`, 148, 52, 85);
    });
    return { side, end, color };
  });
}

export function container(parent, x, y, z, color, length = 12.18, size = 1) {
  if (!containers) {
    const finishes = containerFinishes();
    const row = 204;
    const map = texture(1024, 2048, ctx => {
      for (const [i, finish] of finishes.entries()) {
        const shift = i * row;
        ctx.fillStyle = finish.color;
        ctx.fillRect(0, shift, 1024, row);
        ctx.drawImage(finish.side.image, 4, shift + 4, 740, 169);
        ctx.drawImage(finish.end.image, 758, shift + 4, 125, 169);
        ctx.drawImage(finish.side.image, 18, 20, 233, 147, 894, shift + 4, 126, 169);
      }
    });
    for (const finish of finishes) { finish.side.dispose(); finish.end.dispose(); }
    const material = normal('#d9e1e2', { map });
    containers = finishes.map((_, i) => {
      const geo = new THREE.BoxGeometry(1, 1, 1), uv = geo.attributes.uv;
      const y = i * row;
      for (const { start, materialIndex } of geo.groups) {
        const face = geo.index.getX(start);
        const area = materialIndex === 0 ? [760, y + 6, 881, y + 171] :
          materialIndex === 1 ? [896, y + 6, 1018, y + 171] :
          materialIndex < 4 ? [15, y + 179, 1010, y + 199] : [6, y + 6, 741, y + 171];
        for (let n = face; n < face + 4; n++) {
          const u = THREE.MathUtils.lerp(area[0], area[2], uv.getX(n));
          const v = THREE.MathUtils.lerp(area[3], area[1], uv.getY(n));
          uv.setXY(n, u / 1024, 1 - v / 2048);
        }
      }
      geo.clearGroups();
      return { geo, material };
    });
  }
  const { geo, material } = containers[color % containers.length];
  const w = length * size, h = 2.79 * size, d = 2.53 * size;
  const mesh = new THREE.Mesh(geo, material);
  mesh.position.set(x, y + h / 2, z);
  mesh.scale.set(w, h, d);
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export function gantry(parent, half, height, depth, lifting = false) {
  const d = depth / 2;
  for (const s of [-1, 1]) {
    const x = s * half;
    box(parent, steel, x, .5, 0, 3.1, 1, depth + 2.6);
    for (const z of [-d, d]) {
      beam(parent, amber, [x, .85, z], [x - s * .85, height, z * .81], .91, 1.03);
      box(parent, zinc, x, 1.18, z, 1.65, .2, 1.75);
    }
    beam(parent, steel, [x, 2.1, -d], [x - s * .62, height * .8, d * .87], .25);
    beam(parent, steel, [x, 2.1, d], [x - s * .62, height * .8, -d * .87], .25);
  }
  for (const z of [-d * .81, d * .81]) {
    box(parent, amber, 0, height, z, half * 2 + 1.65, .93, .78);
    box(parent, zinc, 0, height + 3.4, z, half * 2 + 1.82, .48, .53);
    for (let x = -half; x < half - .65; x += 3.1) {
      const index = Math.round((x + half) / 3.1);
      beam(parent, amber, [x, height + (index % 2 ? 3.36 : .34), z],
        [Math.min(x + 3.1, half), height + (index % 2 ? .34 : 3.36), z], .28);
    }
    box(parent, steel, 0, height + 3.67, z, half * 2, .12, .31);
  }
  for (const x of [-half + 1, 0, half - 1]) {
    box(parent, steel, x, height + .44, 0, .56, .56, depth);
    box(parent, ivory, x, height - .54, d * .82, 1.5, .13, .38);
  }
  const trolley = box(parent, dark, half * .36, height - .83, 0, 3.9, 1.57, depth * .82);
  if (!lifting) {
    for (const x of [-1.9, 1.9]) for (const z of [-1.05, 1.05]) {
      beam(parent, zinc, [trolley.position.x + x, height - 1.4, z],
        [trolley.position.x + x, height * .48, z], .10);
    }
    container(parent, trolley.position.x, height * .48 - 2.8, 0, 1, 8);
  }
}
