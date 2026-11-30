// Neutral greys only. NEEDS / NEEDS_DIM are reserved for "needs you" states.
pub const BG_APP: u32 = 0x151515;
pub const BG_SIDE: u32 = 0x1e1e1e;
pub const BG_PANEL: u32 = 0x181818;
pub const BG_RAISED: u32 = 0x222222;
pub const BG_HOVER: u32 = 0x262626;
pub const BG_ACTIVE: u32 = 0x2c2c2c;
pub const BG_INPUT: u32 = 0x111111;
pub const LINE: u32 = 0x272727;
pub const LINE_STRONG: u32 = 0x3d3d3d;
pub const TEXT_1: u32 = 0xededed;
pub const TEXT_2: u32 = 0xa3a3a3;
pub const TEXT_3: u32 = 0x707070;
pub const PRIMARY: u32 = 0xe8e8e8;
pub const PRIMARY_TEXT: u32 = 0x151515;
pub const NEEDS: u32 = 0xf97316;
pub const NEEDS_DIM: u32 = 0x2a190c;
pub const DIFF_ADD: u32 = 0x1f1f1f;
pub const DIFF_DEL: u32 = 0x121212;

pub const RADIUS_CONTROL: f32 = 8.0;
pub const RADIUS_CARD: f32 = 14.0;
pub const SIDEBAR_WIDTH: f32 = 232.0;
pub const ROW_HEIGHT: f32 = 32.0;
pub const CONTROL_HEIGHT: f32 = 32.0;
pub const TEXT_UI: f32 = 13.5;
pub const TEXT_SMALL: f32 = 12.5;
pub const TEXT_TITLE: f32 = 20.0;
pub const TEXT_HERO: f32 = 22.0;

pub const UI_FONT: &str = "Inter";
pub const MONO_FONT: &str = "JetBrains Mono";
pub const INTER_FONT: &[u8] = include_bytes!("../assets/fonts/Inter.ttf");
// Static instances of the variable Inter: the Linux text system matches faces by
// weight and does not apply the variable wght axis, so semibold needs its own face.
pub const INTER_MEDIUM_FONT: &[u8] = include_bytes!("../assets/fonts/Inter-Medium.ttf");
pub const INTER_SEMIBOLD_FONT: &[u8] = include_bytes!("../assets/fonts/Inter-SemiBold.ttf");
pub const JETBRAINS_MONO_FONT: &[u8] = include_bytes!("../assets/fonts/JetBrainsMono.ttf");

fn channel(hex: u32, shift: u32) -> f64 {
    (((hex >> shift) & 0xff) as f64) / 255.0
}

fn linear(v: f64) -> f64 {
    if v <= 0.04045 {
        v / 12.92
    } else {
        ((v + 0.055) / 1.055).powf(2.4)
    }
}

pub fn luminance(hex: u32) -> f64 {
    0.2126 * linear(channel(hex, 16))
        + 0.7152 * linear(channel(hex, 8))
        + 0.0722 * linear(channel(hex, 0))
}

pub fn contrast(foreground: u32, background: u32) -> f64 {
    let a = luminance(foreground);
    let b = luminance(background);
    let (hi, lo) = if a > b { (a, b) } else { (b, a) };
    (hi + 0.05) / (lo + 0.05)
}
