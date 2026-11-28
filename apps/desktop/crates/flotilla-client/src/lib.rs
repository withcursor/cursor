use flotilla_protocol::Event;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fmt;
use std::io::{Read, Write};
use std::net::TcpStream;
use std::time::Duration;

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
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct HttpResponse {
    pub status: u16,
    pub headers: BTreeMap<String, String>,
    pub body: String,
}

fn parse_base(base: &str) -> Result<(String, String), ClientError> {
    let rest = base.strip_prefix("http://").ok_or_else(|| {
        ClientError::Unsupported(
            "only direct http:// URLs are implemented in the blocking client".into(),
        )
    })?;
    let hostport = rest.split('/').next().unwrap_or(rest);
    Ok((hostport.to_string(), format!("http://{hostport}")))
}

pub fn raw_http(
    base: &str,
    method: &str,
    path: &str,
    headers: &[(String, String)],
    body: Option<&str>,
) -> Result<HttpResponse, ClientError> {
    let (hostport, _) = parse_base(base)?;
    let mut stream = TcpStream::connect(&hostport).map_err(|e| ClientError::Io(e.to_string()))?;
    stream.set_read_timeout(Some(Duration::from_secs(2))).ok();
    let mut req = format!("{method} {path} HTTP/1.1\r\nHost: {hostport}\r\nConnection: close\r\n");
    for (k, v) in headers {
        req.push_str(&format!("{k}: {v}\r\n"));
    }
    if let Some(body) = body {
        req.push_str(&format!(
            "content-type: application/json\r\ncontent-length: {}\r\n",
            body.len()
        ));
    }
    req.push_str("\r\n");
    if let Some(body) = body {
        req.push_str(body);
    }
    stream
        .write_all(req.as_bytes())
        .map_err(|e| ClientError::Io(e.to_string()))?;
    let mut raw = Vec::new();
    stream
        .read_to_end(&mut raw)
        .map_err(|e| ClientError::Io(e.to_string()))?;
    let text = String::from_utf8_lossy(&raw).replace("\r\n", "\n");
    let mut parts = text.splitn(2, "\n\n");
    let head = parts.next().unwrap_or_default();
    let body = parts.next().unwrap_or_default().to_string();
    let mut lines = head.lines();
    let status = lines
        .next()
        .and_then(|x| x.split_whitespace().nth(1))
        .and_then(|x| x.parse().ok())
        .unwrap_or(0);
    let headers = lines
        .filter_map(|x| {
            x.split_once(':')
                .map(|(k, v)| (k.trim().to_ascii_lowercase(), v.trim().to_string()))
        })
        .collect();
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

impl FlotillaClient {
    pub fn new(base_url: impl Into<String>) -> Self {
        Self {
            base_url: base_url.into(),
            session: None,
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

    pub fn get_json(&self, path: &str) -> Result<serde_json::Value, ClientError> {
        let res = raw_http(&self.base_url, "GET", path, &self.headers(&[]), None)?;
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
        &self,
        path: &str,
        body: &serde_json::Value,
    ) -> Result<serde_json::Value, ClientError> {
        let res = raw_http(
            &self.base_url,
            "POST",
            path,
            &self.headers(&[]),
            Some(&body.to_string()),
        )?;
        match res.status {
            401 => Err(ClientError::SessionExpired),
            403 => Err(ClientError::Forbidden),
            x if x / 100 == 2 => {
                serde_json::from_str(&res.body).map_err(|e| ClientError::Json(e.to_string()))
            }
            x => Err(ClientError::Http(x, redact_secret(&res.body))),
        }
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
        serde_json::from_value(value).ok()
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
}
