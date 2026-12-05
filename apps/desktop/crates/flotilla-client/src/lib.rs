use flotilla_protocol::Event;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fmt;
use std::sync::Arc;

#[derive(Clone, Debug, PartialEq, Eq)]
pub enum ClientError {
    SessionExpired,
    Forbidden,
    Http(u16, String),
    Io(String),
    Json(String),
    Unsupported(String),
}
impl fmt::Display for ClientError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "{self:?}")
    }
}
impl std::error::Error for ClientError {}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct Session {
    pub user_id: String,
    pub cookie: String,
    pub csrf_token: String,
}

#[derive(Clone, Debug)]
pub struct FlotillaClient {
    pub base_url: String,
    pub session: Option<Session>,
    pub local_token: Option<String>,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HttpResponse {
    pub status: u16,
    pub headers: BTreeMap<String, String>,
    pub body: String,
}

pub fn raw_http(
    base: &str,
    method: &str,
    path: &str,
    headers: &[(String, String)],
    body: Option<&str>,
) -> Result<HttpResponse, ClientError> {
    if !(base.starts_with("https://") || base.starts_with("http://")) {
        return Err(ClientError::Unsupported(
            "base URL must use http:// or https://".into(),
        ));
    }
    let url = format!("{}{}", base.trim_end_matches('/'), path);
    let connector =
        ureq::native_tls::TlsConnector::new().map_err(|e| ClientError::Io(e.to_string()))?;
    let agent = ureq::AgentBuilder::new()
        .tls_connector(Arc::new(connector))
        .build();
    let mut request = agent.request(method, &url);
    for (k, v) in headers {
        request = request.set(k, v);
    }
    let result = if let Some(body) = body {
        request
            .set("content-type", "application/json")
            .send_string(body)
    } else {
        request.call()
    };
    let response = match result {
        Ok(x) => x,
        Err(ureq::Error::Status(_, x)) => x,
        Err(e) => return Err(ClientError::Io(e.to_string())),
    };
    let status = response.status();
    let mut headers = BTreeMap::new();
    for name in response.headers_names() {
        if let Some(value) = response.header(&name) {
            headers.insert(name.to_ascii_lowercase(), value.to_string());
        }
    }
    let body = response
        .into_string()
        .map_err(|e| ClientError::Io(e.to_string()))?;
    Ok(HttpResponse {
        status,
        headers,
        body,
    })
}

fn redact_secret(input: &str) -> String {
    let mut out = input.to_string();
    let mut pos = 0;
    while let Some(rel) = out[pos..].find("flotilla_session=") {
        let start = pos + rel;
        let value = start + "flotilla_session=".len();
        let end = out[value..]
            .find([';', ' ', '\n', '"'])
            .map(|x| value + x)
            .unwrap_or(out.len());
        out.replace_range(value..end, "<redacted>");
        pos = value + "<redacted>".len();
    }
    out.replace("csrfToken", "csrf_token")
}

fn normalize_event_value(mut value: serde_json::Value) -> Option<serde_json::Value> {
    let object = value.as_object_mut()?;
    if let Some(payload) = object
        .get("payload")
        .and_then(serde_json::Value::as_object)
        .cloned()
    {
        for (key, payload_value) in payload {
            if !object.contains_key(&key) {
                object.insert(key, payload_value);
            }
        }
    }
    Some(value)
}

impl FlotillaClient {
    pub fn new(base_url: impl Into<String>) -> Self {
        Self {
            base_url: base_url.into(),
            session: None,
            local_token: None,
        }
    }

    pub fn login(&mut self, email: &str, password: &str) -> Result<(), ClientError> {
        let body = serde_json::json!({"email":email,"password":password}).to_string();
        let res = raw_http(
            &self.base_url,
            "POST",
            "/api/v1/auth/login",
            &[],
            Some(&body),
        )?;
        if res.status == 401 {
            return Err(ClientError::SessionExpired);
        }
        if res.status / 100 != 2 {
            return Err(ClientError::Http(res.status, redact_secret(&res.body)));
        }
        self.accept_session(res)
    }

