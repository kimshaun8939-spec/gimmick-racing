// Runs before boot.js so both documents can paint the same tunnel immediately.
(() => {
  const palettes = {
    glacier: ['#172f53', '#34678b', '#8fdaff', '#8bffe0'],
    volcano: ['#301b17', '#683c29', '#ff804d', '#ffc079'],
    sea: ['#47334c', '#b88186', '#ffc3a5', '#ffe4b2'],
    neon: ['#1e1638', '#48345e', '#e886f3', '#8aeaff'],
    moon: ['#1a233b', '#465671', '#aabdf4', '#fff1c7'],
    jungle: ['#203b35', '#598477', '#93e0a5', '#f1d693'],
    quarry: ['#433e4a', '#8b7879', '#ecc3a4', '#ffe0a8'],
    starter: ['#25486a', '#72a7bc', '#95e8ff', '#ffd884'],
    mirage: ['#503c4d', '#9e707a', '#ffbe91', '#a7f9e6'],
    foundry: ['#343842', '#6d6c69', '#efb87d', '#9de5d5'],
    gp: ['#2f4969', '#679ac0', '#a1d9ff', '#ffe1a5'],
  };
  const rig = { back: 8.4, height: 3.15, ahead: 4, aim: .8, fov: 50, crop: [.5, .65, .68, .42] };
  const carLight = { neon: .65, volcano: .86 };
  const clock = () => performance.timeOrigin + performance.now();
  const svg = body => `<svg viewBox="0 0 1200 700" preserveAspectRatio="none" aria-hidden="true">${body}</svg>`;
  const ring = 'M458 247H742L808 285V346L740 392H460L392 346V285Z';
  const rays = Array.from({ length: 34 }, (_, i) => {
    const angle = i * 2 * Math.PI / 34;
    const at = r => `${Math.round(600 + Math.cos(angle) * r)},${Math.round(315 + Math.sin(angle) * r * .64)}`;
    const start = 260 + i * 89 % 465;
    return `<path d="M${at(start)}L${at(start + 135 + i * 37 % 250)}" class="${i % 4 === 0 ? 'lx-hot' : ''}" opacity="${.3 + i % 5 * .12}" stroke-width="${i % 4 === 0 ? 2 : 1}"/>`;
  }).join('');
  const ribs = Array.from({ length: 5 }, (_, i) => `<div class="lx-rib" style="--beat:${i * -304}ms">${svg(
    `<path d="${ring}" opacity=".27" stroke-width="4"/><path d="${ring}" stroke-width="1.3"/>
    <path class="lx-hot" d="M458 244H535M663 244H742M394 347L460 389M740 389L806 347" stroke-width="2"/>`
  )}</div>`).join('');
  const sparks = Array.from({ length: 24 }, (_, i) => {
    const x = 65 + i * 193 % 1070, y = 60 + i * 127 % 590;
    return `<path d="M${x} ${y}l${(x - 600) / 19} ${(y - 315) / 22}" stroke-width="${1 + i % 4 * .55}"/>`;
  }).join('');
  const ribbon = svg('<path d="M-75 194Q141 27 280 128T534 140Q697 45 829 129T1270 82L1270 129Q1121 226 966 181T716 165Q548 235 371 196T-75 269Z" fill="currentColor"/><path d="M-60 215Q161 75 276 152T524 173T823 150T1260 108" stroke="currentColor" stroke-width="2" fill="none"/>');
  const accents = {
    starter: '<path d="M58 414H208L242 390M1142 414H992L958 390M48 432H186M1152 432H1014" stroke-dasharray="15 9"/>',
    gp: '<path d="M-30 176Q169 104 362 185M1230 176Q1031 104 838 185M-28 204Q92 163 232 184M1228 204Q1108 163 968 184"/>',
    jungle: '<path d="M0 14L197 62L340 222L217 152L117 120L0 116ZM1200 14L1003 62L860 222L983 152L1083 120L1200 116Z" fill="currentColor" opacity=".43"/>',
    quarry: '<path d="M0 508L139 377L293 366L410 304M0 459L132 349L250 336M1200 508L1061 377L907 366L790 304M1200 459L1068 349L950 336"/>',
    moon: '<path d="M72 118h13m-7-7v14m177 26h8m-4-4v8m640-75h15m-7-7v14m144 29h8m-4-4v8m90-25h15m-7-7v14M1193 185Q1090 103 990 179"/>',
    foundry: '<path d="M0 230L154 269M0 254L202 293M1200 230L1046 269M1200 254L998 293" stroke-width="5" stroke-dasharray="27 14"/>',
    neon: '<path d="M0 360H86V285H126V337H204V303H259M1200 360H1114V285H1074V337H996V303H941"/>',
  };
  const tunnel = `<div class="lx-wall">
    <div class="lx-road"></div><div class="lx-ribbon">${ribbon}</div>
    <div class="lx-sparks">${svg(`<g class="lx-hot" stroke-linecap="round">${sparks}</g>`)}</div>
  </div><div class="lx-flow">${ribs}
    <div class="lx-rays" style="--beat:0ms">${svg(rays)}</div>
    <div class="lx-rays" style="--beat:-480ms">${svg(rays)}</div>
  </div>`;
  const silhouette = svg('<path d="M175 330H330L406 239H794L870 330H1025L1070 426L1045 533H155L130 426Z" fill="#293b50" stroke="#8da2b3" stroke-width="8"/><path d="M320 343L425 254H775L880 343ZM260 416H940L871 519H329Z" fill="#1a2535"/><path d="M194 390H340M860 390H1006M556 378H644" stroke="#ff886b" stroke-width="27"/>');
  function build(root, opt) {
    const scene = document.createElement('div');
    scene.className = 'lx-scene';
    scene.dataset.course = Object.hasOwn(palettes, opt.map) ? opt.map : 'gp';
    scene.classList.toggle('lx-reduced', opt.reduced);
    scene.classList.toggle('lx-return', opt.returning);
    scene.setAttribute('aria-hidden', 'true');
    ['dark', 'mid', 'neon', 'hot'].forEach((key, i) => scene.style.setProperty('--lx-' + key, palettes[scene.dataset.course][i]));
    scene.style.setProperty('--lx-age', Math.max(0, clock() - opt.time) + 'ms');
    scene.innerHTML = tunnel;
    const accent = accents[scene.dataset.course];
    if (accent) {
      const layer = document.createElement('div');
      layer.className = 'lx-accent';
      layer.innerHTML = svg(accent);
      scene.querySelector('.lx-wall').append(layer);
    }
    if (!opt.reduced && !opt.returning) {
      const vehicle = document.createElement('div');
      vehicle.className = 'lx-vehicle';
      const [x, y, w, h] = rig.crop;
      Object.assign(vehicle.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + 'vh', height: h * 100 + 'vh' });
      if (typeof opt.photo === 'string' && /^data:image\/(webp|png);base64,[\w+/=]+$/.test(opt.photo)) {
        const img = new Image();
        img.alt = '';
        img.decoding = 'sync';
        img.src = opt.photo;
        img.style.filter = `brightness(${carLight[scene.dataset.course] ?? 1})`;
        vehicle.append(img);
      } else if (opt.silhouette) {
        vehicle.classList.add('lx-silhouette');
        vehicle.innerHTML = silhouette;
      }
      scene.append(vehicle);
    }
    root.append(scene);
    return scene;
  }
  function sound(type, opt) {
    if (opt.reduced) return;
    window.dispatchEvent(new CustomEvent('wheelfx', { detail: { type, variant: '1', returning: opt.returning } }));
  }
  function handoffFrame(scene, opt) {
    try {
      const sheet = [...document.styleSheets].find(s => s.href?.endsWith('/src/launchFx.css'));
      if (!sheet) return null;
      const snapshot = scene.cloneNode(true);
      snapshot.classList.remove('lx-close');
      if (opt.photo) snapshot.querySelector('.lx-vehicle')?.remove();
      snapshot.style.setProperty('--lx-age', (clock() - opt.time) + 'ms');
      const frame = document.createElement('div');
      const style = document.createElement('style');
      style.textContent = [...sheet.cssRules].map(rule => rule.cssText).join('\n');
      frame.style.cssText = 'position:absolute;inset:0;overflow:hidden';
      frame.append(style, snapshot);
      const markup = new XMLSerializer().serializeToString(frame);
      // A self-contained image gives the next page an immediate paint while its CSS and scripts arrive.
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${innerWidth}" height="${innerHeight}"><foreignObject width="100%" height="100%">${markup}</foreignObject></svg>`;
      return 'data:image/svg+xml,' + encodeURIComponent(svg);
    } catch { return null; }
  }
  function mount(root, opt) {
    const scene = build(root, opt);
    const meter = document.createElement('span');
    meter.id = 'ldProgress';
    meter.hidden = true;
    root.append(meter);
    const dbg = { mounted: performance.now() };
    let done = false, cleared = false;
    if (opt.handoff && !opt.reduced) {
      import('./wheelSfx.js').then(() => {
        if (!done) sound('launchHold', opt);
      }).catch(() => {});
    }
    function clear() {
      if (cleared) return;
      cleared = true;
      Element.prototype.remove.call(root);
      dbg.fin = performance.now();
    }
    function reveal() {
      if (cleared || dbg.roll != null) return;
      if (document.hidden) { clear(); return; }
      dbg.roll = performance.now();
      root.dataset.lxPhase = 'opening';
      sound('launchReveal', opt);
      scene.addEventListener('animationend', event => {
        if (event.target === scene && event.animationName === 'lx-finish') clear();
      });
      scene.classList.add('lx-open');
      setTimeout(clear, opt.reduced ? 200 : 610);
    }
    function ready() {
      if (done) return;
      done = true;
      dbg.ready = performance.now();
      root.classList.add('out');
      requestAnimationFrame(() => requestAnimationFrame(reveal));
      setTimeout(reveal, 100);
    }
    root.remove = ready;
    return { ready, root, dbg, mode: 'launch', get done() { return done; }, setTitle() {}, setCar() {} };
  }
  function leave(opt, go, preview) {
    const layer = document.createElement('div');
    layer.id = 'launchFxCover';
    layer.setAttribute('aria-hidden', 'true');
    const source = opt.reduced ? null : preview?.capture?.();
    if (source?.photo) opt.photo = source.photo;
    opt.silhouette = !source?.photo && !opt.returning;
    opt.time = clock();
    document.body.append(layer);
    const scene = build(layer, opt);
    scene.classList.add('lx-close');
    sound('launchEnter', opt);
    const duration = opt.reduced ? 130 : opt.returning ? 290 : 310;
    const restore = source?.play?.(layer, scene.querySelector('.lx-vehicle'), duration);
    let navigated = false;
    const navigate = () => {
      if (navigated) return;
      navigated = true;
      opt.color = palettes[scene.dataset.course][0];
      opt.crop = rig.crop;
      opt.carLight = carLight[scene.dataset.course] ?? 1;
      opt.still = handoffFrame(scene, opt);
      go(opt);
    };
    // Leave a completely covered frame before replacing the document.
    const timer = setTimeout(() => requestAnimationFrame(() => requestAnimationFrame(navigate)), duration);
    const hiddenTimer = setTimeout(navigate, duration + 100);
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      clearTimeout(timer);
      clearTimeout(hiddenTimer);
      layer.remove();
      restore?.();
    }, { once: true });
  }
  window.__launchFx = { rig, mount, leave, clock };
})();
