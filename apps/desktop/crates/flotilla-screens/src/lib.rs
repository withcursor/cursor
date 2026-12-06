pub mod logic;

use flotilla_client::{ClientError, FlotillaClient};
use flotilla_store::{
    AppState, Need, NeedKind, crew_for, micro_usd_to_usd, needs_you, thread_rows,
};
use flotilla_ui_kit::{
    brand_mark, button, cost_instrument, divider, live_bars, meter, needs_bar, needs_count,
    primary_button, register_fonts, thread_row, tokens,
};
use gpui::{
    Context, Div, FocusHandle, FontWeight, Render, ScrollHandle, SharedString, Stateful, Window,
    WindowBounds, WindowOptions, div, linear_color_stop, linear_gradient, prelude::*, px, rgb,
    rgba, size,
};

use logic::{
    Notifier, PaletteCommand, approval_actions, approval_detail_lines, command_palette_shortcut,
    context_pane_shortcut, default_session_file, docker_problem, insecure_remote_http,
    load_connection_credentials, local_install_file, new_thread_shortcut, palette_label,
    palette_match, parse_composer, read_local_install, save_connection_credentials,
    spawn_local_stack, startup_log_file, switch_model_shortcut, window_title,
};
use std::collections::{BTreeMap, BTreeSet};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Route {
    Connect,
    Starting,
    DockerMissing,
    SessionExpired,
    Inbox,
    Captain,
    Thread,
    Computer,
    Settings,
    Palette,
    NewThread,
    Approval,
    Diffs,
    Files,
    Prs,
    Budget,
    Takeover,
}

fn signin_route(route: Route) -> bool {
    matches!(route, Route::Connect | Route::SessionExpired)
}

fn inactive_route(route: Route) -> bool {
    matches!(
        route,
        Route::Connect | Route::SessionExpired | Route::Starting | Route::DockerMissing
    )
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ShellModel {
    pub route: Route,
    pub focus: usize,
    pub focus_count: usize,
    pub pending_g: bool,
    pub selected_thread_id: Option<String>,
    pub selected_approval_id: Option<String>,
    pub selected_captain_id: Option<String>,
}

impl Default for ShellModel {
    fn default() -> Self {
        Self {
            route: Route::Inbox,
            focus: 0,
            focus_count: 1,
            pending_g: false,
            selected_thread_id: None,
            selected_approval_id: None,
            selected_captain_id: None,
        }
    }
}

pub fn keypress(mut model: ShellModel, key: &str) -> ShellModel {
    match key {
        "j" | "down" if model.focus + 1 < model.focus_count => model.focus += 1,
        "k" | "up" if model.focus > 0 => model.focus -= 1,
        "g" => model.pending_g = true,
        "i" if model.pending_g => {
            model.route = Route::Inbox;
            model.pending_g = false;
        }
        "g i" => model.route = Route::Inbox,
        "cmd+n" => model.route = Route::NewThread,
        "cmd+k" => model.route = Route::Palette,
        _ => model.pending_g = false,
    }
    model
}

fn text(value: impl Into<SharedString>, color: u32) -> Div {
    div().text_color(rgb(color)).child(value.into())
}
fn muted(value: impl Into<SharedString>) -> Div {
    text(value, tokens::TEXT_2)
}
fn faint(value: impl Into<SharedString>) -> Div {
    text(value, tokens::TEXT_3).text_size(px(tokens::TEXT_SMALL))
}
fn title(value: &'static str) -> Div {
    div()
        .text_size(px(tokens::TEXT_TITLE))
        .font_weight(FontWeight::SEMIBOLD)
        .line_height(px(26.0))
        .text_color(rgb(tokens::TEXT_1))
        .child(value)
}
fn section_label(value: impl Into<SharedString>) -> Div {
    div()
        .text_size(px(tokens::TEXT_SMALL))
        .font_weight(FontWeight::MEDIUM)
        .text_color(rgb(tokens::TEXT_3))
        .child(value.into())
}
fn row(label: impl Into<SharedString>, active: bool) -> Div {
    div()
        .flex()
        .items_center()
        .justify_between()
        .gap_2()
        .h(px(26.0))
        .px(px(8.0))
        .rounded(px(tokens::RADIUS_CONTROL))
        .bg(rgb(if active {
            tokens::BG_ACTIVE
        } else {
            tokens::BG_SIDE
        }))
        .hover(|s| {
            s.bg(rgb(if active {
                tokens::BG_ACTIVE
            } else {
                tokens::BG_HOVER
            }))
        })
        .text_color(rgb(if active {
            tokens::TEXT_1
        } else {
            tokens::TEXT_2
        }))
        .child(label.into())
}

const FACE_SHADES: [u32; 4] = [0x262626, 0x2b2b2b, 0x303030, 0x242424];
const FACE_EYE: u32 = 0xd8d8d8;

/// Procedural captain face: soft body + expressive eyes, composed from divs.
/// Motion derives from the shared animation frame; settled states are static.
fn captain_face(seed: &str, state: logic::FaceState, size: f32, frame: u32) -> Div {
    use logic::FaceState::*;
    let id = logic::face_identity(seed);
    let k = size / 24.0;
    let animated = matches!(state, Idle | Working | Needs | Calm);
    let openness = if animated {
        logic::eye_openness(frame, id.phase, state == Working)
    } else {
        1.0
    };
    let gaze = if animated {
        logic::gaze_offset(frame, id.phase) * k
    } else {
        0.0
    };
    let radius = match id.shape {
        1 => size * 0.30,
        2 => size * 0.38,
        _ => size * 0.5,
    };
    let border = if state == Needs {
        tokens::NEEDS
    } else {
        tokens::LINE_STRONG
    };
    let eye_w = 2.9 * id.eye_scale * k;
    let base_h = match state {
        Needs => 4.7 * id.eye_scale * k,
        Done | Failed => 1.1 * k,
        _ => 4.0 * id.eye_scale * k,
    };
    let eye_h = (base_h * openness).max(0.8);
    let eye_y = size * 0.42 - eye_h / 2.0 + if state == Failed { 0.8 * k } else { 0.0 };
    let mut face = div()
        .relative()
        .w(px(size))
        .h(px(size))
        .flex_none()
        .rounded(px(radius))
        .bg(rgb(FACE_SHADES[id.shade as usize]))
        .border_1()
        .border_color(rgb(border));
    for (i, cx) in [(12.0 - id.eye_gap), (12.0 + id.eye_gap)]
        .iter()
        .enumerate()
    {
        let droop = if state == Failed {
            (i as f32) * 0.7 * k
        } else {
            0.0
        };
        face = face.child(
            div()
                .absolute()
                .left(px(cx * k - eye_w / 2.0 + gaze))
                .top(px(eye_y + droop))
                .w(px(eye_w))
                .h(px(eye_h))
                .rounded(px(eye_w / 2.0))
                .bg(rgb(FACE_EYE)),
        );
    }
    if state == Working {
        face = face.child(
            div()
                .absolute()
                .left(px(12.0 * k - 1.1 * k + gaze * 0.5))
                .top(px(15.2 * k))
                .w(px(2.2 * k))
                .h(px(2.2 * k))
                .rounded_full()
                .border_1()
                .border_color(rgb(FACE_EYE)),
        );
    }
    face
}

fn status_color(status: &str) -> u32 {
    match status {
        "running" | "working" => tokens::STATUS_RUNNING,
        "waiting" | "needs" | "blocked" => tokens::NEEDS,
        "active" | "open" => tokens::STATUS_ACTIVE,
        "queued" | "pending" => tokens::STATUS_INFO,
        _ => tokens::TEXT_4,
    }
}

fn status_dot(color: u32) -> Div {
    div()
        .flex_none()
        .w(px(7.0))
        .h(px(7.0))
        .rounded_full()
        .bg(rgb(color))
}

fn composer_pill(label: impl Into<SharedString>, glyph: Option<String>, active: bool) -> Div {
    div()
        .flex()
        .items_center()
        .gap(px(5.0))
        .h(px(24.0))
        .px(px(8.0))
        .rounded_full()
        .bg(rgb(if active {
            tokens::ACCENT_DIM
        } else {
            tokens::BG_SURFACE_1
        }))
        .border_1()
        .border_color(rgb(if active {
            tokens::ACCENT
        } else {
            tokens::LINE_FAINT
        }))
        .text_size(px(tokens::TEXT_SMALL))
        .text_color(rgb(if active {
            tokens::TEXT_HI
        } else {
            tokens::TEXT_2
        }))
        .when_some(glyph, |x, glyph| {
            x.child(
                div()
                    .flex_none()
                    .w(px(13.0))
                    .h(px(13.0))
                    .rounded_full()
                    .bg(rgb(tokens::ACCENT))
                    .flex()
                    .items_center()
                    .justify_center()
                    .text_size(px(8.0))
                    .font_weight(FontWeight::SEMIBOLD)
                    .text_color(rgb(tokens::PRIMARY_TEXT))
                    .child(glyph),
            )
        })
        .child(label.into())
}

fn model_vendor_glyph(adapter: &str) -> String {
    let lower = adapter.to_lowercase();
    if lower.contains("claude") || lower.contains("anthropic") {
        "A".into()
    } else if lower.contains("codex") || lower.contains("openai") || lower.contains("gpt") {
        "O".into()
    } else if lower.contains("gemini") || lower.contains("google") {
        "G".into()
    } else {
        lower
            .chars()
            .next()
            .map(|x| x.to_ascii_uppercase().to_string())
            .unwrap_or_else(|| "M".into())
    }
}

fn captain_swatches(id: &str) -> u32 {
    const COLORS: [u32; 6] = [0x7562ec, 0x159c88, 0xef8b22, 0x3859e8, 0xc76f9d, 0x6d8f3f];
    let hash = id.bytes().fold(0usize, |acc, byte| acc + byte as usize);
    COLORS[hash % COLORS.len()]
}
fn card() -> Div {
    div()
        .bg(rgb(tokens::BG_SURFACE_1))
        .border_1()
        .border_color(rgb(tokens::LINE_FAINT))
        .rounded(px(tokens::RADIUS_CARD))
        .p_4()
}
fn page() -> Div {
    div().flex().flex_col().gap_3().px_6().py_5().w_full()
}
fn human_file_size(size: u64) -> String {
    if size >= 1_000_000 {
        format!("{:.1} MB", size as f64 / 1_000_000.0)
    } else if size >= 1_000 {
        format!("{:.1} KB", size as f64 / 1_000.0)
    } else {
        format!("{size} B")
    }
}

fn kv(label: impl Into<SharedString>, value: impl Into<SharedString>) -> Div {
    div()
        .flex()
        .items_center()
        .justify_between()
        .gap_4()
        .h(px(tokens::ROW_HEIGHT))
        .child(text(label, tokens::TEXT_1))
        .child(muted(value))
}

fn nav_row(
    id: impl Into<SharedString>,
    label: impl Into<SharedString>,
    trailing: Option<Div>,
    active: bool,
    target: Route,
    cx: &mut Context<ShellView>,
) -> Stateful<Div> {
    let id: SharedString = id.into();
    let label: SharedString = label.into();
    row(label.clone(), active)
        .when_some(trailing, |x, t| x.child(t))
        .id(id)
        .cursor_pointer()
        .role(gpui::accesskit::Role::Button)
        .aria_label(label)
        .on_click(cx.listener(move |this, _, _, cx| {
            if inactive_route(this.model.route) {
                return;
            }
            this.model.route = target;
            cx.notify();
        }))
}

fn sidebar(
    state: &AppState,
    route: Route,
    selected_thread_id: Option<&str>,
    selected_captain_id: Option<&str>,
    frame: u32,
    cx: &mut Context<ShellView>,
) -> Div {
    let needs = needs_you(state).len();
    let mut side = div()
        .flex()
        .flex_col()
        .flex_none()
        .gap(px(2.0))
        .child(
            div()
                .flex()
                .items_center()
                .gap_2()
                .h(px(34.0))
                .px_2()
                .child(brand_mark(20.0))
                .child(
                    div()
                        .font_family(tokens::DISPLAY_FONT)
                        .font_weight(FontWeight::SEMIBOLD)
                        .text_color(rgb(tokens::TEXT_1))
                        .child("cursor"),
                ),
        )
        .w(px(tokens::SIDEBAR_WIDTH))
        .h_full()
        .bg(gpui::rgba(0x10101080))
        .border_r_1()
        .border_color(rgb(tokens::LINE_FAINT))
        .overflow_hidden()
        .px(px(6.0))
        .py_2()
        .child(nav_row(
            "nav-new-thread",
            "New thread",
            Some(faint(new_thread_shortcut())),
            route == Route::NewThread,
            Route::NewThread,
            cx,
        ))
        .child(nav_row(
            "nav-inbox",
            "Needs you",
            Some(needs_count(needs)),
            route == Route::Inbox,
            Route::Inbox,
            cx,
        ))
        .child(nav_row(
            "nav-threads",
            "Threads",
            None,
            route == Route::Thread && selected_thread_id.is_none(),
            Route::Thread,
            cx,
        ))
        .child(nav_row(
            "nav-prs",
            "Pull requests",
            None,
            route == Route::Prs,
            Route::Prs,
            cx,
        ))
        .child(
            div()
                .flex()
                .justify_between()
                .px(px(10.0))
                .pt_5()
                .pb_1()
                .child(section_label("Captains"))
                .child(
                    div()
                        .id("nav-new-captain")
                        .role(gpui::accesskit::Role::Button)
                        .aria_label("New captain")
                        .cursor_pointer()
                        .child(faint("+"))
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.composer_target_captain = true;
                            this.model.route = Route::NewThread;
                            cx.notify();
                        })),
                ),
        );
    for captain in state.captains.values() {
        let crew = crew_for(state, &captain.id);
        let captain_id = captain.id.clone();
        let click_id = captain.id.clone();
        let captain_active =
            route == Route::Captain && selected_captain_id == Some(captain.id.as_str());
        side = side.child(
            div()
                .flex()
                .items_center()
                .gap_2()
                .h(px(26.0))
                .px(px(8.0))
                .rounded(px(tokens::RADIUS_CONTROL))
                .bg(rgb(if captain_active {
                    tokens::BG_ACTIVE
                } else {
                    tokens::BG_SIDE
                }))
                .hover(|s| {
                    s.bg(rgb(if captain_active {
                        tokens::BG_ACTIVE
                    } else {
                        tokens::BG_HOVER
                    }))
                })
                .child({
                    let crew_statuses: Vec<&str> = crew.iter().map(|t| t.status.as_str()).collect();
                    let captain_needs = needs_you(state).iter().any(|n| {
                        n.thread_id == captain.id || crew.iter().any(|t| t.id == n.thread_id)
                    });
                    captain_face(
                        captain.face.as_deref().unwrap_or(&captain.id),
                        logic::face_state(
                            captain.status.as_deref(),
                            &crew_statuses,
                            captain_needs,
                            false,
                        ),
                        15.0,
                        frame,
                    )
                })
                .child(
                    div()
                        .flex_1()
                        .min_w_0()
                        .whitespace_nowrap()
                        .text_ellipsis()
                        .font_weight(FontWeight::MEDIUM)
                        .text_color(rgb(if captain_active {
                            tokens::TEXT_1
                        } else {
                            tokens::TEXT_2
                        }))
                        .child(captain.title.clone()),
                )
                .child(faint(crew.len().to_string()))
                .id(format!("nav-captain-{captain_id}"))
                .cursor_pointer()
                .on_click(cx.listener(move |this, _, _, cx| {
                    if inactive_route(this.model.route) {
                        return;
                    }
                    this.model.selected_captain_id = Some(click_id.clone());
                    this.model.route = Route::Captain;
                    cx.notify();
                })),
        );
        for thread in crew.iter().take(5) {
            let thread_id = thread.id.clone();
            let click_thread = thread.id.clone();
            let click_captain = captain.id.clone();
            let active = selected_thread_id == Some(thread.id.as_str());
            let activity_label = ["activityLabel", "updatedAgo", "lastActivityAgo"]
                .iter()
                .find_map(|key| thread.extra.get(*key).and_then(|value| value.as_str()))
                .map(str::to_string);
            let meta = activity_label.or_else(|| {
                matches!(
                    thread.status.as_str(),
                    "waiting" | "blocked" | "failed" | "error"
                )
                .then(|| thread.status.clone())
            });
            side = side.child(
                div().pl_4().child(
                    div()
                        .flex()
                        .items_center()
                        .gap_2()
                        .h(px(24.0))
                        .px(px(8.0))
                        .rounded(px(tokens::RADIUS_CONTROL))
                        .bg(rgb(if active {
                            tokens::BG_ACTIVE
                        } else {
                            tokens::BG_SIDE
                        }))
                        .hover(|s| {
                            s.bg(rgb(if active {
                                tokens::BG_ACTIVE
                            } else {
                                tokens::BG_HOVER
                            }))
                        })
                        .child(status_dot(status_color(&thread.status)))
                        .child(
                            div().flex_1().min_w_0().flex().flex_col().child(
                                div()
                                    .whitespace_nowrap()
                                    .text_ellipsis()
                                    .text_color(rgb(if active {
                                        tokens::TEXT_1
                                    } else {
                                        tokens::TEXT_2
                                    }))
                                    .child(thread.title.clone()),
                            ),
                        )
                        .child(if thread.status == "running" {
                            live_bars()
                        } else {
                            meta.map(faint).unwrap_or_else(|| div().w(px(1.0)))
                        })
                        .id(format!("nav-thread-{thread_id}"))
                        .cursor_pointer()
                        .on_click(cx.listener(move |this, _, _, cx| {
                            if inactive_route(this.model.route) {
                                return;
                            }
                            this.model.selected_captain_id = Some(click_captain.clone());
                            this.model.selected_thread_id = Some(click_thread.clone());
                            this.model.route = Route::Thread;
                            cx.notify();
                        })),
                ),
            );
        }
    }
    let operator = std::env::var("USER").unwrap_or_else(|_| "local".into());
    let operator_initial = operator
        .chars()
        .next()
        .map(|x| x.to_ascii_uppercase().to_string())
        .unwrap_or_else(|| "L".into());
    side.child(div().flex_1()).child(divider()).child(
        div()
            .id("nav-settings")
            .cursor_pointer()
            .mt_2()
            .flex()
            .items_center()
            .gap_2()
            .h(px(32.0))
            .px(px(8.0))
            .rounded(px(tokens::RADIUS_CONTROL))
            .bg(rgb(if route == Route::Settings {
                tokens::BG_ACTIVE
            } else {
                tokens::BG_SIDE
            }))
            .hover(|s| s.bg(rgb(tokens::BG_HOVER)))
            .child(
                div()
                    .flex_none()
                    .w(px(18.0))
                    .h(px(18.0))
                    .rounded(px(5.0))
                    .bg(rgb(tokens::BG_SURFACE_2))
                    .flex()
                    .items_center()
                    .justify_center()
                    .text_size(px(9.0))
                    .font_weight(FontWeight::SEMIBOLD)
                    .text_color(rgb(tokens::TEXT_2))
                    .child(operator_initial),
            )
            .child(
                div().flex_1().min_w_0().flex().flex_col().child(
                    div()
                        .whitespace_nowrap()
                        .text_ellipsis()
                        .text_color(rgb(tokens::TEXT_1))
                        .child(operator),
                ),
            )
            .child(faint("Settings"))
            .on_click(cx.listener(|this, _, _, cx| {
                if inactive_route(this.model.route) {
                    return;
                }
                this.model.route = Route::Settings;
                cx.notify();
            })),
    )
}

