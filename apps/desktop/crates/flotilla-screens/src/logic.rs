use flotilla_protocol::{Approval, Input};
use serde_json::json;
use std::collections::BTreeMap;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ComposerDraft {
    pub text: String,
    pub files: Vec<String>,
    pub command: Option<String>,
    pub model: String,
    pub effort: String,
    pub plan: bool,
    pub access: String,
}

pub fn parse_composer(input: &str) -> ComposerDraft {
    let mut files = vec![];
    let mut command = None;
    let mut words = vec![];
    for word in input.split_whitespace() {
        if let Some(x) = word.strip_prefix('@') {
            files.push(x.into());
        } else if let Some(x) = word.strip_prefix('/') {
            command = Some(x.into());
        } else {
            words.push(word);
        }
    }
    ComposerDraft {
        text: words.join(" "),
        files,
        command,
        model: "fake-small".into(),
        effort: "medium".into(),
        plan: false,
        access: "cloud".into(),
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ApprovalDecision {
    AllowOnce,
    AllowThread,
    AlwaysProject,
    Deny,
}

pub fn approval_actions(approval: &Approval) -> Vec<ApprovalDecision> {
    let sensitive = approval.question.contains("sign in")
        || approval.question.contains("password")
        || approval
            .detail
            .as_ref()
            .is_some_and(|x| x.to_string().contains("credential"));
    let mut out = vec![ApprovalDecision::AllowOnce, ApprovalDecision::AllowThread];
    if !sensitive {
        out.push(ApprovalDecision::AlwaysProject);
    }
    out.push(ApprovalDecision::Deny);
    out
}

pub fn sensitive_rule_allowed(approval: &Approval) -> bool {
    !approval_actions(approval).is_empty() && !approval.question.contains("password")
}

fn sensitive_detail_key(key: &str) -> bool {
    let key = key.to_ascii_lowercase();
    ["secret", "password", "token", "credential", "cookie", "key"]
        .iter()
        .any(|needle| key.contains(needle))
}

pub fn approval_requester(approval: &Approval) -> Option<String> {
    approval
        .detail
        .as_ref()
        .and_then(|detail| {
            detail
                .get("requestedBy")
                .or_else(|| detail.get("requester"))
                .or_else(|| detail.get("agent"))
        })
        .and_then(|value| value.as_str())
        .map(str::to_owned)
}

pub fn approval_detail_lines(approval: &Approval) -> Vec<String> {
    let Some(detail) = approval.detail.as_ref() else {
        return Vec::new();
    };
    if let Some(text) = detail.as_str() {
        return vec![text.chars().take(180).collect()];
    }
    let mut out = Vec::new();
    if let Some(object) = detail.as_object() {
        for (key, value) in object.iter().take(8) {
            if sensitive_detail_key(key)
                || matches!(key.as_str(), "requestedBy" | "requester" | "agent")
            {
                continue;
            }
            let rendered = match value {
                serde_json::Value::String(text) => text.clone(),
                serde_json::Value::Number(number) => number.to_string(),
                serde_json::Value::Bool(flag) => flag.to_string(),
                _ => continue,
            };
            if rendered.trim().is_empty() {
                continue;
            }
            out.push(format!(
                "{key}: {}",
                rendered.chars().take(120).collect::<String>()
            ));
            if out.len() == 4 {
                break;
            }
        }
    }
    out
}

#[derive(Clone, Debug, PartialEq)]
pub struct DiffLine {
    pub old: Option<u32>,
    pub new: Option<u32>,
    pub sign: char,
    pub text: String,
}

pub fn parse_unified_diff(input: &str) -> Vec<DiffLine> {
    let mut out = vec![];
    let mut old = 0;
    let mut new = 0;
    for line in input.lines() {
        if let Some(h) = line.strip_prefix("@@") {
            let nums: Vec<u32> = h
                .split_whitespace()
                .filter_map(|x| {
                    x.trim_start_matches(['-', '+'])
                        .split(',')
                        .next()?
                        .parse()
                        .ok()
                })
                .collect();
            if nums.len() >= 2 {
                old = nums[0];
                new = nums[1];
            }
        } else if let Some(x) = line.strip_prefix('-') {
            out.push(DiffLine {
                old: Some(old),
                new: None,
                sign: '−',
                text: x.into(),
            });
            old += 1;
        } else if let Some(x) = line.strip_prefix('+') {
            out.push(DiffLine {
                old: None,
                new: Some(new),
                sign: '+',
                text: x.into(),
            });
            new += 1;
        } else if let Some(x) = line.strip_prefix(' ') {
            out.push(DiffLine {
                old: Some(old),
                new: Some(new),
                sign: ' ',
                text: x.into(),
            });
            old += 1;
            new += 1;
        }
    }
    out
}

#[derive(Clone, Debug, Default)]
pub struct Notifier {
    pub sent: Vec<String>,
    pub last_ms: u64,
}
impl Notifier {
    pub fn notify(&mut self, title: &str, now_ms: u64) -> bool {
        if now_ms.saturating_sub(self.last_ms) < 30_000 && !self.sent.is_empty() {
            return false;
        }
        self.last_ms = now_ms;
        self.sent.push(title.into());
        true
    }
}

pub fn window_title(needs: usize) -> String {
    if needs == 0 {
        "Cursor".into()
    } else {
        format!("Cursor — {needs} need you")
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum PaletteCommand {
    NewThread,
    OpenInbox,
    ToggleContextPane,
    OpenSettings,
    TakeComputer,
}

pub fn palette_label(command: &PaletteCommand) -> &'static str {
    match command {
        PaletteCommand::NewThread => "New thread",
        PaletteCommand::OpenInbox => "Open inbox",
        PaletteCommand::ToggleContextPane => "Toggle context pane",
        PaletteCommand::OpenSettings => "Open settings",
        PaletteCommand::TakeComputer => "Take computer",
    }
}

pub fn palette_match(query: &str) -> Vec<PaletteCommand> {
    let all = [
        ("new", PaletteCommand::NewThread),
        ("inbox", PaletteCommand::OpenInbox),
        ("context", PaletteCommand::ToggleContextPane),
        ("settings", PaletteCommand::OpenSettings),
        ("computer", PaletteCommand::TakeComputer),
    ];
    let query = query.trim().to_ascii_lowercase();
    all.into_iter()
        .filter(|(alias, command)| {
            query.is_empty()
                || palette_label(command).to_ascii_lowercase().contains(&query)
                || alias.contains(&query)
        })
        .map(|(_, x)| x)
        .collect()
}

fn write_owner_only(path: &std::path::Path, bytes: &[u8]) -> std::io::Result<()> {
    use std::io::Write;
    #[cfg(unix)]
    {
        use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .mode(0o600)
            .open(path)?;
        file.set_permissions(fs::Permissions::from_mode(0o600))?;
        file.write_all(bytes)
    }
    #[cfg(not(unix))]
    {
        fs::write(path, bytes)
    }
}

#[derive(Clone, Debug)]
pub struct SessionFile {
    pub path: PathBuf,
}
impl SessionFile {
    pub fn save(&self, cookie: &str, csrf: &str) -> std::io::Result<()> {
        self.save_with_server(None, cookie, csrf)
    }

    pub fn save_with_server(
        &self,
        server_url: Option<&str>,
        cookie: &str,
        csrf: &str,
    ) -> std::io::Result<()> {
        let body = json!({"serverUrl":server_url,"cookie":cookie,"csrfToken":csrf}).to_string();
        if let Some(parent) = self.path.parent() {
            fs::create_dir_all(parent)?;
        }
        write_owner_only(&self.path, body.as_bytes())?;
        Ok(())
    }
    pub fn load(&self) -> std::io::Result<(String, String)> {
        let v: serde_json::Value = serde_json::from_str(&fs::read_to_string(&self.path)?)
            .map_err(|e| std::io::Error::new(std::io::ErrorKind::InvalidData, e))?;
        Ok((
            v["cookie"].as_str().unwrap_or_default().into(),
            v["csrfToken"].as_str().unwrap_or_default().into(),
        ))
    }

    pub fn load_server_url(&self) -> Option<String> {
        let v: serde_json::Value =
            serde_json::from_str(&fs::read_to_string(&self.path).ok()?).ok()?;
        v["serverUrl"].as_str().map(str::to_string)
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct LocalInstall {
    pub server_url: String,
    pub token: String,
    pub home: String,
}

pub fn read_local_install(path: &Path) -> Option<LocalInstall> {
    let value: serde_json::Value =
        serde_json::from_str(&std::fs::read_to_string(path).ok()?).ok()?;
    let out = LocalInstall {
        server_url: value["serverUrl"].as_str()?.into(),
        token: value["token"].as_str()?.into(),
        home: value["home"].as_str().unwrap_or_default().into(),
    };
    (!out.server_url.is_empty() && !out.token.is_empty()).then_some(out)
}

pub fn local_install_file(session_file: &SessionFile) -> PathBuf {
    session_file.path.with_file_name("local.json")
}

pub fn startup_log_file(session_file: &SessionFile) -> PathBuf {
    session_file.path.with_file_name("startup.log")
}

fn docker_command(program: &str) -> Command {
    let mut command = Command::new(program);
    if let Ok(host) = std::env::var("FLOTILLA_DOCKER_HOST") {
        command.env("DOCKER_HOST", host);
    }
    command
}

/// Returns the user-facing Docker problem without contacting or changing system state.
pub fn docker_problem() -> Option<&'static str> {
    if std::env::var_os("FLOTILLA_DOCKER_CHECK_SKIP").is_some() {
        return None;
    }
    let docker_ok = docker_command("docker")
        .arg("--version")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|x| x.success())
        .unwrap_or(false);
    if !docker_ok {
        return Some("Docker isn't installed");
    }
    let compose_ok = docker_command("docker")
        .args(["compose", "version"])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|x| x.success())
        .unwrap_or(false);
    if !compose_ok {
        return Some("Docker Compose v2 isn't installed");
    }
    let daemon_ok = docker_command("docker")
        .arg("info")
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|x| x.success())
        .unwrap_or(false);
    if !daemon_ok {
        return Some("The Docker daemon isn't running");
    }
    None
}

pub fn spawn_local_stack(local: &LocalInstall, log_file: &Path) -> bool {
    let script = Path::new(&local.home).join("cursor");
    if local.home.is_empty() || !script.is_file() {
        return false;
    }
    let Ok(log) = std::fs::File::create(log_file) else {
        return false;
    };
    let Ok(log_err) = log.try_clone() else {
        return false;
    };
    let mut command = Command::new(script);
    command
        .arg("up")
        .arg("--no-open")
        .stdin(Stdio::null())
        .stdout(Stdio::from(log))
        .stderr(Stdio::from(log_err));
    if let Ok(host) = std::env::var("FLOTILLA_DOCKER_HOST") {
        command.env("DOCKER_HOST", host);
    }
    command.env("FLOTILLA_DESKTOP_PROGRESS", "1");
    command.spawn().is_ok()
}

pub fn insecure_remote_http(server_url: &str) -> bool {
    let Ok(url) = url::Url::parse(server_url) else {
        return true;
    };
    if url.scheme() != "http" {
        return false;
    }
    match url.host() {
        Some(url::Host::Ipv4(ip)) => !ip.is_loopback(),
        Some(url::Host::Ipv6(ip)) => !ip.is_loopback(),
        Some(url::Host::Domain(host)) => host != "localhost",
        None => true,
    }
}

pub fn default_session_file() -> SessionFile {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".config")))
        .unwrap_or_else(|| PathBuf::from("."));
    SessionFile {
        path: base.join("flotilla").join("session.json"),
    }
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum CredentialBackend {
    Keychain,
    File0600,
}

