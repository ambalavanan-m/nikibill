#![forbid(unsafe_code)]

pub mod app;
pub mod billing_screen;
pub mod cash_bank_screen;
pub mod command_palette;
pub mod icons;
pub mod inventory_screen;
pub mod ocr_screen;
pub mod parties_screen;
pub mod pos_screen;
pub mod purchases_screen;
pub mod reports_screen;
pub mod settings_screen;
pub mod theme;

pub use app::{ActiveModule, CraftPosApp};
pub use icons::{paint_icon, render_icon, Icon};
pub use theme::apply_enterprise_theme;