fn header(name: &'static str, used: f64, cap: f64, right: &'static str, show_spend: bool) -> Div {
    div()
        .flex()
        .flex_none()
        .items_center()
        .justify_between()
        .h(px(40.0))
        .px_5()
        .bg(rgba(0x181a1ccc))
        .border_b_1()
        .border_color(rgba(0xffffff08))
        .child(
            div()
                .flex()
                .items_center()
                .gap_3()
                .child(
                    div()
                        .font_weight(FontWeight::SEMIBOLD)
                        .text_color(rgb(tokens::TEXT_1))
                        .child(name),
                )
                .when(show_spend, |x| x.child(cost_instrument(used, cap))),
        )
        .child(faint(right))
}

fn action_button(id: impl Into<gpui::ElementId>, label: impl Into<SharedString>) -> Stateful<Div> {
    button(label).id(id)
}

fn need_card(need: &Need, index: usize, cx: &mut Context<ShellView>) -> Div {
    let mut action_row = div().flex().gap_2();
    for (position, label) in need.actions.iter().enumerate() {
        let need_for_click = need.clone();
        let option_id = need.option_ids.get(position).cloned();
        let is_primary = if let Some(primary) = need.primary_option_id.as_ref() {
            option_id.as_ref() == Some(primary)
        } else {
            position == 0
        };
        let control = if is_primary {
            primary_button(label.clone())
        } else {
            button(label.clone())
        };
        action_row = action_row.child(
            control
                .id(format!("need-action-{index}-{position}"))
                .on_click(cx.listener(move |this, _, _, cx| {
                    this.model.focus = index;
                    this.select_need(&need_for_click);
                    if let Some(option_id) = option_id.clone() {
                        this.answer_need(&need_for_click, option_id, cx);
                    } else {
                        this.open_need(&need_for_click);
                    }
                    cx.notify();
                })),
        );
    }
    card()
        .flex()
        .flex_col()
        .gap_1()
        .w_full()
        .py_2()
        .px_3()
        .child(
            div()
                .flex()
                .items_center()
                .justify_between()
                .gap_3()
                .child(
                    div()
                        .flex()
                        .items_center()
                        .gap_2()
                        .min_w_0()
                        .flex_1()
                        .child(status_dot(tokens::NEEDS))
                        .child(
                            div()
                                .font_weight(FontWeight::SEMIBOLD)
                                .text_color(rgb(tokens::TEXT_HI))
                                .child(need.title.clone()),
                        )
                        .when(!need.meta.is_empty(), |x| x.child(faint(need.meta.clone()))),
                )
                .child(action_row),
        )
        .child(muted(need.detail.clone()))
}

pub fn inbox_screen(state: &AppState, focus: usize, cx: &mut Context<ShellView>) -> Div {
    let needs = needs_you(state);
    let mut body = page().child(title("Needs you"));
    for (i, need) in needs.iter().enumerate() {
        let c = need_card(need, i, cx);
        body = body.child(if i == focus {
            c.border_color(rgb(tokens::LINE_STRONG))
        } else {
            c
        });
    }
    if needs.is_empty() {
        body = body.child(
            card()
                .flex()
                .flex_col()
                .items_center()
                .gap_2()
                .py_10()
                .child(
                    div()
                        .text_size(px(tokens::TEXT_TITLE_LG))
                        .font_weight(FontWeight::SEMIBOLD)
                        .text_color(rgb(tokens::TEXT_1))
                        .child("quiet right now."),
                )
                .child(muted("new work and decisions appear here")),
        );
    }
    body
}

fn need_matches_captain(state: &AppState, need: &Need, captain_id: &str) -> bool {
    if need.kind == NeedKind::Approval
        && let Some(approval) = state.approvals.get(&need.target_id)
    {
        return approval.captain_id.as_deref() == Some(captain_id);
    }
    state.threads.get(&need.thread_id).is_some_and(|thread| {
        thread.id == captain_id
            || thread.crew_of.as_deref() == Some(captain_id)
            || thread.captain_id.as_deref() == Some(captain_id)
    })
}

pub fn captain_screen(state: &AppState, selected_id: Option<&str>) -> Stateful<Div> {
    let needs = needs_you(state);
    let captain = selected_id
        .and_then(|id| state.captains.get(id))
        .or_else(|| state.captains.values().next());
    let needs = captain
        .map(|captain| {
            needs
                .iter()
                .filter(|need| need_matches_captain(state, need, &captain.id))
                .cloned()
                .collect::<Vec<_>>()
        })
        .unwrap_or(needs);
    let crew = captain.map(|x| crew_for(state, &x.id)).unwrap_or_default();
    let active = crew.iter().filter(|x| x.status == "running").count();
    let mut body = card()
        .id(format!(
            "captain-overview-{}",
            captain.map(|x| x.id.as_str()).unwrap_or("none")
        ))
        .flex()
        .flex_col()
        .gap_3()
        .m_3()
        .overflow_y_scroll()
        .child(
            div()
                .font_weight(FontWeight::SEMIBOLD)
                .text_color(rgb(tokens::TEXT_1))
                .child("Overview"),
        )
        .child(
            div()
                .flex()
                .justify_between()
                .child(text("Needs you", tokens::TEXT_1))
                .child(needs_count(needs.len())),
        );
    for need in needs.iter().take(3) {
        body = body.child(
            div()
                .flex()
                .items_center()
                .gap_2()
                .child(status_dot(tokens::NEEDS))
                .child(
                    div()
                        .flex_1()
                        .min_w_0()
                        .whitespace_nowrap()
                        .text_ellipsis()
                        .text_color(rgb(tokens::TEXT_1))
                        .child(need.title.clone()),
                ),
        );
    }
    body = body
        .child(
            div()
                .flex()
                .justify_between()
                .child(text("In progress", tokens::TEXT_1))
                .child(muted(active.to_string())),
        )
        .child(
            div()
                .flex()
                .justify_between()
                .child(text("Pull requests", tokens::TEXT_1))
                .child(muted(state.pull_requests.len().to_string())),
        );
    let fleet_used = state
        .threads
        .values()
        .filter_map(|thread| {
            thread
                .spent
                .as_ref()
                .map(|spent| micro_usd_to_usd(spent.usd))
        })
        .sum::<f64>();
    let fleet_cap = state
        .threads
        .values()
        .filter_map(|thread| thread.budget.as_ref()?.max_usd)
        .map(micro_usd_to_usd)
        .sum::<f64>();
    body = body.child(
        div()
            .flex()
            .items_center()
            .justify_between()
            .child(text("Fleet spend", tokens::TEXT_1))
            .child(cost_instrument(fleet_used, fleet_cap)),
    );
    let running = crew
        .iter()
        .filter(|thread| thread.status == "running")
        .collect::<Vec<_>>();
    if running.is_empty() {
        body = body.child(faint("No running threads"));
    }
    for thread in running.iter().take(5) {
        body = body.child(
            div()
                .flex()
                .items_center()
                .justify_between()
                .gap_2()
                .child(
                    div()
                        .flex_1()
                        .min_w_0()
                        .child(text(thread.title.clone(), tokens::TEXT_1)),
                )
                .child(live_bars()),
        );
    }
    if let Some(captain) = captain
        && let Some(digest) = state.digests.get(&captain.id)
    {
        let text_digest = if digest.digest_md.is_empty() {
            digest.content.clone().unwrap_or_default()
        } else {
            digest.digest_md.clone()
        };
        if !text_digest.is_empty() {
            body = body.child(divider()).child(section_label("Digest"));
            for line in text_digest.lines() {
                body = body.child(muted(line.to_string()));
            }
        }
    }
    body
}

fn work_divider(label: impl Into<SharedString>) -> Div {
    div()
        .flex()
        .items_center()
        .gap_3()
        .py_1()
        .child(
            div()
                .flex_none()
                .text_size(px(tokens::TEXT_SMALL))
                .text_color(rgb(tokens::TEXT_3))
                .child(label.into()),
        )
        .child(div().flex_1().h(px(1.0)).bg(rgb(tokens::LINE_FAINT)))
}

fn inline_word(word: impl Into<SharedString>, color: u32) -> Div {
    div()
        .text_color(rgb(color))
        .text_size(px(14.0))
        .line_height(px(22.0))
        .child(word.into())
}

fn inline_code(value: impl Into<SharedString>) -> Div {
    div()
        .px(px(4.0))
        .py(px(1.0))
        .mx(px(1.0))
        .rounded(px(5.0))
        .bg(rgb(tokens::BG_INPUT))
        .font_family(tokens::MONO_FONT)
        .text_size(px(12.0))
        .text_color(rgb(tokens::TEXT_2))
        .child(value.into())
}

fn looks_like_reference(word: &str) -> bool {
    let trimmed =
        word.trim_matches(|c: char| !c.is_alphanumeric() && c != '-' && c != '#' && c != '/');
    (trimmed.contains('-')
        && trimmed
            .chars()
            .take_while(|c| c.is_ascii_uppercase())
            .count()
            >= 2
        && trimmed.chars().any(|c| c.is_ascii_digit()))
        || trimmed.starts_with('#')
        || (trimmed.contains('/') && trimmed.contains('.'))
}

fn rich_inline(value: &str, color: u32) -> Div {
    let mut row = div().flex().flex_wrap().items_center().w_full();
    let mut rest = value;
    while let Some(start) = rest.find('`') {
        let (before, after_start) = rest.split_at(start);
        for word in before.split_inclusive(' ') {
            let clean = word.trim();
            let child_color = if looks_like_reference(clean) {
                tokens::LINK
            } else {
                color
            };
            row = row.child(inline_word(word.to_string(), child_color));
        }
        let after_start = &after_start[1..];
        if let Some(end) = after_start.find('`') {
            let (code, after) = after_start.split_at(end);
            row = row.child(inline_code(code.to_string()));
            rest = &after[1..];
        } else {
            row = row.child(inline_code(after_start.to_string()));
            rest = "";
            break;
        }
    }
    for word in rest.split_inclusive(' ') {
        let clean = word.trim();
        let child_color = if looks_like_reference(clean) {
            tokens::LINK
        } else {
            color
        };
        row = row.child(inline_word(word.to_string(), child_color));
    }
    row
}

fn markdown_body(value: &str) -> Div {
    let mut out = div().flex().flex_col().gap_2().w_full().max_w(px(760.0));
    for line in value.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            out = out.child(div().h(px(4.0)));
        } else if let Some(heading) = trimmed.strip_prefix("# ") {
            out = out.child(
                div()
                    .text_size(px(tokens::TEXT_HEADING))
                    .font_weight(FontWeight::SEMIBOLD)
                    .text_color(rgb(tokens::TEXT_HI))
                    .child(heading.to_string()),
            );
        } else if let Some(item) = trimmed
            .strip_prefix("- ")
            .or_else(|| trimmed.strip_prefix("• "))
        {
            out = out.child(
                div()
                    .flex()
                    .gap_2()
                    .items_start()
                    .child(
                        div()
                            .flex_none()
                            .w(px(5.0))
                            .h(px(5.0))
                            .mt(px(8.0))
                            .rounded_full()
                            .bg(rgb(tokens::LINK)),
                    )
                    .child(
                        div()
                            .flex_1()
                            .min_w_0()
                            .child(rich_inline(item, tokens::TEXT_1)),
                    ),
            );
        } else {
            out = out.child(rich_inline(trimmed, tokens::TEXT_1));
        }
    }
    out
}

fn event_value<'a>(event: &'a flotilla_protocol::Event, keys: &[&str]) -> Option<&'a str> {
    keys.iter()
        .find_map(|key| event.data.get(*key).and_then(|value| value.as_str()))
}

fn event_number(event: &flotilla_protocol::Event, keys: &[&str]) -> Option<i64> {
    keys.iter()
        .find_map(|key| event.data.get(*key).and_then(|value| value.as_i64()))
}

fn artifact_card(event: &flotilla_protocol::Event) -> Option<Div> {
    let title = event_value(event, &["title", "path", "url", "name"])?;
    let reference = event_value(event, &["reference", "url", "path"]).unwrap_or(title);
    let additions = event_number(event, &["additions", "added", "insertions"]);
    let deletions = event_number(event, &["deletions", "removed"]);
    let is_artifact = event.kind.contains("artifact")
        || event.kind.contains("pull")
        || event.kind.contains("diff")
        || additions.is_some()
        || deletions.is_some();
    if !is_artifact {
        return None;
    }
    Some(
        div()
            .w_full()
            .rounded(px(tokens::RADIUS_CARD))
            .bg(rgb(tokens::BG_SURFACE_1))
            .border_1()
            .border_color(rgb(tokens::LINE_FAINT))
            .px_3()
            .py_2()
            .flex()
            .items_center()
            .gap_2()
            .child(div().flex_none().text_color(rgb(tokens::LINK)).child("↗"))
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .flex()
                    .flex_col()
                    .child(
                        div()
                            .text_color(rgb(tokens::LINK))
                            .text_size(px(tokens::TEXT_SMALL))
                            .whitespace_nowrap()
                            .text_ellipsis()
                            .child(reference.to_string()),
                    )
                    .child(
                        div()
                            .text_color(rgb(tokens::TEXT_2))
                            .text_size(px(tokens::TEXT_SMALL))
                            .whitespace_nowrap()
                            .text_ellipsis()
                            .child(title.to_string()),
                    ),
            )
            .when_some(additions, |x, added| {
                x.child(
                    div()
                        .flex_none()
                        .text_size(px(tokens::TEXT_SMALL))
                        .text_color(rgb(tokens::DIFF_ADD_TEXT))
                        .child(format!("+{added}")),
                )
            })
            .when_some(deletions, |x, deleted| {
                x.child(
                    div()
                        .flex_none()
                        .text_size(px(tokens::TEXT_SMALL))
                        .text_color(rgb(tokens::DIFF_DEL_TEXT))
                        .child(format!("-{deleted}")),
                )
            }),
    )
}

