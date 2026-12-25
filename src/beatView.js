// 코너 3박자·스침 화면 (내 차만): 'T3 ●●● 탈출 −0.12초' 한 줄 + 옆을 스친 쪽에 작은 '스침 0.2 m'
//   예전 '에이펙스!'와 코너 탈출 글자(racingLineFx.js)를 이 한 줄이 대신함. 모양은 cornerBeat.css
import { t } from './i18n.js';
import { settings } from './settings.js';
import { playBeat, playFull } from './beatSound.js';

const DOT = { brake: 1, apex: 2, exit: 4 };
const NAME = { brake: 'beat_brake', apex: 'beat_apex', exit: 'beat_exit' };
const WAIT = 7, AFTER = 1.3, NEAR_SHOW = 0.9; // 다음 박자를 기다리는 시간, 코너가 끝난 뒤, 스침 (초)

function element(className, html) {
  const el = document.createElement('div');
  el.className = 'racing-line-notice ' + className;
  el.innerHTML = html;
  document.body.appendChild(el);
  return el;
}

/** @param quiet 튜토리얼·아카데미: 레슨 안내와 겹치므로 화면·소리 없이 */
export function createBeatView({ quiet = false } = {}) {
  const row = element('beat-notice', '<b class="bt-num"></b><span class="bt-dots"><i data-b="brake"></i><i data-b="apex"></i><i data-b="exit"></i></span><span class="bt-text"></span>');
  const num = row.querySelector('.bt-num'), dots = [...row.querySelectorAll('i')], text = row.querySelector('.bt-text');
  const near = element('beat-near', '');
  let now = 0, rowEnd = 0, nearEnd = 0, rowOn = false, nearOn = false, current = 0;
  const shown = () => !quiet && settings.values.cornerBeat !== false;

  function open(k, seconds) {
    rowOn = true;
    rowEnd = now + seconds;
    row.classList.add('on');
    if (current !== k) {
      current = k;
      num.textContent = 'T' + k;
      row.classList.remove('full');
      for (const d of dots) d.className = '';
    }
  }
  function close() {
    rowOn = false;
    current = 0;
    row.classList.remove('on');
  }
  return {
    get shown() {
      return shown();
    },
    /** 박자 하나 성공. corner { num, brake: 브레이크가 필요한 코너인지, bits } */
    beat(corner, kind, q, level) {
      if (!shown()) return;
      open(corner.num, WAIT);
      for (const d of dots) {
        d.hidden = d.dataset.b === 'brake' && !corner.brake;
        d.classList.toggle('on', !!(corner.bits & DOT[d.dataset.b]));
        if (d.dataset.b === kind) d.classList.toggle('best', q >= 0.9);
      }
      text.textContent = t(NAME[kind]);
      playBeat(kind, q, level);
    },
    full(corner, level) {
      if (!shown()) return;
      row.classList.add('full');
      playFull(level);
    },
    /** 코너를 빠져나옴: 이어진 코너 연계 + 내 최고와의 차이 (car.lastCornerInfo, 초) */
    exit(info, delta) {
      if (!shown()) return false;
      const timed = delta != null && Math.abs(delta) >= 0.005;
      if (current !== info.num && !timed) return true;
      const beats = current === info.num;
      open(info.num, AFTER);
      row.classList.toggle('bare', !beats);
      const parts = [];
      if (info.chain >= 2) parts.push(`<em>${t('linked', { v0: info.chain })}</em>`);
      if (timed) parts.push(`<em class="${delta < 0 ? '' : 'slow'}">${t('s_2', { v0: delta < 0 ? '−' : '+', v1: Math.abs(delta).toFixed(2) })}</em>`);
      if (parts.length) text.innerHTML = parts.join('');
      return true;
    },
    near({ gap, side }) {
      if (!shown()) return;
      near.textContent = t('beat_near', { v0: Math.max(0.1, gap).toFixed(1) });
      near.classList.toggle('left', side < 0);
      near.classList.add('on');
      nearOn = true;
      nearEnd = now + NEAR_SHOW;
    },
    /** 차 시계(초)로 글자를 거둠 → 일시정지 중에는 그대로 멈춤 */
    tick(time) {
      now = time;
      if (rowOn && now > rowEnd) close();
      if (nearOn && now > nearEnd) near.classList.remove('on'), (nearOn = false);
    },
    hide() {
      if (rowOn) close();
      if (nearOn) near.classList.remove('on'), (nearOn = false);
    },
  };
}