fn remove_keychain_or_mirror(body: &str) {
    if std::env::var_os("FLOTILLA_SESSION_FILE_ONLY").is_some() {
        return;
    }
    if let Ok(entry) = keyring::Entry::new("flotilla", "session")
        && entry.delete_credential().is_err()
    {
        let _ = entry.set_password(body);
    }
}

fn remove_file_or_mirror(file: &SessionFile, server_url: Option<&str>, cookie: &str, csrf: &str) {
    if file.path.exists() && fs::remove_file(&file.path).is_err() {
        let _ = file.save_with_server(server_url, cookie, csrf);
    }
}

pub fn save_session_credentials(cookie: &str, csrf: &str, file: &SessionFile) -> CredentialBackend {
    let body = json!({"cookie":cookie,"csrfToken":csrf}).to_string();
    if std::env::var_os("FLOTILLA_SESSION_FILE_ONLY").is_none()
        && let Ok(entry) = keyring::Entry::new("flotilla", "session")
        && entry.set_password(&body).is_ok()
    {
        remove_file_or_mirror(file, None, cookie, csrf);
        return CredentialBackend::Keychain;
    }
    if file.save(cookie, csrf).is_ok() {
        remove_keychain_or_mirror(&body);
    }
    CredentialBackend::File0600
}

