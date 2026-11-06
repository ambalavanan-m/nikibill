use egui::{Color32, CornerRadius, Margin, RichText, Stroke, Theme, Ui, Visuals};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Default)]
pub enum ThemeProfile {
    #[default]
    CleanLight,
    EmeraldExecutive,
    ModernIndigo,
    CyberAmber,
    NordicSlate,
}

#[derive(Clone, Copy, Debug)]
pub struct ThemeTokens {
    pub profile: ThemeProfile,

    // Core Canvas Layers
    pub bg_base: Color32,          // Side bar and top bar (#262A47)
    pub bg_card: Color32,          // Main content area (#FFFFFF in light mode)
    pub bg_card_secondary: Color32,// Soft secondary fill (#F8FAFC)
    pub bg_card_hover: Color32,

    // Reference Specific Accent Badges & Components
    pub nav_active_bg: Color32,
    pub nav_active_fg: Color32,
    pub search_bg: Color32,
    pub avatar_bg: Color32,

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
        Self::from_profile(ThemeProfile::CleanLight)
    }
}

impl ThemeTokens {
    pub fn is_dark(&self) -> bool {
        self.profile != ThemeProfile::CleanLight
    }

    pub fn from_profile(profile: ThemeProfile) -> Self {
        match profile {
            ThemeProfile::CleanLight => {
                // User requirement:
                // Side bar and top bar: #262A47 (rgb 38, 42, 71)
                // Main content area: Pure White #FFFFFF
                // Active nav pill: #ECBBC1 (rgb 236, 187, 193) with text #262A47
                // Search pill: #454B6D (rgb 69, 75, 109)
                // Avatar box: #DF9264 (rgb 223, 146, 100)
                let bg_base = Color32::from_rgb(38, 42, 71);          // #262A47 Navy Chrome
                let bg_card = Color32::from_rgb(255, 255, 255);       // Pure White Content
                let bg_card_secondary = Color32::from_rgb(248, 250, 252); // Slate 50
                let bg_card_hover = Color32::from_rgb(241, 245, 249);
                let border_subtle = Color32::from_rgb(226, 232, 240); // Slate 200
                let primary = Color32::from_rgb(5, 150, 105);         // Emerald 600
                let primary_hover = Color32::from_rgb(4, 120, 87);

                Self {
                    profile,
                    bg_base,
                    bg_card,
                    bg_card_secondary,
                    bg_card_hover,
                    nav_active_bg: Color32::from_rgb(236, 187, 193),  // Signature Blush Pink
                    nav_active_fg: Color32::from_rgb(38, 42, 71),    // #262A47 Ink
                    search_bg: Color32::from_rgb(69, 75, 109),        // Reference Search Pill
                    avatar_bg: Color32::from_rgb(223, 146, 100),      // Reference Peach Avatar
                    border_subtle,
                    border_focus: primary,
                    primary,
                    primary_hover,
                    accent_cyan: Color32::from_rgb(2, 132, 199),      // Sky 600
                    accent_indigo: Color32::from_rgb(79, 70, 229),    // Indigo 600
                    warning_amber: Color32::from_rgb(217, 119, 6),    // Amber 600
                    danger_rose: Color32::from_rgb(225, 29, 72),      // Rose 600
                    text_primary: Color32::from_rgb(15, 23, 42),      // Slate 900
                    text_secondary: Color32::from_rgb(51, 65, 85),    // Slate 700
                    text_muted: Color32::from_rgb(100, 116, 139),     // Slate 500

                    bg_dark: bg_base,
                    card_bg: bg_card,
                    border_color: border_subtle,
                    primary_indigo: Color32::from_rgb(79, 70, 229),
                    accent_emerald: primary,
                }
            }
            ThemeProfile::EmeraldExecutive => {
                let bg_base = Color32::from_rgb(38, 42, 71);
                let bg_card = Color32::from_rgb(26, 31, 55);
                let bg_card_secondary = Color32::from_rgb(48, 54, 88);
                let bg_card_hover = Color32::from_rgb(58, 65, 102);
                let border_subtle = Color32::from_rgb(52, 60, 95);
                let primary = Color32::from_rgb(16, 185, 129);
                let primary_hover = Color32::from_rgb(5, 150, 105);

                Self {
                    profile,
                    bg_base,
                    bg_card,
                    bg_card_secondary,
                    bg_card_hover,
                    nav_active_bg: Color32::from_rgb(236, 187, 193),
                    nav_active_fg: Color32::from_rgb(38, 42, 71),
                    search_bg: Color32::from_rgb(69, 75, 109),
                    avatar_bg: Color32::from_rgb(223, 146, 100),
                    border_subtle,
                    border_focus: primary,
                    primary,
                    primary_hover,
                    accent_cyan: Color32::from_rgb(6, 182, 212),
                    accent_indigo: Color32::from_rgb(99, 102, 241),
                    warning_amber: Color32::from_rgb(245, 158, 11),
                    danger_rose: Color32::from_rgb(244, 63, 94),
                    text_primary: Color32::from_rgb(248, 250, 252),
                    text_secondary: Color32::from_rgb(203, 213, 225),
                    text_muted: Color32::from_rgb(148, 163, 184),

                    bg_dark: bg_base,
                    card_bg: bg_card,
                    border_color: border_subtle,
                    primary_indigo: Color32::from_rgb(99, 102, 241),
                    accent_emerald: primary,
                }
            }
            ThemeProfile::ModernIndigo => {
                let bg_base = Color32::from_rgb(30, 34, 60);
                let bg_card = Color32::from_rgb(22, 26, 48);
                let bg_card_secondary = Color32::from_rgb(42, 48, 80);
                let bg_card_hover = Color32::from_rgb(54, 62, 98);
                let border_subtle = Color32::from_rgb(48, 56, 90);
                let primary = Color32::from_rgb(99, 102, 241);
                let primary_hover = Color32::from_rgb(79, 70, 229);

                Self {
                    profile,
                    bg_base,
                    bg_card,
                    bg_card_secondary,
                    bg_card_hover,
                    nav_active_bg: Color32::from_rgb(236, 187, 193),
                    nav_active_fg: Color32::from_rgb(30, 34, 60),
                    search_bg: Color32::from_rgb(60, 66, 92),
                    avatar_bg: Color32::from_rgb(223, 146, 100),
                    border_subtle,
                    border_focus: primary,
                    primary,
                    primary_hover,
                    accent_cyan: Color32::from_rgb(56, 189, 248),
                    accent_indigo: primary,
                    warning_amber: Color32::from_rgb(245, 158, 11),
                    danger_rose: Color32::from_rgb(244, 63, 94),
                    text_primary: Color32::from_rgb(248, 250, 252),
                    text_secondary: Color32::from_rgb(203, 213, 225),
                    text_muted: Color32::from_rgb(148, 163, 184),

                    bg_dark: bg_base,
                    card_bg: bg_card,
                    border_color: border_subtle,
                    primary_indigo: primary,
                    accent_emerald: Color32::from_rgb(16, 185, 129),
                }
            }
            ThemeProfile::CyberAmber => {
                let bg_base = Color32::from_rgb(26, 26, 34);
                let bg_card = Color32::from_rgb(19, 19, 26);
                let bg_card_secondary = Color32::from_rgb(38, 38, 48);
                let bg_card_hover = Color32::from_rgb(52, 52, 66);
                let border_subtle = Color32::from_rgb(48, 48, 60);
                let primary = Color32::from_rgb(245, 158, 11);
                let primary_hover = Color32::from_rgb(217, 119, 6);

                Self {
                    profile,
                    bg_base,
                    bg_card,
                    bg_card_secondary,
                    bg_card_hover,
                    nav_active_bg: Color32::from_rgb(253, 230, 138),
                    nav_active_fg: Color32::from_rgb(26, 26, 34),
                    search_bg: Color32::from_rgb(55, 55, 68),
                    avatar_bg: Color32::from_rgb(245, 158, 11),
                    border_subtle,
                    border_focus: primary,
                    primary,
                    primary_hover,
                    accent_cyan: Color32::from_rgb(6, 182, 212),
                    accent_indigo: Color32::from_rgb(99, 102, 241),
                    warning_amber: primary,
                    danger_rose: Color32::from_rgb(244, 63, 94),
                    text_primary: Color32::from_rgb(248, 250, 252),
                    text_secondary: Color32::from_rgb(212, 212, 216),
                    text_muted: Color32::from_rgb(161, 161, 170),

                    bg_dark: bg_base,
                    card_bg: bg_card,
                    border_color: border_subtle,
                    primary_indigo: Color32::from_rgb(99, 102, 241),
                    accent_emerald: Color32::from_rgb(16, 185, 129),
                }
            }
            ThemeProfile::NordicSlate => {
                let bg_base = Color32::from_rgb(24, 34, 54);
                let bg_card = Color32::from_rgb(17, 24, 39);
                let bg_card_secondary = Color32::from_rgb(38, 50, 75);
                let bg_card_hover = Color32::from_rgb(52, 66, 96);
                let border_subtle = Color32::from_rgb(46, 60, 88);
                let primary = Color32::from_rgb(56, 189, 248);
                let primary_hover = Color32::from_rgb(14, 165, 233);

                Self {
                    profile,
                    bg_base,
                    bg_card,
                    bg_card_secondary,
                    bg_card_hover,
                    nav_active_bg: Color32::from_rgb(186, 230, 253),
                    nav_active_fg: Color32::from_rgb(24, 34, 54),
                    search_bg: Color32::from_rgb(50, 64, 92),
                    avatar_bg: Color32::from_rgb(223, 146, 100),
                    border_subtle,
                    border_focus: primary,
                    primary,
                    primary_hover,
                    accent_cyan: primary,
                    accent_indigo: Color32::from_rgb(99, 102, 241),
                    warning_amber: Color32::from_rgb(245, 158, 11),
                    danger_rose: Color32::from_rgb(244, 63, 94),
                    text_primary: Color32::from_rgb(248, 250, 252),
                    text_secondary: Color32::from_rgb(203, 213, 225),
                    text_muted: Color32::from_rgb(148, 163, 184),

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
    apply_theme_profile(ctx, ThemeProfile::CleanLight);
}

pub fn apply_theme_profile(ctx: &egui::Context, profile: ThemeProfile) {
    let tokens = ThemeTokens::from_profile(profile);
    let is_dark = tokens.is_dark();

    let mut visuals = if is_dark {
        Visuals::dark()
    } else {
        Visuals::light()
    };

    visuals.panel_fill = tokens.bg_base; // Side bar and top bar
    visuals.window_fill = tokens.bg_card; // Main content area / modal white
    visuals.override_text_color = Some(tokens.text_primary);
    visuals.extreme_bg_color = tokens.bg_card_secondary;
    visuals.faint_bg_color = tokens.bg_card;

    visuals.window_corner_radius = CornerRadius::same(10);
    visuals.menu_corner_radius = CornerRadius::same(6);

    // Non-interactive widgets
    visuals.widgets.noninteractive.bg_fill = tokens.bg_card;
    visuals.widgets.noninteractive.bg_stroke = Stroke::new(1.0, tokens.border_subtle);
    visuals.widgets.noninteractive.corner_radius = CornerRadius::same(6);
    visuals.widgets.noninteractive.fg_stroke = Stroke::new(1.0, tokens.text_secondary);

    // Inactive interactive widgets
    visuals.widgets.inactive.bg_fill = tokens.bg_card_secondary;
    visuals.widgets.inactive.bg_stroke = Stroke::new(1.0, tokens.border_subtle);
    visuals.widgets.inactive.corner_radius = CornerRadius::same(6);
    visuals.widgets.inactive.fg_stroke = Stroke::new(1.0, tokens.text_primary);

    // Hovered interactive widgets
    visuals.widgets.hovered.bg_fill = tokens.bg_card_hover;
    visuals.widgets.hovered.bg_stroke = Stroke::new(1.0, tokens.primary);
    visuals.widgets.hovered.corner_radius = CornerRadius::same(6);
    visuals.widgets.hovered.fg_stroke = Stroke::new(1.0, tokens.text_primary);

    // Active interactive widgets
    visuals.widgets.active.bg_fill = tokens.primary;
    visuals.widgets.active.bg_stroke = Stroke::new(1.5, tokens.primary_hover);
    visuals.widgets.active.corner_radius = CornerRadius::same(6);
    visuals.widgets.active.fg_stroke = Stroke::new(1.0, Color32::WHITE);

    // Open menus
    visuals.widgets.open.bg_fill = tokens.bg_card;
    visuals.widgets.open.bg_stroke = Stroke::new(1.0, tokens.border_subtle);
    visuals.widgets.open.corner_radius = CornerRadius::same(6);

    // Text selection highlight
    visuals.selection.bg_fill = tokens.primary.linear_multiply(0.25);
    visuals.selection.stroke = Stroke::new(1.0, tokens.primary);

    if is_dark {
        ctx.set_theme(Theme::Dark);
        ctx.set_visuals(visuals.clone());
        ctx.set_visuals_of(Theme::Dark, visuals);
    } else {
        ctx.set_theme(Theme::Light);
        ctx.set_visuals(visuals.clone());
        ctx.set_visuals_of(Theme::Light, visuals);
    }

    // Refined, compact typography & spacing (reduced font/spacing)
    ctx.style_mut_of(if is_dark { Theme::Dark } else { Theme::Light }, |style| {
        style.spacing.item_spacing = egui::vec2(7.0, 7.0);
        style.spacing.button_padding = egui::vec2(9.0, 4.5);
        style.spacing.window_margin = Margin::same(10);
    });
}

// Visual layout helper components
pub fn card_frame(tokens: &ThemeTokens) -> egui::Frame {
    egui::Frame::new()
        .fill(tokens.bg_card)
        .stroke(Stroke::new(1.0, tokens.border_subtle))
        .corner_radius(CornerRadius::same(8))
        .inner_margin(Margin::same(10))
}

pub fn sunken_frame(tokens: &ThemeTokens) -> egui::Frame {
    egui::Frame::new()
        .fill(tokens.bg_card_secondary)
        .stroke(Stroke::new(1.0, tokens.border_subtle))
        .corner_radius(CornerRadius::same(6))
        .inner_margin(Margin::symmetric(10, 7))
}

pub fn highlight_card_frame(tokens: &ThemeTokens, accent_color: Color32) -> egui::Frame {
    egui::Frame::new()
        .fill(tokens.bg_card)
        .stroke(Stroke::new(1.5, accent_color))
        .corner_radius(CornerRadius::same(8))
        .inner_margin(Margin::same(10))
}

pub fn status_badge(ui: &mut Ui, text: &str, bg: Color32, fg: Color32) {
    egui::Frame::new()
        .fill(bg)
        .corner_radius(CornerRadius::same(4))
        .inner_margin(Margin::symmetric(7, 3))
        .show(ui, |ui| {
            ui.label(RichText::new(text).size(10.0).strong().color(fg));
        });
}

pub fn hotkey_pill(ui: &mut Ui, tokens: &ThemeTokens, key_str: &str) {
    egui::Frame::new()
        .fill(tokens.bg_card_secondary)
        .stroke(Stroke::new(1.0, tokens.border_subtle))
        .corner_radius(CornerRadius::same(3))
        .inner_margin(Margin::symmetric(5, 1))
        .show(ui, |ui| {
            ui.label(RichText::new(key_str).size(9.0).monospace().strong().color(tokens.text_muted));
        });
}

pub fn kpi_metric_card(
    ui: &mut Ui,
    tokens: &ThemeTokens,
    icon: crate::icons::Icon,
    title: &str,
    value: &str,
    accent_color: Color32,
) {
    card_frame(tokens).show(ui, |ui| {
        ui.set_width(ui.available_width());
        ui.horizontal(|ui| {
            egui::Frame::new()
                .fill(accent_color.linear_multiply(0.14))
                .corner_radius(CornerRadius::same(6))
                .inner_margin(Margin::same(6))
                .show(ui, |ui| {
                    crate::icons::render_icon(ui, icon, 14.0, accent_color);
                });
            ui.vertical(|ui| {
                ui.label(RichText::new(title).size(10.0).color(tokens.text_muted).strong());
                ui.label(RichText::new(value).size(15.0).strong().color(tokens.text_primary));
            });
        });
    });
}
