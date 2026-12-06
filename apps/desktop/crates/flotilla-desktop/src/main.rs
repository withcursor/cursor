use flotilla_store::AppState;
use std::path::Path;
use std::time::Instant;

fn fake_state() -> AppState {
    let script = flotilla_fake::FakeScript::default();
    let mut state = AppState {
        model_options: serde_json::from_str(
            r#"[{"key":"claude-code:default","adapter":"claude-code","model":"default","displayName":"Claude Code","efforts":["low","medium","high"],"connectionId":"local"},{"key":"codex:default","adapter":"codex","model":"default","displayName":"Codex","efforts":["low","medium","high"],"connectionId":"local"},{"key":"fake:fake-small","adapter":"fake","model":"fake-small","displayName":"Fake small","efforts":["low","medium","high"],"connectionId":"free"}]"#,
        )
        .unwrap_or_default(),
        machine_options: serde_json::from_str(
            r#"[{"kind":"cloud","id":"cloud","label":"Cursor cloud"},{"kind":"device","id":"dev_1","label":"Linux laptop","platform":"linux","status":"online"}]"#,
        )
        .unwrap_or_default(),
        ..Default::default()
    };
    state.pull_requests = serde_json::from_str(
        r#"[{"repo":"cursor/web","number":128,"title":"Fix signup validation","author":"capy","state":"open","labels":["signup"],"draft":false,"checksState":"passing","blockedReason":null,"headBranch":"capy/fix-signup","threadId":"thr_1"}]"#,
    )
    .unwrap_or_default();
    state.workspace_files.insert(
        "thr_1".into(),
        serde_json::from_str(
            r#"[{"path":"repo/package.json","size":42},{"path":"repo/src/signup.ts","size":1204},{"path":"repo/tests/signup.test.ts","size":860}]"#,
        )
        .unwrap_or_default(),
    );
    if let Ok(diff) = serde_json::from_str::<flotilla_protocol::ThreadDiff>(
        r#"{"branch":"capy/fix-signup","base":"main","patch":"diff --git a/src/signup.ts b/src/signup.ts\nindex 1111111..2222222 100644\n--- a/src/signup.ts\n+++ b/src/signup.ts\n@@ -4,6 +4,7 @@\n export function signup() {\n+  validateEmail(input);\n   return createSession(input);\n }\n"}"#,
    ) {
        state.diffs.insert("thr_1".into(), diff);
    }
    if let Ok(project) = serde_json::from_str::<flotilla_protocol::Project>(
        r#"{"id":"prj_1","name":"Web","code":"web","repo":{"provider":"github","fullName":"cursor/web","baseBranch":"main"},"repos":[]}"#,
    ) {
        state.projects.insert(project.id.clone(), project);
    }
    for mut thread in script.threads {
        if thread.id == "thr_1" {
            thread.code = Some("WEB-41".into());
            thread.project_id = Some("prj_1".into());
            thread.budget = serde_json::from_value(serde_json::json!({"maxUsd":380000.0})).ok();
            thread.spent = serde_json::from_value(serde_json::json!({"usd":20000.0})).ok();
        }
        state.threads.insert(thread.id.clone(), thread);
    }
    for extra in serde_json::from_str::<Vec<flotilla_protocol::Thread>>(
        r#"[
          {"id":"thr_2","title":"Hold duplicate email state","status":"waiting","code":"WEB-42","projectId":"prj_1","captainId":"cap_1","activityLabel":"7m"},
          {"id":"thr_3","title":"Check other forms for the race","status":"running","code":"WEB-43","projectId":"prj_1","captainId":"cap_1","activityLabel":"2m"},
          {"id":"thr_4","title":"Verify signup copy states","status":"idle","code":"WEB-44","projectId":"prj_1","captainId":"cap_1","activityLabel":"18m"}
        ]"#,
    )
    .unwrap_or_default()
    {
        state.threads.insert(extra.id.clone(), extra);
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
            serde_json::from_value(serde_json::json!({"seq":1,"kind":"user.message","text":"Users are complaining that the signup form wipes a taken email. Find the race and fix it."})).unwrap(),
            serde_json::from_value(serde_json::json!({"seq":2,"kind":"agent.message","text":"I filed ACM-128 and split it across WEB-41, WEB-42 and WEB-43.\nThe signup submit path was resetting local form state before the duplicate-email response returned. `watchSignup` now keeps the typed values and only clears them after a successful redirect.\n- reproduced the wipe in the focused signup test\n- kept the duplicate-email warning inline\n- verified cursor/web#128 against the fixed branch"})).unwrap(),
            serde_json::from_value(serde_json::json!({"seq":3,"kind":"status","text":"Worked for 5m 35s"})).unwrap(),
            serde_json::from_value(serde_json::json!({"seq":4,"kind":"tool.call","name":"run tests","status":"passed","summary":"14 focused tests passed"})).unwrap(),
            serde_json::from_value(serde_json::json!({"seq":5,"kind":"verification","status":"passed","summary":"diff checked · 2 smoke shots captured"})).unwrap(),
            serde_json::from_value(serde_json::json!({"seq":6,"kind":"artifact.pull","title":"Fix signup validation","reference":"cursor/web#128","path":"src/signup.ts","additions":64,"deletions":18})).unwrap(),
            serde_json::from_value(serde_json::json!({"seq":7,"kind":"agent.message","text":"All 3 threads finished. The focused suite passes and the evidence is attached to cursor/web#128."})).unwrap(),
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
        Some("docker") | Some("docker-missing") => Some(flotilla_screens::Route::DockerMissing),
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

type Startup = (
    AppState,
    flotilla_screens::Route,
    Option<flotilla_client::FlotillaClient>,
);

fn startup_state_and_route_with(
    session_file: &flotilla_screens::logic::SessionFile,
    local_file: &Path,
) -> Startup {
    if let Some(route) = route_from_env() {
        let empty_shell = matches!(
            route,
            flotilla_screens::Route::Connect
                | flotilla_screens::Route::SessionExpired
                | flotilla_screens::Route::DockerMissing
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
    let local = flotilla_screens::logic::read_local_install(local_file);
    if let Some(connection) = flotilla_screens::logic::load_connection_credentials(session_file)
        && let Some(server) = connection.server_url
    {
        let managed_local = local.as_ref().is_some_and(|local| {
            local.server_url.trim_end_matches('/') == server.trim_end_matches('/')
        });
        if !managed_local {
            let mut client = flotilla_client::FlotillaClient::new(server);
            client.session = Some(flotilla_client::Session {
                user_id: String::new(),
                cookie: connection.cookie,
                csrf_token: connection.csrf,
            });
            return (
                AppState::default(),
                flotilla_screens::Route::Inbox,
                Some(client),
            );
        }
    }
    let Some(local) = local else {
        return (AppState::default(), flotilla_screens::Route::Connect, None);
    };
    let mut client = flotilla_client::FlotillaClient::new(local.server_url.clone());
    client.local_token = Some(local.token.clone());
    if client.healthz() && client.connect_local(&local.token).is_ok() {
        if let Some(session) = &client.session {
            flotilla_screens::logic::save_connection_credentials(
                &local.server_url,
                &session.cookie,
                &session.csrf_token,
                session_file,
            );
        }
        return (
            AppState::default(),
            flotilla_screens::Route::Inbox,
            Some(client),
        );
    }
    if flotilla_screens::logic::docker_problem().is_some() {
        return (
            AppState::default(),
            flotilla_screens::Route::DockerMissing,
            None,
        );
    }
    if flotilla_screens::logic::spawn_local_stack(
        &local,
        &flotilla_screens::logic::startup_log_file(session_file),
    ) {
        client.local_token = Some(local.token);
        return (
            AppState::default(),
            flotilla_screens::Route::Starting,
            Some(client),
        );
    }
    (AppState::default(), flotilla_screens::Route::Connect, None)
}

fn startup_state_and_route() -> Startup {
    let session_file = flotilla_screens::logic::default_session_file();
    startup_state_and_route_with(
        &session_file,
        &session_file.path.with_file_name("local.json"),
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

#[cfg(test)]
mod tests {
    use super::*;
    use flotilla_screens::logic::SessionFile;
    use std::io::{Read, Write};
    use std::net::TcpListener;
    use std::path::PathBuf;
    use std::sync::{Arc, Mutex};

    static DOCKER_ENV_LOCK: Mutex<()> = Mutex::new(());

    struct TempDir(PathBuf);
    impl TempDir {
        fn new() -> Self {
            let path = std::env::temp_dir().join(format!(
                "flotilla-startup-test-{}-{}",
                std::process::id(),
                std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .unwrap()
                    .as_nanos()
            ));
            std::fs::create_dir_all(&path).unwrap();
            Self(path)
        }
    }
    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = std::fs::remove_dir_all(&self.0);
        }
    }

    fn file_only_keyring() {
        unsafe { std::env::set_var("FLOTILLA_SESSION_FILE_ONLY", "1") };
    }

    fn tiny_server(expected_token: &'static str) -> (String, Arc<Mutex<Vec<String>>>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let url = format!("http://{}", listener.local_addr().unwrap());
        let seen = Arc::new(Mutex::new(Vec::new()));
        let seen_thread = seen.clone();
        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { continue };
                let mut bytes = Vec::new();
                let mut buf = [0u8; 1024];
                while !bytes.windows(4).any(|x| x == b"\r\n\r\n") {
                    let n = stream.read(&mut buf).unwrap_or(0);
                    if n == 0 {
                        break;
                    }
                    bytes.extend_from_slice(&buf[..n]);
                }
                let request = String::from_utf8_lossy(&bytes).to_string();
                seen_thread.lock().unwrap().push(request.clone());
                let first = request.lines().next().unwrap_or_default();
                let (status, body, cookie) = if first == "GET /healthz HTTP/1.1" {
                    ("200 OK", "ok".to_string(), "")
                } else if first == "POST /api/v1/auth/local/session HTTP/1.1"
                    && request.contains(&format!("x-flotilla-local-token: {expected_token}\r\n"))
                {
                    (
                        "200 OK",
                        "{\"userId\":\"usr_test\",\"csrfToken\":\"csrf-test\"}".to_string(),
                        "set-cookie: flotilla_session=ses_test; Path=/\r\n",
                    )
                } else {
                    ("403 Forbidden", "".to_string(), "")
                };
                let response = format!(
                    "HTTP/1.1 {status}\r\ncontent-length: {}\r\nconnection: close\r\n{cookie}\r\n{body}",
                    body.len()
                );
                let _ = stream.write_all(response.as_bytes());
            }
        });
        (url, seen)
    }

    fn files(root: &TempDir) -> (SessionFile, PathBuf) {
        (
            SessionFile {
                path: root.0.join("session.json"),
            },
            root.0.join("local.json"),
        )
    }

    #[test]
    fn saved_session_opens_inbox_without_local_install() {
        file_only_keyring();
        let temp = TempDir::new();
        let (session_file, local_file) = files(&temp);
        session_file
            .save_with_server(
                Some("http://localhost:8080"),
                "flotilla_session=saved",
                "csrf",
            )
            .unwrap();
        let (_, route, client) = startup_state_and_route_with(&session_file, &local_file);
        assert_eq!(route, flotilla_screens::Route::Inbox);
        assert_eq!(
            client.unwrap().session.unwrap().cookie,
            "flotilla_session=saved"
        );
    }

    #[test]
    fn healthy_local_install_connects_saves_and_opens_inbox() {
        file_only_keyring();
        let temp = TempDir::new();
        let (session_file, local_file) = files(&temp);
        let (url, seen) = tiny_server("token-test");
        std::fs::write(
            &local_file,
            format!(
                "{{\"serverUrl\":\"{url}\",\"token\":\"token-test\",\"home\":\"{}\"}}",
                temp.0.display()
            ),
        )
        .unwrap();
        let (_, route, client) = startup_state_and_route_with(&session_file, &local_file);
        assert_eq!(route, flotilla_screens::Route::Inbox);
        assert_eq!(client.unwrap().session.unwrap().csrf_token, "csrf-test");
        let saved = std::fs::read_to_string(&session_file.path).unwrap();
        assert!(saved.contains("flotilla_session=ses_test"));
        assert!(
            seen.lock()
                .unwrap()
                .iter()
                .any(|x| x.starts_with("POST /api/v1/auth/local/session"))
        );
    }

    #[test]
    fn down_server_with_home_starts_flotilla_and_shows_starting() {
        let _docker_guard = DOCKER_ENV_LOCK.lock().unwrap();
        file_only_keyring();
        unsafe { std::env::set_var("FLOTILLA_DOCKER_CHECK_SKIP", "1") };
        let temp = TempDir::new();
        let (session_file, local_file) = files(&temp);
        let record = temp.0.join("spawned.args");
        let script = temp.0.join("cursor");
        std::fs::write(
            &script,
            format!(
                "#!/bin/sh\nprintf '%s\\n' \"$*\" > '{}'\n",
                record.display()
            ),
        )
        .unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&script, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        std::fs::write(
            &local_file,
            format!(
                "{{\"serverUrl\":\"http://127.0.0.1:9\",\"token\":\"token-test\",\"home\":\"{}\"}}",
                temp.0.display()
            ),
        )
        .unwrap();
        let (_, route, client) = startup_state_and_route_with(&session_file, &local_file);
        assert_eq!(route, flotilla_screens::Route::Starting);
        assert_eq!(client.unwrap().local_token.as_deref(), Some("token-test"));
        for _ in 0..20 {
            if record.exists() {
                break;
            }
            std::thread::sleep(std::time::Duration::from_millis(50));
        }
        assert_eq!(
            std::fs::read_to_string(record).unwrap().trim(),
            "up --no-open"
        );
    }

    #[test]
    fn unreachable_docker_shows_docker_help_before_launching() {
        let _docker_guard = DOCKER_ENV_LOCK.lock().unwrap();
        file_only_keyring();
        unsafe {
            std::env::remove_var("FLOTILLA_DOCKER_CHECK_SKIP");
            std::env::set_var(
                "FLOTILLA_DOCKER_HOST",
                "unix:///tmp/cursor-definitely-missing-docker.sock",
            );
        }
        let temp = TempDir::new();
        let (session_file, local_file) = files(&temp);
        let script = temp.0.join("cursor");
        std::fs::write(
            &script,
            "#!/bin/sh
exit 0
",
        )
        .unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            std::fs::set_permissions(&script, std::fs::Permissions::from_mode(0o755)).unwrap();
        }
        std::fs::write(
            &local_file,
            format!(
                "{{\"serverUrl\":\"http://127.0.0.1:9\",\"token\":\"token-test\",\"home\":\"{}\"}}",
                temp.0.display()
            ),
        )
        .unwrap();
        let (_, route, client) = startup_state_and_route_with(&session_file, &local_file);
        assert_eq!(route, flotilla_screens::Route::DockerMissing);
        assert!(client.is_none());
        unsafe {
            std::env::remove_var("FLOTILLA_DOCKER_HOST");
            std::env::set_var("FLOTILLA_DOCKER_CHECK_SKIP", "1");
        }
    }

    #[test]
    fn no_usable_local_install_shows_connect() {
        file_only_keyring();
        let temp = TempDir::new();
        let (session_file, local_file) = files(&temp);
        let (_, route, client) = startup_state_and_route_with(&session_file, &local_file);
        assert_eq!(route, flotilla_screens::Route::Connect);
        assert!(client.is_none());
    }
}
