use gpui::{Context, Render, SharedString, Window, WindowOptions, div, prelude::*, rgb};

pub mod tokens {
    pub const BG_APP: u32 = 0x0b0b0c;
    pub const TEXT_1: u32 = 0xececee;
    pub const NEEDS: u32 = 0xf97316;
}

pub struct HelloWindow;

impl Render for HelloWindow {
    fn render(&mut self, _window: &mut Window, _cx: &mut Context<Self>) -> impl IntoElement {
        div()
            .flex()
            .items_center()
            .justify_center()
            .size_full()
            .bg(rgb(tokens::BG_APP))
            .text_color(rgb(tokens::TEXT_1))
            .child("Flotilla")
    }
}

pub fn run_hello() {
    gpui_platform::application().run(|cx| {
        let mut options = WindowOptions::default();
        if let Some(titlebar) = options.titlebar.as_mut() {
            titlebar.title = Some(SharedString::from("Flotilla"));
        }
        cx.open_window(options, |_, cx| cx.new(|_| HelloWindow))
            .ok();
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_contract() {
        assert_eq!(tokens::BG_APP, 0x0b0b0c);
        assert_eq!(tokens::NEEDS, 0xf97316);
    }
}
