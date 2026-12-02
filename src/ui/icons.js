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

// This header is shared with screens outside the preview.
export function headerIcon(name, original, size) {
  return designB ? `<span class="db-header-original">${original}</span><span class="db-header-icon">${icon(name, size)}</span>` : original;
}
