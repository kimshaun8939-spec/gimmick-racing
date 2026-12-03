import { designIcon, designB } from './ui/icons.js';
import { t as translateText, displayCarName, displayMessage, getLanguage } from './i18n.js';
﻿import { sampleOutline, outlineLength } from './gameData.js';
import { recKey } from './mapVer.js'; // 코스 버전 (mapver): 최고 기록 = 지금 코스 칸 ('glacier@2')
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let root, panel, timer, tips=[], index=0, reduced=false;
const art = key => `<svg viewBox="0 0 160 100" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${key===0?'<path d="M12 85Q35 85 50 50T148 15" stroke-dasharray="5 7"/><path d="M18 92Q56 92 65 53T148 29"/><path d="m91 32 19-6-7 17"/><rect x="40" y="53" width="18" height="30" rx="5" transform="rotate(28 49 68)"/>':key===1?'<path d="M10 76h140M25 23h110v28H25z"/><circle cx="45" cy="37" r="7"/><circle cx="80" cy="37" r="7"/><circle cx="115" cy="37" r="7"/><path d="m60 77 7-13h33l11 13v10H60z"/><path d="m80 4 8 8-8 8"/>':key===2?'<path d="M10 76q12-10 24 0t24 0t24 0t24 0t24 0t24 0M30 58h95l-17 17H45zM55 58V36h39l16 22M80 12v17m-8-8 8 8 8-8"/>':'<path d="M45 95V5m70 90V5" stroke-dasharray="5 8"/><rect x="68" y="10" width="24" height="30" rx="6"/><rect x="68" y="64" width="24" height="30" rx="6"/><path d="m68 48 12 9 12-9M57 57l-5-8m51 8 5-8"/>'}</svg>`;
export function initLoadScreen(){
 if (getLanguage() === 'en') {
   const status = document.getElementById('ldStatus');
   const tip = document.getElementById('ldTip');
   const car = document.getElementById('ldCar');
   const translate = () => {
     if (status) {
       const text = status.textContent;
       const [, stage = '', message = text] = /^(\d+\/5 · )(.*)$/.exec(text) || [];
       const next = stage + displayMessage(message);
       if (next !== text) status.textContent = next;
     }
     if (tip) {
       const text = tip.textContent;
       const prefix = text.startsWith('💡 ') ? '💡 ' : '';
       const next = prefix + displayMessage(text.slice(prefix.length));
       if (next !== text) tip.textContent = next;
     }
     if (car?.textContent.startsWith('🏎️ ')) {
       const text = car.textContent.slice('🏎️ '.length);
       const next = displayCarName(text);
       if (next !== text) car.textContent = '🏎️ ' + next;
     }
   };
   const observer = new MutationObserver(translate);
   for (const node of [status, tip, car]) if (node) observer.observe(node, { childList: true, characterData: true, subtree: true });
   const container = document.getElementById('loading');
   if (container) {
     const close = new MutationObserver(() => {
       if (container.classList.contains('out')) { observer.disconnect(); close.disconnect(); }
     });
     close.observe(container, { attributes: true, attributeFilter: ['class'] });
   }
   translate();
 }
 root=document.getElementById('loading');if(!root||root.dataset.lx||root.classList.contains('i2')||!new URLSearchParams(location.search).get('map'))return;
 const style=new URLSearchParams(location.search).get('loadstyle')||'2'; /* 기본 = 2안(큰 바퀴 가운데·카드 둘레, 사용자 2026-11-17), &loadstyle=0 = 예전 */ if(['1','2','3'].includes(style))root.dataset.loadstyle=style;
 reduced=!!window.__wf?.RM;root.classList.add('ls');if(reduced)root.classList.add('ls-reduced');
 root.insertAdjacentHTML('afterbegin','<div class="ls-back"></div><div class="ls-shade"></div>');
 panel=document.createElement('div');panel.className='ls-content';panel.innerHTML=`<header class="ls-heading"><span class="ls-eyebrow">${translateText("next_destination_next_race")}</span><h1 id="ls-title">${translateText("getting_ready_2")}</h1><p id="ls-sub">${translateText("from_earth_to_water_and_to")}</p></header><section class="ls-route ls-card"><div class="ls-label">${designB ? designIcon('map','',16) : '01 / CIRCUIT'} <span>${translateText("course_preview")}</span></div><svg viewBox="0 0 500 240" aria-label="${translateText("course_shape")}"><path class="ls-base"/><path class="ls-line" pathLength="100"/><circle class="ls-start" r="5"/></svg><div class="ls-facts"><div><small>${translateText("one_lap")}</small><b id="ls-length">${translateText("coming_soon")}</b></div><div><small id="ls-corner-label">${translateText("corner")}</small><b id="ls-corners">${translateText("coming_soon")}</b></div><div><small>${translateText("my_best_completed")}</small><b id="ls-record">${translateText("challenge_the_first_record")}</b></div></div></section><section class="ls-car ls-card"><div class="ls-label">${designB ? designIcon('car','',16) : '02 / MY MACHINE'} <span id="ls-class">${translateText("my_car")}</span></div><h2 id="ls-carname">${translateText("ready_for_my_car")}</h2><div class="ls-carart">${silhouette()}</div><div class="ls-stats"></div><div class="ls-chips">${translateText("stock_setup")}</div></section><section class="ls-tips ls-card"><div class="ls-tipart">${art(0)}</div><div class="ls-tipcopy"><div class="ls-label">DRIVING NOTE <span id="ls-tipcount">01</span></div><h2 id="ls-tiptitle">${translateText("before_running_one_thing")}</h2><p id="ls-tiptext">${translateText("reduce_your_speed_in_front_of")}</p><div class="ls-dots"></div></div></section><footer class="ls-footer"><span>${translateText("w_acceleration_s_brake_a_d")}</span><span>${translateText("automatic_transformation_land_water_sky")}</span></footer>`;
 root.append(panel);
 const reveal=()=>{if(!root?.isConnected)return;root.classList.add('ls-show');};
 setTimeout(reveal,Math.max(0,(window.__wf?.main?.endAt||0)-performance.now())+30);
 const observer=new MutationObserver(()=>{if(root.classList.contains('out')||!root.isConnected){clearInterval(timer);observer.disconnect();}});observer.observe(root,{attributes:true,attributeFilter:['class']});
 new MutationObserver((_,o)=>{if(root && !root.isConnected){clearInterval(timer);observer.disconnect();progressObserver?.disconnect();o.disconnect();panel=null;root=null;tips=[];}}).observe(document.body,{childList:true});
 let progressObserver;const bar=document.getElementById('ldProgress');if(bar)(progressObserver=new MutationObserver(()=>{const v=Number(bar.style.getPropertyValue('--wheel-progress'))||0;panel.querySelector('.ls-line').style.strokeDashoffset=String(100-v);})).observe(bar,{attributes:true,attributeFilter:['style']});
}
function silhouette(){return `<svg class="ls-silhouette" viewBox="0 0 500 200" aria-label="${translateText("car_silhouette")}"><path d="m50 135 25-30 100-12 48-44h82l60 45 65 15 24 38H50z" fill="currentColor" opacity=".75"/><path d="m187 93 41-34h70l45 34z" fill="#142633"/><circle cx="125" cy="145" r="30" fill="#0a111a" stroke="currentColor" stroke-width="7"/><circle cx="385" cy="145" r="30" fill="#0a111a" stroke="currentColor" stroke-width="7"/><path d="M82 118h45m271 0h24" stroke="#f4db9a" stroke-width="5"/></svg>`;}
function put(id,value){const e=document.getElementById(id);if(e)e.textContent=value;}
export function loadScreenMeta(map,meta){if(root?.classList.contains('i2')){put('ldMap',meta.title);return;}if(root?.dataset.lx){if(designB)put('ldMap',meta.title);window.__wf?.main?.setTitle?.(meta.title);return;}if(!panel)return;put('ls-title',meta.title);put('ls-sub',meta.subtitle||translateText("a_new_landscape_in_a_car"));const img=new Image();img.onload=()=>{if(root?.isConnected)root.querySelector('.ls-back').style.backgroundImage=`url("${img.src}")`;};img.src=`src/art/maps/${encodeURIComponent(map)}.webp`;
 try{const r=JSON.parse(localStorage.getItem('gimmick.records')||'{}')[recKey(map)]||{};const times=Object.values(r).filter(v=>v.race&&!v.raceRivals).map(v=>v.race);if(times.length){const t=Math.min(...times);put('ls-record',`${Math.floor(t/60)}:${(t%60).toFixed(3).padStart(6,'0')}`);}}catch{}
}
export function loadScreenTips(mapTips,common){if(!panel)return;tips=[...new Set([...(mapTips||[]),...common])];index=0;clearInterval(timer);showTip();timer=setInterval(()=>{if(!root.isConnected||root.classList.contains('out'))return clearInterval(timer);index=(index+1)%tips.length;showTip();},4000);}
function showTip(){if(!tips.length)return;put('ls-tiptext',tips[index]);put('ls-tipcount',`${String(index+1).padStart(2,'0')} / ${String(tips.length).padStart(2,'0')}`);put('ls-tiptitle',index===0?translateText("driving_hints_on_this_course"):translateText("the_more_you_know_the_faster"));panel.querySelector('.ls-tipart').innerHTML=art(/물|배 |파도|착수|물살/.test(tips[index])?2:/출발|빨간불|시동/.test(tips[index])?1:/앞차|슬립|견인/.test(tips[index])?3:0);panel.querySelector('.ls-dots').innerHTML=tips.map((_,i)=>`<i class="${i===index?'on':''}"></i>`).join('');if(!reduced)panel.querySelector('.ls-tipcopy').animate([{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'translateY(0)'}],{duration:380});}
export function loadScreenCar(car,cfg,parts){if(root?.classList.contains('i2')){put('ldCar',car?.name||displayCarName(cfg.carName));return;}if(root?.dataset.lx){if(designB)put('ldCar',car?.name||displayCarName(cfg.carName));window.__wf?.main?.setCar?.(cfg.look?.body);return;}if(!panel)return;put('ls-carname',car?.name||displayCarName(cfg.carName));put('ls-class',car?.class?translateText("rating_my_car", { v0: car.class }):translateText("my_car"));try{const cached=JSON.parse(localStorage.getItem('gimmick.carThumbs')||'{}').items?.[cfg.carId];if(cached?.url?.startsWith('data:image/'))panel.querySelector('.ls-carart').innerHTML=`<img alt="${esc(displayCarName(cfg.carName))}" src="${esc(cached.url)}">`;}catch{}
 const stats=car?.stats||{};panel.querySelector('.ls-stats').innerHTML=[['speed',translateText("top_speed")],['accel',translateText("acceleration")],['handling',translateText("handling")],['grip',translateText("grip")]].map(([k,label])=>`<div><span>${label}</span><i><b style="transform:scaleX(${Math.min(1,Math.max(0,(stats.score100?.[k]??(stats[k]||3)*20)/100))})"></b></i></div>`).join('');const chips=parts?.buildChips(cfg.partsInfo?.sig||'stock')||[];panel.querySelector('.ls-chips').innerHTML=chips.length?chips.map(c=>`<span>${esc(c.short)}${c.lv>1?` · ★${c.lv}`:''}</span>`).join(''):`<span>${translateText("stock_setup")}</span>`;}
