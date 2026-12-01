// Neutral greys only. NEEDS / NEEDS_DIM are reserved for "needs you" states.
pub const BG_APP: u32 = 0x101112;
pub const BG_DEEP: u32 = 0x0b0c0c;
pub const BG_SURFACE_0: u32 = 0x141515;
pub const BG_SURFACE_1: u32 = 0x191a1a;
pub const BG_SURFACE_2: u32 = 0x202121;
pub const BG_SURFACE_3: u32 = 0x282929;
pub const BG_FLOAT: u32 = 0x1d1e1e;
pub const BG_SIDE: u32 = 0x1b1c1c;
pub const BG_PANEL: u32 = 0x141515;
pub const BG_RAISED: u32 = 0x202121;
pub const BG_HOVER: u32 = 0x242525;
pub const BG_ACTIVE: u32 = 0x282929;
pub const BG_INPUT: u32 = 0x0e0f0f;
pub const LINE: u32 = 0x262727;
pub const LINE_STRONG: u32 = 0x3a3b3b;
pub const LINE_FAINT: u32 = 0x1f2020;
pub const TEXT_1: u32 = 0xededed;
pub const TEXT_2: u32 = 0xa7a7a7;
pub const TEXT_3: u32 = 0x747474;
pub const TEXT_4: u32 = 0x515151;
pub const PRIMARY: u32 = 0xededed;
pub const PRIMARY_TEXT: u32 = 0x101112;
pub const NEEDS: u32 = 0xf97316;
pub const NEEDS_DIM: u32 = 0x241a12;
pub const DIFF_ADD: u32 = 0x191a1a;
pub const DIFF_DEL: u32 = 0x0e0f0f;

pub const RADIUS_SMALL: f32 = 7.0;
pub const RADIUS_CONTROL: f32 = 10.0;
pub const RADIUS_CARD: f32 = 14.0;
pub const RADIUS_PANEL: f32 = 18.0;
pub const RADIUS_COMPOSER: f32 = 20.0;
pub const SIDEBAR_WIDTH: f32 = 272.0;
pub const OVERVIEW_WIDTH: f32 = 336.0;
pub const TOPBAR_HEIGHT: f32 = 54.0;
pub const COST_WIDTH: f32 = 58.0;
pub const MONOGRAM_SIZE: f32 = 24.0;
pub const ROW_HEIGHT: f32 = 32.0;
pub const CONTROL_HEIGHT: f32 = 34.0;
pub const TEXT_UI: f32 = 13.0;
pub const TEXT_SMALL: f32 = 12.0;
pub const TEXT_TITLE: f32 = 20.0;
pub const TEXT_HERO: f32 = 32.0;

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
