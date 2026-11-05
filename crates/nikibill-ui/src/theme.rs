use egui::{Color32, CornerRadius, Margin, Stroke, Theme, Visuals};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum ThemeProfile {
    #[default]
    EmeraldExecutive,
    ModernIndigo,
    CyberAmber,
    NordicSlate,
}

#[derive(Clone, Copy, Debug)]
pub struct ThemeTokens {
    pub profile: ThemeProfile,

    // Core Canvas Layers
    pub bg_base: Color32,
    pub bg_card: Color32,
    pub bg_card_secondary: Color32,
    pub bg_card_hover: Color32,

    // Subtle Structural Borders
    pub border_subtle: Color32,
    pub border_focus: Color32,

    // Brand & Semantic Accents
    pub primary: Color32,
    pub primary_hover: Color32,
    pub accent_cyan: Color32,
    pub accent_indigo: Color32,
    pub warning_amber: Color32,
    pub danger_rose: Color32,

    // High-Contrast Typography
    pub text_primary: Color32,
    pub text_secondary: Color32,
    pub text_muted: Color32,

    // Backward-compatibility aliases
    pub bg_dark: Color32,
    pub card_bg: Color32,
    pub border_color: Color32,
    pub primary_indigo: Color32,
    pub accent_emerald: Color32,
}

impl Default for ThemeTokens {
    fn default() -> Self {
        Self::from_profile(ThemeProfile::EmeraldExecutive)
    }
}

