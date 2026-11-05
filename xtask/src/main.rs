#![forbid(unsafe_code)]

use std::process::Command;
use clap::{Parser, Subcommand};

#[derive(Parser, Debug)]
#[command(name = "xtask")]
#[command(about = "CraftPOS Build, CI Validation & Packaging Task Runner")]
struct Args {
    #[command(subcommand)]
    command: TaskCommand,
}

#[derive(Subcommand, Debug)]
enum TaskCommand {
    #[command(about = "Run clippy and zero-panic audit")]
    Check,

    #[command(about = "Run full domain test suite")]
    Test,

    #[command(about = "Compile release binary and generate Windows MSI installer via WiX")]
    PackageMsi,

    #[command(about = "Seed demo database")]
    SeedDb,

    #[command(about = "Generate application icon and logo PNG assets")]
    GenerateIcon,
}

fn main() -> Result<(), Box<dyn std::error::Error>> {
    let args = Args::parse();

    match args.command {
        TaskCommand::GenerateIcon => {
            generate_app_icon()?;
        }
        TaskCommand::Check => {
            println!("🔍 Running Clippy workspace linter...");
            let status = Command::new("cargo")
                .args(["clippy", "--workspace", "--", "-D", "warnings"])
                .status()?;
            if !status.success() {
                return Err("Clippy validation failed".into());
            }
            println!("✅ Zero-panic and workspace lint checks passed cleanly.");
        }
        TaskCommand::Test => {
            println!("🧪 Running domain and integration tests across workspace...");
            let status = Command::new("cargo")
                .args(["test", "--workspace"])
                .status()?;
            if !status.success() {
                return Err("Tests failed".into());
            }
            println!("✅ All workspace unit and integration tests passed.");
        }
        TaskCommand::PackageMsi => {
            println!("📦 Compiling production binary and WiX MSI installer...");
            let build_status = Command::new("cargo")
                .args(["build", "--release", "-p", "nikibill"])
                .status()?;
            if !build_status.success() {
                return Err("Release build failed".into());
            }

            std::fs::create_dir_all("dist")?;
            let wix_status = Command::new("wix")
                .args([
                    "build",
                    "-arch",
                    "x64",
                    "packaging/windows/pos.wxs",
                    "-d",
                    "BinaryPath=target/release",
                    "-o",
                    "dist/CraftPOS-1.0.0-windows-x64.msi",
                ])
                .status()?;
            if !wix_status.success() {
                return Err("WiX MSI compilation failed".into());
            }
            println!("✅ Windows MSI generated at: dist/CraftPOS-1.0.0-windows-x64.msi");
        }
        TaskCommand::SeedDb => {
            println!("🌱 Seeding demo database...");
            let status = Command::new("cargo")
                .args(["run", "-p", "nikibill", "--", "seed-demo"])
                .status()?;
            if !status.success() {
                return Err("Database seeding failed".into());
            }
            println!("✅ Demo database seeded.");
        }
    }

    Ok(())
}

fn generate_app_icon() -> Result<(), Box<dyn std::error::Error>> {
    use image::{Rgba, RgbaImage};

    let width = 256u32;
    let height = 256u32;
    let mut img = RgbaImage::new(width, height);

    let bg_color = Rgba([15, 23, 42, 255]);       // #0F172A
    let border_color = Rgba([16, 185, 129, 255]);  // #10B981
    let n_color_1 = Rgba([16, 185, 129, 255]);     // Emerald
    let accent_color = Rgba([59, 130, 246, 255]);   // Blue

    let corner_radius = 48.0f64;
    let min_x = 8.0f64;
    let max_x = 247.0f64;
    let min_y = 8.0f64;
    let max_y = 247.0f64;

    for y in 0..height {
        for x in 0..width {
            let px = x as f64;
            let py = y as f64;

            let dx = if px < min_x + corner_radius {
                min_x + corner_radius - px
            } else if px > max_x - corner_radius {
                px - (max_x - corner_radius)
            } else {
                0.0
            };

            let dy = if py < min_y + corner_radius {
                min_y + corner_radius - py
            } else if py > max_y - corner_radius {
                py - (max_y - corner_radius)
            } else {
                0.0
            };

            let dist = (dx * dx + dy * dy).sqrt();
            if dist <= corner_radius && px >= min_x && px <= max_x && py >= min_y && py <= max_y {
                if dist >= corner_radius - 5.0 || px <= min_x + 5.0 || px >= max_x - 5.0 || py <= min_y + 5.0 || py >= max_y - 5.0 {
                    img.put_pixel(x, y, border_color);
                } else {
                    img.put_pixel(x, y, bg_color);
                }
            } else {
                img.put_pixel(x, y, Rgba([0, 0, 0, 0]));
            }
        }
    }

    // Left vertical bar of 'N'
    for y in 65..=185 {
        for x in 60..=84 {
            img.put_pixel(x, y, n_color_1);
        }
    }

    // Right vertical bar of 'N'
    for y in 65..=185 {
        for x in 172..=196 {
            img.put_pixel(x, y, accent_color);
        }
    }

    // Diagonal of 'N'
    for y in 65..=185 {
        let t = (y - 65) as f64 / 120.0;
        let center_x = 84.0 + t * 88.0;
        let min_x = (center_x - 14.0).max(60.0) as u32;
        let max_x = (center_x + 14.0).min(196.0) as u32;
        for x in min_x..=max_x {
            let r = (16.0 * (1.0 - t) + 6.0 * t) as u8;
            let g = (185.0 * (1.0 - t) + 182.0 * t) as u8;
            let b = (129.0 * (1.0 - t) + 212.0 * t) as u8;
            img.put_pixel(x, y, Rgba([r, g, b, 255]));
        }
    }

    // Barcode elements at the bottom
    let barcode_pattern = [
        (60, 4), (68, 8), (80, 3), (87, 10), (101, 5), (110, 2),
        (116, 9), (129, 6), (139, 8), (151, 4), (159, 10), (173, 5), (182, 8), (194, 4)
    ];
    for (start_x, w) in barcode_pattern {
        for x in start_x..(start_x + w) {
            for y in 204..=224 {
                img.put_pixel(x, y, border_color);
            }
        }
    }

    // Rupee badge
    let cx = 196.0f64;
    let cy = 55.0f64;
    let cr = 24.0f64;
    for y in 30..=80 {
        for x in 170..=222 {
            let d = ((x as f64 - cx).powi(2) + (y as f64 - cy).powi(2)).sqrt();
            if d <= cr {
                if d >= cr - 3.0 {
                    img.put_pixel(x, y, border_color);
                } else {
                    img.put_pixel(x, y, Rgba([15, 23, 42, 255]));
                }
            }
        }
    }

    for x in 188..=204 {
        img.put_pixel(x, 48, border_color);
        img.put_pixel(x, 54, border_color);
    }
    for y in 48..=64 {
        img.put_pixel(192, y, border_color);
        img.put_pixel(193, y, border_color);
    }
    for d in 0..9 {
        img.put_pixel(194 + d, 55 + d, border_color);
        img.put_pixel(195 + d, 55 + d, border_color);
    }

    std::fs::create_dir_all("assets")?;
    img.save("assets/icon.png")?;
    img.save("assets/logo.png")?;
    println!("✅ Generated assets/icon.png and assets/logo.png (256x256 RGBA)");
    Ok(())
}
