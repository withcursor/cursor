use flotilla_protocol::{Approval, Captain, Thread};
use std::io::{Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::sync::mpsc;
use std::thread;
use std::time::Duration;

#[derive(Clone, Debug)]
pub struct FakeScript {
    pub email: String,
    pub password: String,
    pub csrf: String,
    pub cookie: String,
    pub threads: Vec<Thread>,
    pub captains: Vec<Captain>,
    pub approvals: Vec<Approval>,
}

impl Default for FakeScript {
    fn default() -> Self {
        Self {
            email: "mehdi@example.test".into(), password: "correct horse".into(), csrf: "csrf-test".into(), cookie: "flotilla_session=session-test".into(),
            threads: vec![serde_json::from_str(r#"{"id":"thr_1","title":"Fix signup","status":"running","captainId":"cap_1"}"#).unwrap()],
            captains: vec![serde_json::from_str(r#"{"id":"cap_1","title":"Web captain"}"#).unwrap()],
            approvals: vec![serde_json::from_str(r#"{"id":"apr_1","threadId":"thr_1","captainId":"cap_1","kind":"decision","question":"Approve deploy?","state":"open","blocking":true,"detail":{"requestedBy":"Web captain","command":"deploy web fixture","workspace":"cursor/web"},"options":[{"id":"approve","label":"Approve"},{"id":"deny","label":"Deny"}]}"#).unwrap()],
        }
    }
}

pub struct FakeServer {
    pub url: String,
    stop: Option<mpsc::Sender<()>>,
    join: Option<thread::JoinHandle<()>>,
}

fn response(stream: &mut TcpStream, status: &str, content_type: &str, body: &str, extra: &str) {
    let out = format!(
        "HTTP/1.1 {status}\r\ncontent-type: {content_type}\r\ncontent-length: {}\r\nconnection: close\r\n{extra}\r\n{body}",
        body.len()
    );
    let _ = stream.write_all(out.as_bytes());
    let _ = stream.shutdown(Shutdown::Write);
}

impl FakeServer {
    pub fn start(script: FakeScript) -> std::io::Result<Self> {
        let listener = TcpListener::bind("127.0.0.1:0")?;
        listener.set_nonblocking(true)?;
        let addr = listener.local_addr()?;
        let (tx, rx) = mpsc::channel();
        let join = thread::spawn(move || {
            loop {
                if rx.try_recv().is_ok() {
                    break;
                }
                match listener.accept() {
                    Ok((mut stream, _)) => {
                        let _ = stream.set_nonblocking(false);
                        let _ = stream.set_read_timeout(Some(Duration::from_millis(500)));
                        let mut buf = [0u8; 8192];
                        let n = stream.read(&mut buf).unwrap_or(0);
                        let req = String::from_utf8_lossy(&buf[..n]);
                        let first = req.lines().next().unwrap_or_default();
                        let path = first.split_whitespace().nth(1).unwrap_or("/");
                        if first.starts_with("POST /api/v1/auth/login") {
                            if req.contains(&script.email) && !req.contains("wrong") {
                                let body = format!(
                                    r#"{{"userId":"usr_fake","role":"owner","csrfToken":"{}"}}"#,
                                    script.csrf
                                );
                                response(
                                    &mut stream,
                                    "200 OK",
                                    "application/json",
                                    &body,
                                    &format!("set-cookie: {}; Path=/; HttpOnly\r\n", script.cookie),
                                );
                            } else {
                                response(
                                    &mut stream,
                                    "401 Unauthorized",
                                    "application/json",
                                    r#"{"error":"invalid credentials"}"#,
                                    "",
                                );
                            }
                        } else if first.starts_with("POST /api/v1/auth/local/session") {
                            if req.contains("x-flotilla-local-token:") {
                                let body = format!(
                                    r#"{{"userId":"usr_fake","csrfToken":"{}"}}"#,
                                    script.csrf
                                );
                                response(
                                    &mut stream,
                                    "200 OK",
                                    "application/json",
                                    &body,
                                    &format!("set-cookie: {}; Path=/; HttpOnly\r\n", script.cookie),
                                );
                            } else {
                                response(
                                    &mut stream,
                                    "403 Forbidden",
                                    "application/json",
                                    r#"{"error":"forbidden"}"#,
                                    "",
                                );
                            }
                        } else if !req.contains(&script.cookie) {
                            response(
                                &mut stream,
                                "401 Unauthorized",
                                "application/json",
                                r#"{"error":"unauthorized"}"#,
                                "",
                            );
                        } else if path == "/api/v1/models/picker" {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                r#"{"items":[{"key":"fake:fake-small","adapter":"fake","model":"fake-small","displayName":"Fake small","efforts":["low","medium","high"],"connectionId":"free"}]}"#,
                                "",
                            );
                        } else if first.starts_with("POST /api/v1/threads") {
                            response(
                                &mut stream,
                                "201 Created",
                                "application/json",
                                r#"{"id":"thr_new","title":"New native thread","status":"running","captainId":"cap_1"}"#,
                                "",
                            );
                        } else if path == "/api/v1/threads" {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                &serde_json::to_string(&script.threads).unwrap(),
                                "",
                            );
                        } else if path == "/api/v1/projects" {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                r#"[{"id":"prj_1","name":"Web","code":"web","repo":{"provider":"github","fullName":"cursor/web","baseBranch":"main"},"repos":[{"provider":"github","fullName":"cursor/web","baseBranch":"main"}]}]"#,
                                "",
                            );
                        } else if path == "/api/v1/devices/machine-picker" {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                r#"{"items":[{"kind":"cloud","id":"cloud","label":"Cursor cloud"},{"kind":"device","id":"dev_1","label":"Linux laptop","platform":"linux","status":"online"}]}"#,
                                "",
                            );
                        } else if first.starts_with("POST /api/v1/captains") {
                            response(
                                &mut stream,
                                "201 Created",
                                "application/json",
                                r#"{"id":"cap_new","title":"Captain 2","status":"idle","captain":{"purpose":"Coordinate crew work"}}"#,
                                "",
                            );
                        } else if path == "/api/v1/captains" {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                &format!(
                                    r#"{{"items":{}}}"#,
                                    serde_json::to_string(&script.captains).unwrap()
                                ),
                                "",
                            );
                        } else if path == "/api/v1/captains/cap_1/digest" {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                r#"{"captainId":"cap_1","digestMd":"digest"}"#,
                                "",
                            );
                        } else if path == "/api/v1/pulls" {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                r#"{"items":[{"repo":"cursor/web","number":128,"title":"Fix signup validation","author":"capy","state":"open","labels":["signup"],"draft":false,"checksState":"passing","blockedReason":null,"headBranch":"capy/fix-signup"}]}"#,
                                "",
                            );
                        } else if path == "/api/v1/threads/thr_1/machine/files" {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                r#"{"items":[{"path":"repo/package.json","size":42},{"path":"repo/src/signup.ts","size":1204},{"path":"repo/tests/signup.test.ts","size":860}]}"#,
                                "",
                            );
                        } else if path == "/api/v1/threads/thr_1/diff" {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                r#"{"branch":"capy/fix-signup","base":"main","patch":"diff --git a/src/signup.ts b/src/signup.ts\nindex 1111111..2222222 100644\n--- a/src/signup.ts\n+++ b/src/signup.ts\n@@ -4,6 +4,7 @@\n export function signup() {\n+  validateEmail(input);\n   return createSession(input);\n }\n"}"#,
                                "",
                            );
                        } else if path.starts_with("/api/v1/threads/thr_1/messages") {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                r#"[{"id":"evt_1","threadId":"thr_1","seq":1,"runId":null,"kind":"user.message","at":"2025-12-02T00:00:00Z","source":"user","trust":"user","payload":{"text":"hello from payload"},"requestId":null}]"#,
                                "",
                            );
                        } else if first.starts_with("POST /api/v1/approvals/")
                            && path.ends_with("/answer")
                        {
                            if req.contains(r#""optionId""#) {
                                response(
                                    &mut stream,
                                    "200 OK",
                                    "application/json",
                                    r#"{"state":"answered"}"#,
                                    "",
                                );
                            } else {
                                response(
                                    &mut stream,
                                    "400 Bad Request",
                                    "application/json",
                                    r#"{"error":"missing optionId"}"#,
                                    "",
                                );
                            }
                        } else if path == "/api/v1/approvals" {
                            response(
                                &mut stream,
                                "200 OK",
                                "application/json",
                                &serde_json::to_string(&script.approvals).unwrap(),
                                "",
                            );
                        } else if path.ends_with("/stream") || path.contains("/stream?") {
                            let body = "retry: 100\nid: 1\nevent: message\ndata: {\"kind\":\"message\",\"text\":\"hello\"}\n\n";
                            response(&mut stream, "200 OK", "text/event-stream", body, "");
                        } else {
                            response(
                                &mut stream,
                                "404 Not Found",
                                "application/json",
                                r#"{"error":"not found"}"#,
                                "",
                            );
                        }
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        thread::sleep(Duration::from_millis(5))
                    }
                    Err(_) => break,
                }
            }
        });
        Ok(Self {
            url: format!("http://{addr}"),
            stop: Some(tx),
            join: Some(join),
        })
    }
}