impl ThemeTokens {
    pub fn from_profile(profile: ThemeProfile) -> Self {
        match profile {
            ThemeProfile::EmeraldExecutive => {
                let bg_base = Color32::from_rgb(9, 13, 22);          // Deep Obsidian Slate
                let bg_card = Color32::from_rgb(17, 24, 39);         // Slate 900
                let bg_card_secondary = Color32::from_rgb(30, 41, 59);// Slate 800
                let bg_card_hover = Color32::from_rgb(39, 53, 76);
                let border_subtle = Color32::from_rgb(31, 41, 61);
                let primary = Color32::from_rgb(16, 185, 129);       // Emerald 500
                let primary_hover = Color32::from_rgb(5, 150, 105);  // Emerald 600

                Self {
                    profile,
                    bg_base,
                    bg_card,
                    bg_card_secondary,
                    bg_card_hover,
                    border_subtle,
                    border_focus: primary,
                    primary,
                    primary_hover,
                    accent_cyan: Color32::from_rgb(6, 182, 212),
                    accent_indigo: Color32::from_rgb(99, 102, 241),
                    warning_amber: Color32::from_rgb(245, 158, 11),
                    danger_rose: Color32::from_rgb(244, 63, 94),
                    text_primary: Color32::from_rgb(248, 250, 252),
                    text_secondary: Color32::from_rgb(148, 163, 184),
                    text_muted: Color32::from_rgb(100, 116, 139),

                    bg_dark: bg_base,
                    card_bg: bg_card,
                    border_color: border_subtle,
                    primary_indigo: Color32::from_rgb(99, 102, 241),
                    accent_emerald: primary,
                }
            }
            ThemeProfile::ModernIndigo => {
                let bg_base = Color32::from_rgb(11, 14, 27);
                let bg_card = Color32::from_rgb(19, 26, 44);
                let bg_card_secondary = Color32::from_rgb(30, 41, 69);
                let bg_card_hover = Color32::from_rgb(40, 54, 88);
                let border_subtle = Color32::from_rgb(35, 47, 75);
                let primary = Color32::from_rgb(99, 102, 241);       // Indigo 500
                let primary_hover = Color32::from_rgb(79, 70, 229);  // Indigo 600

                Self {
                    profile,
                    bg_base,
                    bg_card,
                    bg_card_secondary,
                    bg_card_hover,
                    border_subtle,
                    border_focus: primary,
                    primary,
                    primary_hover,
                    accent_cyan: Color32::from_rgb(56, 189, 248),
                    accent_indigo: primary,
                    warning_amber: Color32::from_rgb(245, 158, 11),
                    danger_rose: Color32::from_rgb(244, 63, 94),
                    text_primary: Color32::from_rgb(248, 250, 252),
                    text_secondary: Color32::from_rgb(148, 163, 184),
                    text_muted: Color32::from_rgb(100, 116, 139),

                    bg_dark: bg_base,
                    card_bg: bg_card,
                    border_color: border_subtle,
                    primary_indigo: primary,
                    accent_emerald: Color32::from_rgb(16, 185, 129),
                }
            }
            ThemeProfile::CyberAmber => {
                let bg_base = Color32::from_rgb(15, 15, 18);
                let bg_card = Color32::from_rgb(24, 24, 29);
                let bg_card_secondary = Color32::from_rgb(36, 36, 44);
                let bg_card_hover = Color32::from_rgb(48, 48, 58);
                let border_subtle = Color32::from_rgb(44, 44, 52);
                let primary = Color32::from_rgb(245, 158, 11);       // Amber 500
                let primary_hover = Color32::from_rgb(217, 119, 6);  // Amber 600

                Self {
                    profile,
                    bg_base,
                    bg_card,
                    bg_card_secondary,
                    bg_card_hover,
                    border_subtle,
                    border_focus: primary,
                    primary,
                    primary_hover,
                    accent_cyan: Color32::from_rgb(6, 182, 212),
                    accent_indigo: Color32::from_rgb(99, 102, 241),
                    warning_amber: primary,
                    danger_rose: Color32::from_rgb(244, 63, 94),
                    text_primary: Color32::from_rgb(248, 250, 252),
                    text_secondary: Color32::from_rgb(161, 161, 170),
                    text_muted: Color32::from_rgb(113, 113, 122),

                    bg_dark: bg_base,
                    card_bg: bg_card,
                    border_color: border_subtle,
                    primary_indigo: Color32::from_rgb(99, 102, 241),
                    accent_emerald: Color32::from_rgb(16, 185, 129),
                }
            }
            ThemeProfile::NordicSlate => {
                let bg_base = Color32::from_rgb(15, 23, 42);          // Slate 900
                let bg_card = Color32::from_rgb(30, 41, 59);         // Slate 800
                let bg_card_secondary = Color32::from_rgb(51, 65, 85);// Slate 700
                let bg_card_hover = Color32::from_rgb(71, 85, 105);
                let border_subtle = Color32::from_rgb(51, 65, 85);
                let primary = Color32::from_rgb(56, 189, 248);       // Sky 400
                let primary_hover = Color32::from_rgb(14, 165, 233); // Sky 500

                Self {
                    profile,
                    bg_base,
                    bg_card,
                    bg_card_secondary,
                    bg_card_hover,
                    border_subtle,
                    border_focus: primary,
                    primary,
                    primary_hover,
                    accent_cyan: primary,
                    accent_indigo: Color32::from_rgb(99, 102, 241),
                    warning_amber: Color32::from_rgb(245, 158, 11),
                    danger_rose: Color32::from_rgb(244, 63, 94),
                    text_primary: Color32::from_rgb(248, 250, 252),
                    text_secondary: Color32::from_rgb(148, 163, 184),
                    text_muted: Color32::from_rgb(100, 116, 139),

                    bg_dark: bg_base,
                    card_bg: bg_card,
                    border_color: border_subtle,
                    primary_indigo: Color32::from_rgb(99, 102, 241),
                    accent_emerald: Color32::from_rgb(16, 185, 129),
                }
            }
        }
    }
}

pub fn apply_enterprise_theme(ctx: &egui::Context) {
    apply_theme_profile(ctx, ThemeProfile::EmeraldExecutive);
}

