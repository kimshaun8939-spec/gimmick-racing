import { t, getLanguage, translateDocument, formatNumber } from './i18n.js';
import { initLoadScreen } from './loadScreen.js';
translateDocument();
initLoadScreen();
// launchqa3: 첫 방문은 필요한 화면만 받고, 재방문 업데이트 때만 옛 캐시를 갱신해요.
const status = document.getElementById('ldStatus');
const progress = document.getElementById('ldProgress');
const title = document.getElementById('ldMap');
const home = !new URLSearchParams(location.search).get('map');
// wheelfx: 앞 화면이 바퀴를 굴려 넣으며 넘겨준 제목이 있으면 그대로 둠 (index.html 인라인 바퀴 엔진이 채움)
if (title && !document.getElementById('loading')?.hasAttribute('data-wf-title')) title.textContent = home ? t("welcome") : t("getting_ready_for_your_first_race");
const homeText = title?.textContent === t("home_4") ? t("returning_home") : t("loading_the_main_menu");
let downloading = true, count = 0, lastProgressAt = 0;
let shownStatus;
const say = text => { if (status) status.textContent = shownStatus = text; };
say(home ? homeText : t("loading_the_race"));
// 퍼센트를 추측하지 않고 실제 도착한 파일 수를 알려 줘요.
const observer = typeof PerformanceObserver === 'function' ? new PerformanceObserver(list => {
  count += list.getEntries().length;
  if (downloading && performance.now()-lastProgressAt>400 && (status?.textContent === shownStatus)) {
    lastProgressAt=performance.now();
    say(home ? homeText : t("loading_files", { count: formatNumber(count) }));
  }
}) : null;
observer?.observe({ type: 'resource', buffered: true });
try {
  const localDev = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  if (!localDev) {
    try {
      const r = await fetch('version.json', { cache: 'no-store', signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const ver = await r.json();
        let old = null;
        try { old = localStorage.getItem('gimmick.ver'); } catch {}
        // 버전 기록이 없어도 예전에 놀았던 브라우저(gimmick.* 저장이 있음)는 옛 캐시가 남았을 수 있음 → 새로 받기
        let visited = !!old;
        if (!visited) try { for (let i = 0; i < localStorage.length; i++) if (localStorage.key(i) !== 'gimmick.lang' && (localStorage.key(i) || '').startsWith('gimmick.')) { visited = true; break; } } catch {}
        if (ver.v && visited && ver.v !== old) {
          let done = 0;
          // src/vendor/는 폴더 이름에 버전이 붙은 안 바뀌는 파일(three·PeerJS·글꼴) → 새 버전마다 다시 받지 않음
          const files = (ver.files || []).filter(f => !String(f).replace(/^\.\//, '').startsWith('src/vendor/'));
          say(t("loading_update", { done: 0, total: formatNumber(files.length) }));
          progress?.style.setProperty('--wheel-progress', 0);
          // 2026-12-02: 460개를 한꺼번에 받으면 아이패드·약한 와이파이에서 몇 개가 실패함 → 6개씩 나눠 받고, 실패한 파일은 3번까지 다시 받음
          const getOne = async (f) => {
            for (let tries = 0; tries < 4; tries++) {
              try { if ((await fetch(f, { cache: 'reload', signal: AbortSignal.timeout(20000) })).ok) return true; } catch {}
              await new Promise(r => setTimeout(r, 400 * (tries + 1)));
            }
            return false;
          };
          const loaded = new Array(files.length);
          let next = 0;
          await Promise.all(Array.from({ length: Math.min(6, files.length) }, async () => {
            while (next < files.length) {
              const i = next++;
              loaded[i] = await getOne(files[i]);
              done++;
              say(t("loading_update", { done: formatNumber(done), total: formatNumber(files.length) }));
              progress?.style.setProperty('--wheel-progress', Math.round(done / Math.max(1, files.length) * 100));
            }
          }));
          if (!loaded.every(Boolean)) throw new Error(t("i_didn_t_get_all_the"));
        }
        // 처음 방문한 브라우저에는 오래된 캐시가 없으므로 전체 미리 받기가 필요 없어요.
        if (ver.v) try { localStorage.setItem('gimmick.ver', ver.v); } catch {}
      }
    } catch (err) {
      // 버전 서버 연결 실패만으로 게임 입구를 막지 않아요. 다음 방문에 다시 확인해요.
      say(t("check_the_connection_again_and_prepare"));
    }
  }
  // 갱신 진행 100%는 업데이트 파일만 뜻해요. 화면에 필요한 나머지는 별도 준비예요.
  progress?.style.setProperty('--wheel-progress', 12);
  say(home ? homeText : t("loading_files", { count: formatNumber(count) }));
  if (home) {
    // 주행 물리·봇·다른 코스는 레이스를 시작할 때 main.js가 불러와요.
    await import('./audioMix.js');
    const { runHome } = await import('./home.js');
    downloading = false;
    say(t("loading_the_garage_and_track_list"));
    await runHome();
    progress?.style.setProperty('--wheel-progress', 100);
  } else {
    await import('./main.js');
    if (getLanguage() === 'en') document.title = document.title.replace(/트랜스폼 레이서$/, t('brand'));
    downloading = false;
  }
} catch (err) {
  downloading = false;
  say(t("i_didn_t_get_all_the_2"));
  const retry = document.createElement('button');
  retry.className = 'gm-btn primary';
  retry.textContent = t("reload");
  retry.style.marginTop = '18px';
  retry.addEventListener('click', () => location.reload());
  status?.parentElement.appendChild(retry);
  const tip = document.getElementById('ldTip');
  if (tip) tip.textContent = t("records_and_settings_are_the_same");
  document.querySelector('#loading[data-lx]')?.classList.add('lx-error');
  console.error(t("failed_to_load_the_game"), err);
} finally {
  observer?.disconnect();
}
