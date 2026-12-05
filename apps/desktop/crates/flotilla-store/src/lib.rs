use flotilla_protocol::{
    Approval, Captain, Digest, Event, Input, MachinePickerItem, ModelPickerItem, Project, Spent,
    PullRequest, ThreadDiff, WorkspaceFile,
    Thread,
};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

#[derive(Clone, Debug, Default, Serialize, Deserialize, PartialEq)]
pub struct AppState {
    pub threads: BTreeMap<String, Thread>,
    pub projects: BTreeMap<String, Project>,
    pub captains: BTreeMap<String, Captain>,
    pub approvals: BTreeMap<String, Approval>,
    pub digests: BTreeMap<String, Digest>,
    pub events: BTreeMap<String, Vec<Event>>,
    pub input_requests: BTreeMap<String, Input>,
    pub model_options: Vec<ModelPickerItem>,
    pub machine_options: Vec<MachinePickerItem>,
    pub diffs: BTreeMap<String, ThreadDiff>,
    pub workspace_files: BTreeMap<String, Vec<WorkspaceFile>>,
    pub pull_requests: Vec<PullRequest>,
    pub offline: bool,
}

#[derive(Clone, Debug, PartialEq)]
pub enum Action {
    UpsertThread(Thread),
    UpsertCaptain(Captain),
    UpsertApproval(Approval),
    UpsertDigest(Digest),
    Event { thread_id: String, event: Event },
    InputRequested { thread_id: String, input: Input },
    Offline(bool),
}

pub fn reduce(mut state: AppState, action: Action) -> AppState {
    match action {
        Action::UpsertThread(x) => {
            state.threads.insert(x.id.clone(), x);
        }
        Action::UpsertCaptain(x) => {
            state.captains.insert(x.id.clone(), x);
        }
        Action::UpsertApproval(x) => {
            state.approvals.insert(x.id.clone(), x);
        }
        Action::UpsertDigest(x) => {
            state.digests.insert(x.captain_id.clone(), x);
        }
        Action::Event { thread_id, event } => {
            let events = state.events.entry(thread_id).or_default();
            if events.last().is_none_or(|last| last.seq < event.seq)
                && !events.iter().any(|x| x.seq == event.seq)
            {
                events.push(event);
                events.sort_by_key(|x| x.seq);
            }
        }
        Action::InputRequested { thread_id, input } => {
            state.input_requests.insert(thread_id, input);
        }
        Action::Offline(v) => state.offline = v,
    }
    state
}

#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
pub enum NeedKind {
    Approval,
    Takeover,
    Budget,
}

#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Need {
    pub kind: NeedKind,
    pub thread_id: String,
    pub target_id: String,
    pub title: String,
    pub detail: String,
    pub meta: String,
    pub actions: Vec<String>,
    pub option_ids: Vec<String>,
    pub primary_option_id: Option<String>,
}

pub fn needs_you(state: &AppState) -> Vec<Need> {
    let mut out = Vec::new();
    for approval in state.approvals.values().filter(|x| x.state == "open") {
        out.push(Need {
            kind: NeedKind::Approval,
            thread_id: approval.thread_id.clone(),
            target_id: approval.id.clone(),
            title: approval.question.clone(),
            detail: approval
                .detail
                .as_ref()
                .and_then(|x| {
                    x.as_str().map(str::to_owned).or_else(|| {
                        x.get("command")
                            .or_else(|| x.get("summary"))
                            .or_else(|| x.get("description"))
                            .and_then(|value| value.as_str())
                            .map(str::to_owned)
                    })
                })
                .unwrap_or_else(|| "The Captain is waiting for an answer".into()),
            meta: format!(
                "{} · {}",
                approval.kind,
                state
                    .threads
                    .get(&approval.thread_id)
                    .map(|thread| thread.title.as_str())
                    .unwrap_or(approval.thread_id.as_str())
            ),
            actions: approval.options.iter().map(|x| x.label.clone()).collect(),
            option_ids: approval.options.iter().map(|x| x.id.clone()).collect(),
            primary_option_id: approval.options.first().map(|x| x.id.clone()),
        });
    }
    for thread_id in state.input_requests.keys() {
        out.push(Need {
            kind: NeedKind::Takeover,
            thread_id: thread_id.clone(),
            target_id: thread_id.clone(),
            title: "Computer needs input".into(),
            detail: "The Captain stopped at a screen only you can use".into(),
            meta: format!(
                "computer · {}",
                state
                    .threads
                    .get(thread_id)
                    .map(|thread| thread.title.as_str())
                    .unwrap_or(thread_id.as_str())
            ),
            actions: vec!["Take over".into()],
            option_ids: vec![],
            primary_option_id: None,
        });
    }
    for thread in state.threads.values() {
        if budget_exceeded(thread.budget.as_ref(), thread.spent.as_ref()) {
            out.push(Need {
                kind: NeedKind::Budget,
                thread_id: thread.id.clone(),
                target_id: thread.id.clone(),
                title: format!("Budget cap reached: {}", thread.title),
                detail: "Spending stopped at the configured cap".into(),
                meta: format!("budget · {}", thread.title),
                actions: vec!["Raise cap…".into(), "Stop thread".into()],
                option_ids: vec![],
                primary_option_id: None,
            });
        }
    }
    out.sort_by(|a, b| (&a.kind, &a.thread_id).cmp(&(&b.kind, &b.thread_id)));
    out
}

