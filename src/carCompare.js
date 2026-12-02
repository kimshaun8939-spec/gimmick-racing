import { designIcon } from './ui/icons.js';
import { t } from './i18n.js';
// 차고 비교: 실제 설정에서 계산한 공통 100점 지표. 물리/해금/외형 데이터는 변경하지 않음.
import { statScore } from './carRoster.js';
import { loadCarThumbs, thumbUrl } from './garageThumbQueue.js';
import { spatialMove, uiSound } from './settings.js';
import { enterView, enterList } from './viewFx.js';
const KEY = 'gimmick.compare';
const COLORS = ['#79caff', '#ffc969', '#d4a4ff'];
const STATS = [
 ['speed',t("top_speed"),t("straight_speed"),'topKmh','km/h',0],
 ['accel',t("acceleration"),t("0_100_km_h_the_shorter"),'zero100Sec',t("s"),2],
 ['handling',t("handling"),t("redirection_and_steering_reactions")],
 ['grip',t("grip"),t("lateral_acceleration_limit_at_150_km"),'lateral150','m/s²',1],
 ['brake',t("brake"),t("100_0_km_h_the_shorter"),'brake100M','m',0],
 ['offroad',t("off_road"),t("speed_retention_in_lawn"),'offroadKeep','%',0],
 ['boat',t("boat_performance"),t("top_speed_on_water"),'boatKmh','km/h',0],
];
const esc = s => String(s ?? '').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
export function createCarCompare({ host, cars, classOf, isOpen, onPick, onVisibility }) {
 let ids = [];
 try { const saved=JSON.parse(localStorage.getItem(KEY)||'[]'); ids=[...new Set(Array.isArray(saved)?saved:[])].filter(id=>cars.some(c=>c.id===id)).slice(0,3); } catch {}
 let overlay=null, panel=null, previous=null, picker=null, job=null, inert=[];
 const carOf = id => cars.find(c=>c.id===id);
 const save = () => { try { localStorage.setItem(KEY,JSON.stringify(ids)); } catch {} };
 const btn = (action,text,extra='') => '<button type="button" class="gm-btn" data-nav data-cp="'+action+'" '+extra+'>'+text+'</button>';
 function photo(c) { const url=thumbUrl(c.id); return '<span class="cp-photo" data-photo="'+c.id+'">'+(url?'<img src="'+url+'" alt="'+esc(c.name)+'" draggable="false">':'<span class="cp-placeholder">'+designIcon('car','🏎',28)+'</span>')+'</span>'; }
 function badge(c) { const k=classOf(c.class); return '<span class="cp-class" style="--cc:'+esc(k?.color||'#b4c4df')+'">'+esc(k?.name?.replace(/^[ABC]\s*/, '')||t("vehicle"))+'</span>'+(isOpen(c.id)?'':'<span class="cp-lock">'+designIcon('lock','🔒',13)+' Lv.'+c.unlockLevel+'</span>'); }
 function updateThumb(id,url) { if(!overlay)return; for(const box of overlay.querySelectorAll('[data-photo="'+id+'"]')) { box.innerHTML='<img src="'+url+'" alt="'+esc(carOf(id)?.name)+'" draggable="false">'; } }
 function photos(list) { job?.cancel(); job=loadCarThumbs(list,{first:ids[0],channel:'compare',onThumb:updateThumb}); job.done.catch(()=>{}); }
 function focus(sel) { panel.querySelector(sel)?.focus({preventScroll:true}); }
 function close() {
  if(!overlay)return;
  job?.cancel(); window.removeEventListener('keydown',onKey,true);
  overlay.remove(); overlay=null; panel=null; picker=null;
  for(const [el,was] of inert) el.inert=was; inert=[];
  host.classList.remove('compare-open'); onVisibility?.(false);
  if(previous?.isConnected)previous.focus({preventScroll:true});
  uiSound('back');
 }
 function summary(list) {
  if(list.length<2)return t("if_you_add_one_more_car");
  const phrases={speed:t("straight_speed"),accel:t("start_acceleration"),handling:t("redirection"),grip:t("corner_traction"),brake:t("braking"),offroad:t("grass_driving"),boat:t("driving_on_water")};
  const parts=list.map(c=> {
   const ranked=STATS.map(([key])=>({key,d:statScore(c.stats,key)-Math.max(...list.filter(o=>o!==c).map(o=>statScore(o.stats,key)))})).sort((a,b)=>b.d-a.d);
   return ranked[0].d>0 ? c.name+`${t("is")} `+phrases[ranked[0].key]+t("i_m_strong_on") : '';
  }).filter(Boolean);
  return parts.length ? parts.join(' · ') : t("the_performance_score_is_the_same");
 }
 function render(focusSelector) {
  const fromPicker = picker !== null;
  picker=null;
  const list=ids.map(carOf).filter(Boolean), count=Math.max(2,list.length);
  panel.style.setProperty('--cp-cols',count);
  panel.innerHTML=`<header class="cp-head"><div><span class="cp-kicker">GARAGE / COMPARE</span><h2 id="cp-title">${t("vehicle_comparison")} <small>`+list.length+' / 3</small></h2></div>'+btn('close',t("to_the_garage"),t("aria_label_compare_and_close_to"))+`</header><div class="cp-scroll"><div class="cp-intro">${t("estimated_on_flat_ground_find_a")}<span>${t("you_can_switch_to_another_car")}</span></div><div class="cp-grid cp-cars"><div class="cp-axis"><b>${t("what_car")}<br>${t("will_it_fit_me")}</b><small>${t("compare_up_to_3_side_by")}</small></div>`+Array.from({length:count},(_,i)=>{
   const c=list[i];
   if(!c)return '<div class="cp-slot cp-empty">'+btn('change',`<b>＋</b><span>${t("add_a_car_to_compare")}</span>`,'data-slot="'+i+'"')+'</div>';
   return '<article class="cp-slot" style="--cp-color:'+COLORS[i]+'"><div class="cp-carbuttons">'+btn('remove','×','data-slot="'+i+'" aria-label="'+esc(c.name)+` ${t("subtract_from_comparison")}`)+'</div><button type="button" class="cp-change gm-btn" data-nav data-cp="change" data-slot="'+i+'" aria-label="'+esc(c.name)+` ${t("change_to_another_car")}`+photo(c)+'<span class="cp-badges">'+badge(c)+'</span><b class="cp-name">'+esc(c.name)+`</b><small>${t("changing_the_car")}</small></button>`+btn('pick',isOpen(c.id)?t("decide_with_this_car"):'🔒 Lv.'+c.unlockLevel,'data-id="'+c.id+'" '+(isOpen(c.id)?'':'disabled'))+'</article>';
  }).join('')+`</div><div class="cp-legend cp-grid"><span>${t("ability_100")}<small class="cp-tablehint"><i class="cp-win">${t("dominance")}</i> · <i class="cp-loss">${t("the_difference_between_the_best_and")}</i></small></span>`+Array.from({length:count},(_,i)=>'<span class="cp-key" style="--cp-color:'+COLORS[i]+'">'+esc(list[i]?.name||t("waiting_for_additional_tea"))+'</span>').join('')+'</div><div class="cp-stats">'+STATS.map(([key,label,hint,metric,unit,digits])=>{
   const scores=list.map(c=>statScore(c.stats,key)), best=Math.max(...scores), next=Math.max(...scores.filter(s=>s<best)), winners=scores.filter(s=>s===best).length;
   return '<section class="cp-grid cp-row" aria-label="'+label+'"><div class="cp-label"><b>'+label+'</b><small>'+hint+'</small></div>'+Array.from({length:count},(_,i)=>{
    const c=list[i]; if(!c)return '<div class="cp-value cp-missing">—</div>';
    const value=scores[i], win=list.length>1&&value===best&&winners<list.length, diff=value-best;
    const verdict=list.length<2?t("waiting_for_comparison"):winners===list.length?t("same"):win?(winners>1?t("common_dominance"):t("dominance_2")+(value-next)):(diff===0?t("same_2"):'▼ '+diff);
    const raw=c.stats?.metrics?.[metric];
    const actual=Number.isFinite(raw)?raw.toFixed(digits)+' <small>'+unit+'</small>':(key==='handling'?t("steering_reaction_score"):t("ease_of_maintenance_score"));
    return '<div class="cp-value'+(win?' is-win':'')+'" style="--cp-color:'+COLORS[i]+'" aria-label="'+esc(c.name)+' '+value+`${t("point_2")} `+verdict+'"><div class="cp-score"><strong>'+value+'</strong><span class="'+(win?'cp-win':diff<0?'cp-loss':'')+'">'+verdict+'</span></div><div class="cp-bar" role="meter" aria-label="'+esc(c.name)+' '+label+'" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+value+'"><i style="width:'+value+'%"></i></div><div class="cp-actual">'+actual+'</div></div>';
   }).join('')+'</section>';
  }).join('')+`</div><div class="cp-summary"><b>${t("a_choice_that_s_right_for")}</b><p>`+esc(summary(list))+`</p></div><details class="cp-method"><summary data-nav>${t("estimated_numbers_and_comparison_criteria")}</summary><p>${t("estimated_performance_of_all_cars_calculated")}</p><p>${t("handling_is_steering_input_and_rotation")}</p></details></div><footer class="cp-foot"><span>${t("move_enter_a_ok_esc_b")}<span class="cp-scrollhint">${t("scroll_down_and_compare_7_items")}</span></span>`+(list.length<3?btn('change',t("add_tea"),'data-slot="'+list.length+'"'):`<span>${t("3_comparisons")}</span>`)+'</footer>';
  if(focusSelector)focus(focusSelector);
  if (fromPicker) enterView(panel, 'left', { distance: 14 });
  photos(list);
 }
 function choose(slot) {
  picker=slot;
  panel.innerHTML=`<header class="cp-head"><div><span class="cp-kicker">COMPARE / SELECT</span><h2 id="cp-title">${t("choose_a_car_to_compare")}</h2></div>`+btn('cancel',t("by_comparison"))+`</header><div class="cp-search"><label>${t("find_the_name_of_the_car")}<input data-nav type="search" placeholder="${t("find_by_name_or_rating")}" aria-label="${t("find_the_name_of_a_car")}" autocomplete="off"></label><span>${t("you_can_compare_the_performance_of")}</span></div><div class="cp-picker cp-scroll"></div><footer class="cp-foot"><span>${t("esc_b_back_to_the_comparison")}</span></footer>`;
  const input=panel.querySelector('input');
  const draw=()=>{
   const q=input.value.trim().toLocaleLowerCase();
   const filtered=cars.filter(c=>(c.name+' '+c.id+' '+c.class+' '+(classOf(c.class)?.name||'')).toLocaleLowerCase().includes(q));
   panel.querySelector('.cp-picker').innerHTML=filtered.length?filtered.map(c=>{
    const used=ids.includes(c.id)&&ids[slot]!==c.id;
    return '<button type="button" class="gm-btn cp-option" data-nav data-cp="option" data-id="'+c.id+'" '+(used?'disabled':'')+'>'+photo(c)+'<span class="cp-badges">'+badge(c)+'</span><b>'+esc(c.name)+'</b><small>'+(used?t("already_in_comparison"):ids[slot]===c.id?t("currently_in_comparison"):t("put_in_comparison"))+'</small></button>';
   }).join(''):`<p class="cp-noresults" role="status">${t("there_is_no_car_looking_for")}</p>`;
  };
  input.addEventListener('input',draw); draw(); photos(cars); focus('[data-cp="cancel"]');
  enterView(panel, 'right', { distance: 14 });
  enterList(panel.querySelectorAll('.cp-option'));
 }
 function onClick(e) {
  const b=e.target.closest('[data-cp]'); if(!b||b.disabled)return;
  const action=b.dataset.cp, slot=Number(b.dataset.slot);
  if(action==='close')return close();
  if(action==='cancel')return render('[data-cp="change"][data-slot="'+picker+'"]');
  if(action==='change')return choose(slot);
  if(action==='remove'){ids.splice(slot,1);save();render('[data-cp="change"][data-slot="'+Math.min(slot,Math.max(1,ids.length)-1)+'"]');return;}
  if(action==='option'){
   const chosen=picker; ids[chosen]=b.dataset.id; ids=ids.filter(Boolean); save(); uiSound('select'); render('[data-cp="change"][data-slot="'+chosen+'"]'); return;
  }
  if(action==='pick'&&isOpen(b.dataset.id)){const id=b.dataset.id;close();onPick(id);}
 }
 function onKey(e) {
  if(!overlay)return;
  e.stopImmediatePropagation();
  const k=e.code||e.key, input=/INPUT|TEXTAREA/.test(e.target?.tagName);
  if(k==='Escape'||(k==='Backspace'&&!input)){e.preventDefault();if(picker!==null){const slot=picker;render('[data-cp="change"][data-slot="'+slot+'"]');}else close();return;}
  if(k==='Tab'){
   const items=[...panel.querySelectorAll('button:not(:disabled),input,summary')].filter(el=>el.offsetParent!==null);
   const i=items.indexOf(document.activeElement),next=(i+(e.shiftKey?-1:1)+items.length)%items.length;e.preventDefault();items[next]?.focus();return;
  }
  if(input){if(k==='ArrowDown'||k==='Enter'){e.preventDefault();panel.querySelector('.cp-option:not(:disabled)')?.focus();}return;}
  const dir={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',KeyW:'up',KeyS:'down',KeyA:'left',KeyD:'right'}[k];
  if(dir){
   e.preventDefault();
   // 나란한 차 카드에서는 같은 동작끼리 이동 (교체 → 옆 차 교체).
   const active=document.activeElement, slot=active?.closest('.cp-slot');
   if(slot&&(dir==='left'||dir==='right')){
    const slots=[...panel.querySelectorAll('.cp-slot')], i=slots.indexOf(slot)+(dir==='left'?-1:1);
    const next=slots[i]?.querySelector('[data-cp="'+active.dataset.cp+'"]:not(:disabled)');
    if(next){next.focus();uiSound('move');return;}
   }
   if(spatialMove(panel,dir))uiSound('move');return;
  }
  if(['Enter','NumpadEnter','Space'].includes(k)){e.preventDefault();document.activeElement?.click();}
 }
 function open(id) {
  if(overlay)return;
  if(carOf(id)&&!ids.includes(id)){if(ids.length===3)ids[2]=id;else ids.push(id);}
  if(!ids.length)ids=[cars[0].id]; save();
  previous=document.activeElement;
  overlay=document.createElement('div'); overlay.className='cp-overlay';
  panel=document.createElement('div'); panel.className='cp-panel';panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','true');panel.setAttribute('aria-labelledby','cp-title');
  overlay.appendChild(panel); overlay.addEventListener('click',onClick);
  inert=[...host.children].map(el=>[el,el.inert]); for(const [el] of inert)el.inert=true;
  host.appendChild(overlay);host.classList.add('compare-open');onVisibility?.(true);
  window.addEventListener('keydown',onKey,true); render('[data-cp="change"]');uiSound('select');
  enterView(panel, 'right');
 }
 return {open,close,updateThumb,get ids(){return [...ids];}};
}