fn approval_detail_panel(approval: &flotilla_protocol::Approval) -> Option<Div> {
    let detail = approval.detail.as_ref()?;
    if let Some(text) = detail.as_str() {
        return Some(
            div()
                .rounded(px(8.0))
                .bg(rgb(tokens::BG_INPUT))
                .px_3()
                .py_2()
                .child(muted(text.to_string())),
        );
    }
    let object = detail.as_object()?;
    let command = object
        .get("command")
        .or_else(|| object.get("summary"))
        .or_else(|| object.get("description"))
        .and_then(|value| value.as_str());
    let location = object
        .get("workspace")
        .or_else(|| object.get("path"))
        .or_else(|| object.get("cwd"))
        .and_then(|value| value.as_str());
    if command.is_none() && location.is_none() {
        return None;
    }
    Some(
        div()
            .rounded(px(8.0))
            .bg(rgb(tokens::BG_INPUT))
            .px_3()
            .py_2()
            .flex()
            .flex_col()
            .gap_1()
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_3()
                    .when_some(command, |x, value| {
                        x.child(
                            div()
                                .flex_1()
                                .min_w_0()
                                .whitespace_nowrap()
                                .text_ellipsis()
                                .text_color(rgb(tokens::TEXT_1))
                                .child(value.to_string()),
                        )
                    })
                    .when_some(location, |x, value| {
                        x.child(
                            div()
                                .flex_none()
                                .font_family(tokens::MONO_FONT)
                                .text_size(px(tokens::TEXT_SMALL))
                                .text_color(rgb(tokens::TEXT_3))
                                .child(format!("bash · {value}")),
                        )
                    }),
            ),
    )
}

pub fn transcript_screen(
    state: &AppState,
    selected_thread_id: Option<&str>,
    transcript_loading: bool,
    transcript_failed: bool,
    scroll_handle: &ScrollHandle,
    cx: &mut Context<ShellView>,
) -> Stateful<Div> {
    let mut body = div()
        .id("transcript-scroll")
        .track_scroll(scroll_handle)
        .flex()
        .flex_col()
        .flex_1()
        .min_h_0()
        .min_w_0()
        .w_full()
        .overflow_y_scroll()
        .gap_2()
        .px_6()
        .py_4();
    let events = selected_thread_id.and_then(|id| state.events.get(id));
    if let Some(events) = events {
        for event in events.iter().rev().take(20).rev() {
            let body_text = event
                .data
                .get("text")
                .or_else(|| event.data.get("delta"))
                .and_then(|x| x.as_str())
                .unwrap_or("")
                .to_string();
            let artifact = artifact_card(event);
            let is_user = event.kind.contains("user") || event.kind.contains("input");
            let is_tool = event.kind.contains("tool")
                || event.kind.contains("verification")
                || event.kind.contains("work");
            let is_status = event.kind == "status"
                || event.kind.contains("run.")
                || body_text.starts_with("Worked for");
            if let Some(artifact) = artifact {
                body = body.child(artifact);
                continue;
            }
            if is_status && !body_text.is_empty() {
                body = body.child(work_divider(body_text));
                continue;
            }
            if is_user {
                body = body.child(
                    div().flex().w_full().justify_end().child(
                        div()
                            .w_full()
                            .max_w(px(560.0))
                            .rounded(px(14.0))
                            .bg(rgb(tokens::BG_SURFACE_2))
                            .border_1()
                            .border_color(rgb(tokens::LINE_FAINT))
                            .px_3()
                            .py_2()
                            .child(
                                div()
                                    .text_color(rgb(tokens::TEXT_HI))
                                    .text_size(px(tokens::TEXT_SMALL))
                                    .line_height(px(19.0))
                                    .child(body_text),
                            ),
                    ),
                );
                continue;
            }
            if is_tool {
                let summary = event_value(event, &["summary", "output", "command", "name"])
                    .unwrap_or(body_text.as_str());
                let status = event_value(event, &["status"]).unwrap_or("done");
                body = body.child(
                    div()
                        .flex()
                        .w_full()
                        .items_center()
                        .gap_2()
                        .py(px(2.0))
                        .child(status_dot(
                            if status.contains("pass") || status.contains("done") {
                                tokens::STATUS_RUNNING
                            } else {
                                tokens::NEEDS
                            },
                        ))
                        .child(
                            div()
                                .flex_1()
                                .min_w_0()
                                .text_size(px(tokens::TEXT_SMALL))
                                .text_color(rgb(tokens::TEXT_2))
                                .child(summary.to_string()),
                        ),
                );
                continue;
            }
            if !body_text.is_empty() {
                body = body.child(markdown_body(&body_text));
            }
        }
        if let Some(thread_id) = selected_thread_id {
            let mut approvals: Vec<_> = state
                .approvals
                .values()
                .filter(|approval| approval.thread_id == thread_id)
                .collect();
            approvals.sort_by(|a, b| a.id.cmp(&b.id));
            for approval in approvals {
                let mut actions = div().flex().flex_none().gap_2().flex_wrap();
                if approval.state == "open" {
                    for (position, option) in approval.options.iter().enumerate() {
                        let approval_id = approval.id.clone();
                        let option_id = option.id.clone();
                        let control = if position == 0 {
                            primary_button(option.label.clone())
                                .id(format!("transcript-approval-{}-{position}", approval.id))
                        } else {
                            button(option.label.clone())
                                .id(format!("transcript-approval-{}-{position}", approval.id))
                        };
                        actions =
                            actions.child(control.on_click(cx.listener(move |this, _, _, cx| {
                                this.answer_approval_direct(
                                    approval_id.clone(),
                                    option_id.clone(),
                                    cx,
                                );
                            })));
                    }
                }
                let mut card_body = card()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .py_2()
                    .px_3()
                    .bg(rgb(tokens::BG_SURFACE_2))
                    .border_color(rgb(tokens::LINE_FAINT))
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .flex_wrap()
                            .child(status_dot(if approval.state == "open" {
                                tokens::NEEDS
                            } else {
                                tokens::STATUS_RUNNING
                            }))
                            .child(
                                div()
                                    .flex_1()
                                    .min_w(px(120.0))
                                    .font_weight(FontWeight::SEMIBOLD)
                                    .text_color(rgb(tokens::TEXT_HI))
                                    .child(approval.question.clone()),
                            )
                            .when(approval.state != "open", |x| x.child(faint("answered")))
                            .child(actions),
                    );
                if let Some(panel) = approval_detail_panel(approval) {
                    card_body = card_body.child(panel);
                }
                body = body.child(card_body);
            }
        }
    } else if selected_thread_id.is_some() {
        let message = if transcript_loading {
            "Loading transcript…"
        } else if transcript_failed {
            "Transcript could not be loaded"
        } else {
            "No transcript events yet — send the first instruction below"
        };
        body = body.child(card().flex().justify_center().py_10().child(muted(message)));
    } else {
        for row in thread_rows(state).iter().take(20) {
            body = body.child(thread_row(
                row.title.clone(),
                format!("{} · {}", row.status, row.id),
                row.status == "running",
                false,
            ));
        }
    }
    if state.threads.is_empty() && state.events.is_empty() {
        body = body.child(card().flex().justify_center().py_10().child(muted(
            "No transcript events yet — send the first instruction below",
        )));
    }
    body
}

pub fn computer_screen(state: &AppState, taken_over: bool, cx: &mut Context<ShellView>) -> Div {
    let mut body = page()
        .max_w(px(1200.0))
        .child(
            div()
                .flex()
                .items_center()
                .justify_between()
                .child(title("Computer · Web"))
                .child(
                    button(if taken_over { "I'm done" } else { "Take over" })
                        .id("computer-takeover")
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.model.route = if taken_over {
                                Route::Computer
                            } else {
                                Route::Takeover
                            };
                            cx.notify();
                        })),
                ),
        )
        .child(
            card()
                .flex()
                .items_center()
                .justify_center()
                .h(px(420.0))
                .bg(rgb(tokens::BG_INPUT))
                .child(faint(
                    "computer stream is not attached in the native client yet",
                )),
        );
    if !state.input_requests.is_empty() {
        body = body.child(needs_bar(
            "Credential needed — type it locally; it is never shown to the agent",
        ));
    }
    body.child(faint(
        "Use the web computer view for live frames today. Credentials requested here are still typed locally and never shown to the agent.",
    ))
}

pub fn diffs_screen(state: &AppState, thread_id: Option<&str>, error: Option<&str>) -> Div {
    let diff = thread_id.and_then(|id| state.diffs.get(id));
    page()
        .child(title("Diffs"))
        .child(if let Some(diff) = diff {
            let mut body = card().flex().flex_col().gap(px(2.0)).child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .pb_2()
                    .child(
                        div()
                            .font_family(tokens::MONO_FONT)
                            .text_size(px(tokens::TEXT_SMALL))
                            .text_color(rgb(tokens::TEXT_1))
                            .child(diff.branch.clone()),
                    )
                    .child(faint(format!("against {}", diff.base))),
            );
            let total = diff.patch.lines().count();
            let mut shown = 0usize;
            for line in diff.patch.lines() {
                if line.starts_with("diff --git")
                    || line.starts_with("index ")
                    || line.starts_with("---")
                    || line.starts_with("+++")
                {
                    continue;
                }
                if shown >= 80 {
                    break;
                }
                shown += 1;
                let (color, tinted) = if line.starts_with('+') {
                    (tokens::DIFF_ADD_TEXT, Some(tokens::DIFF_ADD))
                } else if line.starts_with('-') {
                    (tokens::DIFF_DEL_TEXT, Some(tokens::DIFF_DEL))
                } else if line.starts_with("@@") {
                    (tokens::STATUS_INFO, None)
                } else {
                    (tokens::TEXT_2, None)
                };
                let mut row = div()
                    .font_family(tokens::MONO_FONT)
                    .text_size(px(tokens::TEXT_SMALL))
                    .line_height(px(17.0))
                    .px_2()
                    .rounded(px(4.0))
                    .whitespace_nowrap()
                    .text_color(rgb(color))
                    .child(line.to_string());
                if let Some(bg) = tinted {
                    row = row.bg(rgb(bg));
                }
                body = body.child(row);
            }
            if total > shown {
                body = body.child(faint(format!("… {} more diff lines", total - shown)));
            }
            body
        } else {
            card()
                .flex()
                .flex_col()
                .items_center()
                .gap_2()
                .py_10()
                .child(text(
                    if error.is_some() {
                        "Diff could not be loaded"
                    } else {
                        "No diff is attached to this thread yet"
                    },
                    tokens::TEXT_1,
                ))
                .child(muted(error.unwrap_or(
                    "select a thread with a branch; no preview rows are invented here",
                )))
        })
}

fn hero(value: &'static str) -> Div {
    div()
        .text_size(px(tokens::TEXT_HERO))
        .font_family(tokens::DISPLAY_FONT)
        .font_weight(FontWeight::SEMIBOLD)
        .text_color(rgb(tokens::TEXT_1))
        .child(value)
}

fn field_label(value: &'static str) -> Div {
    div()
        .text_size(px(tokens::TEXT_SMALL))
        .text_color(rgb(tokens::TEXT_2))
        .child(value)
}

fn startup_phase(frame: u32) -> String {
    let file = startup_log_file(&default_session_file());
    if let Ok(log) = std::fs::read_to_string(file)
        && let Some(step) = log
            .lines()
            .rev()
            .find_map(|line| line.strip_prefix("progress:"))
    {
        return match step {
            "docker-ok" => "docker checked",
            "images-pulling" => "pulling the fleet images",
            "images-ready" => "fleet images ready",
            "compose-starting" => "starting docker compose",
            "compose-up" => "containers are up",
            "server-waiting" => "waiting for the server to answer",
            "server-healthy" => "server healthy · signing in",
            _ => "starting the local stack",
        }
        .into();
    }
    match frame / 13 {
        0 => "checking the local service".into(),
        1..=2 => "starting docker compose".into(),
        _ => "waiting for the server to answer".into(),
    }
}

fn startup_log_tail() -> String {
    let file = startup_log_file(&default_session_file());
    let Ok(log) = std::fs::read_to_string(file) else {
        return "no startup log yet".into();
    };
    let rows: Vec<&str> = log.lines().rev().take(10).collect();
    let text = rows
        .into_iter()
        .rev()
        .collect::<Vec<_>>()
        .join("\n")
        .replace(
            "FLOTILLA_LOCAL_TOKEN=",
            "FLOTILLA_LOCAL_TOKEN=<redacted-was->",
        );
    if text.trim().is_empty() {
        "no startup log yet".into()
    } else {
        text
    }
}

pub fn starting_screen(frame: u32, show_logs: bool, cx: &mut Context<ShellView>) -> Div {
    let phase = ((frame % 24) as f32 / 24.0) * std::f32::consts::TAU;
    let opacity = 0.42 + (phase.sin() + 1.0) * 0.29;
    let mut body = div()
        .flex()
        .flex_col()
        .items_center()
        .justify_center()
        .size_full()
        .gap_0()
        .child(brand_mark(72.0).opacity(opacity))
        .child(div().h(px(28.0)))
        .child(hero("starting cursor…"))
        .child(div().h(px(48.0)))
        .child(faint(
            "the app will open your inbox when the server answers.",
        ))
        .child(div().h(px(10.0)))
        .child(
            div()
                .text_size(px(tokens::TEXT_SMALL))
                .text_color(rgb(tokens::TEXT_3))
                .child(startup_phase(frame)),
        );
    if frame > 125 {
        body = body.child(div().h(px(24.0))).child(
            div()
                .flex()
                .gap_2()
                .child(
                    button("view logs")
                        .id("startup-view-logs")
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.show_startup_logs = true;
                            cx.notify();
                        })),
                )
                .child(
                    button("connect to another server")
                        .id("startup-connect-other")
                        .on_click(cx.listener(|this, _, _, cx| {
                            this.model.route = Route::Connect;
                            cx.notify();
                        })),
                ),
        );
    }
    if show_logs {
        body = body.child(div().h(px(18.0))).child(
            card()
                .w(px(560.0))
                .max_h(px(190.0))
                .overflow_hidden()
                .child(
                    div()
                        .font_family(tokens::MONO_FONT)
                        .text_size(px(tokens::TEXT_SMALL))
                        .text_color(rgb(tokens::TEXT_2))
                        .child(startup_log_tail()),
                ),
        );
    }
    body
}

pub fn docker_missing_screen(cx: &mut Context<ShellView>) -> Div {
    let problem = docker_problem().unwrap_or("Docker isn't available");
    div()
        .flex()
        .items_center()
        .justify_center()
        .size_full()
        .child(
            card()
                .flex()
                .flex_col()
                .gap_3()
                .w(px(440.0))
                .p_6()
                .child(brand_mark(40.0))
                .child(title("Docker is needed"))
                .child(
                    div()
                        .font_weight(FontWeight::SEMIBOLD)
                        .text_color(rgb(tokens::TEXT_1))
                        .child(format!("✕ {}", problem.to_ascii_lowercase())),
                )
                .child(muted(match problem {
                    "Docker isn't installed" => {
                        "Install Docker with Compose v2, then retry. Cursor starts its local stack itself after that."
                    }
                    "Docker Compose v2 isn't installed" => {
                        "Install the Docker Compose v2 plugin, then retry."
                    }
                    _ => "Start the Docker daemon, then retry. Cursor will finish the local setup itself.",
                }))
                .child(div().h(px(4.0)))
                .child(
                    div()
                        .flex()
                        .gap_2()
                        .child(
                            primary_button("retry")
                                .id("docker-retry")
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.retry_local_stack(cx);
                                })),
                        )
                        .child(
                            button("connect to another server")
                                .id("docker-connect-other")
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.model.route = Route::Connect;
                                    cx.notify();
                                })),
                        ),
                ),
        )
}

