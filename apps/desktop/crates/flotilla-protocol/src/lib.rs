use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Budget {
    #[serde(default)]
    pub max_usd: Option<f64>,
    #[serde(default)]
    pub max_tokens: Option<u64>,
    #[serde(default)]
    pub max_wall_sec: Option<u64>,
    #[serde(default)]
    pub scope: Option<String>,
    #[serde(default)]
    pub on_hit: Option<String>,
    #[serde(default)]
    pub warn_at: Option<f64>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Spent {
    #[serde(default)]
    pub usd: f64,
    #[serde(default)]
    pub input_tokens: u64,
    #[serde(default)]
    pub output_tokens: u64,
    #[serde(default)]
    pub cache_tokens: u64,
    #[serde(default)]
    pub machine_sec: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Thread {
    pub id: String,
    pub title: String,
    pub status: String,
    #[serde(default)]
    pub code: Option<String>,
    #[serde(default)]
    pub project_id: Option<String>,
    #[serde(default)]
    pub captain_id: Option<String>,
    #[serde(default)]
    pub crew_of: Option<String>,
    #[serde(default)]
    pub budget: Option<Budget>,
    #[serde(default)]
    pub spent: Option<Spent>,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectRepo {
    #[serde(default)]
    pub provider: Option<String>,
    pub full_name: String,
    #[serde(default)]
    pub base_branch: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Project {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub code: Option<String>,
    #[serde(default)]
    pub repo: Option<ProjectRepo>,
    #[serde(default)]
    pub repos: Vec<ProjectRepo>,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Captain {
    pub id: String,
    pub title: String,
    #[serde(default)]
    pub face: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
pub struct ApprovalOption {
    pub id: String,
    pub label: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Approval {
    pub id: String,
    pub thread_id: String,
    pub kind: String,
    pub question: String,
    pub state: String,
    #[serde(default)]
    pub options: Vec<ApprovalOption>,
    #[serde(default)]
    pub captain_id: Option<String>,
    #[serde(default)]
    pub blocking: Option<bool>,
    #[serde(default)]
    pub detail: Option<Value>,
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
#[serde(rename_all = "camelCase")]
pub struct ModelPickerItem {
    pub key: String,
    pub adapter: String,
    pub model: String,
    pub display_name: String,
    #[serde(default)]
    pub efforts: Vec<String>,
    pub connection_id: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PullRequest {
    pub repo: String,
    pub number: u64,
    pub title: String,
    #[serde(default)]
    pub author: Option<String>,
    pub state: String,
    #[serde(default)]
    pub labels: Vec<String>,
    #[serde(default)]
    pub draft: bool,
    #[serde(default)]
    pub checks_state: Option<String>,
    #[serde(default)]
    pub blocked_reason: Option<String>,
    #[serde(default)]
    pub head_branch: Option<String>,
    #[serde(flatten)]
    pub extra: Map<String, Value>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceFile {
    pub path: String,
    pub size: u64,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ThreadDiff {
    pub branch: String,
    pub base: String,
    #[serde(default)]
    pub patch: String,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct MachinePickerItem {
    pub kind: String,
    pub id: String,
    pub label: String,
    #[serde(default)]
    pub platform: Option<String>,
    #[serde(default)]
    pub status: Option<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Digest {
    pub captain_id: String,
    pub digest_md: String,
    #[serde(default)]
    pub file: Option<String>,
    #[serde(default)]
    pub content: Option<String>,
    #[serde(default)]
    pub truncated: Option<bool>,
    #[serde(default)]
    pub needs_you: Vec<String>,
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
    fn project_payload_preserves_repository_identity() {
        let project: Project = serde_json::from_str(
            r#"{"id":"prj_1","name":"Web","repo":{"provider":"github","fullName":"cursor/web","baseBranch":"main"},"repos":[]}"#,
        )
        .unwrap();
        assert_eq!(project.repo.unwrap().full_name, "cursor/web");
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