impl Drop for FakeServer {
    fn drop(&mut self) {
        if let Some(stop) = self.stop.take() {
            let _ = stop.send(());
        }
        if let Some(join) = self.join.take() {
            let _ = join.join();
        }
    }
}

pub struct FakeWsServer {
    pub url: String,
    join: Option<thread::JoinHandle<()>>,
}

#[allow(clippy::result_large_err)]
fn ws_handshake_callback(
    req: &tungstenite::handshake::server::Request,
    mut response: tungstenite::handshake::server::Response,
) -> Result<tungstenite::handshake::server::Response, tungstenite::handshake::server::ErrorResponse>
{
    if let Some(protocol) = req.headers().get("sec-websocket-protocol") {
        response
            .headers_mut()
            .append("sec-websocket-protocol", protocol.clone());
    }
    Ok(response)
}

impl FakeWsServer {
    pub fn start() -> std::io::Result<Self> {
        let listener = TcpListener::bind("127.0.0.1:0")?;
        let addr = listener.local_addr()?;
        let join = thread::spawn(move || {
            if let Ok((stream, _)) = listener.accept()
                && let Ok(mut ws) = tungstenite::accept_hdr(stream, ws_handshake_callback)
            {
                if let Ok(tungstenite::Message::Text(input)) = ws.read() {
                    assert!(!input.as_str().contains("SENTINEL_SECRET"));
                }
                let _ = ws.send(tungstenite::Message::Text(
                    r#"{"type":"frame","width":1280,"height":800}"#.into(),
                ));
            }
        });
        Ok(Self {
            url: format!("http://{addr}"),
            join: Some(join),
        })
    }
}

impl Drop for FakeWsServer {
    fn drop(&mut self) {
        if let Some(join) = self.join.take() {
            let _ = join.join();
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use flotilla_client::{ClientError, FlotillaClient};

    #[test]
    fn fake_login_rest_and_401() {
        let server = FakeServer::start(FakeScript::default()).unwrap();
        let mut client = FlotillaClient::new(&server.url);
        client.login("mehdi@example.test", "correct horse").unwrap();
        assert_eq!(
            client.get_json("/api/v1/threads").unwrap()[0]["id"],
            "thr_1"
        );
        assert_eq!(
            client.get_json("/api/v1/approvals").unwrap()[0]["id"],
            "apr_1"
        );
        let mut wrong = FlotillaClient::new(&server.url);
        assert_eq!(
            wrong.login("mehdi@example.test", "wrong"),
            Err(ClientError::SessionExpired)
        );
    }
}
