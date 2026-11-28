use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Thread {
    pub id: String,
    pub title: String,
    pub status: String,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub captain_id: Option<String>,
    #[serde(default)]
    pub crew_of: Option<String>,
    #[serde(default)]
    pub cost_usd: Option<f64>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Captain {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub face: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Approval {
    pub id: String,
    pub thread_id: String,
    pub kind: String,
    pub question: String,
    pub state: String,
    #[serde(default)]
    pub options: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Budget {
    pub used_usd: f64,
    pub cap_usd: f64,
    #[serde(default)]
    pub hard_stop: bool,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Frame {
    pub base64: String,
    #[serde(default)]
    pub native_dialogs: Option<String>,
    #[serde(default = "frame_width")]
    pub width: u32,
    #[serde(default = "frame_height")]
    pub height: u32,
}
const fn frame_width() -> u32 {
    1280
}
const fn frame_height() -> u32 {
    800
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(tag = "type", rename_all = "snake_case")]
pub enum Input {
    Click { x: f64, y: f64 },
    Type { text: String },
    Key { key: String },
    Scroll { dx: f64, dy: f64 },
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Event {
    pub seq: u64,
    pub kind: String,
    #[serde(flatten)]
    pub data: Map<String, Value>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct Digest {
    pub captain_id: String,
    pub needs_you: Vec<String>,
    pub in_progress: Vec<String>,
    pub pull_requests: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fixtures_round_trip() {
        for name in [
            "thread.json",
            "captain.json",
            "approval.json",
            "budget.json",
            "frame.json",
            "digest.json",
        ] {
            let raw = std::fs::read_to_string(format!("../../fixtures/protocol/{name}")).unwrap();
            let value: Value = serde_json::from_str(&raw).unwrap();
            assert_eq!(serde_json::to_value(&value).unwrap(), value);
        }
    }

    #[test]
    fn typed_round_trip_and_unknown_event_data_survives() {
        let raw = r#"{"seq":9,"kind":"future.kind","answer":42}"#;
        let event: Event = serde_json::from_str(raw).unwrap();
        assert_eq!(event.kind, "future.kind");
        assert_eq!(serde_json::to_string(&event).unwrap(), raw);
    }

    #[test]
    fn input_round_trip() {
        let input = Input::Click { x: 12.5, y: 30.0 };
        assert_eq!(
            serde_json::to_string(&input).unwrap(),
            r#"{"type":"click","x":12.5,"y":30.0}"#
        );
    }
}