pub fn apply_theme_profile(ctx: &egui::Context, profile: ThemeProfile) {
    let tokens = ThemeTokens::from_profile(profile);
    let mut visuals = Visuals::dark();

    visuals.panel_fill = tokens.bg_base;
    visuals.window_fill = tokens.bg_card;
    visuals.override_text_color = Some(tokens.text_primary);
    visuals.extreme_bg_color = tokens.bg_card_secondary;
    visuals.faint_bg_color = tokens.bg_card;

    visuals.window_corner_radius = CornerRadius::same(10);
    visuals.menu_corner_radius = CornerRadius::same(8);

    // Non-interactive widgets (panel backgrounds, disabled elements)
    visuals.widgets.noninteractive.bg_fill = tokens.bg_card;
    visuals.widgets.noninteractive.bg_stroke = Stroke::new(1.0, tokens.border_subtle);
    visuals.widgets.noninteractive.corner_radius = CornerRadius::same(6);
    visuals.widgets.noninteractive.fg_stroke = Stroke::new(1.0, tokens.text_secondary);

    // Inactive interactive widgets (buttons, checkboxes at rest)
    visuals.widgets.inactive.bg_fill = tokens.bg_card_secondary;
    visuals.widgets.inactive.bg_stroke = Stroke::new(1.0, tokens.border_subtle);
    visuals.widgets.inactive.corner_radius = CornerRadius::same(6);
    visuals.widgets.inactive.fg_stroke = Stroke::new(1.0, tokens.text_primary);

    // Hovered interactive widgets
    visuals.widgets.hovered.bg_fill = tokens.bg_card_hover;
    visuals.widgets.hovered.bg_stroke = Stroke::new(1.0, tokens.primary);
    visuals.widgets.hovered.corner_radius = CornerRadius::same(6);
    visuals.widgets.hovered.fg_stroke = Stroke::new(1.0, Color32::WHITE);

    // Active (clicked/focused) interactive widgets
    visuals.widgets.active.bg_fill = tokens.primary;
    visuals.widgets.active.bg_stroke = Stroke::new(1.5, Color32::WHITE);
    visuals.widgets.active.corner_radius = CornerRadius::same(6);
    visuals.widgets.active.fg_stroke = Stroke::new(1.0, Color32::WHITE);

    // Open menus
    visuals.widgets.open.bg_fill = tokens.bg_card;
    visuals.widgets.open.bg_stroke = Stroke::new(1.0, tokens.border_subtle);
    visuals.widgets.open.corner_radius = CornerRadius::same(8);

    // Text selection highlight
    visuals.selection.bg_fill = tokens.primary.linear_multiply(0.3);
    visuals.selection.stroke = Stroke::new(1.0, tokens.primary);

    ctx.set_visuals_of(Theme::Dark, visuals);

    ctx.style_mut_of(Theme::Dark, |style| {
        style.spacing.item_spacing = egui::vec2(10.0, 10.0);
        style.spacing.button_padding = egui::vec2(12.0, 7.0);
        style.spacing.window_margin = Margin::same(14);
    });
}

// Visual layout helper components
pub fn card_frame(tokens: &ThemeTokens) -> egui::Frame {
    egui::Frame::new()
        .fill(tokens.bg_card)
        .stroke(Stroke::new(1.0, tokens.border_subtle))
        .corner_radius(CornerRadius::same(8))
        .inner_margin(Margin::same(12))
}

pub fn sunken_frame(tokens: &ThemeTokens) -> egui::Frame {
    egui::Frame::new()
        .fill(tokens.bg_card_secondary)
        .stroke(Stroke::new(1.0, tokens.border_subtle))
        .corner_radius(CornerRadius::same(6))
        .inner_margin(Margin::symmetric(10, 8))
}

pub fn highlight_card_frame(tokens: &ThemeTokens, accent_color: Color32) -> egui::Frame {
    egui::Frame::new()
        .fill(tokens.bg_card)
        .stroke(Stroke::new(1.5, accent_color))
        .corner_radius(CornerRadius::same(8))
        .inner_margin(Margin::same(14))
}

pub fn status_badge(ui: &mut egui::Ui, text: &str, bg: Color32, fg: Color32) {
    egui::Frame::new()
        .fill(bg)
        .corner_radius(CornerRadius::same(4))
        .inner_margin(Margin::symmetric(8, 3))
        .show(ui, |ui| {
            ui.label(egui::RichText::new(text).size(11.0).strong().color(fg));
        });
}