    pub fn connect_local(&mut self, token: &str) -> Result<(), ClientError> {
        let res = raw_http(
            &self.base_url,
            "POST",
            "/api/v1/auth/local/session",
            &[("x-flotilla-local-token".into(), token.into())],
            None,
        )?;
        if res.status == 401 || res.status == 403 {
            return Err(ClientError::Forbidden);
        }
        if res.status / 100 != 2 {
            return Err(ClientError::Http(res.status, redact_secret(&res.body)));
        }
        self.accept_session(res)
    }

    pub fn healthz(&self) -> bool {
        raw_http(&self.base_url, "GET", "/healthz", &[], None)
            .is_ok_and(|x| x.status == 200 && x.body.trim() == "ok")
    }

    fn accept_session(&mut self, res: HttpResponse) -> Result<(), ClientError> {
        let json: serde_json::Value =
            serde_json::from_str(&res.body).map_err(|e| ClientError::Json(e.to_string()))?;
        let set_cookie = res.headers.get("set-cookie").cloned().unwrap_or_default();
        let cookie = set_cookie.split(';').next().unwrap_or_default().to_string();
        self.session = Some(Session {
            user_id: json
                .get("userId")
                .and_then(|x| x.as_str())
                .unwrap_or_default()
                .into(),
            cookie,
            csrf_token: json
                .get("csrfToken")
                .and_then(|x| x.as_str())
                .unwrap_or_default()
                .into(),
        });
        Ok(())
    }

    fn headers(&self, extra: &[(String, String)]) -> Vec<(String, String)> {
        let mut out = extra.to_vec();
        if let Some(session) = &self.session {
            out.push(("cookie".into(), session.cookie.clone()));
            out.push(("x-flotilla-csrf".into(), session.csrf_token.clone()));
        }
        out
    }

    fn reconnect_local(&mut self) -> Result<(), ClientError> {
        let Some(token) = self.local_token.clone() else {
            return Err(ClientError::SessionExpired);
        };
        self.connect_local(&token)
    }

    pub fn get_json(&mut self, path: &str) -> Result<serde_json::Value, ClientError> {
        let mut res = raw_http(&self.base_url, "GET", path, &self.headers(&[]), None)?;
        if res.status == 401 && self.local_token.is_some() {
            self.reconnect_local()?;
            res = raw_http(&self.base_url, "GET", path, &self.headers(&[]), None)?;
        }
        match res.status {
            401 => Err(ClientError::SessionExpired),
            403 => Err(ClientError::Forbidden),
            x if x / 100 == 2 => {
                serde_json::from_str(&res.body).map_err(|e| ClientError::Json(e.to_string()))
            }
            x => Err(ClientError::Http(x, redact_secret(&res.body))),
        }
    }

    pub fn post_json(
        &mut self,
        path: &str,
        body: &serde_json::Value,
    ) -> Result<serde_json::Value, ClientError> {
        let mut res = raw_http(
            &self.base_url,
            "POST",
            path,
            &self.headers(&[]),
            Some(&body.to_string()),
        )?;
        if res.status == 401 && self.local_token.is_some() {
            self.reconnect_local()?;
            res = raw_http(
                &self.base_url,
                "POST",
                path,
                &self.headers(&[]),
                Some(&body.to_string()),
            )?;
        }
        match res.status {
            401 => Err(ClientError::SessionExpired),
            403 => Err(ClientError::Forbidden),
            x if x / 100 == 2 && res.body.trim().is_empty() => Ok(serde_json::Value::Null),
            x if x / 100 == 2 => {
                serde_json::from_str(&res.body).map_err(|e| ClientError::Json(e.to_string()))
            }
            x => Err(ClientError::Http(x, redact_secret(&res.body))),
        }
    }

