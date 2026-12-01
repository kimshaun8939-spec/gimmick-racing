import { t } from './i18n.js';
// 짧은 설명 카드용 글. 키는 {행동} 표기로 저장하고 academyCards가 현재 배치에 맞춰 보여 줘요.
// 진행 코드와 분리: academyStore / tutorial을 import해 게임을 켜지 않아요.
export const LESSON_TEXT = {
  brake: {
    title: t("break_point_2"), art: 'brakePoint',
    keys: [['{throttle}', t("in_a_straight_line_step_on")], ['{brake}', t("slow_down_straight_from_the_red")], ['{left}·{right}', t("slow_down_and_break")]],
    tip: t("brake_is_only_in_the_corner"),
    more: t("when_you_step_on_the_brake"),
  },
  trail: {
    title: t("trail_breaking"), art: 'trailBrake',
    keys: [['{brake}', t("slow_down_the_speed_first_in")], ['{brake}·{left}·{right}', t("it_starts_to_break_and_brake")], ['{throttle}', t("accelerate_again_after_passing_inside")]],
    tip: t("brake_tok_tok_short_many_times"),
    more: t("practice_in_a_corner_where_you"),
  },
  lift: {
    title: t("lift_off"), art: 'liftOff',
    keys: [[t("throttle_remove"), t("if_you_feel_like_you_re")], ['{left}·{right}', t("turning_the_car_s_head_inward")], ['{throttle}', t("if_you_re_in_the_direction")]],
    tip: t("it_s_a_good_practice_to"),
    more: t("if_you_take_off_the_acceleration"),
  },
  late: {
    title: t("break_late_and_accelerate_quickly"), art: 'lateApex',
    keys: [[t("throttle_remove"), t("slightly_slowing_in_from_outside")], ['{left}·{right}', t("stick_to_the_back_of_the")], ['{throttle}', t("accelerate_again_while_opening_the_handle")]],
    tip: t("in_front_of_a_long_straight"),
    more: t("if_you_turn_it_a_little"),
  },
  chain: {
    title: t("continuous_corner_connections"), art: 'chicane',
    keys: [[t("throttle_remove"), t("reduce_greed_in_the_first_corner")], ['{left}·{right}', t("take_a_seat_for_the_next")], ['{throttle}', t("long_acceleration_behind_the_last_corner")]],
    tip: t("look_at_the_seats_to_enter"),
    more: t("the_first_seat_from_the_first"),
  },
  kerb: {
    title: t("writing_curb"), art: 'kerbs',
    keys: [['{left}·{right}', t("attached_to_the_inner_red_and")], ['{throttle}', t("accelerate_to_the_outside_curb_while")], ['{left}·{right}', t("avoid_the_lawn_beyond_the_curb")]],
    tip: t("don_t_step_on_the_lawn"),
    more: t("if_you_use_a_curb_you"),
  },
  slip: {
    title: t("slipstream"), art: 'slipstream',
    keys: [['{left}·{right}', t("fit_the_line_right_behind_the")], ['{throttle}', t("stick_tight_and_accelerate_to_the")], ['{throttle}', t("overtaking_at_a_faster_speed")]],
    tip: t("the_closer_you_get_to_the"),
    more: t("if_the_car_in_front_blocks"),
  },
  drs: {
    title: 'DRS', art: 'drs',
    keys: [['{throttle}', t("before_the_detecting_line_within_1")], ['{throttle}', t("accelerate_from_straight_to_the_end")], ['{brake}', t("only_in_the_corner_that_must")]],
    tip: t("drs_wings_are_automatic_there_is"),
    more: t("after_passing_the_detection_line_within"),
  },
  fly: {
    title: t("flight_route_2"), art: 'fly',
    keys: [['{throttle}·{climb}', t("take_off_at_94_km_h")], ['{left}·{right}', t("pass_4_hooks_in_advance")], ['{dive}', t("slow_down_on_the_landing_ground")]],
    tip: t("maintain_speed_with_throttle_climb_above"),
    more: t("it_automatically_enters_flight_mode_on"),
  },
  boat: {
    title: t("boat_waterway"), art: 'boat',
    keys: [['{throttle}', t("go_into_the_water_and_keep")], ['{left}·{right}', t("cut_the_curved_water_little_by")], ['{throttle}', t("accelerate_to_the_end_on_a")]],
    tip: t("throttle_continues_the_handle_is_in"),
    more: t("when_it_comes_in_contact_with_4"),
  },
};

