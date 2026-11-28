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

fn route_from_env() -> flotilla_screens::Route {
    match std::env::var("FLOTILLA_ROUTE").as_deref() {
        Ok("captain") => flotilla_screens::Route::Captain,
        Ok("thread") | Ok("transcript") => flotilla_screens::Route::Thread,
        Ok("computer") => flotilla_screens::Route::Computer,
        Ok("takeover") => flotilla_screens::Route::Takeover,
        Ok("settings") => flotilla_screens::Route::Settings,
        Ok("start") | Ok("new") => flotilla_screens::Route::NewThread,
        Ok("approval") => flotilla_screens::Route::Approval,
        Ok("diffs") => flotilla_screens::Route::Diffs,
        Ok("files") => flotilla_screens::Route::Files,
        Ok("prs") => flotilla_screens::Route::Prs,
        Ok("budget") => flotilla_screens::Route::Budget,
        _ => flotilla_screens::Route::Inbox,
    }
}

fn main() {
    match std::env::args().nth(1).as_deref() {
        Some("doctor") => doctor(),
        Some("bench") => bench(),
        _ => flotilla_screens::run_shell_with_route(fake_state(), route_from_env()),
    }
}
