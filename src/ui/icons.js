const shapes = {
  flag: '<path d="M4 21V4c5-3 10 3 16 0v11c-6 3-11-3-16 0M9 3v11m5-9v11M4 9c5-3 10 3 16 0"/>',
  car: '<path d="m4 10 2-5h12l2 5M3 10h18v7H3zm2 7v3m14-3v3M6 13h2m8 0h2"/>',
  bolt: '<path d="m14 2-8 12h6l-2 8 8-12h-6z"/>',
  boat: '<path d="M4 14h16l-3 5H7zm4 0V8h5l3 6M3 22c2-2 4-2 6-1s4 1 6 0 4-1 6 1"/>',
  plane: '<path d="M12 3c1 0 2 1 2 3v4l7 5v2l-7-2v3l2 2v1l-4-1-4 1v-1l2-2v-3l-7 2v-2l7-5V6c0-2 1-3 2-3Z"/>',
  play: '<path d="m8 4 12 8-12 8z"/>',
  trophy: '<path d="M8 3h8v6a4 4 0 0 1-8 0zm0 2H4v2a4 4 0 0 0 4 4m8-6h4v2a4 4 0 0 1-4 4m-4 2v6m-4 2h8"/>',
  globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
  academy: '<path d="m2 9 10-5 10 5-10 5zm4 2v6c4 3 8 3 12 0v-6m4-2v7"/>',
  award: '<circle cx="12" cy="9" r="6"/><path d="m8 14-2 7 6-3 6 3-2-7m-6-5 1.4 1.4L14 8"/>',
  shop: '<path d="M3 8h18l-2-4H5zm0 0v3c0 2 3 3 4.5 1.5C9 14 11 14 12 12.5c1 1.5 3 1.5 4.5 0C18 14 21 13 21 11V8M5 13v7h14v-7m-9 7v-5h4v5"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16M9 3v6m6 0v6m-5 0v6"/>',
  pad: '<path d="M7 7h10c2 0 3 2 4 5l1 3c1 4-3 5-5 2l-2-2H9l-2 2c-2 3-6 2-5-2l1-3c1-3 2-5 4-5Zm0 3v4m-2-2h4m7 0h.1m2-2h.1"/>',
  sound: '<path d="M4 9h4l4-4v14l-4-4H4zm12-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/>',
  mute: '<path d="M4 9h4l4-4v14l-4-4H4zm12 0 5 6m0-6-5 6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  lock: '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 4v2"/>',
  wrench: '<path d="M20 4a5 5 0 0 1-6 7L6 20l-2-2 8-9a5 5 0 0 1 6-6l-3 3 2 2z"/>',
  check: '<path d="m5 12 5 5L20 7"/>',
  star: '<path fill="currentColor" stroke="none" d="m12 2 2.9 6.5L22 9.3l-5.2 4.8 1.5 7L12 17.5 5.7 21l1.5-7L2 9.3l7.1-.8z"/>',
  rescue: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="4"/><path d="m5.6 5.6 3.6 3.6m5.6 5.6 3.6 3.6m0-12.8-3.6 3.6m-5.6 5.6-3.6 3.6"/>',
  pit: '<path d="m12 3 8 4.5v9L12 21l-8-4.5v-9z"/><circle cx="12" cy="12" r="3"/>',
  up: '<path d="m12 3 8 9-8 9-8-9zM9 13l3-3 3 3"/>',
  custom: '<path d="M12 3c-3 4-7 8-7 12a7 7 0 0 0 14 0c0-4-4-8-7-12zm-4 12a4 4 0 0 0 4 4"/>',
  wind: '<path d="M3 8h12a3 3 0 1 0-3-3M3 12h16a2 2 0 1 1-2 2M3 16h9a2 2 0 1 1-2 2"/>',
  magnet: '<path d="M5 5v8a7 7 0 0 0 14 0V5h-4v8a3 3 0 0 1-6 0V5zm0 4h4m6 0h4"/>',
  map: '<path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zm6-2v16m6-14v16"/>',
  rocket: '<path d="M9 16c-1-1-3-1-5 0 0-3 2-5 5-6 2-4 6-6 11-6 0 5-2 9-6 11-1 3-3 5-6 5 1-2 1-4 0-5m-3 4-2 2m10-10h.1"/>',
  gift: '<path d="M3 8h18v4H3zm2 4v8h14v-8M12 8v12m0-12H8a2.5 2.5 0 1 1 2.3-3.5L12 8Zm0 0h4a2.5 2.5 0 1 0-2.3-3.5L12 8Z"/>',
  target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  exchange: '<path d="M4 8h16l-4-4M20 16H4l4 4"/>',
  camera: '<path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/>',
  keyboard: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M6 9h.1m4 0h.1m4 0h.1m4 0h.1M6 13h.1m4 0h.1m4 0h.1m4 0h.1M8 16h8"/>',
  touch: '<path d="M8 13V6a2 2 0 1 1 4 0v5l5 1a3 3 0 0 1 2 3l-2 6h-6l-6-6a2 2 0 0 1 3-2Z"/>',
  home: '<path d="m3 11 9-8 9 8m-16-1v10h14V10m-9 10v-6h4v6"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3h.1"/>',
  restart: '<path d="M4 11a8 8 0 1 1 2 6m-2-11v5h5"/>',
  key: '<circle cx="8" cy="8" r="4"/><path d="m11 11 9 9m-4-4 3-3m-1 5 3-3"/>',
  link: '<path d="M10 14l4-4m-5 6-2 2a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0m2 8a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-2 2" transform="translate(2 0) scale(.85 1)"/>',
  share: '<path d="M12 15V3m-4 4 4-4 4 4M5 11H3v10h18V11h-2"/>',
  crown: '<path d="m3 7 4 4 5-6 5 6 4-4-2 12H5z"/>',
  eye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6-10-6-10-6Z"/><circle cx="12" cy="12" r="2"/>',
  arrowUp: '<path d="M12 20V4m-6 6 6-6 6 6"/>',
  arrowDown: '<path d="M12 4v16m-6-6 6 6 6-6"/>',
  arrowLeft: '<path d="M20 12H4m6-6-6 6 6 6"/>',
  arrowRight: '<path d="M4 12h16m-6-6 6 6-6 6"/>',
  brake: '<circle cx="12" cy="12" r="7"/><path d="M12 8v5m0 3h.1M4 5a11 11 0 0 0 0 14m16-14a11 11 0 0 1 0 14"/>',
  ghost: '<path d="M4 20V11a8 8 0 0 1 16 0v9l-4-3-4 3-4-3zm5-9h.1m6 0h.1"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2"/>',
  pause: '<path d="M8 5h2v14H8zm6 0h2v14h-2z"/>',
  bulb: '<path d="M9 18h6m-5 3h4M8 14a6 6 0 1 1 8 0l-1 2H9z"/>',
};