export function loadScreenTrack(data){if(!panel)return;const points=sampleOutline(data,5);if(!points.length)return;const xs=points.map(p=>p[0]),zs=points.map(p=>p[2]),minX=Math.min(...xs),minZ=Math.min(...zs),w=Math.max(...xs)-minX,h=Math.max(...zs)-minZ,s=Math.min(420/(w||1),180/(h||1));const xy=p=>[250+(p[0]-minX-w/2)*s,120+(p[2]-minZ-h/2)*s];const path=points.map((p,i)=>(i?'L':'M')+xy(p).map(n=>n.toFixed(1)).join(',')).join(' ')+'Z';panel.querySelectorAll('.ls-route path').forEach(p=>p.setAttribute('d',path));const start=xy(points[0]);panel.querySelector('.ls-start').setAttribute('cx',start[0]);panel.querySelector('.ls-start').setAttribute('cy',start[1]);put('ls-length',(outlineLength(points)/1000).toFixed(2)+' km');
 // 제어점의 꺾임을 묶어 센 값. 실제 코너 표가 준비되기 전의 추정임을 표시한다.
 const p=data.points||[];const angles=[];let bends=0;for(let i=0;i<p.length;i++){const a=p[(i+p.length-1)%p.length],b=p[i],c=p[(i+1)%p.length],z=a.length>=3?2:1;const ux=b[0]-a[0],uz=b[z]-a[z],vx=c[0]-b[0],vz=c[z]-b[z];const angle=Math.acos(Math.min(1,Math.max(-1,(ux*vx+uz*vz)/(Math.hypot(ux,uz)*Math.hypot(vx,vz)||1))));angles.push(angle);}for(let i=0;i<angles.length;i++){if(angles[i]>.15 && angles[i]>=angles[(i+angles.length-1)%angles.length] && angles[i]>angles[(i+1)%angles.length])bends++;}put('ls-corner-label',translateText("corner_estimation"));put('ls-corners',translateText("loading_corners", { n: Math.max(1, bends) }));}

export function loadScreenCorners(info) { if (!panel || !info?.corners?.length) return; put('ls-corner-label', translateText("corner")); put('ls-corners', translateText("loading_corners", { n: info.corners.length })); }
export function loadScreenKeys(keys) { if (!panel) return; panel.querySelector('.ls-footer span').textContent = keys; }
