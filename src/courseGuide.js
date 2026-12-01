import { t } from './i18n.js';
// 처음 방문한 코스에서 한 번만 읽는 출발 전 안내. 온라인/학습 진행은 막지 않아요.
import { confirmDialog } from './settings.js';
import { touchWanted, touchSteeringHint } from './touch.js';
import { keybinds } from './keybinds.js';
import { pad, padKbd } from './gamepad.js';

export const COURSE_TIPS = {
  starter: [t("if_it_exceeds_150_km_h"), t("if_you_leave_the_steering_wheel"), t("when_flying_adjust_the_height_by")],
  glacier: [t("it_s_a_wide_high_speed"), t("the_snow_is_slow_and_slippery")],
  sea: [t("when_it_comes_in_contact_with_5"), t("when_the_white_bubble_line_in")],
  jungle: [t("some_of_the_lava_underground_worlds"), t("the_u_shaped_lava_cadre_is"), t("the_car_is_running_for_a")],
  neon: [t("the_piece_of_road_inside_the"), t("in_the_magnet_tunnel_they_run"), t("in_the_dormant_area_behind_the")],
  quarry: [t("the_shortcut_on_the_side_door"), t("if_it_s_a_yellow_light"), t("prepare_the_braking_by_looking_at")],
  autumn: [t("slow_down_before_entering_the_two"), t("the_ground_is_lowered_on_the"), t("after_going_down_for_a_long")],
  harbor: [t("the_pier_straight_end_t1_starts"), t("see_the_signal_in_front_of"), t("the_downhill_from_the_top_of")],
  reef: [t("if_you_enter_the_light_arrow"), t("return_to_the_normal_lane_from"), t("in_front_of_the_base_hairpin")],
  blossom: [t("the_straight_end_of_the_river"), t("at_the_city_center_along_the"), t("if_there_is_a_car_in")],
  skinight: [t("take_the_first_left_ended_braking"), t("passing_through_the_gondola_the_yellow"), t("the_west_downhill_hairpin_allows_you")],
  rally: [t("the_starting_line_is_628_m"), t("on_the_red_road_behind_the"), t("go_to_the_left_dirt_road")],
  tropic: [t("attach_the_car_in_front_in"), t("when_the_forest_s_is_out"), t("check_the_tide_in_front_of")],
  castle: [t("prepare_the_brakes_on_the_150"), t("turquoise_old_gate_cover_and_floor"), t("behind_the_square_you_can_aim")],
  roadworks: [t("at_the_end_of_the_elevated"), t("the_green_arrow_side_and_the"), t("the_left_sharp_turn_comes_after")],
  mirage: [t("in_the_sandstorm_follow_the_turquoise_2"), t("in_the_side_wind_section_bend")],
  foundry: [t("mint_color_belt_accelerates_yellow_belt"), t("the_rotating_disk_passes_in_the"), t("the_ends_of_the_overpass_and")],
  moon: [t("fork_in_the_first_jump_the"), t("in_areas_where_the_body_becomes"), t("even_if_you_run_upside_down")],
  gp: [t("portals_lead_to_space_roads_keep"), t("on_the_runway_you_are_in")],
  volcano: [t("there_are_many_narrow_roads_without"), t("the_red_ring_is_where_the")],
};

export function showCourseGuide({ map, title, mode, championship, params, onClose, onHome }) {
  const state = { open: false };
  if (params.has('room') || params.has('tutorial') || params.has('academy')) return state;
  // 테스트 주소(intro=0·guide=0)나 자동화 브라우저에선 안 띄움 → game.tick 테스트가 멈추지 않게. guide=1이면 강제로 보임
  if (params.get('guide') !== '1' && (params.get('guide') === '0' || params.get('intro') === '0' || navigator.webdriver)) return state;
  const key = 'gimmick.courseIntro.v1.' + map;
  try { if (localStorage.getItem(key)) return state; } catch {}
  const tips = COURSE_TIPS[map];
  if (!tips) return state;
  const touch = touchWanted();
  const usingPad = pad.connected() && (pad.usingPad() || !touch);
  const label = id => usingPad ? pad.label(id) : keybinds.label(id);
  const drive = usingPad
    ? `${t("left_stick_steering")} ` + label('throttle') + ` ${t("acceleration_2")} ` + label('brake') + ` ${t("break_3")} ` + label('respawn') + ` ${t("comeback")}`
    : touch
    ? touchSteeringHint() + ` ${t("right_acceleration_break_return")}`
    : keybinds.label('throttle') + ` ${t("acceleration_2")} ` + keybinds.label('brake') + ` ${t("break_3")} ` + keybinds.label('respawn') + ` ${t("comeback")}`;
  const fly = ['gp', 'starter'].includes(map) ? (touch && !usingPad ? `
${t("flight_ascend_or_descend_with_the")}` : `
${t("flight_3")} ` + label('climb') + ` ${t("rise")} ` + label('dive') + ` ${t("descent_2")}`) : '';
  const rules = mode === 'item'
    ? `
${t("acquire_items_through_the_box_item")}` + (touch ? t("press_to_use") : `${t("press_or")} ` + label('booster') + (usingPad ? ` ${t("use_it_as_a_button")}` : ` ${t("use_it_as_a_key")}`))
    : championship ? `
${t("to_determine_the_champion_by_combining")}`
    : mode === 'time' ? `
${t("ghost_is_a_car_that_shows")}` : mode === 'race' && params.get('rookie') === '1' ? `
${t("wind_resistance_is_reduced_in_the")}` : '';
  state.open = true;
  const answer = confirmDialog(title + ` ${t("is_it_the_first_time_you")}`, tips.map(t => '• ' + t).join('\n') + fly + rules + '\n\n' + drive + `
${t("accelerate_after_all_5_red_lights")}`, t("check_and_start"), t("home_4"));
  const dialog = document.querySelector('.gm-confirm');
  dialog?.classList.add('course-guide');
  const confirmHint = dialog?.querySelector('[data-r="1"] kbd');
  if (touch && !usingPad) confirmHint?.remove();
  else if (usingPad && confirmHint) confirmHint.outerHTML = padKbd(0);
  answer.then(ok => {
    if (ok) { try { localStorage.setItem(key, 'seen'); } catch {} }
    state.open = false;
    onClose();
    if (!ok) onHome();
  });
  return state;
}
