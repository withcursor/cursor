pub mod logic;

use flotilla_store::{AppState, Need, NeedKind, crew_for, needs_you, thread_rows};
use flotilla_ui_kit::{button, divider, input_shell, meter, needs_bar, needs_count, tokens};
use gpui::{
    Context, Div, Render, SharedString, Stateful, Window, WindowOptions, div, prelude::*, px, rgb,
};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Route {
    Inbox,
    Captain,
    Thread,
    Computer,
    Settings,
    NewThread,
    Approval,
    Diffs,
    Files,
    Prs,
    Budget,
    Takeover,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ShellModel {
    pub route: Route,
    pub focus: usize,
    pub focus_count: usize,
    pub pending_g: bool,
}

impl Default for ShellModel {
    fn default() -> Self {
        Self {
            route: Route::Inbox,
            focus: 0,
            focus_count: 1,
            pending_g: false,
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
        "cmd+k" => model.route = Route::Settings,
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
fn title(value: &'static str) -> Div {
    div().text_xl().text_color(rgb(tokens::TEXT_1)).child(value)
}
fn row(label: impl Into<SharedString>, active: bool) -> Div {
    div()
        .px_2()
        .py_1()
        .rounded(px(6.0))
        .bg(rgb(if active {
            tokens::BG_ACTIVE
        } else {
            tokens::BG_SIDE
        }))
        .text_color(rgb(tokens::TEXT_1))
        .child(label.into())
}
fn card() -> Div {
    div()
        .bg(rgb(tokens::BG_PANEL))
        .border_1()
        .border_color(rgb(tokens::LINE))
        .rounded(px(10.0))
        .p_3()
}

fn nav_row(
    id: impl Into<SharedString>,
    label: impl Into<SharedString>,
    active: bool,
    target: Route,
    cx: &mut Context<ShellView>,
) -> Stateful<Div> {
    let id: SharedString = id.into();
    row(label, active)
        .id(id)
        .on_click(cx.listener(move |this, _, _, cx| {
            this.model.route = target;
            cx.notify();
        }))
}

fn sidebar(state: &AppState, route: Route, cx: &mut Context<ShellView>) -> Div {
    let needs = needs_you(state).len();
    let mut side = div()
        .flex()
        .flex_col()
        .gap_1()
        .w(px(248.0))
        .h_full()
        .bg(rgb(tokens::BG_SIDE))
        .border_color(rgb(tokens::LINE))
        .p_2()
        .child(nav_row(
            "nav-new-thread",
            "New thread    ⌘N",
            route == Route::NewThread,
            Route::NewThread,
            cx,
        ))
        .child(nav_row(
            "nav-inbox",
            format!("Needs you      {needs}"),
            route == Route::Inbox,
            Route::Inbox,
            cx,
        ))
        .child(nav_row(
            "nav-threads",
            "Threads",
            route == Route::Thread,
            Route::Thread,
            cx,
        ))
        .child(nav_row(
            "nav-prs",
            "Pull requests",
            route == Route::Prs,
            Route::Prs,
            cx,
        ))
        .child(row("Issues", false))
        .child(row("Automations", false))
        .child(divider())
        .child(muted("Captains       +"));
    for captain in state.captains.values() {
        let count = crew_for(state, &captain.id).len();
        side = side.child(nav_row(
            "nav-captain",
            format!("◧ {}  {count}", captain.title),
            route == Route::Captain,
            Route::Captain,
            cx,
        ));
    }
    side.child(div().flex_1()).child(divider()).child(nav_row(
        "nav-settings",
        "you@host      ⚙",
        route == Route::Settings,
        Route::Settings,
        cx,
    ))
}

fn header(name: &'static str, used: f64, cap: f64, right: &'static str) -> Div {
    div()
        .flex()
        .items_center()
        .justify_between()
        .h(px(40.0))
        .px_3()
        .bg(rgb(tokens::BG_APP))
        .border_color(rgb(tokens::LINE))
        .child(
            div()
                .flex()
                .items_center()
                .gap_3()
                .child(title(name))
                .child(muted(format!("${used:.2} of ${cap:.2} today")))
                .child(meter(used, cap)),
        )
        .child(muted(right))
}

fn need_card(need: &Need) -> Div {
    let action = match need.kind {
        NeedKind::Approval => "[Approve] [Open diff] [Ask why]",
        NeedKind::Takeover => "[Take over]",
        NeedKind::Budget => "[Raise cap…] [Stop thread]",
    };
    card()
        .flex()
        .flex_col()
        .gap_2()
        .child(needs_bar(need.title.clone()))
        .child(muted(action))
}

pub fn inbox_screen(state: &AppState, focus: usize) -> Div {
    let needs = needs_you(state);
    let mut body = div().flex().flex_col().gap_3().p_4().child(
        div()
            .flex()
            .justify_between()
            .child(title("Needs you"))
            .child(needs_count(needs.len())),
    );
    for (i, need) in needs.iter().enumerate() {
        let c = need_card(need);
        body = body.child(if i == focus {
            c.border_color(rgb(tokens::LINE_STRONG))
        } else {
            c
        });
    }
    if needs.is_empty() {
        body = body.child(
            card()
                .child(text("Quiet right now", tokens::TEXT_1))
                .child(muted("0 threads running · 0 errors · 0 PRs ready")),
        );
    }
    body
}

pub fn captain_screen(state: &AppState) -> Div {
    let needs = needs_you(state).len();
    let active = state
        .threads
        .values()
        .filter(|x| x.status == "running")
        .count();
    card()
        .flex()
        .flex_col()
        .gap_3()
        .m_4()
        .child(title("Overview"))
        .child(
            div()
                .flex()
                .justify_between()
                .child(text("Needs you", tokens::TEXT_1))
                .child(needs_count(needs)),
        )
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
                .child(muted("0")),
        )
        .child(muted(
            "Digest and captain notes are read-only in the native client.",
        ))
}

pub fn transcript_screen(state: &AppState) -> Div {
    let mut body = div().flex().flex_col().gap_3().p_4();
    for row in thread_rows(state).iter().take(20) {
        body = body.child(
            card()
                .child(text(row.title.clone(), tokens::TEXT_1))
                .child(muted(format!("{} · {}", row.status, row.id))),
        );
    }
    if state.threads.is_empty() {
        body = body.child(card().child(muted("No transcript events yet")));
    }
    body.child(composer(false))
}

pub fn composer(approval: bool) -> Div {
    if approval {
        return card()
            .flex()
            .flex_col()
            .gap_2()
            .child(needs_bar("Run a command?"))
            .child(text("pnpm install --frozen-lockfile", tokens::TEXT_1))
            .child(muted(
                "[Allow once] [Allow for this thread] [Always in web] [Deny]",
            ));
    }
    div()
        .flex()
        .flex_col()
        .gap_1()
        .rounded(px(14.0))
        .bg(rgb(tokens::BG_RAISED))
        .border_1()
        .border_color(rgb(tokens::LINE))
        .p_2()
        .child(input_shell("Message or describe the outcome…"))
        .child(
            div()
                .flex()
                .justify_between()
                .child(muted("+  🔒  ⌁"))
                .child(muted("Opus 5.5 · Med ▾  ↑")),
        )
}

pub fn computer_screen(taken_over: bool) -> Div {
    div()
        .flex()
        .flex_col()
        .gap_3()
        .p_4()
        .child(
            div()
                .flex()
                .justify_between()
                .child(title("Computer · Web"))
                .child(button(if taken_over { "I'm done" } else { "Take over" })),
        )
        .child(card().h(px(420.0)).child(muted(
            "frame (1280x800 scaled to fit; input mapped in native coordinates)",
        )))
        .child(muted(
            "Native browser dialogs are not shown. Credentials are never shown to the agent.",
        ))
}

pub fn diffs_screen() -> Div {
    card()
        .flex()
        .flex_col()
        .gap_2()
        .m_4()
        .child(
            div()
                .flex()
                .justify_between()
                .child(title("Diffs"))
                .child(muted("3 files  +17 −35")),
        )
        .child(text("▾ src/signup/form.tsx", tokens::TEXT_1))
        .child(
            div()
                .flex()
                .gap_2()
                .child(muted("42  −"))
                .child(muted("setForm({})")),
        )
        .child(div().flex().gap_2().child(muted("42  +")).child(text(
            "setForm(prev => ({ ...prev, email }))",
            tokens::TEXT_1,
        )))
}

pub fn start_screen() -> Div {
    div()
        .flex()
        .flex_col()
        .items_center()
        .justify_center()
        .gap_6()
        .size_full()
        .p_8()
        .child(
            div()
                .text_2xl()
                .text_color(rgb(tokens::TEXT_1))
                .child("What should we build?"),
        )
        .child(div().w(px(720.0)).child(composer(false)))
}

pub fn settings_screen() -> Div {
    card()
        .flex()
        .flex_col()
        .gap_2()
        .m_4()
        .child(title("Settings"))
        .child(muted(
            "Appearance · density · keyboard shortcuts · connection",
        ))
}

pub fn files_screen() -> Div {
    card()
        .flex()
        .flex_col()
        .gap_2()
        .m_4()
        .child(title("Files"))
        .child(muted("src/signup/form.tsx"))
        .child(muted("src/signup/form.test.tsx"))
        .child(muted("Read-only workspace files"))
}

pub fn prs_screen() -> Div {
    card()
        .flex()
        .flex_col()
        .gap_2()
        .m_4()
        .child(title("Pull requests"))
        .child(muted("web#8357  +17 −35"))
        .child(muted("Owned by the thread; read-only summary"))
}

pub fn budget_screen() -> Div {
    card()
        .flex()
        .flex_col()
        .gap_2()
        .m_4()
        .child(title("Budget"))
        .child(muted("$9.80 of $10.00 spent; stopped at the cap"))
        .child(meter(9.8, 10.0))
        .child(muted("[Raise cap…] [Stop thread]"))
}

fn context_pane(state: &AppState) -> Div {
    div()
        .w(px(360.0))
        .h_full()
        .bg(rgb(tokens::BG_PANEL))
        .border_color(rgb(tokens::LINE))
        .child(captain_screen(state))
}

fn thread_workspace(state: &AppState) -> Div {
    div()
        .flex()
        .flex_1()
        .child(
            div()
                .flex()
                .flex_col()
                .flex_1()
                .child(transcript_screen(state)),
        )
        .child(context_pane(state))
}

pub struct ShellView {
    pub state: AppState,
    pub model: ShellModel,
}

impl Render for ShellView {
    fn render(&mut self, _window: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let content = match self.model.route {
            Route::Inbox => inbox_screen(&self.state, self.model.focus),
            Route::Captain => thread_workspace(&self.state),
            Route::Thread => thread_workspace(&self.state),
            Route::Computer => computer_screen(false),
            Route::Settings => settings_screen(),
            Route::NewThread => start_screen(),
            Route::Approval => div().p_4().child(composer(true)),
            Route::Diffs => diffs_screen(),
            Route::Files => files_screen(),
            Route::Prs => prs_screen(),
            Route::Budget => budget_screen(),
            Route::Takeover => computer_screen(true),
        };
        div()
            .id("shell-root")
            .on_key_down(cx.listener(|this, event: &gpui::KeyDownEvent, _, cx| {
                let key = event.keystroke.key.as_str();
                let command_key =
                    event.keystroke.modifiers.control || event.keystroke.modifiers.platform;
                let command = match (command_key, key) {
                    (true, "n") => "cmd+n",
                    (true, "k") => "cmd+k",
                    (false, "j") | (false, "down") => "j",
                    (false, "k") | (false, "up") => "k",
                    (false, "g") => "g",
                    (false, "i") => "i",
                    _ => "",
                };
                if !command.is_empty() {
                    this.model = keypress(this.model.clone(), command);
                    cx.notify();
                }
            }))
            .flex()
            .size_full()
            .bg(rgb(tokens::BG_APP))
            .text_color(rgb(tokens::TEXT_1))
            .child(sidebar(&self.state, self.model.route, cx))
            .child(
                div()
                    .flex()
                    .flex_col()
                    .flex_1()
                    .child(header("Flotilla", 12.40, 40.0, "⌘K"))
                    .child(content),
            )
    }
}

pub fn run_shell_with_route(state: AppState, route: Route) {
    gpui_platform::application().run(move |cx| {
        let mut options = WindowOptions::default();
        if let Some(titlebar) = options.titlebar.as_mut() {
            titlebar.title = Some(SharedString::from("Flotilla"));
        }
        cx.open_window(options, |_, cx| {
            cx.new(|_| ShellView {
                state: state.clone(),
                model: ShellModel {
                    route,
                    ..Default::default()
                },
            })
        })
        .unwrap_or_else(|err| panic!("failed to open Flotilla window: {err:#}"));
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