pub fn settings_screen(state: &AppState, cx: &mut Context<ShellView>) -> Div {
    let shortcuts = [
        ("New thread", new_thread_shortcut()),
        ("Command palette", command_palette_shortcut()),
        ("Switch model", switch_model_shortcut()),
        ("Context pane", context_pane_shortcut()),
        ("Move selection", "j / k"),
        ("Open", "Enter"),
        ("Act on item", "a"),
        ("Dismiss", "x"),
    ];
    let mut keys = card().flex().flex_col().py_2();
    for (label, key) in shortcuts {
        keys = keys.child(kv(label, key));
    }
    page()
        .child(title("Settings"))
        .child(section_label("Appearance"))
        .child(
            card()
                .flex()
                .flex_col()
                .py_2()
                .child(kv("Theme", "Dark"))
                .child(kv("Backdrop", "Ink"))
                .child(kv("Effects", "Full"))
                .child(kv("Motion", "System"))
                .child(kv("Density", "Comfortable"))
                .child(kv("Glass", "On")),
        )
        .child(section_label("Agents"))
        .child({
            let mut agents = card().flex().flex_col().py_2();
            let mut seen = std::collections::BTreeSet::new();
            for item in &state.model_options {
                let key = format!("{}:{}", item.connection_id, item.adapter);
                if seen.insert(key.clone()) {
                    agents = agents.child(kv(item.display_name.clone(), item.adapter.clone()));
                }
            }
            if seen.is_empty() {
                agents = agents.child(kv("No agent connected", "connect one to start work"));
            }
            agents.child(
                div().pt_2().px_3().child(
                    button("connect an agent on web")
                        .id("settings-connect-agent")
                        .on_click(cx.listener(|this, _, _, cx| {
                            let base = this
                                .client
                                .as_ref()
                                .map(|client| client.base_url.clone())
                                .unwrap_or_else(|| this.connect_server.clone());
                            cx.open_url(&format!("{}/#/connections", base.trim_end_matches('/')));
                        })),
                ),
            )
        })
        .child(section_label("Keyboard shortcuts"))
        .child(keys)
        .child(faint("Shortcut remapping is edited on web for now."))
        .child(section_label("Connection"))
        .child(
            card()
                .flex()
                .flex_col()
                .py_2()
                .child(kv("Server", "local fleet"))
                .child(kv("Session", "signed in locally")),
        )
        .child(section_label("About"))
        .child(
            card()
                .flex()
                .flex_col()
                .py_2()
                .child(kv("Version", "dev"))
                .child(kv("Logs", "~/.config/flotilla/startup.log")),
        )
}

pub fn files_screen(state: &AppState, thread_id: Option<&str>, error: Option<&str>) -> Div {
    let files = thread_id.and_then(|id| state.workspace_files.get(id));
    page().child(title("Files")).child(if let Some(files) = files {
        let mut body = card().flex().flex_col().gap_1();
        if files.is_empty() {
            body = body.child(muted("workspace file list is empty"));
        }
        let total = files.len();
        for file in files.iter().take(100) {
            body = body.child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_3()
                    .h(px(28.0))
                    .border_b_1()
                    .border_color(rgb(tokens::LINE_FAINT))
                    .child(
                        div()
                            .font_family(tokens::MONO_FONT)
                            .text_size(px(tokens::TEXT_SMALL))
                            .text_color(rgb(tokens::TEXT_1))
                            .child(file.path.clone()),
                    )
                    .child(muted(human_file_size(file.size))),
            );
        }
        if total > 100 {
            body = body.child(faint(format!("… {} more files not shown", total - 100)));
        }
        body
    } else {
        card()
            .flex()
            .flex_col()
            .items_center()
            .gap_2()
            .py_10()
            .child(text(
                if error.is_some() { "Workspace files could not be loaded" } else { "No workspace files are attached yet" },
                tokens::TEXT_1,
            ))
            .child(muted(error.unwrap_or(
                "select a thread with a readable machine workspace; no sample tree is invented here",
            )))
    })
}

pub fn prs_screen(state: &AppState, error: Option<&str>) -> Div {
    page()
        .child(title("Pull requests"))
        .child(if !state.pull_requests.is_empty() {
            let mut body = card().flex().flex_col().gap_1();
            let total = state.pull_requests.len();
            for pull in state.pull_requests.iter().take(100) {
                let status = format!(
                    "{}{}{}",
                    pull.state,
                    if pull.draft { " · draft" } else { "" },
                    pull.checks_state
                        .as_ref()
                        .map(|checks| format!(" · {checks}"))
                        .unwrap_or_default()
                );
                let status_tone = if pull
                    .checks_state
                    .as_deref()
                    .is_some_and(|checks| checks.contains("fail"))
                {
                    tokens::DIFF_DEL_TEXT
                } else if pull.draft || pull.blocked_reason.is_some() {
                    tokens::NEEDS
                } else {
                    tokens::STATUS_RUNNING
                };
                let mut row = div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .gap_3()
                    .min_h(px(tokens::ROW_HEIGHT))
                    .child(text(
                        format!("{}#{} {}", pull.repo, pull.number, pull.title),
                        tokens::TEXT_1,
                    ))
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .gap_2()
                            .child(status_dot(status_tone))
                            .child(muted(status)),
                    );
                if let Some(blocked) = &pull.blocked_reason {
                    row = row.child(faint(format!("blocked: {blocked}")));
                }
                body = body.child(row);
            }
            if total > 100 {
                body = body.child(faint(format!(
                    "… {} more pull requests not shown",
                    total - 100
                )));
            }
            body
        } else {
            card()
                .flex()
                .flex_col()
                .items_center()
                .gap_2()
                .py_10()
                .child(text(
                    if error.is_some() {
                        "Pull requests could not be loaded"
                    } else {
                        "No pull request is attached yet"
                    },
                    tokens::TEXT_1,
                ))
                .child(muted(error.unwrap_or(
                    "owned rows appear here when the API exposes them; no sample rows are invented",
                )))
        })
}

pub fn approval_screen(state: &AppState, model: &ShellModel, cx: &mut Context<ShellView>) -> Div {
    let approval = model
        .selected_approval_id
        .as_ref()
        .and_then(|id| state.approvals.get(id))
        .or_else(|| state.approvals.values().find(|x| x.state == "open"));
    if let Some(approval) = approval {
        let is_open = approval.state == "open";
        let mut detail_body = div()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .text_size(px(tokens::TEXT_SMALL))
                    .text_color(rgb(tokens::TEXT_3))
                    .child("Permission request"),
            )
            .child(
                div()
                    .text_size(px(tokens::TEXT_TITLE))
                    .font_weight(FontWeight::SEMIBOLD)
                    .text_color(rgb(tokens::TEXT_HI))
                    .child(approval.question.clone()),
            );
        if let Some(panel) = approval_detail_panel(approval) {
            detail_body = detail_body.child(panel);
        } else {
            let lines = approval_detail_lines(approval);
            if !lines.is_empty() {
                let mut panel = div()
                    .rounded(px(8.0))
                    .bg(rgb(tokens::BG_INPUT))
                    .px_3()
                    .py_2()
                    .flex()
                    .flex_col()
                    .gap_1();
                for line in lines.iter().take(3) {
                    panel = panel.child(
                        div()
                            .whitespace_nowrap()
                            .text_ellipsis()
                            .text_size(px(tokens::TEXT_SMALL))
                            .text_color(rgb(tokens::TEXT_2))
                            .child(line.clone()),
                    );
                }
                detail_body = detail_body.child(panel);
            }
        }

        let mut right_actions = div()
            .flex()
            .items_center()
            .justify_end()
            .gap_2()
            .flex_wrap();
        if is_open {
            let allowed = approval_actions(approval);
            let mut entries = Vec::new();
            for (position, option) in approval.options.iter().enumerate() {
                let lower = option.label.to_ascii_lowercase();
                if lower.contains("always")
                    && !allowed.contains(&logic::ApprovalDecision::AlwaysProject)
                {
                    continue;
                }
                entries.push((position, option.clone()));
            }
            let primary_index = entries
                .iter()
                .position(|(_, option)| {
                    let lower = option.label.to_ascii_lowercase();
                    (lower.contains("allow") && !lower.contains("always"))
                        || lower.contains("approve")
                        || lower == "yes"
                })
                .unwrap_or(0);
            for (entry_index, (position, option)) in entries.iter().enumerate() {
                if entry_index == primary_index {
                    continue;
                }
                let approval_id = approval.id.clone();
                let option_id = option.id.clone();
                right_actions = right_actions.child(
                    button(option.label.clone())
                        .id(format!("approval-option-{position}"))
                        .role(gpui::accesskit::Role::Button)
                        .aria_label(option.label.clone())
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.answer_approval_direct(approval_id.clone(), option_id.clone(), cx);
                        })),
                );
            }
            if let Some((position, option)) = entries.get(primary_index) {
                let approval_id = approval.id.clone();
                let option_id = option.id.clone();
                right_actions = right_actions.child(
                    primary_button(option.label.clone())
                        .id(format!("approval-option-{position}"))
                        .role(gpui::accesskit::Role::Button)
                        .aria_label(option.label.clone())
                        .on_click(cx.listener(move |this, _, _, cx| {
                            this.answer_approval_direct(approval_id.clone(), option_id.clone(), cx);
                        })),
                );
            }
        } else {
            right_actions = right_actions.child(faint("answered"));
        }

        let later = if is_open {
            button("Later")
                .id("approval-later")
                .role(gpui::accesskit::Role::Button)
                .aria_label("Decide later")
                .on_click(cx.listener(|this, _, _, cx| {
                    this.model.route = Route::Inbox;
                    cx.notify();
                }))
        } else {
            button("Back")
                .id("approval-back")
                .role(gpui::accesskit::Role::Button)
                .aria_label("Back to needs you")
                .on_click(cx.listener(|this, _, _, cx| {
                    this.model.route = Route::Inbox;
                    cx.notify();
                }))
        };

        div()
            .size_full()
            .flex()
            .items_center()
            .justify_center()
            .p_6()
            .child(
                div()
                    .w_full()
                    .max_w(px(760.0))
                    .rounded(px(14.0))
                    .bg(rgb(tokens::BG_SURFACE_2))
                    .border_1()
                    .border_color(rgb(tokens::LINE_FAINT))
                    .p_5()
                    .flex()
                    .flex_col()
                    .gap_4()
                    .child(detail_body)
                    .child(
                        div()
                            .flex()
                            .items_center()
                            .justify_between()
                            .gap_3()
                            .child(later)
                            .child(right_actions),
                    ),
            )
    } else {
        page().child(title("Needs you")).child(
            card()
                .flex()
                .flex_col()
                .items_center()
                .gap_2()
                .py_10()
                .child(text("No open approval", tokens::TEXT_1))
                .child(muted(
                    "decisions from running threads appear here when they need you",
                )),
        )
    }
}

pub fn budget_screen(state: &AppState, model: &ShellModel, cx: &mut Context<ShellView>) -> Div {
    let thread = model
        .selected_thread_id
        .as_ref()
        .and_then(|id| state.threads.get(id))
        .or_else(|| state.threads.values().next());
    let (used, cap) = thread
        .and_then(|x| {
            Some((
                micro_usd_to_usd(x.spent.as_ref()?.usd),
                micro_usd_to_usd(x.budget.as_ref()?.max_usd?),
            ))
        })
        .unwrap_or((0.0, 0.0));
    let mut actions = div().flex().gap_2();
    let budget_approval = thread.and_then(|thread| {
        state.approvals.values().find(|approval| {
            approval.thread_id == thread.id && approval.kind == "budget" && approval.state == "open"
        })
    });
    if let Some(approval) = budget_approval {
        for (position, option) in approval.options.iter().enumerate() {
            let approval_id = approval.id.clone();
            let option_id = option.id.clone();
            actions = actions.child(
                action_button(format!("budget-action-{position}"), option.label.clone()).on_click(
                    cx.listener(move |this, _, _, cx| {
                        if option_id == "raise" {
                            this.answer_approval_value(
                                approval_id.clone(),
                                option_id.clone(),
                                if cap <= 0.0 {
                                    1_000_000.0
                                } else {
                                    (cap * 2_000_000.0).round()
                                },
                                cx,
                            );
                        } else {
                            this.answer_approval_direct(approval_id.clone(), option_id.clone(), cx);
                        }
                    }),
                ),
            );
        }
    } else {
        actions = actions.child(muted("No open budget decision"));
    }
    page().child(title("Budget")).child(
        card()
            .flex()
            .flex_col()
            .gap_3()
            .child(
                div()
                    .flex()
                    .items_center()
                    .justify_between()
                    .child(text(
                        format!("${used:.2} of ${cap:.2} spent"),
                        tokens::TEXT_1,
                    ))
                    .child(meter(used, cap)),
            )
            .child(actions)
            .child(faint(
                "The cap is a hard stop: the composer refuses further work until it is raised.",
            )),
    )
}

fn tab(id: &'static str, label: &'static str, active: bool) -> Stateful<Div> {
    div()
        .id(id)
        .flex()
        .items_center()
        .h(px(28.0))
        .px_3()
        .rounded(px(6.0))
        .cursor_pointer()
        .bg(rgb(if active {
            tokens::BG_ACTIVE
        } else {
            tokens::BG_PANEL
        }))
        .hover(|s| s.bg(rgb(tokens::BG_HOVER)))
        .text_size(px(tokens::TEXT_SMALL))
        .text_color(rgb(if active {
            tokens::TEXT_1
        } else {
            tokens::TEXT_2
        }))
        .child(label)
}