// 시험은 과제별 2회 중 좋은 기록. 메달 기준은 academyStore.js 기준이에요.
export const EXAM_TEXT = {
  C: {
    title: t("c_license_basics"),
    keys: [['{brake}', t("break_bronze_medal_or_higher")], ['{brake}·{left}·{right}', t("trails_or_more_bronze_medals")], [t("throttle_remove"), t("lift_off_bronze_medal_or_more")]],
    tip: t("all_three_tasks_will_pass_if"),
    more: t("break_points_trail_breaking_and_lift"),
  },
  B: {
    title: t("b_license_corner"),
    keys: [['{left}·{right}', t("breaking_late_more_than_a_silver")], ['{left}·{right}', t("consecutive_corner_silver_medal_or_more")], ['{left}·{right}', t("writing_a_curb_more_than_a")]],
    tip: t("all_three_tasks_pass_if_you"),
    more: t("after_winning_the_c_license_i"),
  },
  A: {
    title: t("a_license"),
    keys: [['{throttle}', t("boat_waterway_silver_medal_or_more")], ['{climb}', t("flight_route_or_more_silver_medal")], ['{throttle}', t("slipstream_or_more_silver_medals")]],
    tip: t("all_three_tasks_pass_if_you"),
    more: t("after_obtaining_a_license_do_the"),
  },
  S: {
    title: t("s_license_master"),
    keys: [['{brake}·{left}·{right}', t("trails_gold_medals")], ['{left}·{right}', t("consecutive_corners_and_gold_medals")], ['{throttle}', t("one_lap_of_the_glacier_winning")]],
    tip: t("without_returning_the_glacier_within_the"),
    more: t("a_after_obtaining_a_license_you"),
  },
};