pub fn load_session_credentials(file: &SessionFile) -> Option<(String, String)> {
    if std::env::var_os("FLOTILLA_SESSION_FILE_ONLY").is_none()
        && let Ok(entry) = keyring::Entry::new("flotilla", "session")
        && let Ok(body) = entry.get_password()
        && let Ok(value) = serde_json::from_str::<serde_json::Value>(&body)
    {
        let cookie = value["cookie"].as_str().unwrap_or_default().to_string();
        let csrf = value["csrfToken"].as_str().unwrap_or_default().to_string();
        if !cookie.is_empty() && !csrf.is_empty() {
            return Some((cookie, csrf));
        }
    }
    file.load()
        .ok()
        .filter(|(cookie, csrf)| !cookie.is_empty() && !csrf.is_empty())
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct StoredConnection {
    pub server_url: Option<String>,
    pub cookie: String,
    pub csrf: String,
}

pub fn save_connection_credentials(
    server_url: &str,
    cookie: &str,
    csrf: &str,
    file: &SessionFile,
) -> CredentialBackend {
    let body = json!({"serverUrl":server_url,"cookie":cookie,"csrfToken":csrf}).to_string();
    if std::env::var_os("FLOTILLA_SESSION_FILE_ONLY").is_none()
        && let Ok(entry) = keyring::Entry::new("flotilla", "session")
        && entry.set_password(&body).is_ok()
    {
        remove_file_or_mirror(file, Some(server_url), cookie, csrf);
        return CredentialBackend::Keychain;
    }
    if file
        .save_with_server(Some(server_url), cookie, csrf)
        .is_ok()
    {
        remove_keychain_or_mirror(&body);
    }
    CredentialBackend::File0600
}

pub fn load_connection_credentials(file: &SessionFile) -> Option<StoredConnection> {
    let parse = |body: &str| {
        let value = serde_json::from_str::<serde_json::Value>(body).ok()?;
        let cookie = value["cookie"].as_str().unwrap_or_default().to_string();
        let csrf = value["csrfToken"].as_str().unwrap_or_default().to_string();
        if cookie.is_empty() || csrf.is_empty() {
            return None;
        }
        Some(StoredConnection {
            server_url: value["serverUrl"].as_str().map(str::to_string),
            cookie,
            csrf,
        })
    };
    if std::env::var_os("FLOTILLA_SESSION_FILE_ONLY").is_none()
        && let Ok(entry) = keyring::Entry::new("flotilla", "session")
        && let Ok(body) = entry.get_password()
        && let Some(connection) = parse(&body)
    {
        return Some(connection);
    }
    parse(&fs::read_to_string(&file.path).ok()?)
}

pub fn computer_input_for_key(key: &str) -> Input {
    match key.len() {
        1 => Input::Type { text: key.into() },
        _ => Input::Key { key: key.into() },
    }
}

pub fn command_palette_shortcut() -> &'static str {
    if cfg!(target_os = "macos") {
        "⌘K"
    } else {
        "Ctrl+K"
    }
}