const currencyColors = { pit: '#efa454', up: '#76cdea', custom: '#ef8ab8' };
export const designB = new URLSearchParams(location.search).get('design') !== 'a'; // 기본 B, &design=a = 예전

export function iconLabel(label) {
  return label.replace(/^[^\p{L}\p{N}]+/u, '');
}

export function icon(name, size = 18) {
  if (!Object.hasOwn(shapes, name)) return '';
  const width = Number(size) || 18;
  const color = Object.hasOwn(currencyColors, name) ? ` style="color:${currencyColors[name]}"` : '';
  return `<svg class="db-icon"${color} width="${width}" height="${width}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${shapes[name]}</svg>`;
}

export function designIcon(name, original, size) {
  return designB ? icon(name, size) : original;
}

const legacyShapes = {
  '🏁': 'flag', '⚑': 'flag', '🏎': 'car', '🚗': 'car', '🚘': 'car', '🚙': 'car', '🛻': 'car',
  '🏆': 'trophy', '🏅': 'award', '🥇': 'award', '🥈': 'award', '🥉': 'award', '🎉': 'award',
  '🎁': 'gift', '🎨': 'custom', '🛒': 'shop', '✨': 'bolt', '✦': 'bolt', '⚡': 'bolt', '🔥': 'bolt',
  '🚤': 'boat', '🌊': 'boat', '✈': 'plane', '🛬': 'plane', '🚀': 'rocket', '🧲': 'magnet', '💨': 'wind',
  '🎓': 'academy', '📋': 'target', '🎬': 'play', '▶': 'play', '📺': 'camera', '📷': 'camera', '💡': 'bulb',
  '🔑': 'key', '🗺': 'map', '🔒': 'lock', '👑': 'crown', '👻': 'ghost', '👤': 'user', '🌐': 'globe',
  '⚙': 'settings', '🎮': 'pad', '🔧': 'wrench', '🧪': 'settings', '🚧': 'brake', '🛟': 'rescue',
  '⏱': 'clock', '🐢': 'clock', '↺': 'restart', '📅': 'calendar', '✅': 'check', '❌': 'help', '⚠': 'brake',
  '⬡': 'pit', '◆': 'up', '✿': 'custom', '★': 'star',
};

export function legacyIcon(glyph, fallback, size) {
  if (!designB) return glyph;
  const key = String(glyph ?? '').replace(/\uFE0F/g, '');
  return icon(Object.hasOwn(legacyShapes, key) ? legacyShapes[key] : fallback, size);
}

export function iconMessage(element, message) {
  const text = String(message ?? '');
  const [first] = text.split(' ', 1);
  const key = first.replace(/\uFE0F/g, '');
  element.textContent = text;
  if (!designB || !Object.hasOwn(legacyShapes, key) || !text.startsWith(first + ' ')) return;
  element.textContent = text.slice(first.length);
  element.insertAdjacentHTML('afterbegin', icon(legacyShapes[key], 16));
}

// This header is shared with screens outside the preview.
export function headerIcon(name, original, size) {
  return designB ? `<span class="db-header-original">${original}</span><span class="db-header-icon">${icon(name, size)}</span>` : original;
}
