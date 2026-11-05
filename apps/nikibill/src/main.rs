#![forbid(unsafe_code)]

mod cli;
mod ipc;
mod recovery;

use std::path::PathBuf;
use clap::Parser;

use cli::{handle_cli_command, CliArgs};
use ipc::SingleInstanceGuard;
use nikibill_db::Database;
use nikibill_ui::CraftPosApp;

fn default_database_path() -> PathBuf {
    PathBuf::from("craftpos.db")
}

fn load_app_icon() -> Option<egui::IconData> {
    const ICON_BYTES: &[u8] = include_bytes!("../../../assets/icon.png");
    if let Ok(img) = image::load_from_memory(ICON_BYTES) {
        let rgba_img = img.to_rgba8();
        let (width, height) = rgba_img.dimensions();
        Some(egui::IconData {
            rgba: rgba_img.into_raw(),
            width,
            height,
        })
    } else {
        None
    }
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info")).init();

    let args = CliArgs::parse();
    let db_path = args.db.unwrap_or_else(default_database_path);

    // Open or create SQLite DB in WAL mode
    let db = Database::open(&db_path)?;

    // Handle Headless CLI Commands if provided
    if let Some(cmd) = args.command {
        handle_cli_command(cmd, &db)?;
        return Ok(());
    }

    // Single-instance check for desktop GUI
    let _instance_guard = match SingleInstanceGuard::acquire() {
        Some(guard) => guard,
        None => {
            eprintln!("NikiBill is already running on this machine. Focus the existing window.");
            return Ok(());
        }
    };

    // Auto-seed initial demo dataset if fresh database
    if let Ok(items) = db.list_items("") {
        if items.is_empty() {
            let _ = db.seed_demo_data();
        }
    }

    // Build viewport with custom icon
    let mut viewport = egui::ViewportBuilder::default()
        .with_inner_size([1280.0, 820.0])
        .with_min_inner_size([1024.0, 700.0])
        .with_title("NikiBill Enterprise - Billing, POS, Inventory & Accounting ERP");

    if let Some(icon) = load_app_icon() {
        viewport = viewport.with_icon(icon);
    }

    // Launch Desktop GUI with eframe + WGPU
    // Configure WGPU backends: On Windows, enforce native DirectX 12 and OpenGL,
    // avoiding Vulkan which crashes on machines with broken 3rd-party Vulkan layers
    // (such as Rockstar Games SocialClubVulkanLayer.json).
    let mut wgpu_options = eframe::egui_wgpu::WgpuConfiguration::default();
    if let eframe::egui_wgpu::WgpuSetup::CreateNew(ref mut setup) = wgpu_options.wgpu_setup {
        setup.instance_descriptor.backends = eframe::wgpu::Backends::DX12 | eframe::wgpu::Backends::GL;
    }

    let options = eframe::NativeOptions {
        viewport,
        wgpu_options,
        ..Default::default()
    };

    let app_db = db.clone();
    let _ = eframe::run_native(
        "NikiBill Enterprise",
        options,
        Box::new(move |_cc| Ok(Box::new(CraftPosApp::new(app_db)))),
    );

    Ok(())
}