    pub fn threads(&mut self) -> Result<Vec<flotilla_protocol::Thread>, ClientError> {
        serde_json::from_value(self.get_json("/api/v1/threads")?)
            .map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn captains(&mut self) -> Result<Vec<flotilla_protocol::Captain>, ClientError> {
        let value = self.get_json("/api/v1/captains")?;
        serde_json::from_value(value.get("items").cloned().unwrap_or(value))
            .map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn projects(&mut self) -> Result<Vec<flotilla_protocol::Project>, ClientError> {
        serde_json::from_value(self.get_json("/api/v1/projects")?)
            .map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn create_captain(
        &mut self,
        title: &str,
        purpose: &str,
    ) -> Result<flotilla_protocol::Captain, ClientError> {
        let value = self.post_json(
            "/api/v1/captains",
            &serde_json::json!({"title":title,"purpose":purpose}),
        )?;
        serde_json::from_value(value).map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn approvals(&mut self) -> Result<Vec<flotilla_protocol::Approval>, ClientError> {
        serde_json::from_value(self.get_json("/api/v1/approvals")?)
            .map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn model_picker(&mut self) -> Result<Vec<flotilla_protocol::ModelPickerItem>, ClientError> {
        let value = self.get_json("/api/v1/models/picker")?;
        serde_json::from_value(value.get("items").cloned().unwrap_or(value))
            .map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn pull_requests(
        &mut self,
    ) -> Result<Vec<flotilla_protocol::PullRequest>, ClientError> {
        let value = self.get_json("/api/v1/pulls")?;
        serde_json::from_value(value.get("items").cloned().unwrap_or(value))
            .map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn thread_files(
        &mut self,
        thread_id: &str,
    ) -> Result<Vec<flotilla_protocol::WorkspaceFile>, ClientError> {
        let path = format!("/api/v1/threads/{thread_id}/machine/files");
        let value = self.get_json(&path)?;
        serde_json::from_value(value.get("items").cloned().unwrap_or(value))
            .map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn thread_diff(
        &mut self,
        thread_id: &str,
    ) -> Result<flotilla_protocol::ThreadDiff, ClientError> {
        let path = format!("/api/v1/threads/{}/diff", thread_id);
        let value = self.get_json(&path)?;
        serde_json::from_value(value).map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn machine_picker(
        &mut self,
    ) -> Result<Vec<flotilla_protocol::MachinePickerItem>, ClientError> {
        let value = self.get_json("/api/v1/devices/machine-picker")?;
        serde_json::from_value(value.get("items").cloned().unwrap_or(value))
            .map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn digest(&mut self, captain_id: &str) -> Result<flotilla_protocol::Digest, ClientError> {
        serde_json::from_value(self.get_json(&format!("/api/v1/captains/{captain_id}/digest"))?)
            .map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn answer_approval(
        &mut self,
        approval_id: &str,
        option_id: &str,
    ) -> Result<serde_json::Value, ClientError> {
        self.post_json(
            &format!("/api/v1/approvals/{approval_id}/answer"),
            &serde_json::json!({"optionId":option_id}),
        )
    }

    pub fn answer_approval_with_value(
        &mut self,
        approval_id: &str,
        option_id: &str,
        value: f64,
    ) -> Result<serde_json::Value, ClientError> {
        self.post_json(
            &format!("/api/v1/approvals/{approval_id}/answer"),
            &serde_json::json!({"optionId":option_id,"value":value}),
        )
    }

    pub fn thread(&mut self, thread_id: &str) -> Result<flotilla_protocol::Thread, ClientError> {
        serde_json::from_value(self.get_json(&format!("/api/v1/threads/{thread_id}"))?)
            .map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn thread_messages(&mut self, thread_id: &str) -> Result<Vec<Event>, ClientError> {
        let mut events = Vec::new();
        let mut after = 0;
        loop {
            let value = self.get_json(&format!(
                "/api/v1/threads/{thread_id}/messages?after={after}&limit=500"
            ))?;
            let rows = value
                .as_array()
                .ok_or_else(|| ClientError::Json("messages response was not an array".into()))?;
            let count = rows.len();
            if count == 0 {
                break;
            }
            for row in rows {
                let normalized = normalize_event_value(row.clone())
                    .ok_or_else(|| ClientError::Json("message row was not an object".into()))?;
                let event: Event = serde_json::from_value(normalized)
                    .map_err(|e| ClientError::Json(e.to_string()))?;
                after = after.max(event.seq);
                events.push(event);
            }
            if count < 500 {
                break;
            }
        }
        Ok(events)
    }

    pub fn create_thread(
        &mut self,
        title: &str,
        prompt: &str,
        engine: Option<&flotilla_protocol::ModelPickerItem>,
        effort: Option<&str>,
        project_id: Option<&str>,
        device_id: Option<&str>,
    ) -> Result<flotilla_protocol::Thread, ClientError> {
        let value = self.post_json(
            "/api/v1/threads",
            &serde_json::json!({
                "title":title,
                "prompt":prompt,
                "engine":{
                    "adapter":engine.map(|x|x.adapter.as_str()).unwrap_or("fake"),
                    "model":engine.map(|x|x.model.as_str()).unwrap_or("fake-small"),
                    "effort":effort,
                    "connectionId":engine.map(|x|x.connection_id.as_str()).unwrap_or("free")
                },
                "projectId":project_id,
                "deviceId":device_id
            }),
        )?;
        serde_json::from_value(value).map_err(|e| ClientError::Json(e.to_string()))
    }

    pub fn message_thread(
        &mut self,
        thread_id: &str,
        text: &str,
        mode: &str,
    ) -> Result<(), ClientError> {
        self.post_json(
            &format!("/api/v1/threads/{thread_id}/message"),
            &serde_json::json!({"text":text,"mode":mode}),
        )?;
        Ok(())
    }

    pub fn interrupt_thread(&mut self, thread_id: &str) -> Result<(), ClientError> {
        self.post_json(
            &format!("/api/v1/threads/{thread_id}/interrupt"),
            &serde_json::json!({}),
        )?;
        Ok(())
    }

    pub fn stop_thread(&mut self, thread_id: &str) -> Result<(), ClientError> {
        self.post_json(
            &format!("/api/v1/threads/{thread_id}/stop"),
            &serde_json::json!({}),
        )?;
        Ok(())
    }

    pub fn raise_budget_by_message(
        &mut self,
        thread_id: &str,
        max_usd: f64,
    ) -> Result<(), ClientError> {
        self.message_thread(thread_id, &format!("/budget {max_usd}"), "steer")
    }
}

#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct SseFrame {
    pub id: Option<u64>,
    pub event: String,
    pub data: String,
}

pub fn parse_sse_chunk(input: &str) -> (Vec<SseFrame>, String) {
    let mut frames = Vec::new();
    let mut parts = input.split("\n\n").peekable();
    while let Some(block) = parts.next() {
        if parts.peek().is_none() && !input.ends_with("\n\n") {
            return (frames, block.to_string());
        }
        let mut frame = SseFrame::default();
        for line in block.lines() {
            if let Some(x) = line.strip_prefix("id: ") {
                frame.id = x.parse().ok();
            }
            if let Some(x) = line.strip_prefix("event: ") {
                frame.event = x.into();
            }
            if let Some(x) = line.strip_prefix("data: ") {
                if !frame.data.is_empty() {
                    frame.data.push('\n');
                }
                frame.data.push_str(x);
            }
        }
        if !frame.event.is_empty() || !frame.data.is_empty() {
            frames.push(frame);
        }
    }
    (frames, String::new())
}

#[derive(Clone, Debug, Default)]
pub struct SseCursor {
    pub last_seq: u64,
    seen: Vec<u64>,
}

impl SseCursor {
    pub fn accept(&mut self, frame: &SseFrame) -> Option<Event> {
        let seq = frame.id?;
        if seq <= self.last_seq || self.seen.contains(&seq) {
            return None;
        }
        self.seen.push(seq);
        self.last_seq = self.last_seq.max(seq);
        let mut value: serde_json::Value = serde_json::from_str(&frame.data).ok()?;
        value.as_object_mut()?.insert("seq".into(), seq.into());
        serde_json::from_value(normalize_event_value(value)?).ok()
    }

    pub fn reconnect_path(&self, thread_id: &str) -> String {
        format!("/api/v1/threads/{thread_id}/stream?after={}", self.last_seq)
    }
}

pub fn backoff_ms(attempt: u32) -> u64 {
    (100u64 << attempt.min(5)).min(3_000)
}

pub fn computer_ws_protocol(csrf: &str) -> String {
    format!("flotilla-csrf-{}", csrf)
}

pub struct ComputerConnection {
    socket: tungstenite::WebSocket<tungstenite::stream::MaybeTlsStream<std::net::TcpStream>>,
}

impl ComputerConnection {
    pub fn connect(
        base_url: &str,
        thread_id: &str,
        session: &Session,
    ) -> Result<Self, ClientError> {
        let ws_base = base_url
            .replacen("https://", "wss://", 1)
            .replacen("http://", "ws://", 1);
        let uri: tungstenite::http::Uri = format!(
            "{}/api/v1/threads/{thread_id}/computer/live",
            ws_base.trim_end_matches('/')
        )
        .parse()
        .map_err(|_| ClientError::Unsupported("invalid websocket URL".into()))?;
        let request = tungstenite::ClientRequestBuilder::new(uri)
            .with_header("cookie", session.cookie.clone())
            .with_sub_protocol(computer_ws_protocol(&session.csrf_token));
        let (socket, _) =
            tungstenite::connect(request).map_err(|e| ClientError::Io(e.to_string()))?;
        Ok(Self { socket })
    }

    pub fn send_input(&mut self, input: &flotilla_protocol::Input) -> Result<(), ClientError> {
        let body = serde_json::json!({"type":"input","input":input}).to_string();
        self.socket
            .send(tungstenite::Message::Text(body.into()))
            .map_err(|e| ClientError::Io(e.to_string()))
    }

    pub fn read_json(&mut self) -> Result<serde_json::Value, ClientError> {
        loop {
            match self
                .socket
                .read()
                .map_err(|e| ClientError::Io(e.to_string()))?
            {
                tungstenite::Message::Text(x) => {
                    return serde_json::from_str(x.as_str())
                        .map_err(|e| ClientError::Json(e.to_string()));
                }
                tungstenite::Message::Ping(x) => self
                    .socket
                    .send(tungstenite::Message::Pong(x))
                    .map_err(|e| ClientError::Io(e.to_string()))?,
                tungstenite::Message::Close(_) => return Err(ClientError::SessionExpired),
                _ => {}
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reconnect_resumes_after_last_seq_and_dedupes() {
        let mut cursor = SseCursor::default();
        let input = "id: 1\nevent: message\ndata: {\"kind\":\"message\",\"text\":\"a\"}\n\nid: 3\nevent: message\ndata: {\"kind\":\"message\",\"text\":\"c\"}\n\n";
        let (frames, rest) = parse_sse_chunk(input);
        assert_eq!(rest, "");
        let accepted: Vec<_> = frames.iter().filter_map(|x| cursor.accept(x)).collect();
        assert_eq!(
            accepted.iter().map(|x| x.seq).collect::<Vec<_>>(),
            vec![1, 3]
        );
        assert!(cursor.accept(&frames[0]).is_none());
        assert_eq!(
            cursor.reconnect_path("thr_1"),
            "/api/v1/threads/thr_1/stream?after=3"
        );
    }

    #[test]
    fn nested_event_payload_is_flattened_for_native_consumers() {
        let mut cursor = SseCursor::default();
        let input = "id: 4\nevent: agent.message\ndata: {\"kind\":\"agent.message\",\"payload\":{\"text\":\"nested\"}}\n\n";
        let (frames, rest) = parse_sse_chunk(input);
        assert_eq!(rest, "");
        let event = cursor.accept(&frames[0]).unwrap();
        assert_eq!(
            event.data.get("text").and_then(|x| x.as_str()),
            Some("nested")
        );
    }

    #[test]
    fn partial_sse_frame_is_buffered() {
        let (frames, rest) = parse_sse_chunk("id: 2\nevent: message\nda");
        assert!(frames.is_empty());
        assert_eq!(rest, "id: 2\nevent: message\nda");
    }

    #[test]
    fn auth_errors_are_distinct_and_protocol_hides_csrf_shape() {
        assert_eq!(ClientError::SessionExpired.to_string(), "SessionExpired");
        assert_eq!(computer_ws_protocol("abc"), "flotilla-csrf-abc");
        assert_eq!(backoff_ms(0), 100);
        assert_eq!(backoff_ms(9), 3000);
    }

    #[test]
    fn logs_never_contain_sentinel_secret() {
        let log = redact_secret(
            "set-cookie: flotilla_session=SENTINEL_SECRET; body {\"csrfToken\":\"x\"}",
        );
        assert!(!log.contains("SENTINEL_SECRET"));
    }
    #[test]
    fn computer_socket_round_trip() {
        let server = flotilla_fake::FakeWsServer::start().unwrap();
        let session = Session {
            user_id: "u".into(),
            cookie: "flotilla_session=test".into(),
            csrf_token: "csrf".into(),
        };
        let mut socket = ComputerConnection::connect(&server.url, "thr_1", &session).unwrap();
        socket
            .send_input(&flotilla_protocol::Input::Key {
                key: "enter".into(),
            })
            .unwrap();
        let frame = socket.read_json().unwrap();
        assert_eq!(frame["type"], "frame");
        assert!(!frame.to_string().contains("enter"));
    }
    #[test]
    fn typed_snapshot_endpoints() {
        let server =
            flotilla_fake::FakeServer::start(flotilla_fake::FakeScript::default()).unwrap();
        let mut client = FlotillaClient::new(&server.url);
        client.login("mehdi@example.test", "correct horse").unwrap();
        assert_eq!(client.threads().unwrap()[0].id, "thr_1");
        assert_eq!(client.captains().unwrap()[0].id, "cap_1");
        assert_eq!(client.approvals().unwrap()[0].id, "apr_1");
        assert_eq!(client.digest("cap_1").unwrap().captain_id, "cap_1");
        assert_eq!(
            client.create_captain("Captain 2", "Coordinate crew work").unwrap().id,
            "cap_new"
        );
        assert_eq!(client.machine_picker().unwrap()[0].id, "cloud");
        assert_eq!(client.thread_files("thr_1").unwrap()[0].path, "repo/package.json");
        assert_eq!(client.pull_requests().unwrap()[0].number, 128);
        let events = client.thread_messages("thr_1").unwrap();
        assert_eq!(events[0].seq, 1);
        assert_eq!(
            events[0].data.get("text").and_then(|x| x.as_str()),
            Some("hello from payload")
        );
    }
    #[test]
    fn expired_session_reconnects_local_and_retries_request() {
        let script = flotilla_fake::FakeScript::default();
        let server = flotilla_fake::FakeServer::start(script.clone()).unwrap();
        let mut client = FlotillaClient::new(server.url.clone());
        client.session = Some(Session {
            user_id: "u".into(),
            cookie: "flotilla_session=expired".into(),
            csrf_token: "expired".into(),
        });
        client.local_token = Some("local-test-token".into());
        assert_eq!(client.threads().unwrap()[0].id, "thr_1");
        assert_eq!(client.session.as_ref().unwrap().cookie, script.cookie);
        assert_eq!(client.session.as_ref().unwrap().csrf_token, script.csrf);
    }

    #[test]
    fn answer_approval_posts_inline_action() {
        let server =
            flotilla_fake::FakeServer::start(flotilla_fake::FakeScript::default()).unwrap();
        let mut client = FlotillaClient::new(server.url.clone());
        client.session = Some(Session {
            user_id: "u".into(),
            cookie: flotilla_fake::FakeScript::default().cookie,
            csrf_token: flotilla_fake::FakeScript::default().csrf,
        });
        let value = client.answer_approval("apr_1", "approve").unwrap();
        assert_eq!(value["state"], "answered");
    }
}
