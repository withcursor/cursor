use gpui::{
    Context, Div, FontWeight, Render, SharedString, Window, WindowOptions, div, prelude::*, px, rgb,
};
use std::borrow::Cow;

pub mod tokens;

pub fn panel() -> Div {
    div()
        .bg(rgb(tokens::BG_PANEL))
        .text_color(rgb(tokens::TEXT_1))
}

fn control(label: impl Into<SharedString>) -> Div {
    div()
        .flex()
        .flex_none()
        .items_center()
        .justify_center()
        .h(px(tokens::CONTROL_HEIGHT))
        .px_3()
        .rounded(px(tokens::RADIUS_CONTROL))
        .border_1()
        .text_size(px(tokens::TEXT_UI))
        .font_weight(FontWeight::MEDIUM)
        .cursor_pointer()
        .child(label.into())
}

/// Secondary button: raised grey fill, light text.
pub fn button(label: impl Into<SharedString>) -> Div {
    control(label)
        .bg(rgb(tokens::BG_RAISED))
        .border_color(rgb(tokens::LINE))
        .text_color(rgb(tokens::TEXT_1))
        .hover(|s| {
            s.bg(rgb(tokens::BG_ACTIVE))
                .border_color(rgb(tokens::LINE_STRONG))
        })
}

/// Primary button: near-white fill, dark text. One per view.
pub fn primary_button(label: impl Into<SharedString>) -> Div {
    control(label)
        .bg(rgb(tokens::PRIMARY))
        .border_color(rgb(tokens::PRIMARY))
        .text_color(rgb(tokens::PRIMARY_TEXT))
        .hover(|s| s.bg(rgb(tokens::TEXT_1)))
}

pub fn needs_bar(label: impl Into<SharedString>) -> Div {
    div()
        .flex()
        .items_center()
        .gap_2()
        .py_1()
        .pr_2()
        .rounded(px(4.0))
        .bg(rgb(tokens::NEEDS_DIM))
        .child(div().w(px(2.0)).h(px(16.0)).bg(rgb(tokens::NEEDS)))
        .child(div().text_color(rgb(tokens::TEXT_1)).child(label.into()))
}

pub fn needs_count(count: usize) -> Div {
    div()
        .text_size(px(tokens::TEXT_SMALL))
        .text_color(rgb(if count > 0 {
            tokens::NEEDS
        } else {
            tokens::TEXT_3
        }))
        .child(count.to_string())
}

pub fn input_shell(label: &'static str) -> Div {
    div()
        .flex()
        .items_center()
        .h(px(36.0))
        .px_3()
        .rounded(px(tokens::RADIUS_CONTROL))
        .bg(rgb(tokens::BG_INPUT))
        .border_1()
        .border_color(rgb(tokens::LINE))
        .text_color(rgb(tokens::TEXT_3))
        .child(label)
}

pub fn menu_item(label: &'static str) -> Div {
    div()
        .flex()
        .items_center()
        .h(px(tokens::ROW_HEIGHT))
        .px_2()
        .rounded(px(tokens::RADIUS_CONTROL))
        .text_color(rgb(tokens::TEXT_1))
        .hover(|s| s.bg(rgb(tokens::BG_HOVER)))
        .child(label)
}

pub fn tooltip(label: &'static str) -> Div {
    div()
        .px_2()
        .py_1()
        .rounded(px(6.0))
        .bg(rgb(tokens::BG_RAISED))
        .border_1()
        .border_color(rgb(tokens::LINE_STRONG))
        .text_size(px(tokens::TEXT_SMALL))
        .text_color(rgb(tokens::TEXT_1))
        .child(label)
}

pub fn meter(used: f64, cap: f64) -> Div {
    let width = if cap > 0.0 {
        (used / cap).clamp(0.0, 1.0)
    } else {
        0.0
    };
    div()
        .w(px(96.0))
        .h(px(3.0))
        .rounded(px(1.5))
        .bg(rgb(tokens::LINE_STRONG))
        .child(
            div()
                .h_full()
                .rounded(px(1.5))
                .w(px((96.0 * width) as f32))
                .bg(rgb(tokens::TEXT_2)),
        )
}

pub fn divider() -> Div {
    div().h(px(1.0)).w_full().bg(rgb(tokens::LINE))
}

pub fn glyph(text: &'static str) -> Div {
    div().text_color(rgb(tokens::TEXT_2)).child(text)
}

/// Registers the bundled Inter and JetBrains Mono so `tokens::UI_FONT` resolves on every host.
pub fn register_fonts(cx: &mut gpui::App) {
    let _ = cx.text_system().add_fonts(vec![
        Cow::Borrowed(tokens::INTER_FONT),
        Cow::Borrowed(tokens::INTER_MEDIUM_FONT),
        Cow::Borrowed(tokens::INTER_SEMIBOLD_FONT),
        Cow::Borrowed(tokens::JETBRAINS_MONO_FONT),
    ]);
}

pub struct GalleryWindow;

impl Render for GalleryWindow {
    fn render(&mut self, _window: &mut Window, _cx: &mut Context<Self>) -> impl IntoElement {
        panel()
            .font_family(tokens::UI_FONT)
            .flex()
            .flex_col()
            .gap_4()
            .size_full()
            .p_4()
            .child(div().text_xl().child("Flotilla UI kit"))
            .child(primary_button("Primary button"))
            .child(button("Secondary button"))
            .child(input_shell("Input shell"))
            .child(menu_item("Menu item"))
            .child(tooltip("Tooltip"))
            .child(needs_bar("Needs you"))
            .child(meter(0.41, 5.0))
            .child(divider())
            .child(glyph("✓"))
    }
}

pub fn run_gallery() {
    gpui_platform::application().run(|cx| {
        gpui_component::init(cx);
        register_fonts(cx);
        let mut options = WindowOptions::default();
        if let Some(titlebar) = options.titlebar.as_mut() {
            titlebar.title = Some(SharedString::from("Flotilla UI kit"));
        }
        cx.open_window(options, |_, cx| cx.new(|_| GalleryWindow))
            .unwrap_or_else(|err| panic!("failed to open Flotilla window: {err:#}"));
    });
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
        gpui_component::init(cx);
        let mut options = WindowOptions::default();
        if let Some(titlebar) = options.titlebar.as_mut() {
            titlebar.title = Some(SharedString::from("Flotilla"));
        }
        cx.open_window(options, |_, cx| cx.new(|_| HelloWindow))
            .unwrap_or_else(|err| panic!("failed to open Flotilla window: {err:#}"));
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_contract() {
        assert_eq!(tokens::BG_APP, 0x151515);
        assert_eq!(tokens::NEEDS, 0xf97316);
        assert!(!tokens::INTER_FONT.is_empty());
        assert!(!tokens::INTER_SEMIBOLD_FONT.is_empty());
        assert!(!tokens::JETBRAINS_MONO_FONT.is_empty());
    }

    #[test]
    fn contrast_contract() {
        assert!(tokens::contrast(tokens::TEXT_1, tokens::BG_PANEL) >= 15.0);
        assert!(tokens::contrast(tokens::TEXT_2, tokens::BG_PANEL) >= 7.0);
        assert!(tokens::contrast(tokens::TEXT_3, tokens::BG_PANEL) >= 3.5);
        assert!(tokens::contrast(tokens::NEEDS, tokens::BG_PANEL) >= 6.0);
    }
}