// tutorial.js 전체 단계: 일반 17개 + 바닷가 전용 3개.
export const TUTORIAL_TEXT = {
  boatIntro: {
    title: t("transforms_into_a_boat_when_it"),
    keys: [['{throttle}', t("run_to_the_water_and_transform")], ['{left}·{right}', t("turning_towards_the_bending_water")], ['{throttle}', t("keep_accelerating_on_water")]],
    tip: t("automatically_transforms_into_a_boat_in"),
    more: t("you_don_t_have_to_press"),
  },
  boat: {
    title: t("crossing_the_water"),
    keys: [['{throttle}', t("go_into_the_water_and_keep")], ['{left}·{right}', t("to_the_other_side_along_the")], ['{throttle}', t("go_up_to_the_other_side")]],
    tip: t("continue_to_accelerate_in_water"),
    more: t("if_you_turn_into_a_boat"),
  },
  boatDone: {
    title: t("the_boat_practice_is_complete"),
    keys: [['Enter', t("continuing_the_grand_prix_tutorial")]],
    tip: t("transformation_automatically_accelerates_in_water"),
    more: t("i_finished_practicing_my_boat_you"),
  },
  welcome: {
    title: t("shall_we_start_driving"),
    keys: [['{throttle}·{brake}', t("accelerate_and_slow_down")], ['{left}·{right}', t("turning_towards_the_bending_length")], ['Enter', t("skip_the_description_and_start_practicing")]],
    tip: t("if_you_get_stuck_you_can"),
    more: t("from_the_start_to_the_corner"),
  },
  start: {
    title: t("start_when_the_lights_go_out"),
    keys: [[t("throttle_remove"), t("waiting_for_the_red_light_to")], ['{throttle}', t("when_five_fires_go_out_hold")]],
    tip: t("when_the_light_is_on_it"),
    more: t("after_all_the_lights_are_turned"),
  },
  gas: {
    title: t("accelerated_up_to_100_km_h"),
    keys: [['{throttle}', t("hold_until_it_exceeds_100_km")]],
    tip: t("in_a_straight_line_keep_pressing"),
    more: t("if_you_hold_down_the_acceleration"),
  },
  steer: {
    title: t("200_m_on_the_road"),
    keys: [['{throttle}', t("run_forward_along_the_road")], ['{left}·{right}', t("short_tap_on_the_curved_side")]],
    tip: t("rather_than_breaking_it_press_it"),
    more: t("if_you_run_200_m_on"),
  },
  stop: {
    title: t("reduce_and_accelerate_again"),
    keys: [['{brake}', t("slow_down_50_km_h")], ['{throttle}', t("accelerate_to_80_km_h_again")]],
    tip: t("this_time_the_deceleration_practice_reduce"),
    more: t("in_this_project_reduce_it_to"),
  },
  line: {
    title: t("i_run_by_looking_at_the"),
    keys: [['{throttle}', t("continue_to_accelerate_along_the_green")], ['{brake}', t("hold_this_deceleration_corner_in_red")], ['{throttle}', t("accelerate_when_it_s_green_again")]],
    tip: t("yellow_is_throttle_red_slows_down"),
    more: t("this_time_practice_reading_the_color"),
  },
  demo: {
    title: t("look_at_the_corner_demonstration"),
    keys: [['Enter', t("start_a_trial_run")], ['{brake}', t("view_when_slowing_down_in_a")], ['{throttle}', t("when_accelerating_after_passing_inside")]],
    tip: t("look_at_the_keys_on_at"),
    more: t("show_this_corner_with_automatic_driving"),
  },
  follow: {
    title: t("follow_the_corner_you_just_saw"),
    keys: [['{brake}', t("reduce_speed_in_straight_lines_outside")], ['{left}·{right}', t("slow_down_and_stick_inside")], ['{throttle}', t("accelerate_again_after_passing_inside")]],
    tip: t("if_it_s_difficult_press_slowly"),
    more: t("driving_in_the_same_place_as"),
  },
  follow2: {
    title: t("the_other_corners_are_the_same"),
    keys: [['{brake}', t("decelerate_first_in_a_straight_line")], ['{left}·{right}', t("sticking_inside_this_corner")], ['{throttle}', t("accelerate_again_while_opening_the_handle")]],
    tip: t("even_if_the_corner_direction_is"),
    more: t("practice_the_same_tricks_in_different"),
  },
  forms: {
    title: t("the_car_takes_care_of_the"),
    keys: [['{throttle}', t("automatic_transformation_when_accelerated_in_a")], ['{throttle}', t("transform_into_the_water_and_runway")]],
    tip: t("the_mode_button_below_shows_you"),
    more: t("in_fast_straight_lines_acceleration_mode"),
  },
  accel: {
    title: t("automatic_transformation_at_150_km_h"),
    keys: [['{throttle}', t("keep_the_handle_straight_and_continue")], ['{throttle}', t("transform_beyond_150_km_h")]],
    tip: t("keep_the_handle_straight_in_a"),
    more: t("when_the_steering_wheel_is_almost"),
  },
  fly: {
    title: t("take_off_and_fly_for_2"),
    keys: [['{throttle}', t("over_94_km_h_on_the")], ['{climb}', t("take_off_and_fly_for_2_2")], ['{dive}', t("if_it_s_too_high_it")]],
    tip: t("please_keep_your_speed_with_throttle"),
    more: t("it_automatically_enters_flight_mode_on_2"),
  },
  respawn: {
    title: t("if_you_go_out_of_the"),
    keys: [['{respawn}', t("back_on_the_road")], ['{throttle}', t("accelerate_again_after_returning")]],
    tip: t("the_car_returns_to_the_rolling"),
    more: t("if_you_press_respawn_outside_the"),
  },
  menu: {
    title: t("open_the_menu_and_return"),
    keys: [['{menu}', t("open_the_menu_and_pause")], ['{menu}', t("close_the_menu_and_keep_running")]],
    tip: t("you_can_also_view_settings_and"),
    more: t("press_menu_to_stop_driving_and"),
  },
  modes: {
    title: t("two_help_to_catch_up_with"),
    keys: [[t("sleepstream"), t("if_it_sticks_right_behind_the")], [t("towing"), t("if_you_move_away_from_the")]],
    tip: t("all_are_automatic_look_at_the"),
    more: t("in_the_race_where_the_opponent"),
  },
  done: {
    title: t("the_tutorial_is_complete"),
    keys: [['Enter', t("getting_started_with_easy_bot_race")]],
    tip: t("if_you_want_to_learn_more"),
    more: t("you_can_choose_a_time_attack"),
  },
};