fn budget_exceeded(budget: Option<&flotilla_protocol::Budget>, spent: Option<&Spent>) -> bool {
    match (budget.and_then(|x| x.max_usd), spent.map(|x| x.usd)) {
        (Some(max), Some(used)) => max >= 0.0 && used >= max,
        _ => false,
    }
}

pub fn thread_rows(state: &AppState) -> Vec<&Thread> {
    let mut rows: Vec<_> = state.threads.values().collect();
    rows.sort_by(|a, b| {
        a.project_id
            .cmp(&b.project_id)
            .then(a.title.cmp(&b.title))
            .then(a.id.cmp(&b.id))
    });
    rows
}

pub fn crew_for<'a>(state: &'a AppState, captain_id: &str) -> Vec<&'a Thread> {
    let mut rows: Vec<_> = state
        .threads
        .values()
        .filter(|x| {
            x.captain_id.as_deref() == Some(captain_id) || x.crew_of.as_deref() == Some(captain_id)
        })
        .collect();
    rows.sort_by(|a, b| a.title.cmp(&b.title).then(a.id.cmp(&b.id)));
    rows
}

pub fn micro_usd_to_usd(value: f64) -> f64 {
    value / 1_000_000.0
}

pub fn budget_fraction(thread: &Thread) -> Option<f64> {
    let max = thread.budget.as_ref()?.max_usd?;
    if max <= 0.0 {
        return None;
    }
    Some((thread.spent.as_ref()?.usd / max).clamp(0.0, 1.0))
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn thread(id: &str, title: &str, used: f64, max: f64) -> Thread {
        serde_json::from_value(json!({"id":id,"title":title,"status":"running","budget":{"maxUsd":max},"spent":{"usd":used}})).unwrap()
    }

    #[test]
    fn needs_are_derived_and_sorted() {
        let mut state = AppState::default();
        state
            .threads
            .insert("t2".into(), thread("t2", "z", 6.0, 5.0));
        state
            .threads
            .insert("t1".into(), thread("t1", "a", 1.0, 5.0));
        state
            .threads
            .insert("t0".into(), thread("t0", "zero", 0.0, 0.0));
        let approval: Approval = serde_json::from_value(json!({"id":"a1","threadId":"t1","kind":"decision","question":"Approve?","state":"open","options":[]})).unwrap();
        state = reduce(state, Action::UpsertApproval(approval));
        state = reduce(
            state,
            Action::InputRequested {
                thread_id: "t1".into(),
                input: Input::Key {
                    key: "enter".into(),
                },
            },
        );
        let needs = needs_you(&state);
        assert_eq!(
            needs.iter().map(|x| &x.kind).collect::<Vec<_>>(),
            vec![
                &NeedKind::Approval,
                &NeedKind::Takeover,
                &NeedKind::Budget,
                &NeedKind::Budget
            ]
        );
        assert_eq!(needs[0].meta, "decision · a");
        assert_eq!(needs[1].meta, "computer · a");
    }

    #[test]
    fn duplicate_or_regressed_events_are_ignored() {
        let mut state = AppState::default();
        for seq in [2, 2, 1] {
            state = reduce(
                state,
                Action::Event {
                    thread_id: "t".into(),
                    event: Event {
                        seq,
                        kind: "message".into(),
                        data: Default::default(),
                    },
                },
            );
        }
        assert_eq!(
            state.events["t"].iter().map(|x| x.seq).collect::<Vec<_>>(),
            vec![2]
        );
    }

    #[test]
    fn event_order_property_over_generated_sequences() {
        for seed in 1..40u64 {
            let mut state = AppState::default();
            for i in 0..30u64 {
                let seq = ((seed * 31 + i * 17) % 9) + 1;
                state = reduce(
                    state,
                    Action::Event {
                        thread_id: "t".into(),
                        event: Event {
                            seq,
                            kind: "message".into(),
                            data: Default::default(),
                        },
                    },
                );
            }
            let seqs: Vec<_> = state.events["t"].iter().map(|x| x.seq).collect();
            assert_eq!(
                seqs.len(),
                seqs.iter()
                    .copied()
                    .collect::<std::collections::BTreeSet<_>>()
                    .len()
            );
            assert!(seqs.windows(2).all(|x| x[0] < x[1]));
        }
    }

    #[test]
    fn selectors_have_stable_snapshots() {
        let mut state = AppState::default();
        state
            .threads
            .insert("b".into(), thread("b", "beta", 0.0, 5.0));
        state
            .threads
            .insert("a".into(), thread("a", "alpha", 2.5, 5.0));
        assert_eq!(
            thread_rows(&state)
                .iter()
                .map(|x| x.id.as_str())
                .collect::<Vec<_>>(),
            vec!["a", "b"]
        );
        assert_eq!(budget_fraction(&state.threads["a"]), Some(0.5));
    }
    #[test]
    fn cost_totals_are_microdollars() {
        assert_eq!(micro_usd_to_usd(10_000_000.0), 10.0);
    }
}
