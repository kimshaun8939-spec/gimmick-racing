import { getLanguage, t } from './i18n.js';
﻿// 기준 = 순정 f1, 혼자 달린 어려움 운전사의 완주 실측(보고서 참고).
// brakecorners (2026-11-24): 옆 접지 ×0.9(car.json tire.latScale)로 모든 차가 1.6~5.7% 느려져서, 같은 어려움으로 맞추려고 맵마다 f1 어려움 봇 혼자 완주 시간 비율(지금 ÷ 예전 &grip=old)만큼 올림 (starter는 9맵 평균 1.034). 예전 값 = {"starter":85,"gp":190,"sea":140,"neon":140,"moon":155,"jungle":145,"volcano":165,"glacier":160,"foundry":200,"mirage":190}
export const MEDAL_BASE = {"starter":88,"gp":196,"sea":144,"neon":145,"moon":161,"jungle":153,"volcano":172,"glacier":181,"foundry":223,"mirage":219,"quarry":137,"autumn":113,"harbor":110,"reef":112,"blossom":108,"skinight":106,"rally":131,"tropic":124,"castle":107,"roadworks":130}; // brakemaps (2026-11-24): 코스가 바뀐 glacier 164→181·foundry 203→223·mirage 196→219 (f1 어려움 혼자 완주 비율). mirage: 관제탑이 같은 방법(f1·어려움 봇·시드 99·타임 어택)으로 185.633초 측정 → 190
// quarry: 순정 F1 어려움 라인 주행 3바퀴 136.725초.
// autumn 112.717·harbor 110.175·reef 111.475초: 순정 F1 어려움 자동 주행, 시드 99, 타임 어택 2바퀴 (2026-12-02 newmap). blossom 108.450·skinight 105.200(본선)·rally 131.358(포장 헤어핀)초 같은 방법.
export const CLASS_FACTOR = {A:1,B:1.06,C:1.24};
export const MEDAL_REWARDS = [{pit:25,up:5},{pit:40,up:10,custom:5},{pit:60,up:15,custom:15}];
export const MEDAL_NAMES=[t("copper"),t("silver"),t("gold")];
export function medalTargets(map,cls='A') {const b=MEDAL_BASE[map];return b?[1.35,1.16,1.02].map(f=>Math.ceil(b*f*(CLASS_FACTOR[cls]||1))):[];}
export function medalTier(map,time,cls='A'){return medalTargets(map,cls).reduce((tier,t,i)=>time>0&&time<=t?i+1:tier,0);}
export function medalTime(sec){return Math.floor(sec/60)+':'+(sec%60).toFixed(1).padStart(4,'0');}
export function medalIcon(tier=0){const color=['#657084','#cd9565','#d4e2ee','#ffcf59'][tier];return '<svg width="22" height="25" viewBox="0 0 24 28" aria-hidden="true"><path d="M5 1h5l4 11H9zM14 1h5l-4 11h-5z" fill="#f58c44"/><circle cx="12" cy="18" r="8" fill="'+color+'" stroke="#ffffff66"/><path d="m12 12 1.8 3.6 4 .6-2.9 2.8.7 4-3.6-1.9-3.6 1.9.7-4-2.9-2.8 4-.6z" fill="#172333"/></svg>';}
export function medalHtml(map, claimed = 0, cls = 'A', { compact = false } = {}) {
  const times = medalTargets(map, cls);
  if (!times.length) return '';
  const next = claimed < 3
    ? t('medal_next_target', { medal: MEDAL_NAMES[claimed], time: medalTime(times[claimed]) })
    : t('all_achieved');
  const current = claimed ? t('medal_earned', { medal: MEDAL_NAMES[claimed - 1] }) : t('recorded_medal');
  const summary = compact && getLanguage() === 'en' ? next : current + ' · ' + next;
  return '<span class="mission-medal">' + medalIcon(claimed) + '<span>' + summary + '</span></span>';
}