fn context_pane(
    state: &AppState,
    selected_captain_id: Option<&str>,
    cx: &mut Context<ShellView>,
) -> Div {
    div()
        .flex()
        .flex_col()
        .flex_none()
        .w(px(tokens::OVERVIEW_WIDTH))
        .h_full()
        .bg(rgb(tokens::BG_PANEL))
        .border_1()
        .border_color(rgb(tokens::LINE))
        .rounded(px(tokens::RADIUS_WINDOW))
        .overflow_hidden()
        .child(
            div()
                .flex()
                .gap_1()
                .px_3()
                .py_2()
                .border_b_1()
                .border_color(rgb(tokens::LINE))
                .child(tab("tab-overview", "Overview", true))
                .child(
                    tab("tab-diffs", "Diffs", false).on_click(cx.listener(|this, _, _, cx| {
                        this.model.route = Route::Diffs;
                        this.load_diff(cx);
                        cx.notify();
                    })),
                )
                .child(
                    tab("tab-files", "Files", false).on_click(cx.listener(|this, _, _, cx| {
                        this.model.route = Route::Files;
                        this.load_files(cx);
                        cx.notify();
                    })),
                )
                .child(
                    tab("tab-prs", "PRs", false).on_click(cx.listener(|this, _, _, cx| {
                        this.model.route = Route::Prs;
                        cx.notify();
                    })),
                ),
        )
        .child(captain_screen(state, selected_captain_id))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum ConnectField {
    Server,
    Email,
    Password,
}

pub struct ShellView {
    pub state: AppState,
    pub model: ShellModel,
    client: Option<FlotillaClient>,
    startup_client: Option<FlotillaClient>,
    connect_server: String,
    connect_email: String,
    connect_password: String,
    connect_error: Option<String>,
    connecting: bool,
    shell_focus: FocusHandle,
    composer_focus: FocusHandle,
    composer_input: String,
    composer_plan: bool,
    composer_access: usize,
    composer_effort: usize,
    composer_model: usize,
    composer_project: usize,
    composer_machine: usize,
    composer_target_captain: bool,
    composer_images: usize,
    composer_error: Option<String>,
    model_picker_open: bool,
    model_picker_query: String,
    model_picker_adapter: Option<String>,
    model_picker_focus: FocusHandle,
    transcript_scroll: ScrollHandle,
    transcript_scroll_thread: Option<String>,
    palette_focus: FocusHandle,
    palette_input: String,
    palette_return_route: Option<Route>,
    events_loading: BTreeSet<String>,
    events_failed: BTreeSet<String>,
    diffs_loading: BTreeSet<String>,
    diffs_failed: BTreeMap<String, String>,
    files_loading: BTreeSet<String>,
    files_failed: BTreeMap<String, String>,
    pulls_loading: bool,
    pulls_failed: Option<String>,
    context_visible: bool,
    last_needs_count: usize,
    notifier: Notifier,
    startup_frame: u32,
    startup_animation_started: bool,
    anim_frame: u32,
    anim_started: bool,
    show_startup_logs: bool,
    server_focus: FocusHandle,
    email_focus: FocusHandle,
    password_focus: FocusHandle,
}

impl ShellView {
    fn new(state: AppState, route: Route, cx: &mut Context<Self>) -> Self {
        let file = default_session_file();
        let stored = load_connection_credentials(&file);
        let initial_needs_count = needs_you(&state).len();
        let initial_thread_id = state.threads.keys().next().cloned();
        Self {
            state,
            model: ShellModel {
                route,
                selected_thread_id: initial_thread_id,
                ..Default::default()
            },
            client: None,
            startup_client: None,
            connect_server: std::env::var("FLOTILLA_SERVER")
                .ok()
                .or_else(|| stored.as_ref().and_then(|x| x.server_url.clone()))
                .unwrap_or_else(|| "http://localhost:8080".into()),
            connect_email: String::new(),
            connect_password: String::new(),
            connect_error: (route == Route::Connect && stored.is_none())
                .then(|| "Run `./cursor up` in the Cursor folder, then reopen.".to_string()),
            connecting: false,
            shell_focus: cx.focus_handle(),
            composer_focus: cx.focus_handle(),
            composer_input: std::env::var("FLOTILLA_COMPOSER_INPUT").unwrap_or_default(),
            composer_plan: false,
            composer_access: 0,
            composer_effort: 1,
            composer_model: 0,
            composer_project: 0,
            composer_machine: 0,
            composer_target_captain: std::env::var("FLOTILLA_COMPOSER_TARGET").ok().as_deref()
                == Some("captain"),
            composer_images: 0,
            composer_error: None,
            model_picker_open: std::env::var("FLOTILLA_MODEL_PICKER").ok().as_deref()
                == Some("open"),
            model_picker_query: String::new(),
            model_picker_adapter: None,
            model_picker_focus: cx.focus_handle(),
            transcript_scroll: ScrollHandle::new(),
            transcript_scroll_thread: None,
            palette_focus: cx.focus_handle(),
            palette_input: String::new(),
            palette_return_route: None,
            events_loading: BTreeSet::new(),
            events_failed: BTreeSet::new(),
            diffs_loading: BTreeSet::new(),
            diffs_failed: BTreeMap::new(),
            files_loading: BTreeSet::new(),
            files_failed: BTreeMap::new(),
            pulls_loading: false,
            pulls_failed: None,
            context_visible: true,
            last_needs_count: initial_needs_count,
            notifier: Notifier::default(),
            startup_frame: 0,
            startup_animation_started: false,
            anim_frame: 0,
            anim_started: false,
            show_startup_logs: false,
            server_focus: cx.focus_handle(),
            email_focus: cx.focus_handle(),
            password_focus: cx.focus_handle(),
        }
    }

    fn with_startup_client(mut self, client: FlotillaClient) -> Self {
        self.startup_client = Some(client);
        self
    }

    fn select_need(&mut self, need: &Need) {
        self.model.selected_thread_id = Some(need.thread_id.clone());
        self.model.selected_captain_id = self
            .state
            .threads
            .get(&need.thread_id)
            .and_then(|thread| thread.crew_of.clone().or_else(|| thread.captain_id.clone()));
        self.model.selected_approval_id =
            (need.kind == NeedKind::Approval).then(|| need.target_id.clone());
    }

    fn open_need(&mut self, need: &Need) {
        self.select_need(need);
        self.model.route = match need.kind {
            NeedKind::Approval => Route::Approval,
            NeedKind::Takeover => Route::Computer,
            NeedKind::Budget => Route::Budget,
        };
    }

    fn load_diff(&mut self, cx: &mut Context<Self>) {
        let Some(thread_id) = self.model.selected_thread_id.clone() else {
            return;
        };
        if self.state.diffs.contains_key(&thread_id) || self.diffs_loading.contains(&thread_id) {
            return;
        }
        let Some(mut client) = self.client.clone() else {
            return;
        };
        self.diffs_loading.insert(thread_id.clone());
        cx.spawn(async move |this, cx| {
            let result = cx
                .background_executor()
                .spawn(async move {
                    let diff = client.thread_diff(&thread_id)?;
                    Ok::<_, flotilla_client::ClientError>((thread_id, diff))
                })
                .await;
            let _ = this.update(cx, |this, cx| {
                match result {
                    Ok((thread_id, diff)) => {
                        this.diffs_loading.remove(&thread_id);
                        this.diffs_failed.remove(&thread_id);
                        this.state.diffs.insert(thread_id, diff);
                    }
                    Err(error) => {
                        if let Some(thread_id) = this.model.selected_thread_id.clone() {
                            this.diffs_loading.remove(&thread_id);
                            this.diffs_failed.insert(thread_id, error.to_string());
                        }
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn load_pulls(&mut self, cx: &mut Context<Self>) {
        if !self.state.pull_requests.is_empty() || self.pulls_loading {
            return;
        }
        let Some(mut client) = self.client.clone() else {
            return;
        };
        self.pulls_loading = true;
        cx.spawn(async move |this, cx| {
            let result = cx
                .background_executor()
                .spawn(async move { client.pull_requests() })
                .await;
            let _ = this.update(cx, |this, cx| {
                this.pulls_loading = false;
                match result {
                    Ok(pulls) => {
                        this.pulls_failed = None;
                        this.state.pull_requests = pulls;
                    }
                    Err(error) => this.pulls_failed = Some(error.to_string()),
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn load_files(&mut self, cx: &mut Context<Self>) {
        let Some(thread_id) = self.model.selected_thread_id.clone() else {
            return;
        };
        if self.state.workspace_files.contains_key(&thread_id)
            || self.files_loading.contains(&thread_id)
        {
            return;
        }
        let Some(mut client) = self.client.clone() else {
            return;
        };
        self.files_loading.insert(thread_id.clone());
        cx.spawn(async move |this, cx| {
            let result = cx
                .background_executor()
                .spawn(async move {
                    let files = client.thread_files(&thread_id)?;
                    Ok::<_, flotilla_client::ClientError>((thread_id, files))
                })
                .await;
            let _ = this.update(cx, |this, cx| {
                match result {
                    Ok((thread_id, files)) => {
                        this.files_loading.remove(&thread_id);
                        this.files_failed.remove(&thread_id);
                        this.state.workspace_files.insert(thread_id, files);
                    }
                    Err(error) => {
                        if let Some(thread_id) = this.model.selected_thread_id.clone() {
                            this.files_loading.remove(&thread_id);
                            this.files_failed.insert(thread_id, error.to_string());
                        }
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn answer_need(&mut self, need: &Need, option_id: String, cx: &mut Context<Self>) {
        self.select_need(need);
        let Some(mut client) = self.client.clone() else {
            self.open_need(need);
            return;
        };
        let target_id = need.target_id.clone();
        let state_target = need.target_id.clone();
        cx.spawn(async move |this, cx| {
            let result = cx
                .background_executor()
                .spawn(async move { client.answer_approval(&target_id, &option_id) })
                .await;
            let _ = this.update(cx, |this, cx| {
                if result.is_ok()
                    && let Some(approval) = this.state.approvals.get_mut(&state_target)
                {
                    approval.state = "answered".into();
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn retry_local_stack(&mut self, cx: &mut Context<Self>) {
        if docker_problem().is_some() {
            cx.notify();
            return;
        }
        let session_file = default_session_file();
        let Some(local) = read_local_install(&local_install_file(&session_file)) else {
            self.model.route = Route::Connect;
            self.connect_error = Some("run `./cursor up` once to create the local install".into());
            cx.notify();
            return;
        };
        if spawn_local_stack(&local, &startup_log_file(&session_file)) {
            let mut client = FlotillaClient::new(local.server_url);
            client.local_token = Some(local.token);
            self.client = None;
            self.startup_client = Some(client);
            self.model.route = Route::Starting;
            self.startup_frame = 0;
            self.startup_animation_started = false;
            self.show_startup_logs = false;
        }
        cx.notify();
    }

    fn inbox_key(&mut self, command: &str, cx: &mut Context<Self>) -> bool {
        if !matches!(self.model.route, Route::Inbox) {
            return false;
        }
        let needs = needs_you(&self.state);
        let Some(need) = needs.get(self.model.focus).cloned() else {
            return true;
        };
        match command {
            "enter" => self.open_need(&need),
            "a" => {
                if need.kind == NeedKind::Approval
                    && let Some(option_id) = need.primary_option_id.clone()
                {
                    self.answer_need(&need, option_id, cx);
                } else {
                    self.open_need(&need);
                }
            }
            "x" => {
                match need.kind {
                    NeedKind::Approval => {
                        if let Some(approval) = self.state.approvals.get_mut(&need.target_id) {
                            approval.state = "dismissed".into();
                        }
                    }
                    NeedKind::Takeover => {
                        self.state.input_requests.remove(&need.thread_id);
                    }
                    NeedKind::Budget => {}
                }
                self.model.focus_count = needs_you(&self.state).len().max(1);
                if self.model.focus >= self.model.focus_count {
                    self.model.focus = self.model.focus_count - 1;
                }
            }
            _ => return false,
        }
        true
    }

    fn load_startup_snapshot(&mut self, cx: &mut Context<Self>) {
        let Some(mut client) = self.startup_client.take() else {
            return;
        };
        self.client = Some(client.clone());
        cx.spawn(async move |this, cx| {
            let result = cx
                .background_executor()
                .spawn(async move {
                    connect_startup_client(&mut client)?;
                    load_snapshot(&mut client)
                })
                .await;
            let _ = this.update(cx, |this, cx| {
                match result {
                    Ok(state) => {
                        this.state = state;
                        this.model.route = Route::Inbox;
                    }
                    Err(ClientError::SessionExpired) => {
                        this.model.route = Route::SessionExpired;
                    }
                    Err(error) => {
                        this.state.offline = true;
                        this.model.route = Route::Connect;
                        this.connect_error = Some(format!("{error}"));
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn answer_approval_direct(
        &mut self,
        approval_id: String,
        option_id: String,
        cx: &mut Context<Self>,
    ) {
        let Some(mut client) = self.client.clone() else {
            if let Some(approval) = self.state.approvals.get_mut(&approval_id) {
                approval.state = format!("answered:{option_id}");
            }
            cx.notify();
            return;
        };
        let state_approval_id = approval_id.clone();
        cx.spawn(async move |this, cx| {
            let result = cx
                .background_executor()
                .spawn(async move { client.answer_approval(&approval_id, &option_id) })
                .await;
            let _ = this.update(cx, |this, cx| {
                if result.is_ok()
                    && let Some(approval) = this.state.approvals.get_mut(&state_approval_id)
                {
                    approval.state = "answered".into();
                    this.model.route = Route::Inbox;
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn answer_approval_value(
        &mut self,
        approval_id: String,
        option_id: String,
        value: f64,
        cx: &mut Context<Self>,
    ) {
        if let Some(mut client) = self.client.clone() {
            let state_approval_id = approval_id.clone();
            let thread_id = self
                .state
                .approvals
                .get(&approval_id)
                .map(|approval| approval.thread_id.clone());
            cx.spawn(async move |this, cx| {
                let result = cx
                    .background_executor()
                    .spawn(async move {
                        let answer =
                            client.answer_approval_with_value(&approval_id, &option_id, value);
                        let refreshed = if answer.is_ok() {
                            thread_id.and_then(|id| client.thread(&id).ok())
                        } else {
                            None
                        };
                        (answer, refreshed)
                    })
                    .await;
                let _ = this.update(cx, |this, cx| {
                    match result {
                        (Ok(_), refreshed) => {
                            if let Some(approval) = this.state.approvals.get_mut(&state_approval_id)
                            {
                                approval.state = "answered".into();
                            }
                            if let Some(thread) = refreshed {
                                this.state.threads.insert(thread.id.clone(), thread);
                            }
                            this.model.route = Route::Inbox;
                        }
                        (Err(error), _) => this.composer_error = Some(error.to_string()),
                    }
                    cx.notify();
                });
            })
            .detach();
        }
    }

    fn open_palette(&mut self, cx: &mut Context<Self>) {
        if self.model.route != Route::Palette {
            self.palette_return_route = Some(self.model.route);
            self.model.route = Route::Palette;
        }
        cx.notify();
    }

    fn close_palette(&mut self, cx: &mut Context<Self>) {
        self.model.route = self.palette_return_route.take().unwrap_or(Route::Inbox);
        self.palette_input.clear();
        cx.notify();
    }

    fn run_palette_command(&mut self, command: PaletteCommand, cx: &mut Context<Self>) {
        let return_route = self.palette_return_route.take().unwrap_or(Route::Inbox);
        self.palette_input.clear();
        match command {
            PaletteCommand::NewThread => self.model.route = Route::NewThread,
            PaletteCommand::OpenInbox => self.model.route = Route::Inbox,
            PaletteCommand::ToggleContextPane => {
                self.context_visible = !self.context_visible;
                self.model.route = return_route;
            }
            PaletteCommand::OpenSettings => self.model.route = Route::Settings,
            PaletteCommand::TakeComputer => self.model.route = Route::Computer,
        }
        cx.notify();
    }

    fn workspace_thread_id(&self) -> Option<String> {
        if self.model.route == Route::Captain {
            return self.model.selected_captain_id.clone();
        }
        self.model
            .selected_thread_id
            .clone()
            .or_else(|| self.state.threads.keys().next().cloned())
    }

    fn load_selected_thread_events(&mut self, cx: &mut Context<Self>) {
        if !matches!(self.model.route, Route::Thread | Route::Captain) {
            return;
        }
        let Some(thread_id) = self.workspace_thread_id() else {
            return;
        };
        if self.state.events.contains_key(&thread_id)
            || self.events_loading.contains(&thread_id)
            || self.events_failed.contains(&thread_id)
        {
            return;
        }
        let Some(mut client) = self.client.clone() else {
            return;
        };
        self.events_loading.insert(thread_id.clone());
        cx.spawn(async move |this, cx| {
            let fetch_thread_id = thread_id.clone();
            let result = cx
                .background_executor()
                .spawn(async move { client.thread_messages(&fetch_thread_id) })
                .await;
            let _ = this.update(cx, |this, cx| {
                this.events_loading.remove(&thread_id);
                match result {
                    Ok(events) => {
                        this.events_failed.remove(&thread_id);
                        this.state.events.insert(thread_id.clone(), events);
                    }
                    Err(_) => {
                        this.events_failed.insert(thread_id.clone());
                    }
                }
                cx.notify();
            });
        })
        .detach();
    }

    fn palette_view(&self, cx: &mut Context<Self>) -> Div {
        let commands = palette_match(&self.palette_input);
        let input = div()
            .id("palette-input")
            .role(gpui::accesskit::Role::TextInput)
            .aria_label("Command palette search")
            .track_focus(&self.palette_focus)
            .flex()
            .items_center()
            .h(px(40.0))
            .px_3()
            .rounded(px(tokens::RADIUS_CONTROL))
            .bg(rgb(tokens::BG_INPUT))
            .border_1()
            .border_color(rgb(tokens::LINE))
            .on_click(cx.listener(|this, _, window, cx| {
                let focus = this.palette_focus.clone();
                window.focus(&focus, cx);
                cx.notify();
            }))
            .on_key_down(
                cx.listener(|this, event: &gpui::KeyDownEvent, _window, cx| {
                    let key = event.keystroke.key.as_str();
                    if key == "escape" {
                        this.close_palette(cx);
                        return;
                    }
                    if key == "backspace" {
                        this.palette_input.pop();
                    } else if key == "enter" {
                        if let Some(command) = palette_match(&this.palette_input).first().cloned() {
                            this.run_palette_command(command, cx);
                        }
                    } else if let Some(text) = event.keystroke.key_char.as_ref()
                        && !event.keystroke.modifiers.control
                        && !event.keystroke.modifiers.platform
                    {
                        this.palette_input.push_str(text);
                    }
                    cx.notify();
                }),
            )
            .text_color(rgb(if self.palette_input.is_empty() {
                tokens::TEXT_3
            } else {
                tokens::TEXT_1
            }))
            .child(if self.palette_input.is_empty() {
                SharedString::from("Type a command…")
            } else {
                SharedString::from(self.palette_input.clone())
            });
        let mut rows = div().flex().flex_col().gap_1();
        for (index, command) in commands.iter().enumerate() {
            let label = palette_label(command);
            let command = command.clone();
            rows = rows.child(
                div()
                    .id(format!("palette-command-{index}"))
                    .role(gpui::accesskit::Role::Button)
                    .aria_label(label)
                    .flex()
                    .items_center()
                    .h(px(tokens::ROW_HEIGHT))
                    .px_3()
                    .rounded(px(tokens::RADIUS_CONTROL))
                    .cursor_pointer()
                    .when(index == 0, |x| x.bg(rgb(tokens::BG_HOVER)))
                    .hover(|s| s.bg(rgb(tokens::BG_HOVER)))
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.run_palette_command(command.clone(), cx);
                    }))
                    .child(text(label, tokens::TEXT_1)),
            );
        }
        div().flex().justify_center().pt_16().w_full().child(
            card()
                .flex()
                .flex_col()
                .gap_2()
                .p_2()
                .w(px(560.0))
                .bg(rgb(tokens::BG_RAISED))
                .border_color(rgb(tokens::LINE_STRONG))
                .shadow_lg()
                .child(input)
                .child(rows),
        )
    }

    fn selected_machine(&self) -> Option<&flotilla_protocol::MachinePickerItem> {
        if self.state.machine_options.is_empty() {
            return None;
        }
        Some(&self.state.machine_options[self.composer_machine % self.state.machine_options.len()])
    }

    fn selected_project(&self) -> Option<&flotilla_protocol::Project> {
        if self.composer_project == 0 || self.state.projects.is_empty() {
            return None;
        }
        self.state
            .projects
            .values()
            .nth((self.composer_project - 1) % self.state.projects.len())
    }

    fn model_picker_panel(&self, cx: &mut Context<Self>) -> Div {
        let query = self.model_picker_query.to_lowercase();
        let model_count = self.state.model_options.len();
        let selected_index = if model_count == 0 {
            0
        } else {
            self.composer_model % model_count
        };
        let mut adapters = Vec::new();
        for item in &self.state.model_options {
            if !adapters.contains(&item.adapter) {
                adapters.push(item.adapter.clone());
            }
        }
        let visible: Vec<(usize, &flotilla_protocol::ModelPickerItem)> = self
            .state
            .model_options
            .iter()
            .enumerate()
            .filter(|(_, item)| {
                self.model_picker_adapter
                    .as_ref()
                    .is_none_or(|adapter| adapter == &item.adapter)
            })
            .filter(|(_, item)| {
                query.is_empty()
                    || item.display_name.to_lowercase().contains(&query)
                    || item.model.to_lowercase().contains(&query)
                    || item.adapter.to_lowercase().contains(&query)
            })
            .collect();

        let mut rail = div().flex_none().w(px(34.0)).flex().flex_col().gap_1();
        for adapter in adapters {
            let letter = model_vendor_glyph(&adapter);
            let active = self.model_picker_adapter.as_ref() == Some(&adapter);
            let adapter_click = adapter.clone();
            rail = rail.child(
                div()
                    .id(format!("model-rail-{adapter}"))
                    .cursor_pointer()
                    .w(px(28.0))
                    .h(px(28.0))
                    .rounded(px(8.0))
                    .bg(rgb(if active {
                        captain_swatches(&adapter)
                    } else {
                        tokens::BG_INPUT
                    }))
                    .flex()
                    .items_center()
                    .justify_center()
                    .text_size(px(10.0))
                    .font_weight(FontWeight::SEMIBOLD)
                    .text_color(rgb(if active {
                        tokens::TEXT_HI
                    } else {
                        tokens::TEXT_2
                    }))
                    .child(letter)
                    .on_click(cx.listener(move |this, _, _, cx| {
                        if this.model_picker_adapter.as_ref() == Some(&adapter_click) {
                            this.model_picker_adapter = None;
                        } else {
                            this.model_picker_adapter = Some(adapter_click.clone());
                        }
                        cx.notify();
                    })),
            );
        }

        let search = div()
            .id("model-picker-search")
            .role(gpui::accesskit::Role::TextInput)
            .aria_label("Search models")
            .track_focus(&self.model_picker_focus)
            .h(px(34.0))
            .px_3()
            .rounded(px(8.0))
            .bg(rgb(tokens::BG_INPUT))
            .flex()
            .items_center()
            .text_color(rgb(if self.model_picker_query.is_empty() {
                tokens::TEXT_3
            } else {
                tokens::TEXT_1
            }))
            .child(if self.model_picker_query.is_empty() {
                SharedString::from("Search models")
            } else {
                SharedString::from(self.model_picker_query.clone())
            })
            .on_click(cx.listener(|this, _, window, cx| {
                let focus = this.model_picker_focus.clone();
                window.focus(&focus, cx);
                cx.notify();
            }))
            .on_key_down(
                cx.listener(|this, event: &gpui::KeyDownEvent, _window, cx| {
                    let key = event.keystroke.key.as_str();
                    if key == "escape" {
                        this.model_picker_open = false;
                    } else if key == "backspace" {
                        this.model_picker_query.pop();
                    } else if key == "enter" {
                        let query = this.model_picker_query.to_lowercase();
                        let first = this
                            .state
                            .model_options
                            .iter()
                            .enumerate()
                            .filter(|(_, item)| {
                                this.model_picker_adapter
                                    .as_ref()
                                    .is_none_or(|adapter| adapter == &item.adapter)
                            })
                            .filter(|(_, item)| {
                                query.is_empty()
                                    || item.display_name.to_lowercase().contains(&query)
                                    || item.model.to_lowercase().contains(&query)
                                    || item.adapter.to_lowercase().contains(&query)
                            })
                            .map(|(index, _)| index)
                            .next();
                        if let Some(index) = first {
                            this.composer_model = index;
                            this.model_picker_open = false;
                        }
                    } else if let Some(text) = event.keystroke.key_char.as_ref() {
                        this.model_picker_query.push_str(text);
                    }
                    cx.notify();
                }),
            );

        let mut rows = div().flex().flex_col().gap(px(2.0));
        if visible.is_empty() {
            rows = rows.child(
                div()
                    .px_3()
                    .py_4()
                    .text_size(px(tokens::TEXT_SMALL))
                    .text_color(rgb(tokens::TEXT_3))
                    .child(if self.state.model_options.is_empty() {
                        "Connect an agent to choose models"
                    } else {
                        "No models match"
                    }),
            );
        }
        for (index, item) in visible.into_iter().take(8) {
            let selected = index == selected_index;
            let letter = model_vendor_glyph(&item.adapter);
            let effort = item
                .efforts
                .iter()
                .find(|effort| effort.as_str() == "medium")
                .or_else(|| item.efforts.first())
                .cloned()
                .unwrap_or_else(|| "default".into());
            rows = rows.child(
                div()
                    .id(format!("model-option-{index}"))
                    .cursor_pointer()
                    .flex()
                    .items_center()
                    .gap_2()
                    .h(px(34.0))
                    .px_2()
                    .rounded(px(8.0))
                    .bg(rgb(if selected {
                        tokens::BG_ACTIVE
                    } else {
                        tokens::BG_SURFACE_2
                    }))
                    .hover(|s| s.bg(rgb(tokens::BG_HOVER)))
                    .child(
                        div()
                            .flex_none()
                            .w(px(18.0))
                            .h(px(18.0))
                            .rounded_full()
                            .bg(rgb(captain_swatches(&item.adapter)))
                            .flex()
                            .items_center()
                            .justify_center()
                            .text_size(px(9.0))
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(rgb(tokens::TEXT_HI))
                            .child(letter),
                    )
                    .child(
                        div()
                            .flex_1()
                            .min_w_0()
                            .whitespace_nowrap()
                            .text_ellipsis()
                            .text_color(rgb(tokens::TEXT_1))
                            .child(item.display_name.clone()),
                    )
                    .child(
                        div()
                            .text_size(px(tokens::TEXT_SMALL))
                            .text_color(rgb(tokens::TEXT_3))
                            .child(effort),
                    )
                    .when(selected, |x| {
                        x.child(div().flex_none().text_color(rgb(tokens::TEXT_1)).child("✓"))
                    })
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.composer_model = index;
                        this.model_picker_open = false;
                        cx.notify();
                    })),
            );
        }

        div()
            .rounded(px(12.0))
            .bg(rgb(tokens::BG_SURFACE_2))
            .border_1()
            .border_color(rgb(tokens::LINE_FAINT))
            .p_2()
            .flex()
            .gap_2()
            .child(rail)
            .child(
                div()
                    .flex_1()
                    .min_w_0()
                    .flex()
                    .flex_col()
                    .gap_2()
                    .child(search)
                    .child(rows),
            )
    }

    fn interactive_composer(&self, compact: bool, cx: &mut Context<Self>) -> Div {
        let draft = parse_composer(&self.composer_input);
        let effort = ["low", "medium", "high"][self.composer_effort];
        let model_choice = if self.state.model_options.is_empty() {
            None
        } else {
            Some(&self.state.model_options[self.composer_model % self.state.model_options.len()])
        };
        let model_label = model_choice
            .map(|x| x.display_name.as_str())
            .unwrap_or(draft.model.as_str());
        let model_glyph = model_choice
            .map(|x| model_vendor_glyph(&x.adapter))
            .unwrap_or_else(|| "M".into());
        let effort_label = format!(
            "{}{} ▾",
            effort.chars().next().unwrap_or('m').to_ascii_uppercase(),
            &effort[1..]
        );
        let input = div()
            .id("composer-input")
            .role(gpui::accesskit::Role::TextInput)
            .aria_label("Composer message")
            .track_focus(&self.composer_focus)
            .px_1()
            .py_2()
            .min_h(px(54.0))
            .rounded(px(tokens::RADIUS_CONTROL))
            .on_click(cx.listener(|this, _, window, cx| {
                let focus = this.composer_focus.clone();
                window.focus(&focus, cx);
                cx.notify();
            }))
            .on_key_down(
                cx.listener(|this, event: &gpui::KeyDownEvent, _window, cx| {
                    let key = event.keystroke.key.as_str();
                    let command =
                        event.keystroke.modifiers.control || event.keystroke.modifiers.platform;
                    if key == "backspace" {
                        this.composer_input.pop();
                    } else if key == "enter" {
                        if event.keystroke.modifiers.shift {
                            this.composer_input.push('\n');
                        } else {
                            this.submit_composer(cx);
                        }
                    } else if key == "v" && command {
                        if let Some(item) = cx.read_from_clipboard() {
                            for entry in item.entries {
                                match entry {
                                    gpui::ClipboardEntry::String(text) => {
                                        this.composer_input.push_str(&text.text)
                                    }
                                    gpui::ClipboardEntry::Image(_) => {
                                        this.composer_images += 1;
                                        this.composer_input.push_str(" [image]");
                                    }
                                    gpui::ClipboardEntry::ExternalPaths(paths) => {
                                        for path in &paths.0 {
                                            this.composer_input
                                                .push_str(&format!(" @{}", path.display()));
                                        }
                                    }
                                }
                            }
                        }
                    } else if let Some(text) = event.keystroke.key_char.as_ref()
                        && !command
                    {
                        this.composer_input.push_str(text);
                    }
                    cx.notify();
                }),
            )
            .text_color(rgb(if self.composer_input.is_empty() {
                tokens::TEXT_3
            } else {
                tokens::TEXT_1
            }))
            .child(if self.composer_input.is_empty() {
                SharedString::from(
                    if self.composer_target_captain && self.model.route == Route::NewThread {
                        "Describe this captain's purpose…"
                    } else {
                        "Message or describe the outcome…"
                    },
                )
            } else {
                SharedString::from(self.composer_input.clone())
            });
        let strip = div()
            .flex()
            .when(compact, |x| x.flex_col().items_start().gap_2())
            .when(!compact, |x| x.items_center().justify_between())
            .text_size(px(tokens::TEXT_SMALL))
            .child(
                div()
                    .flex()
                    .flex_wrap()
                    .items_center()
                    .gap_2()
                    .child(
                        div()
                            .flex_none()
                            .w(px(24.0))
                            .h(px(24.0))
                            .rounded_full()
                            .bg(rgb(tokens::BG_SURFACE_1))
                            .border_1()
                            .border_color(rgb(tokens::LINE_FAINT))
                            .flex()
                            .items_center()
                            .justify_center()
                            .text_color(rgb(tokens::TEXT_2))
                            .child("+"),
                    )
                    .child(
                        div()
                            .id("composer-plan")
                            .role(gpui::accesskit::Role::Button)
                            .aria_label("Toggle plan mode")
                            .cursor_pointer()
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.composer_plan = !this.composer_plan;
                                cx.notify();
                            }))
                            .child(composer_pill(
                                "Plan",
                                None,
                                self.composer_plan
                                    || draft.plan
                                    || draft.command.as_deref() == Some("plan"),
                            )),
                    )
                    .when(self.model.route == Route::NewThread, |x| {
                        x.child(
                            div()
                                .id("composer-target")
                                .role(gpui::accesskit::Role::Button)
                                .aria_label("Choose thread or captain")
                                .cursor_pointer()
                                .on_click(cx.listener(|this, _, _, cx| {
                                    this.composer_target_captain = !this.composer_target_captain;
                                    cx.notify();
                                }))
                                .child(composer_pill(
                                    if self.composer_target_captain {
                                        "captain ▾"
                                    } else {
                                        "thread ▾"
                                    },
                                    None,
                                    self.composer_target_captain,
                                )),
                        )
                    })
                    .when(self.model.route == Route::NewThread, |x| {
                        let project_label = self
                            .selected_project()
                            .map(|project| format!("{} ▾", project.name))
                            .unwrap_or_else(|| "no project ▾".into());
                        x.child(
                            div()
                                .id("composer-project")
                                .role(gpui::accesskit::Role::Button)
                                .aria_label("Choose project")
                                .cursor_pointer()
                                .on_click(cx.listener(|this, _, _, cx| {
                                    if !this.state.projects.is_empty() {
                                        this.composer_project = (this.composer_project + 1)
                                            % (this.state.projects.len() + 1);
                                    }
                                    cx.notify();
                                }))
                                .child(composer_pill(project_label, None, false)),
                        )
                    })
                    .child(
                        div()
                            .id("composer-environment")
                            .role(gpui::accesskit::Role::Button)
                            .aria_label("Choose run environment")
                            .cursor_pointer()
                            .on_click(cx.listener(|this, _, _, cx| {
                                if !this.state.machine_options.is_empty() {
                                    this.composer_machine = (this.composer_machine + 1)
                                        % this.state.machine_options.len();
                                }
                                cx.notify();
                            }))
                            .child(composer_pill(
                                format!(
                                    "{} ▾",
                                    self.selected_machine()
                                        .map(|machine| machine.label.as_str())
                                        .unwrap_or("server default")
                                ),
                                None,
                                false,
                            )),
                    )
                    .when(!self.state.model_options.is_empty(), |x| {
                        x.child(
                            div()
                                .id("composer-model")
                                .role(gpui::accesskit::Role::Button)
                                .aria_label("Choose model")
                                .cursor_pointer()
                                .on_click(cx.listener(|this, _, window, cx| {
                                    this.model_picker_open = !this.model_picker_open;
                                    if this.model_picker_open {
                                        let focus = this.model_picker_focus.clone();
                                        window.focus(&focus, cx);
                                    }
                                    cx.notify();
                                }))
                                .child(composer_pill(
                                    format!("{model_label} ▾"),
                                    Some(model_glyph),
                                    self.model_picker_open,
                                )),
                        )
                    })
                    .child(
                        div()
                            .id("composer-effort")
                            .role(gpui::accesskit::Role::Button)
                            .aria_label("Choose effort")
                            .cursor_pointer()
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.composer_effort = (this.composer_effort + 1) % 3;
                                cx.notify();
                            }))
                            .child(composer_pill(effort_label, None, false)),
                    ),
            )
            .child(
                div()
                    .flex()
                    .items_center()
                    .gap_2()
                    .when(self.composer_images > 0, |x| {
                        x.child(faint(format!("{} image", self.composer_images)))
                    })
                    .child(
                        div()
                            .id("composer-send")
                            .role(gpui::accesskit::Role::Button)
                            .aria_label("Send message")
                            .cursor_pointer()
                            .w(px(28.0))
                            .h(px(28.0))
                            .rounded_full()
                            .bg(rgb(tokens::ACCENT))
                            .flex()
                            .items_center()
                            .justify_center()
                            .font_weight(FontWeight::SEMIBOLD)
                            .text_color(rgb(tokens::PRIMARY_TEXT))
                            .child("↑")
                            .on_click(cx.listener(|this, _, _, cx| {
                                this.submit_composer(cx);
                            })),
                    ),
            );
        let mut out = div()
            .flex()
            .flex_col()
            .gap_2()
            .w_full()
            .border_t_1()
            .border_color(rgb(tokens::LINE))
            .bg(gpui::rgba(0x131313d9))
            .px_6()
            .py_3()
            .child(input);
        if self.model_picker_open {
            out = out.child(self.model_picker_panel(cx));
        }
        out = out.child(strip);
        if let Some(error) = &self.composer_error {
            out = out.child(muted(format!("Composer error: {error}")));
        }
        out
    }

    fn submit_composer(&mut self, cx: &mut Context<Self>) {
        let mut draft = parse_composer(&self.composer_input);
        if self.composer_plan {
            draft.plan = true;
        }
        draft.effort = ["low", "medium", "high"][self.composer_effort].into();
        draft.access = ["cloud", "local", "isolated"][self.composer_access].into();
        let selected_model = if self.state.model_options.is_empty() {
            None
        } else {
            Some(
                self.state.model_options[self.composer_model % self.state.model_options.len()]
                    .clone(),
            )
        };
        if let Some(model) = &selected_model {
            draft.model = model.model.clone();
        }
        if draft.text.trim().is_empty() && draft.command.is_none() {
            return;
        }
        let prompt = draft.text.clone();
        let raw_input = self.composer_input.clone();
        let mut input = std::mem::take(&mut self.composer_input);
        let trimmed = input.trim_start();
        let first_word = trimmed.split_whitespace().next().unwrap_or("");
        let explicit_command = matches!(
            first_word,
            "/plan" | "/btw" | "/side" | "/fork" | "/fork-summary" | "/wait" | "/continue"
        );
        if (self.composer_plan || draft.plan) && !explicit_command {
            input = format!("/plan {}", trimmed);
        }
        self.composer_images = 0;
        self.composer_error = None;
        let budget_hit = self
            .model
            .selected_thread_id
            .as_ref()
            .and_then(|id| self.state.threads.get(id))
            .and_then(|thread| Some((thread.spent.as_ref()?.usd, thread.budget.as_ref()?.max_usd?)))
            .is_some_and(|(spent, cap)| spent >= cap);
        if budget_hit && self.model.route == Route::Thread {
            self.composer_error =
                Some("Budget cap reached; raise the cap or stop the thread".into());
            self.composer_input = raw_input;
            cx.notify();
            return;
        }
        let project_id = if self.model.route == Route::NewThread {
            self.selected_project().map(|project| project.id.clone())
        } else {
            None
        };
        let device_id = if self.model.route == Route::NewThread {
            self.selected_machine()
                .and_then(|machine| (machine.kind == "device").then(|| machine.id.clone()))
        } else {
            None
        };
        let captain_mode = self.composer_target_captain && self.model.route == Route::NewThread;
        if let Some(mut client) = self.client.clone() {
            let route = self.model.route;
            let selected = if route == Route::Captain {
                self.model.selected_captain_id.clone()
            } else {
                self.model.selected_thread_id.clone()
            }
            .or_else(|| self.state.threads.keys().next().cloned());
            let refresh_thread_id = selected.clone();
            cx.spawn(async move |this, cx| {
                let result = cx
                    .background_executor()
                    .spawn(async move {
                        if captain_mode {
                            let title = prompt
                                .lines()
                                .next()
                                .unwrap_or("New captain")
                                .chars()
                                .take(48)
                                .collect::<String>();
                            client
                                .create_captain(&title, &input)
                                .map(|captain| (None, Some(captain)))
                        } else if route == Route::NewThread || selected.is_none() {
                            client
                                .create_thread(
                                    &prompt,
                                    &input,
                                    selected_model.as_ref(),
                                    selected_model.as_ref().and_then(|model| {
                                        if model.efforts.is_empty() {
                                            None
                                        } else if model.efforts.iter().any(|x| x == &draft.effort) {
                                            Some(draft.effort.as_str())
                                        } else {
                                            model.efforts.first().map(String::as_str)
                                        }
                                    }),
                                    project_id.as_deref(),
                                    device_id.as_deref(),
                                )
                                .map(|thread| (Some(thread), None))
                        } else {
                            if let Some(thread_id) = selected {
                                client.message_thread(
                                    &thread_id,
                                    &input,
                                    if draft.command.is_some() {
                                        "steer"
                                    } else {
                                        "queue"
                                    },
                                )?;
                            }
                            Ok((None, None))
                        }
                    })
                    .await;
                let _ = this.update(cx, |this, cx| {
                    match result {
                        Ok((Some(thread), None)) => {
                            this.model.selected_thread_id = Some(thread.id.clone());
                            this.state.threads.insert(thread.id.clone(), thread);
                            this.model.route = Route::Thread;
                        }
                        Ok((None, Some(captain))) => {
                            this.composer_target_captain = false;
                            this.model.selected_captain_id = Some(captain.id.clone());
                            this.model.selected_thread_id = Some(captain.id.clone());
                            this.state.captains.insert(captain.id.clone(), captain);
                            this.model.route = Route::Captain;
                        }
                        Ok((Some(_), Some(_))) => unreachable!("submit returns one object kind"),
                        Ok((None, None)) => {
                            if let Some(thread_id) = &refresh_thread_id {
                                this.state.events.remove(thread_id);
                                this.events_failed.remove(thread_id);
                            }
                        }
                        Err(error) => {
                            this.composer_error = Some(error.to_string());
                            this.composer_input = raw_input.clone();
                        }
                    }
                    cx.notify();
                });
            })
            .detach();
        } else if self.model.route == Route::NewThread {
            self.composer_error =
                Some("not connected to a fleet; the thread was not created".into());
            self.composer_input = raw_input;
        }
    }

    fn start_view(&self, compact: bool, cx: &mut Context<Self>) -> Div {
        let mut out = div()
            .flex()
            .flex_col()
            .items_center()
            .justify_center()
            .gap(if compact { px(12.0) } else { px(24.0) })
            .size_full()
            .p(if compact { px(16.0) } else { px(32.0) });
        out = if compact {
            out.child(title("new thread"))
        } else {
            out.child(hero("what should the fleet do?"))
        };
        out.child(
            div()
                .w_full()
                .max_w(px(720.0))
                .flex()
                .flex_col()
                .gap_2()
                .when(!compact, |x| {
                    x.child(div().flex().justify_end().child(faint(
                        "Ctrl+Enter launches · click project/model/environment to change",
                    )))
                })
                .child(self.interactive_composer(compact, cx)),
        )
    }

    /// Compact textual presence from real data only: needs-you, running, waiting counts.
    fn workspace_presence_line(&self) -> Option<String> {
        let captain = if self.model.route == Route::Captain {
            self.model
                .selected_captain_id
                .as_ref()
                .and_then(|id| self.state.captains.get(id))
                .or_else(|| self.state.captains.values().next())
        } else {
            self.workspace_thread_id().and_then(|tid| {
                self.state.threads.get(&tid).and_then(|thread| {
                    self.state.captains.get(&tid).or_else(|| {
                        thread
                            .crew_of
                            .as_ref()
                            .and_then(|cid| self.state.captains.get(cid))
                    })
                })
            })
        }?;
        let crew = crew_for(&self.state, &captain.id);
        let needs = needs_you(&self.state)
            .iter()
            .filter(|n| n.thread_id == captain.id || crew.iter().any(|t| t.id == n.thread_id))
            .count();
        let running = crew.iter().filter(|t| matches!(t.status.as_str(), "running" | "working" | "active")).count();
        let waiting = crew.iter().filter(|t| matches!(t.status.as_str(), "waiting" | "needs" | "blocked" | "queued" | "pending")).count();
        let mut parts = Vec::new();
        if running > 0 {
            parts.push(format!("{running} running"));
        }
        if waiting > 0 {
            parts.push(format!("{waiting} waiting"));
        }
        if needs > 0 {
            parts.push(format!("{needs} need{}", if needs == 1 { "s" } else { "" }));
        }
        if parts.is_empty() {
            return None;
        }
        Some(parts.join(" · "))
    }

    fn workspace_face(&self) -> Option<(String, logic::FaceState)> {
        let captain = if self.model.route == Route::Captain {
            self.model
                .selected_captain_id
                .as_ref()
                .and_then(|id| self.state.captains.get(id))
                .or_else(|| self.state.captains.values().next())
        } else {
            self.workspace_thread_id().and_then(|tid| {
                self.state.threads.get(&tid).and_then(|thread| {
                    self.state.captains.get(&tid).or_else(|| {
                        thread
                            .crew_of
                            .as_ref()
                            .and_then(|cid| self.state.captains.get(cid))
                    })
                })
            })
        }?;
        let crew = crew_for(&self.state, &captain.id);
        let crew_statuses: Vec<&str> = crew.iter().map(|t| t.status.as_str()).collect();
        let needs = needs_you(&self.state)
            .iter()
            .any(|n| n.thread_id == captain.id || crew.iter().any(|t| t.id == n.thread_id));
        Some((
            captain.face.clone().unwrap_or_else(|| captain.id.clone()),
            logic::face_state(captain.status.as_deref(), &crew_statuses, needs, false),
        ))
    }

    fn workspace_heading(&self) -> Option<SharedString> {
        if self.model.route == Route::Captain {
            return self
                .model
                .selected_captain_id
                .as_ref()
                .and_then(|id| self.state.captains.get(id))
                .or_else(|| self.state.captains.values().next())
                .map(|x| x.title.clone().into());
        }
        self.workspace_thread_id()
            .and_then(|id| self.state.threads.get(&id).map(|x| x.title.clone().into()))
    }

    fn thread_workspace_view(
        &mut self,
        compact: bool,
        show_overview: bool,
        cx: &mut Context<Self>,
    ) -> Div {
        let workspace_thread_id = self.workspace_thread_id();
        let transcript_loading = workspace_thread_id
            .as_ref()
            .is_some_and(|id| self.events_loading.contains(id));
        let transcript_failed = workspace_thread_id
            .as_ref()
            .is_some_and(|id| self.events_failed.contains(id));
        if self.transcript_scroll_thread != workspace_thread_id {
            self.transcript_scroll = ScrollHandle::new();
            self.transcript_scroll_thread = workspace_thread_id.clone();
            self.transcript_scroll.scroll_to_bottom();
        }
        div()
            .flex()
            .flex_1()
            .min_h_0()
            .min_w_0()
            .w_full()
            .child(
                div()
                    .flex()
                    .flex_col()
                    .flex_1()
                    .min_h_0()
                    .min_w_0()
                    .when_some(self.workspace_heading(), |x, heading| {
                        let thread = workspace_thread_id
                            .as_ref()
                            .and_then(|id| self.state.threads.get(id));
                        let spent = thread
                            .and_then(|thread| thread.spent.as_ref())
                            .map(|spent| micro_usd_to_usd(spent.usd))
                            .unwrap_or(0.0);
                        let cap = thread
                            .and_then(|thread| thread.budget.as_ref())
                            .and_then(|budget| budget.max_usd)
                            .map(micro_usd_to_usd)
                            .unwrap_or(0.0);
                        x.child(
                            div().flex().flex_col().gap_2().px_6().pt_4().child(
                                div()
                                    .flex()
                                    .w_full()
                                    .items_center()
                                    .justify_between()
                                    .child(
                                        div()
                                            .flex()
                                            .items_center()
                                            .gap_2()
                                            .when_some(self.workspace_face(), |x, (seed, state)| {
                                                x.child(captain_face(
                                                    &seed,
                                                    state,
                                                    20.0,
                                                    if cx.reduce_motion() {
                                                        0
                                                    } else {
                                                        self.anim_frame
                                                    },
                                                ))
                                            })
                                            .child(
                                                div()
                                                    .text_size(px(tokens::TEXT_TITLE))
                                                    .font_weight(FontWeight::SEMIBOLD)
                                                    .text_color(rgb(tokens::TEXT_1))
                                                    .child(heading),
                                            ),
                                    )
                                    .child(
                                        div()
                                            .flex()
                                            .items_center()
                                            .gap_3()
                                            .when_some(
                                                self.workspace_presence_line(),
                                                |x, line| {
                                                    x.child(
                                                        div()
                                                            .text_size(px(tokens::TEXT_SMALL))
                                                            .text_color(rgb(tokens::TEXT_3))
                                                            .child(line),
                                                    )
                                                },
                                            )
                                            .child(cost_instrument(spent, cap)),
                                    ),
                            ),
                        )
                    })
                    .child(transcript_screen(
                        &self.state,
                        workspace_thread_id.as_deref(),
                        transcript_loading,
                        transcript_failed,
                        &self.transcript_scroll,
                        cx,
                    ))
                    .child(self.interactive_composer(compact, cx)),
            )
            .when(self.context_visible && show_overview, |x| {
                x.child(context_pane(
                    &self.state,
                    self.model.selected_captain_id.as_deref(),
                    cx,
                ))
            })
    }

    fn focus_for(&self, field: ConnectField) -> &FocusHandle {
        match field {
            ConnectField::Server => &self.server_focus,
            ConnectField::Email => &self.email_focus,
            ConnectField::Password => &self.password_focus,
        }
    }

    fn value_mut(&mut self, field: ConnectField) -> &mut String {
        match field {
            ConnectField::Server => &mut self.connect_server,
            ConnectField::Email => &mut self.connect_email,
            ConnectField::Password => &mut self.connect_password,
        }
    }

    fn value(&self, field: ConnectField) -> &str {
        match field {
            ConnectField::Server => &self.connect_server,
            ConnectField::Email => &self.connect_email,
            ConnectField::Password => &self.connect_password,
        }
    }

    fn connect_input(
        &self,
        id: &'static str,
        placeholder: &'static str,
        field: ConnectField,
        cx: &mut Context<Self>,
    ) -> Stateful<Div> {
        let focus = self.focus_for(field).clone();
        let raw = self.value(field);
        let shown = if field == ConnectField::Password && !raw.is_empty() {
            "•".repeat(raw.len())
        } else {
            raw.to_string()
        };
        div()
            .flex()
            .items_center()
            .h(px(36.0))
            .px_3()
            .rounded(px(tokens::RADIUS_CONTROL))
            .bg(rgb(tokens::BG_INPUT))
            .border_1()
            .border_color(rgb(tokens::LINE))
            .hover(|s| s.border_color(rgb(tokens::LINE_STRONG)))
            .focus(|s| s.border_color(rgb(tokens::TEXT_3)))
            .text_color(rgb(if raw.is_empty() {
                tokens::TEXT_3
            } else {
                tokens::TEXT_1
            }))
            .child(if shown.is_empty() {
                SharedString::from(placeholder)
            } else {
                SharedString::from(shown)
            })
            .id(id)
            .track_focus(&focus)
            .on_click(cx.listener(move |this, _, window, cx| {
                let focus = this.focus_for(field).clone();
                window.focus(&focus, cx);
            }))
            .on_key_down(
                cx.listener(move |this, event: &gpui::KeyDownEvent, window, cx| {
                    let key = event.keystroke.key.as_str();
                    let command =
                        event.keystroke.modifiers.control || event.keystroke.modifiers.platform;
                    match key {
                        "backspace" => {
                            this.value_mut(field).pop();
                        }
                        "tab" => {
                            let next = match field {
                                ConnectField::Server => ConnectField::Email,
                                ConnectField::Email => ConnectField::Password,
                                ConnectField::Password => ConnectField::Server,
                            };
                            let focus = this.focus_for(next).clone();
                            window.focus(&focus, cx);
                        }
                        "enter" => this.submit_connect(cx),
                        "v" if command => {
                            if let Some(text) =
                                cx.read_from_clipboard().and_then(|item| item.text())
                            {
                                this.value_mut(field).push_str(&text.replace('\n', " "));
                            }
                        }
                        _ if !command => {
                            if let Some(text) = &event.keystroke.key_char {
                                this.value_mut(field).push_str(text);
                            }
                        }
                        _ => {}
                    }
                    cx.notify();
                }),
            )
    }

    fn connect_view(&self, expired: bool, cx: &mut Context<Self>) -> Div {
        let mut body = card()
            .flex()
            .flex_col()
            .gap_2()
            .w(px(400.0))
            .p_6()
            .child(div().pb_2().child(title(if expired {
                "Session expired"
            } else {
                "Connect to Cursor"
            })))
            .child(field_label("Server"))
            .child(self.connect_input(
                "connect-server",
                "https://cursor.local",
                ConnectField::Server,
                cx,
            ))
            .child(div().pt_1().child(field_label("Email")))
            .child(self.connect_input("connect-email", "you@example.com", ConnectField::Email, cx))
            .child(div().pt_1().child(field_label("Password")))
            .child(self.connect_input("connect-password", "password", ConnectField::Password, cx))
            .child(div().h(px(6.0)))
            .child(
                primary_button(if self.connecting {
                    "Connecting…"
                } else {
                    "Connect"
                })
                .id("connect-submit")
                .on_click(cx.listener(|this, _, _, cx| {
                    this.submit_connect(cx);
                })),
            );
        if let Some(error) = &self.connect_error {
            body = body.child(muted(error.clone()));
        }
        div()
            .flex()
            .justify_center()
            .items_start()
            .pt_16()
            .size_full()
            .child(body)
    }

    fn submit_connect(&mut self, cx: &mut Context<Self>) {
        if self.connecting
            || self.connect_server.trim().is_empty()
            || self.connect_email.trim().is_empty()
        {
            return;
        }
        self.connecting = true;
        self.connect_error = None;
        let server = self.connect_server.trim().trim_end_matches('/').to_string();
        if insecure_remote_http(&server) {
            self.connecting = false;
            self.connect_error =
                Some("use https:// for remote servers; http:// is localhost-only".into());
            cx.notify();
            return;
        }
        let email = self.connect_email.trim().to_string();
        let password = std::mem::take(&mut self.connect_password);
        cx.spawn(async move |this, cx| {
            let result = cx
                .background_executor()
                .spawn(async move {
                    let mut client = FlotillaClient::new(server);
                    client.login(&email, &password)?;
                    let snapshot = load_snapshot(&mut client);
                    Ok::<(FlotillaClient, Result<AppState, ClientError>), ClientError>((
                        client, snapshot,
                    ))
                })
                .await;
            let _ = this.update(cx, |this, cx| {
                this.connecting = false;
                match result {
                    Ok((client, snapshot)) => {
                        this.client = Some(client.clone());
                        let Some(session) = client.session.clone() else {
                            this.connect_error = Some("missing session".into());
                            cx.notify();
                            return;
                        };
                        save_connection_credentials(
                            &client.base_url,
                            &session.cookie,
                            &session.csrf_token,
                            &default_session_file(),
                        );
                        match snapshot {
                            Ok(state) => {
                                this.state = state;
                                this.model.route = Route::Inbox;
                            }
                            Err(ClientError::SessionExpired) => {
                                this.model.route = Route::SessionExpired
                            }
                            Err(error) => this.connect_error = Some(format!("{error}")),
                        }
                    }
                    Err(ClientError::SessionExpired) => {
                        this.connect_error = Some("invalid credentials".into())
                    }
                    Err(error) => this.connect_error = Some(format!("{error}")),
                }
                cx.notify();
            });
        })
        .detach();
    }
}

fn connect_startup_client(client: &mut FlotillaClient) -> Result<(), ClientError> {
    let Some(token) = client.local_token.clone() else {
        return Ok(());
    };
    if client.healthz() {
        match client.connect_local(&token) {
            Ok(()) => {
                if let Some(session) = &client.session {
                    save_connection_credentials(
                        &client.base_url,
                        &session.cookie,
                        &session.csrf_token,
                        &default_session_file(),
                    );
                }
                return Ok(());
            }
            Err(ClientError::Forbidden) => return Err(ClientError::Forbidden),
            Err(_) => {}
        }
    }
    for _ in 0..90 {
        if client.healthz() {
            match client.connect_local(&token) {
                Ok(()) => {
                    if let Some(session) = &client.session {
                        save_connection_credentials(
                            &client.base_url,
                            &session.cookie,
                            &session.csrf_token,
                            &default_session_file(),
                        );
                    }
                    return Ok(());
                }
                Err(ClientError::Forbidden) => return Err(ClientError::Forbidden),
                Err(_) => {}
            }
        }
        std::thread::sleep(std::time::Duration::from_secs(1));
    }
    Err(ClientError::Io(
        "Run `./cursor up` in the Cursor folder, then reopen.".into(),
    ))
}

pub fn load_snapshot(client: &mut FlotillaClient) -> Result<AppState, ClientError> {
    let mut state = AppState::default();
    for thread in client.threads()? {
        state.threads.insert(thread.id.clone(), thread);
    }
    for captain in client.captains()? {
        if let Ok(digest) = client.digest(&captain.id) {
            state.digests.insert(captain.id.clone(), digest);
        }
        state.captains.insert(captain.id.clone(), captain);
    }
    if let Ok(models) = client.model_picker() {
        state.model_options = models;
    }
    if let Ok(projects) = client.projects() {
        for project in projects {
            state.projects.insert(project.id.clone(), project);
        }
    }
    if let Ok(machines) = client.machine_picker() {
        state.machine_options = machines;
    }
    for approval in client.approvals()? {
        state.approvals.insert(approval.id.clone(), approval);
    }
    Ok(state)
}

impl Render for ShellView {
    fn render(&mut self, window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        self.load_startup_snapshot(cx);
        self.load_selected_thread_events(cx);
        let needs_count = needs_you(&self.state).len();
        window.set_window_title(&window_title(needs_count));
        if needs_count > self.last_needs_count {
            let now = std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|x| x.as_millis() as u64)
                .unwrap_or(0);
            if self.notifier.notify("Cursor needs you", now) {
                cx.show_system_notification(gpui::SystemNotification {
                    tag: "flotilla-needs-you".into(),
                    title: "Cursor needs you".into(),
                    body: format!("{needs_count} item(s) need attention").into(),
                    actions: vec![],
                });
            }
        }
        self.last_needs_count = needs_count;
        self.model.focus_count = needs_count.max(1);
        if self.model.focus >= self.model.focus_count {
            self.model.focus = self.model.focus_count - 1;
        }
        if !signin_route(self.model.route) {
            let focus = if matches!(self.model.route, Route::NewThread | Route::Thread) {
                self.composer_focus.clone()
            } else if self.model.route == Route::Palette {
                self.palette_focus.clone()
            } else {
                self.shell_focus.clone()
            };
            window.focus(&focus, cx);
        }
        if signin_route(self.model.route)
            && !self.server_focus.is_focused(window)
            && !self.email_focus.is_focused(window)
            && !self.password_focus.is_focused(window)
        {
            let focus = self.server_focus.clone();
            window.focus(&focus, cx);
        }
        if !self.anim_started {
            self.anim_started = true;
            cx.spawn(async move |this, cx| {
                loop {
                    cx.background_executor()
                        .timer(std::time::Duration::from_millis(240))
                        .await;
                    if this
                        .update(cx, |this, cx| {
                            this.anim_frame = this.anim_frame.wrapping_add(1);
                            cx.notify();
                        })
                        .is_err()
                    {
                        break;
                    }
                }
            })
            .detach();
        }
        if self.model.route == Route::Starting && !self.startup_animation_started {
            self.startup_animation_started = true;
            cx.spawn(async move |this, cx| {
                loop {
                    cx.background_executor()
                        .timer(std::time::Duration::from_millis(160))
                        .await;
                    let keep = this
                        .update(cx, |this, cx| {
                            this.startup_frame = this.startup_frame.wrapping_add(1);
                            cx.notify();
                            this.model.route == Route::Starting
                        })
                        .unwrap_or(false);
                    if !keep {
                        break;
                    }
                }
            })
            .detach();
        }
        let used = self
            .state
            .threads
            .values()
            .filter_map(|thread| {
                thread
                    .spent
                    .as_ref()
                    .map(|spent| micro_usd_to_usd(spent.usd))
            })
            .sum::<f64>();
        let cap = self
            .state
            .threads
            .values()
            .filter_map(|thread| thread.budget.as_ref()?.max_usd)
            .map(micro_usd_to_usd)
            .sum::<f64>();
        let viewport_width = f32::from(window.viewport_size().width);
        let compact_width = viewport_width < 980.0;
        let show_sidebar = if matches!(self.model.route, Route::Thread | Route::Captain) {
            !compact_width
        } else {
            viewport_width >= 700.0
        };
        let show_overview = viewport_width >= 1120.0;
        if self.model.route == Route::Prs {
            self.load_pulls(cx);
        }
        let content = match self.model.route {
            Route::Connect => self.connect_view(false, cx),
            Route::Starting => starting_screen(self.startup_frame, self.show_startup_logs, cx),
            Route::DockerMissing => docker_missing_screen(cx),
            Route::SessionExpired => self.connect_view(true, cx),
            Route::Inbox => inbox_screen(&self.state, self.model.focus, cx),
            Route::Captain => self.thread_workspace_view(compact_width, show_overview, cx),
            Route::Thread => self.thread_workspace_view(compact_width, show_overview, cx),
            Route::Computer => computer_screen(&self.state, false, cx),
            Route::Settings => settings_screen(&self.state, cx),
            Route::Palette => self.palette_view(cx),
            Route::NewThread => self.start_view(compact_width, cx),
            Route::Approval => approval_screen(&self.state, &self.model, cx),
            Route::Diffs => diffs_screen(
                &self.state,
                self.model.selected_thread_id.as_deref(),
                self.model
                    .selected_thread_id
                    .as_ref()
                    .and_then(|id| self.diffs_failed.get(id))
                    .map(String::as_str),
            ),
            Route::Files => files_screen(
                &self.state,
                self.model.selected_thread_id.as_deref(),
                self.model
                    .selected_thread_id
                    .as_ref()
                    .and_then(|id| self.files_failed.get(id))
                    .map(String::as_str),
            ),
            Route::Prs => prs_screen(&self.state, self.pulls_failed.as_deref()),
            Route::Budget => budget_screen(&self.state, &self.model, cx),
            Route::Takeover => computer_screen(&self.state, true, cx),
        };
        div()
            .id("shell-root")
            .track_focus(&self.shell_focus)
            .on_key_down(cx.listener(|this, event: &gpui::KeyDownEvent, window, cx| {
                let shortcut =
                    event.keystroke.modifiers.control || event.keystroke.modifiers.platform;
                if (this.composer_focus.is_focused(window)
                    || this.palette_focus.is_focused(window)
                    || this.model_picker_focus.is_focused(window))
                    && !shortcut
                {
                    return;
                }
                if inactive_route(this.model.route) {
                    return;
                }
                let key = event.keystroke.key.as_str();
                let command_key =
                    event.keystroke.modifiers.control || event.keystroke.modifiers.platform;
                if this.model.route == Route::Palette && key == "escape" {
                    this.close_palette(cx);
                    return;
                }
                if command_key && key == "k" {
                    if this.model.route == Route::Palette {
                        this.close_palette(cx);
                    } else {
                        this.open_palette(cx);
                    }
                    return;
                }
                if command_key && event.keystroke.modifiers.alt && key == "b" {
                    this.context_visible = !this.context_visible;
                    cx.notify();
                    return;
                }
                if this.model.route == Route::Approval
                    && let Ok(index) = key.parse::<usize>()
                    && index > 0
                {
                    let approval_id = this
                        .model
                        .selected_approval_id
                        .clone()
                        .or_else(|| this.state.approvals.keys().next().cloned());
                    if let Some(approval_id) = approval_id
                        && let Some(option) = this
                            .state
                            .approvals
                            .get(&approval_id)
                            .and_then(|approval| approval.options.get(index - 1))
                            .cloned()
                    {
                        this.answer_approval_direct(approval_id, option.id, cx);
                        cx.notify();
                    }
                    return;
                }
                let command = match (command_key, key) {
                    (true, "n") => "cmd+n",
                    (true, "k") => "cmd+k",
                    (true, "m") => "cmd+m",
                    (false, "j") | (false, "down") => "j",
                    (false, "k") | (false, "up") => "k",
                    (false, "g") => "g",
                    (false, "i") => "i",
                    (false, "enter") => "enter",
                    (false, "a") => "a",
                    (false, "x") => "x",
                    _ => "",
                };
                if !command.is_empty() {
                    if matches!(command, "enter" | "a" | "x") && this.inbox_key(command, cx) {
                    } else if command == "cmd+m" {
                        if !this.state.model_options.is_empty() {
                            this.composer_model =
                                (this.composer_model + 1) % this.state.model_options.len();
                        }
                    } else {
                        this.model = keypress(this.model.clone(), command);
                    }
                    cx.notify();
                }
            }))
            .flex()
            .gap_2()
            .p(px(12.0))
            .size_full()
            .bg(linear_gradient(
                155.0,
                linear_color_stop(gpui::rgba(0x0b0b0ba6), 0.0),
                linear_color_stop(gpui::rgba(0x080808b3), 1.0),
            ))
            .font_family(tokens::UI_FONT)
            .text_size(px(tokens::TEXT_UI))
            .text_color(rgb(tokens::TEXT_1))
            .when(!inactive_route(self.model.route) && show_sidebar, |x| {
                x.child(sidebar(
                    &self.state,
                    self.model.route,
                    self.model.selected_thread_id.as_deref(),
                    self.model.selected_captain_id.as_deref(),
                    if cx.reduce_motion() { 0 } else { self.anim_frame },
                    cx,
                ))
            })
            .child(
                div()
                    .flex()
                    .flex_col()
                    .flex_1()
                    .min_w_0()
                    .when(!inactive_route(self.model.route), |x| {
                        x.bg(rgb(tokens::GLASS_SOLID))
                            .border_1()
                            .border_color(rgba(0xffffff0c))
                            .rounded(px(tokens::RADIUS_WINDOW))
                            .overflow_hidden()
                            .child(header(
                                "Cursor",
                                used,
                                cap,
                                command_palette_shortcut(),
                                false,
                            ))
                    })
                    .child(content),
            )
    }
}

fn window_options(cx: &gpui::App) -> WindowOptions {
    let mut options = WindowOptions::default();
    if let Some(titlebar) = options.titlebar.as_mut() {
        titlebar.title = Some(SharedString::from("Cursor"));
    }
    options.app_id = Some("cursor".into());
    options.window_bounds = Some(WindowBounds::centered(
        None,
        size(px(1440.0), px(900.0)),
        cx,
    ));
    options.window_min_size = Some(size(px(560.0), px(560.0)));
    options.window_background = gpui::WindowBackgroundAppearance::Blurred;
    if let Ok(icon) = image::load_from_memory(tokens::CURSOR_ICON_PNG) {
        options.icon = Some(std::sync::Arc::new(icon.to_rgba8()));
    }
    options
}

pub fn run_shell_with_route(state: AppState, route: Route) {
    gpui_platform::application().run(move |cx| {
        cx.set_app_identity("dev.cursor", "Cursor");
        register_fonts(cx);
        cx.open_window(window_options(cx), |_, cx| {
            cx.new(|cx| ShellView::new(state.clone(), route, cx))
        })
        .unwrap_or_else(|err| panic!("failed to open Cursor window: {err:#}"));
    });
}

pub fn run_shell_with_startup_client(state: AppState, route: Route, client: FlotillaClient) {
    gpui_platform::application().run(move |cx| {
        cx.set_app_identity("dev.cursor", "Cursor");
        register_fonts(cx);
        cx.open_window(window_options(cx), |_, cx| {
            cx.new(|cx| ShellView::new(state.clone(), route, cx).with_startup_client(client))
        })
        .unwrap_or_else(|err| panic!("failed to open Cursor window: {err:#}"));
    });
}

pub fn run_shell(state: AppState) {
    run_shell_with_route(state, Route::Inbox);
}

pub fn accessibility_walkthrough() -> Vec<&'static str> {
    vec![
        "sidebar",
        "needs-you-row",
        "primary-action",
        "composer",
        "context-tabs",
    ]
}

pub fn control_name(control: &str) -> String {
    match control {
        "takeover" => "Take over computer",
        "im_done" => "I'm done driving",
        "approve" => "Approve requested action",
        "deny" => "Deny requested action",
        "composer" => "Message composer",
        _ => control,
    }
    .into()
}

pub fn visible_event_range(total: usize, scroll: usize, viewport: usize) -> (usize, usize) {
    let start = scroll.min(total);
    (start, (start + viewport).min(total))
}

#[cfg(test)]
mod tests {
    use super::*;
    use flotilla_protocol::Input;
    use flotilla_store::Action;

    #[test]
    fn keyboard_focus_and_routes() {
        let model = ShellModel {
            focus_count: 3,
            ..Default::default()
        };
        let model = keypress(model, "j");
        assert_eq!(model.focus, 1);
        let model = keypress(model, "j");
        assert_eq!(model.focus, 2);
        let model = keypress(model, "j");
        assert_eq!(model.focus, 2);
        let model = keypress(model, "k");
        assert_eq!(model.focus, 1);
        assert_eq!(keypress(model, "g i").route, Route::Inbox);
    }

    #[test]
    fn fake_state_drives_needs_inbox() {
        let mut state = AppState::default();
        state = flotilla_store::reduce(
            state,
            Action::InputRequested {
                thread_id: "t".into(),
                input: Input::Key {
                    key: "enter".into(),
                },
            },
        );
        assert_eq!(needs_you(&state).len(), 1);
    }

    #[test]
    fn keyboard_walkthrough_names_every_control() {
        assert_eq!(accessibility_walkthrough().len(), 5);
        assert_eq!(control_name("takeover"), "Take over computer");
        assert_eq!(control_name("im_done"), "I'm done driving");
    }

    #[test]
    fn scroll_10k_events_is_indexed_not_materialized() {
        assert_eq!(visible_event_range(10_000, 9_900, 50), (9_900, 9_950));
        assert_eq!(visible_event_range(10_000, 20_000, 50), (10_000, 10_000));
    }
    #[test]
    fn sequence_g_then_i_opens_inbox() {
        let model = ShellModel {
            route: Route::Settings,
            ..Default::default()
        };
        let model = keypress(model, "g");
        assert!(model.pending_g);
        let model = keypress(model, "i");
        assert_eq!(model.route, Route::Inbox);
        assert!(!model.pending_g);
    }
}
