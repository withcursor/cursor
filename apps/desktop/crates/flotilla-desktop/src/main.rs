use flotilla_store::AppState;
use std::time::Instant;

fn fake_state() -> AppState {
    let script = flotilla_fake::FakeScript::default();
    let mut state = AppState::default();
    for thread in script.threads {
        state.threads.insert(thread.id.clone(), thread);
    }
    for captain in script.captains {
        state.captains.insert(captain.id.clone(), captain);
    }
    for approval in script.approvals {
        state.approvals.insert(approval.id.clone(), approval);
    }
    state.events.insert(
        "thr_1".into(),
        vec![
            serde_json::from_value(serde_json::json!({"seq":1,"kind":"message","text":"I filed ACM-128 and split it across WEB-41, WEB-42 and WEB-43."})).unwrap(),
            serde_json::from_value(serde_json::json!({"seq":2,"kind":"status","text":"All 3 threads finished · evidence: test run, diff, 2 shots"})).unwrap(),
        ],
    );
    state.digests.insert(
        "cap_1".into(),
        serde_json::from_str(r#"{"captainId":"cap_1","digestMd":"Filed ACM-128 and split signup work.\nAll 3 threads finished.","content":null}"#).unwrap(),
    );
    state.input_requests.insert(
        "thr_1".into(),
        flotilla_protocol::Input::Key {
            key: "password".into(),
        },
    );
    let budget: flotilla_protocol::Thread = serde_json::from_str(
        r#"{"id":"thr_budget","title":"Audit log export","status":"stopped","budget":{"maxUsd":10000000.0},"spent":{"usd":10000000.0}}"#,
    )
    .unwrap();
    state.threads.insert(budget.id.clone(), budget);
    state
}

fn doctor() {
    let display = std::env::var("DISPLAY").ok();
    let wayland = std::env::var("WAYLAND_DISPLAY")
        .ok()
        .filter(|x| !x.is_empty());
    let runtime = std::env::var("XDG_RUNTIME_DIR").ok();
    let vulkan = std::path::Path::new("/usr/share/vulkan/icd.d/lvp_icd.x86_64.json").exists();
    println!(
        "display={} wayland={} xdg_runtime={} software_vulkan={}",
        display.as_deref().unwrap_or("missing"),
        wayland.as_deref().unwrap_or("missing"),
        runtime.as_deref().unwrap_or("missing"),
        vulkan
    );
    if display.is_none() && wayland.is_none() {
        println!("no-gpu-screen=required");
    }
}

fn bench() {
    let started = Instant::now();
    let mut state = fake_state();
    for seq in 1..=10_000u64 {
        state.events.insert(
            "t".into(),
            vec![flotilla_protocol::Event {
                seq,
                kind: "message".into(),
                data: Default::default(),
            }],
        );
    }
    let elapsed = started.elapsed();
    let rss = std::fs::read_to_string("/proc/self/status")
        .ok()
        .and_then(|x| {
            x.lines()
                .find(|x| x.starts_with("VmRSS:"))
                .map(|x| x.trim().to_string())
        })
        .unwrap_or_else(|| "VmRSS: unverified".into());
    println!(
        "cold_start_ms=unverified-ui event_insert_10k_ms={} {} platform=VM-software-GPU",
        elapsed.as_millis(),
        rss
    );
}

fn route_from_env() -> Option<flotilla_screens::Route> {
    match std::env::var("FLOTILLA_ROUTE").ok().as_deref() {
        Some("connect") => Some(flotilla_screens::Route::Connect),
        Some("inbox") | Some("needs") => Some(flotilla_screens::Route::Inbox),
        Some("expired") | Some("session-expired") => Some(flotilla_screens::Route::SessionExpired),
        Some("captain") => Some(flotilla_screens::Route::Captain),
        Some("thread") | Some("transcript") => Some(flotilla_screens::Route::Thread),
        Some("computer") => Some(flotilla_screens::Route::Computer),
        Some("takeover") => Some(flotilla_screens::Route::Takeover),
        Some("settings") => Some(flotilla_screens::Route::Settings),
        Some("palette") => Some(flotilla_screens::Route::Palette),
        Some("start") | Some("new") => Some(flotilla_screens::Route::NewThread),
        Some("approval") => Some(flotilla_screens::Route::Approval),
        Some("diffs") => Some(flotilla_screens::Route::Diffs),
        Some("files") => Some(flotilla_screens::Route::Files),
        Some("prs") => Some(flotilla_screens::Route::Prs),
        Some("budget") => Some(flotilla_screens::Route::Budget),
        _ => None,
    }
}

fn startup_state_and_route() -> (
    AppState,
    flotilla_screens::Route,
    Option<flotilla_client::FlotillaClient>,
) {
    if let Some(route) = route_from_env() {
        let empty_shell = matches!(
            route,
            flotilla_screens::Route::Connect | flotilla_screens::Route::SessionExpired
        );
        return (
            if empty_shell {
                AppState::default()
            } else {
                fake_state()
            },
            route,
            None,
        );
    }
    let file = flotilla_screens::logic::default_session_file();
    let Some(connection) = flotilla_screens::logic::load_connection_credentials(&file) else {
        return (AppState::default(), flotilla_screens::Route::Connect, None);
    };
    let Some(server) = connection.server_url else {
        return (AppState::default(), flotilla_screens::Route::Connect, None);
    };
    let mut client = flotilla_client::FlotillaClient::new(server);
    client.session = Some(flotilla_client::Session {
        user_id: String::new(),
        cookie: connection.cookie,
        csrf_token: connection.csrf,
    });
    (
        AppState::default(),
        flotilla_screens::Route::Inbox,
        Some(client),
    )
}

fn main() {
    match std::env::args().nth(1).as_deref() {
        Some("doctor") => doctor(),
        Some("bench") => bench(),
        _ => {
            let (state, route, startup_client) = startup_state_and_route();
            if let Some(client) = startup_client {
                flotilla_screens::run_shell_with_startup_client(state, route, client);
            } else {
                flotilla_screens::run_shell_with_route(state, route);
            }
        }
    }
}
