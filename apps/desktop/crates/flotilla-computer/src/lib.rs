use flotilla_protocol::{Frame, Input};

pub fn map_input(input: Input, view_width: f64, view_height: f64) -> Input {
    let sx = 1280.0 / view_width.max(1.0);
    let sy = 800.0 / view_height.max(1.0);
    match input {
        Input::Click { x, y } => Input::Click {
            x: x * sx,
            y: y * sy,
        },
        Input::Scroll { dx, dy } => Input::Scroll {
            dx: dx * sx,
            dy: dy * sy,
        },
        other => other,
    }
}

pub fn frame_message(frame: &Frame) -> String {
    let mut value = serde_json::json!({"type":"frame","width":frame.width,"height":frame.height});
    if frame.native_dialogs.is_some() {
        value["nativeDialogs"] = serde_json::Value::String("present".into());
    }
    value.to_string()
}

pub fn input_message(input: &Input) -> String {
    serde_json::json!({"type":"input","input":input}).to_string()
}

pub fn contains_secret_material(log: &str) -> bool {
    log.contains("SENTINEL_SECRET") || log.contains("frame.base64") || log.contains("password=")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn click_maps_to_1280x800() {
        assert_eq!(
            map_input(Input::Click { x: 320.0, y: 200.0 }, 640.0, 400.0),
            Input::Click { x: 640.0, y: 400.0 }
        );
    }

    #[test]
    fn frame_message_never_carries_frame_bytes() {
        let frame = Frame {
            base64: "SENTINEL_SECRET".into(),
            native_dialogs: None,
            width: 1280,
            height: 800,
        };
        let msg = frame_message(&frame);
        assert!(!msg.contains("SENTINEL_SECRET"));
        assert!(!contains_secret_material(&msg));
    }
}
