import { t } from './i18n.js';
const appModes = ['(display-mode: standalone)', '(display-mode: fullscreen)'].map(query => matchMedia(query));
const inApp = () => navigator.standalone === true || appModes.some(mode => mode.matches);
const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const iosSafari = ios && /Version\/[\d.]+.*Safari\//.test(navigator.userAgent);
const homeIcon = new URL('./art/app/icon-180.png', import.meta.url).href;

let installPrompt = null;
let installed = false;
let installButton = null;

function syncInstallButton() {
  if (installButton) installButton.hidden = inApp() || installed || !(installPrompt || iosSafari);
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  installPrompt = event;
  syncInstallButton();
});
window.addEventListener('appinstalled', () => {
  installed = true;
  installPrompt = null;
  syncInstallButton();
});
for (const mode of appModes) mode.addEventListener?.('change', syncInstallButton);

function iosGuide() {
  const dialog = document.createElement('dialog');
  if (typeof dialog.showModal !== 'function') {
    window.alert(t("in_safari_click_share_add_to"));
    return;
  }
  dialog.className = 'pwa-guide';
  dialog.setAttribute('aria-labelledby', 'pwa-guide-title');
  dialog.innerHTML = `
    <h2 id="pwa-guide-title">${t("add_to_home_screen")}</h2>
    <div class="pwa-steps">
      <span><i aria-hidden="true">⤴</i>${t("share_safari")}</span>
      <span class="pwa-arrow" aria-hidden="true">→</span>
      <span><i aria-hidden="true">⊞</i>${t("add_to_home_screen")}</span>
      <span class="pwa-arrow" aria-hidden="true">→</span>
      <span><img src="${homeIcon}" alt="">${t('pwa_ios_add')}</span>
    </div>
    <p>${t("start_by_tapping_the_transform_icon")}</p>
    <form method="dialog"><button class="gm-btn primary" autofocus>${t("close")}</button></form>`;
  dialog.addEventListener('close', () => dialog.remove(), { once: true });
  document.body.appendChild(dialog);
  dialog.showModal();
}

export function bindInstallButton(button) {
  installButton = button;
  syncInstallButton();
  button.addEventListener('click', async () => {
    if (iosSafari) return iosGuide();
    if (!installPrompt) return;
    const prompt = installPrompt;
    installPrompt = null;
    syncInstallButton();
    try { await prompt.prompt(); } catch {}
  });
}

if ('serviceWorker' in navigator) {
  const directory = new URL('../', import.meta.url);
  navigator.serviceWorker.register(new URL('sw.js', directory), {
    scope: directory.href,
    updateViaCache: 'none',
  }).catch(error => console.warn(t("preparing_to_install_the_app_failed"), error));
}

if (inApp()) {
  const orientation = screen.orientation;
  const lockLandscape = () => orientation?.lock?.('landscape');
  lockLandscape()?.catch(() => {
    window.addEventListener('pointerup', () => lockLandscape()?.catch(() => {}), { once: true });
  });
}

// 휴대폰 브라우저(앱 설치 전): 세로일 때 화면을 누르면 전체 화면 + 가로로 고정 (2026-12-02, 사용자 요청 "들어가면 가로 모드로").
// 안드로이드 크롬 등에서만 됨. 아이폰 사파리는 막혀 있어서 예전처럼 '가로로 돌려 주세요' 안내. &landscape=0 = 끔
if (!inApp() && matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 600 &&
    new URLSearchParams(location.search).get('landscape') !== '0') {
  const portraitNow = matchMedia('(orientation: portrait)');
  let busy = false;
  const goLandscape = async () => {
    if (busy) return;
    busy = true;
    try {
      const root = document.documentElement;
      if (!document.fullscreenElement && root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
      await screen.orientation?.lock?.('landscape')?.catch(() => {});
    } finally { busy = false; }
  };
  window.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse' && portraitNow.matches) goLandscape(); }, true);
}

if (inApp() && navigator.wakeLock && new URLSearchParams(location.search).get('map')) {
  let lock = null;
  let pending = false;
  let requested = false;
  let leaving = false;
  const portrait = matchMedia('(orientation: portrait)');
  const raceActive = () => {
    const game = window.game;
    return !leaving && !document.hidden && game?.race?.phase === 'racing' &&
      !game.paused && !game.menu?.isOpen && !game.replay?.active &&
      !document.querySelector('#results.on, .gm-confirm') &&
      !(portrait.matches &&
        document.querySelector('body:not(.rotate-ok) #touchCtl.show.racing')) &&
      !['card', 'demo'].includes(game.tutorial?.phase);
  };

  async function syncWakeLock() {
    if (!raceActive()) {
      requested = false;
      if (lock) {
        const previous = lock;
        lock = null;
        await previous.release().catch(() => {});
      }
      return;
    }
    if (pending || requested) return;
    requested = pending = true;
    try {
      const held = await navigator.wakeLock.request('screen');
      if (!raceActive()) await held.release();
      else lock = held;
    } catch {
      // 저전력 모드나 기기 정책 때문에 화면 잠금을 유지할 수 없어요.
    } finally {
      pending = false;
    }
  }

  document.addEventListener('visibilitychange', syncWakeLock);
  window.addEventListener('pagehide', () => { leaving = true; syncWakeLock(); });
  window.addEventListener('pageshow', () => { leaving = false; syncWakeLock(); });
  setInterval(syncWakeLock, 500);
}