pub fn new_thread_shortcut() -> &'static str {
    if cfg!(target_os = "macos") {
        "⌘N"
    } else {
        "Ctrl+N"
    }
}

pub fn switch_model_shortcut() -> &'static str {
    if cfg!(target_os = "macos") {
        "⌘M"
    } else {
        "Ctrl+M"
    }
}

pub fn context_pane_shortcut() -> &'static str {
    if cfg!(target_os = "macos") {
        "⌘⌥B"
    } else {
        "Ctrl+Alt+B"
    }
}

pub fn keyboard_shortcuts() -> BTreeMap<&'static str, &'static str> {
    BTreeMap::from([
        ("j/k", "move"),
        ("enter", "open"),
        ("a", "primary action"),
        ("x", "dismiss"),
        (command_palette_shortcut(), "command palette"),
        (new_thread_shortcut(), "new thread"),
        (context_pane_shortcut(), "context pane"),
    ])
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum MarkdownSpan {
    Text(String),
    Code(String),
    Heading(String),
}

pub fn parse_markdown(input: &str) -> Vec<MarkdownSpan> {
    let mut out = vec![];
    for line in input.lines() {
        if let Some(x) = line.strip_prefix("# ") {
            out.push(MarkdownSpan::Heading(x.into()));
        } else if line.starts_with('`') && line.ends_with('`') && line.len() > 1 {
            out.push(MarkdownSpan::Code(line.trim_matches('`').into()));
        } else if !line.is_empty() {
            out.push(MarkdownSpan::Text(line.into()));
        }
    }
    out
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct ToolActivity {
    pub seconds: u64,
    pub tools: usize,
    pub collapsed: bool,
}

pub fn worked_for(seconds: u64, tools: usize) -> ToolActivity {
    ToolActivity {
        seconds,
        tools,
        collapsed: tools > 0,
    }
}

pub fn visible_event_window(
    total: usize,
    scroll: usize,
    viewport: usize,
) -> std::ops::Range<usize> {
    let viewport = viewport.max(1).min(total);
    let start = scroll.min(total.saturating_sub(viewport));
    start..start + viewport
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Density {
    Dense,
    Comfortable,
}

pub fn row_height(density: Density) -> u32 {
    match density {
        Density::Dense => 28,
        Density::Comfortable => 36,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn composer_mentions_commands_and_defaults() {
        let d = parse_composer("fix this @src/a.ts /plan carefully");
        assert_eq!(d.files, ["src/a.ts"]);
        assert_eq!(d.command.as_deref(), Some("plan"));
        assert_eq!(d.text, "fix this carefully");
    }

    #[test]
    fn sensitive_approval_cannot_be_saved() {
        let a:Approval=serde_json::from_value(json!({"id":"a","threadId":"t","kind":"decision","question":"sign in with password","state":"open","options":[]})).unwrap();
        assert!(!approval_actions(&a).contains(&ApprovalDecision::AlwaysProject));
        assert!(!sensitive_rule_allowed(&a));
    }

    #[test]
    fn approval_detail_is_bounded_and_redacts_sensitive_keys() {
        let approval: Approval = serde_json::from_value(serde_json::json!({
            "id":"a","threadId":"t","kind":"command","question":"Run tests?","state":"open",
            "detail":{"requestedBy":"worker","command":"cargo test","password":"do-not-show","workspace":"/tmp/work"}
        }))
        .unwrap();
        assert_eq!(approval_requester(&approval).as_deref(), Some("worker"));
        let lines = approval_detail_lines(&approval);
        assert!(lines.iter().any(|x| x.contains("cargo test")));
        assert!(
            !lines
                .iter()
                .any(|x| x.contains("do-not-show") || x.contains("password"))
        );
    }

    #[test]
    fn diff_parser_tracks_lines() {
        let rows = parse_unified_diff("@@ -41,2 +41,2 @@\n old\n-remove\n+add\n");
        assert_eq!(rows[1].sign, '−');
        assert_eq!(rows[2].new, Some(42));
    }

    #[test]
    fn notifications_throttle_and_title_counts() {
        let mut n = Notifier::default();
        assert!(n.notify("one", 1000));
        assert!(!n.notify("two", 2000));
        assert!(n.notify("two", 32_000));
        assert_eq!(window_title(2), "Cursor — 2 need you");
    }

    #[test]
    fn session_file_is_owner_only_and_palette_matches() {
        let path = std::env::temp_dir().join(format!("flotilla-test-{}", std::process::id()));
        let store = SessionFile { path: path.clone() };
        store.save("cookie", "csrf").unwrap();
        assert_eq!(store.load().unwrap(), ("cookie".into(), "csrf".into()));
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(
                fs::metadata(&path).unwrap().permissions().mode() & 0o777,
                0o600
            );
        }
        let _ = fs::remove_file(path);
        assert!(palette_match("comp").contains(&PaletteCommand::TakeComputer));
        assert!(palette_match("toggle").contains(&PaletteCommand::ToggleContextPane));
        assert!(palette_match("open settings").contains(&PaletteCommand::OpenSettings));
        assert!(keyboard_shortcuts().contains_key(command_palette_shortcut()));
        #[cfg(not(target_os = "macos"))]
        {
            assert_eq!(command_palette_shortcut(), "Ctrl+K");
            assert_eq!(new_thread_shortcut(), "Ctrl+N");
            assert_eq!(context_pane_shortcut(), "Ctrl+Alt+B");
        }
    }
    #[test]
    fn markdown_and_workedfor_contracts() {
        assert_eq!(
            parse_markdown("# Title\n`cargo test`\nbody"),
            vec![
                MarkdownSpan::Heading("Title".into()),
                MarkdownSpan::Code("cargo test".into()),
                MarkdownSpan::Text("body".into())
            ]
        );
        assert!(worked_for(4, 3).collapsed);
        assert_eq!(row_height(Density::Dense), 28);
    }

    #[test]
    fn session_credentials_fall_back_to_0600_file() {
        let path =
            std::env::temp_dir().join(format!("flotilla-session-test-{}.json", std::process::id()));
        unsafe { std::env::set_var("FLOTILLA_SESSION_FILE_ONLY", "1") };
        let backend =
            save_session_credentials("cookie", "csrf", &SessionFile { path: path.clone() });
        assert_eq!(backend, CredentialBackend::File0600);
        assert_eq!(
            load_session_credentials(&SessionFile { path: path.clone() }),
            Some(("cookie".into(), "csrf".into()))
        );
        unsafe { std::env::remove_var("FLOTILLA_SESSION_FILE_ONLY") };
        let _ = fs::remove_file(path);
    }
    #[test]
    fn remote_http_requires_tls_but_localhost_is_allowed() {
        assert!(insecure_remote_http("http://flotilla.example.com"));
        assert!(!insecure_remote_http("http://localhost:8080"));
        assert!(!insecure_remote_http("http://127.0.0.1:8080"));
        assert!(!insecure_remote_http("http://[::1]:8080"));
        assert!(insecure_remote_http("http://[::1"));
        assert!(insecure_remote_http("http://localhost.example.com"));
        assert!(!insecure_remote_http("https://flotilla.example.com"));
    }
    #[test]
    fn transcript_window_virtualizes_10k_events() {
        let range = visible_event_window(10_000, 9_995, 20);
        assert_eq!(range, 9_980..10_000);
        assert_eq!(visible_event_window(10_000, 0, 20).len(), 20);
    }
}

/* Procedural captain faces — deterministic identity + state mapping.
Mirrors apps/web/src/face.tsx; the same seed must yield the same face on
both platforms. Unknown state renders calm, never fake liveliness. */

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum FaceState {
    Idle,
    Working,
    Needs,
    Done,
    Failed,
    Calm,
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct FaceIdentity {
    pub shape: u8, // 0 blob-round, 1 rounded-square, 2 wide-oval
    pub shade: u8, // body shade step 0..3
    pub eye_gap: f32,
    pub eye_scale: f32,
    pub phase: u32, // animation phase offset in frames
}

pub fn hash_seed(seed: &str) -> u32 {
    let mut h: u32 = 2166136261;
    for b in seed.bytes() {
        h ^= b as u32;
        h = h.wrapping_mul(16777619);
    }
    h
}

pub fn face_identity(seed: &str) -> FaceIdentity {
    let h = hash_seed(if seed.is_empty() { "faceless" } else { seed });
    FaceIdentity {
        shape: (h % 3) as u8,
        shade: ((h >> 3) % 4) as u8,
        eye_gap: 4.6 + ((h >> 5) % 3) as f32 * 0.4,
        eye_scale: 1.0 + ((h >> 8) % 3) as f32 * 0.12,
        phase: (h >> 11) % 100,
    }
}

/// Map real captain/crew signals to one presence state.
pub fn face_state(
    captain_status: Option<&str>,
    crew_statuses: &[&str],
    has_open_approval: bool,
    recently_completed: bool,
) -> FaceState {
    let bad = |s: &str| matches!(s, "failed" | "error" | "stopped");
    let busy = |s: &str| matches!(s, "running" | "working" | "active" | "queued" | "pending");
    if has_open_approval
        || crew_statuses
            .iter()
            .any(|s| matches!(*s, "waiting" | "needs" | "blocked"))
    {
        return FaceState::Needs;
    }
    if captain_status.is_some_and(busy) || crew_statuses.iter().any(|s| busy(s)) {
        return FaceState::Working;
    }
    if captain_status.is_some_and(bad) || crew_statuses.iter().any(|s| bad(s)) {
        return FaceState::Failed;
    }
    if recently_completed || matches!(captain_status, Some("done" | "completed")) {
        return FaceState::Done;
    }
    if captain_status == Some("idle") || !crew_statuses.is_empty() {
        return FaceState::Idle;
    }
    FaceState::Calm
}

/// Blink/gaze cycle helpers: deterministic per-face phase so faces don't sync.
pub fn eye_openness(frame: u32, phase: u32, working: bool) -> f32 {
    let period: u32 = if working { 14 } else { 22 };
    let pos = (frame + phase) % period;
    if pos == 0 { 0.12 } else { 1.0 }
}

pub fn gaze_offset(frame: u32, phase: u32) -> f32 {
    const PATTERN: [f32; 8] = [0.0, 0.0, 0.5, 0.5, 0.0, -0.4, -0.4, 0.0];
    PATTERN[((frame / 4 + phase) % 8) as usize]
}

#[cfg(test)]
mod face_tests {
    use super::*;

    #[test]
    fn identity_is_deterministic_and_varied() {
        assert_eq!(face_identity("cap-a"), face_identity("cap-a"));
        assert_eq!(face_identity(""), face_identity("faceless"));
        let a = face_identity("captain-compass");
        let b = face_identity("captain-anchor");
        assert!(a.shape != b.shape || a.eye_gap != b.eye_gap || a.shade != b.shade);
        assert!((0..=2).contains(&a.shape));
        assert!(a.eye_gap >= 4.6 && a.eye_gap <= 5.5);
    }

    #[test]
    fn state_mapping_priority() {
        assert_eq!(face_state(None, &[], false, false), FaceState::Calm);
        assert_eq!(
            face_state(Some("running"), &[], false, false),
            FaceState::Working
        );
        assert_eq!(
            face_state(None, &["waiting"], false, false),
            FaceState::Needs
        );
        assert_eq!(
            face_state(Some("running"), &[], true, false),
            FaceState::Needs
        );
        assert_eq!(
            face_state(Some("failed"), &["running"], false, false),
            FaceState::Working
        );
        assert_eq!(
            face_state(Some("failed"), &[], false, false),
            FaceState::Failed
        );
        assert_eq!(face_state(Some("done"), &[], false, false), FaceState::Done);
        assert_eq!(face_state(None, &["idle"], false, true), FaceState::Done);
        assert_eq!(face_state(Some("idle"), &[], false, false), FaceState::Idle);
    }

    #[test]
    fn animation_cycles_are_bounded() {
        for f in 0..200 {
            let o = eye_openness(f, 7, false);
            assert!(o == 1.0 || o == 0.12);
            assert!(gaze_offset(f, 3).abs() <= 0.5);
        }
        assert_ne!(
            (0..22)
                .map(|f| eye_openness(f, 0, false))
                .fold(0.0, f32::max),
            0.12
        );
    }
}
