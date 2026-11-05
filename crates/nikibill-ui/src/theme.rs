use egui::{Color32, Stroke, Theme, Visuals};

pub struct ThemeTokens {
    pub bg_dark: Color32,
    pub card_bg: Color32,
    pub border_color: Color32,
    pub primary_indigo: Color32,
    pub accent_emerald: Color32,
    pub warning_amber: Color32,
    pub danger_rose: Color32,
    pub text_primary: Color32,
    pub text_muted: Color32,
}

impl Default for ThemeTokens {
    fn default() -> Self {
        Self {
            bg_dark: Color32::from_rgb(15, 23, 42),         // Slate 900
            card_bg: Color32::from_rgb(30, 41, 59),        // Slate 800
            border_color: Color32::from_rgb(51, 65, 85),   // Slate 700
            primary_indigo: Color32::from_rgb(99, 102, 241), // Indigo 500
            accent_emerald: Color32::from_rgb(16, 185, 129), // Emerald 500
            warning_amber: Color32::from_rgb(245, 158, 11),  // Amber 500
            danger_rose: Color32::from_rgb(244, 63, 94),     // Rose 500
            text_primary: Color32::from_rgb(248, 250, 252),  // Slate 50
            text_muted: Color32::from_rgb(148, 163, 184),    // Slate 400
        }
    }
}

pub fn apply_enterprise_theme(ctx: &egui::Context) {
    let tokens = ThemeTokens::default();
    let mut visuals = Visuals::dark();

    visuals.panel_fill = tokens.bg_dark;
    visuals.window_fill = tokens.card_bg;
    visuals.override_text_color = Some(tokens.text_primary);
    visuals.extreme_bg_color = Color32::from_rgb(10, 15, 29);

    visuals.widgets.noninteractive.bg_fill = tokens.card_bg;
    visuals.widgets.noninteractive.bg_stroke = Stroke::new(1.0, tokens.border_color);

    visuals.widgets.inactive.bg_fill = Color32::from_rgb(30, 41, 59);
    visuals.widgets.inactive.bg_stroke = Stroke::new(1.0, tokens.border_color);

    visuals.widgets.hovered.bg_fill = Color32::from_rgb(51, 65, 85);
    visuals.widgets.hovered.bg_stroke = Stroke::new(1.0, tokens.primary_indigo);

    visuals.widgets.active.bg_fill = tokens.primary_indigo;
    visuals.widgets.active.bg_stroke = Stroke::new(1.0, Color32::WHITE);

    ctx.set_visuals_of(Theme::Dark, visuals);

    ctx.style_mut_of(Theme::Dark, |style| {
        style.spacing.item_spacing = egui::vec2(8.0, 8.0);
        style.spacing.button_padding = egui::vec2(10.0, 6.0);
        style.spacing.window_margin = egui::Margin::same(12);
    });
}
