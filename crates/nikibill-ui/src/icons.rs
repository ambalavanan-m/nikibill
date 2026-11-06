use egui::{pos2, vec2, Color32, Painter, Pos2, Rect, Stroke, Ui};

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Icon {
    Dashboard,
    Invoices,
    Inventory,
    Parties,
    Purchases,
    CashBank,
    Reports,
    Ocr,
    Settings,
    Search,
    User,
    Printer,
    Scale,
    Barcode,
    Trash,
    Plus,
    Minus,
    Check,
    Alert,
}

pub fn render_icon(ui: &mut Ui, icon: Icon, size: f32, color: Color32) -> egui::Response {
    let (rect, response) = ui.allocate_exact_size(vec2(size, size), egui::Sense::hover());
    if ui.is_rect_visible(rect) {
        let painter = ui.painter();
        paint_icon(painter, rect, icon, color);
    }
    response
}

pub fn paint_icon(painter: &Painter, rect: Rect, icon: Icon, color: Color32) {
    let stroke = Stroke::new(1.3, color);
    let p_min = rect.min;
    let w = rect.width();
    let h = rect.height();

    // Normalized point mapper
    let p = |x: f32, y: f32| -> Pos2 {
        pos2(p_min.x + x * w, p_min.y + y * h)
    };

    match icon {
        Icon::Dashboard => {
            // 2x2 Grid of rounded tiles (matching reference design)
            let gap = 0.12;
            let tile = 0.36;
            let corner = 2.0;

            let r1 = Rect::from_min_size(p(0.08, 0.08), vec2(tile * w, tile * h));
            let r2 = Rect::from_min_size(p(0.08 + tile + gap, 0.08), vec2(tile * w, tile * h));
            let r3 = Rect::from_min_size(p(0.08, 0.08 + tile + gap), vec2(tile * w, tile * h));
            let r4 = Rect::from_min_size(p(0.08 + tile + gap, 0.08 + tile + gap), vec2(tile * w, tile * h));

            painter.rect_stroke(r1, corner, stroke, egui::StrokeKind::Inside);
            painter.rect_stroke(r2, corner, stroke, egui::StrokeKind::Inside);
            painter.rect_stroke(r3, corner, stroke, egui::StrokeKind::Inside);
            painter.rect_stroke(r4, corner, stroke, egui::StrokeKind::Inside);
        }
        Icon::Invoices => {
            // Document with folded corner and lines
            let doc_rect = Rect::from_min_max(p(0.18, 0.10), p(0.82, 0.90));
            painter.rect_stroke(doc_rect, 2.0, stroke, egui::StrokeKind::Inside);
            painter.line_segment([p(0.30, 0.35), p(0.70, 0.35)], stroke);
            painter.line_segment([p(0.30, 0.52), p(0.70, 0.52)], stroke);
            painter.line_segment([p(0.30, 0.69), p(0.55, 0.69)], stroke);
        }
        Icon::Inventory => {
            // Box / cube master
            let box_rect = Rect::from_min_max(p(0.14, 0.22), p(0.86, 0.88));
            painter.rect_stroke(box_rect, 2.0, stroke, egui::StrokeKind::Inside);
            painter.line_segment([p(0.14, 0.44), p(0.86, 0.44)], stroke);
            painter.line_segment([p(0.50, 0.44), p(0.50, 0.88)], stroke);
            // Flap detail
            painter.line_segment([p(0.35, 0.22), p(0.35, 0.33)], stroke);
            painter.line_segment([p(0.65, 0.22), p(0.65, 0.33)], stroke);
        }
        Icon::Parties => {
            // Customer / CRM double silhouette
            // Primary head & torso
            painter.circle_stroke(p(0.42, 0.32), 0.16 * w, stroke);
            painter.line_segment([p(0.18, 0.84), p(0.24, 0.62)], stroke);
            painter.line_segment([p(0.24, 0.62), p(0.60, 0.62)], stroke);
            painter.line_segment([p(0.60, 0.62), p(0.66, 0.84)], stroke);
            // Secondary head indicator
            painter.circle_stroke(p(0.72, 0.28), 0.10 * w, stroke);
            painter.line_segment([p(0.68, 0.54), p(0.86, 0.54)], stroke);
        }
        Icon::Purchases => {
            // Shopping cart
            painter.line_segment([p(0.10, 0.20), p(0.26, 0.20)], stroke);
            painter.line_segment([p(0.26, 0.20), p(0.38, 0.65)], stroke);
            painter.line_segment([p(0.38, 0.65), p(0.82, 0.65)], stroke);
            painter.line_segment([p(0.82, 0.65), p(0.90, 0.32)], stroke);
            painter.line_segment([p(0.90, 0.32), p(0.30, 0.32)], stroke);
            // Wheels
            painter.circle_filled(p(0.42, 0.80), 0.07 * w, color);
            painter.circle_filled(p(0.78, 0.80), 0.07 * w, color);
        }
        Icon::CashBank => {
            // Wallet / Currency Card
            let card = Rect::from_min_max(p(0.12, 0.22), p(0.88, 0.78));
            painter.rect_stroke(card, 3.0, stroke, egui::StrokeKind::Inside);
            // Inner stripe and clasp
            painter.line_segment([p(0.12, 0.40), p(0.88, 0.40)], stroke);
            painter.circle_filled(p(0.72, 0.59), 0.06 * w, color);
        }
        Icon::Reports => {
            // Bar graph / analytics
            painter.line_segment([p(0.14, 0.86), p(0.88, 0.86)], stroke); // X axis
            let bar1 = Rect::from_min_max(p(0.22, 0.58), p(0.36, 0.86));
            let bar2 = Rect::from_min_max(p(0.44, 0.38), p(0.58, 0.86));
            let bar3 = Rect::from_min_max(p(0.66, 0.18), p(0.80, 0.86));
            painter.rect_filled(bar1, 1.0, color.linear_multiply(0.75));
            painter.rect_filled(bar2, 1.0, color.linear_multiply(0.88));
            painter.rect_filled(bar3, 1.0, color);
        }
        Icon::Ocr => {
            // Scanner Viewfinder / Camera
            let corner_len = 0.22;
            // Top-left
            painter.line_segment([p(0.15, 0.15 + corner_len), p(0.15, 0.15)], stroke);
            painter.line_segment([p(0.15, 0.15), p(0.15 + corner_len, 0.15)], stroke);
            // Top-right
            painter.line_segment([p(0.85 - corner_len, 0.15), p(0.85, 0.15)], stroke);
            painter.line_segment([p(0.85, 0.15), p(0.85, 0.15 + corner_len)], stroke);
            // Bottom-left
            painter.line_segment([p(0.15, 0.85 - corner_len), p(0.15, 0.85)], stroke);
            painter.line_segment([p(0.15, 0.85), p(0.15 + corner_len, 0.85)], stroke);
            // Bottom-right
            painter.line_segment([p(0.85 - corner_len, 0.85), p(0.85, 0.85)], stroke);
            painter.line_segment([p(0.85, 0.85), p(0.85, 0.85 - corner_len)], stroke);
            // Scan laser line
            painter.line_segment([p(0.24, 0.50), p(0.76, 0.50)], Stroke::new(1.5, color));
        }
        Icon::Settings => {
            // Gear cog
            let center = p(0.50, 0.50);
            let radius = 0.24 * w;
            painter.circle_stroke(center, radius, stroke);
            painter.circle_stroke(center, 0.10 * w, stroke);
            // 4 cogs
            painter.line_segment([p(0.50, 0.14), p(0.50, 0.26)], stroke);
            painter.line_segment([p(0.50, 0.74), p(0.50, 0.86)], stroke);
            painter.line_segment([p(0.14, 0.50), p(0.26, 0.50)], stroke);
            painter.line_segment([p(0.74, 0.50), p(0.86, 0.50)], stroke);
        }
        Icon::Search => {
            // Magnifying glass
            let lens_center = p(0.42, 0.42);
            let lens_radius = 0.26 * w;
            painter.circle_stroke(lens_center, lens_radius, stroke);
            painter.line_segment([p(0.60, 0.60), p(0.84, 0.84)], Stroke::new(2.0, color));
        }
        Icon::User => {
            // User Avatar Silhouette
            painter.circle_filled(p(0.50, 0.35), 0.18 * w, color);
            painter.line_segment([p(0.22, 0.86), p(0.32, 0.65)], stroke);
            painter.line_segment([p(0.32, 0.65), p(0.68, 0.65)], stroke);
            painter.line_segment([p(0.68, 0.65), p(0.78, 0.86)], stroke);
        }
        Icon::Printer => {
            // Thermal Receipt Printer
            let body = Rect::from_min_max(p(0.18, 0.38), p(0.82, 0.85));
            painter.rect_stroke(body, 2.0, stroke, egui::StrokeKind::Inside);
            // Paper slot
            painter.line_segment([p(0.28, 0.50), p(0.72, 0.50)], stroke);
            // Paper feed
            let paper = Rect::from_min_max(p(0.32, 0.15), p(0.68, 0.42));
            painter.rect_stroke(paper, 1.0, stroke, egui::StrokeKind::Inside);
        }
        Icon::Scale => {
            // Weighing scale balance
            painter.line_segment([p(0.50, 0.18), p(0.50, 0.86)], stroke); // Pole
            painter.line_segment([p(0.20, 0.32), p(0.80, 0.32)], stroke); // Beam
            painter.line_segment([p(0.32, 0.86), p(0.68, 0.86)], stroke); // Base
            // Left pan
            painter.line_segment([p(0.20, 0.32), p(0.12, 0.58)], stroke);
            painter.line_segment([p(0.20, 0.32), p(0.28, 0.58)], stroke);
            painter.line_segment([p(0.08, 0.58), p(0.32, 0.58)], stroke);
            // Right pan
            painter.line_segment([p(0.80, 0.32), p(0.72, 0.58)], stroke);
            painter.line_segment([p(0.80, 0.32), p(0.88, 0.58)], stroke);
            painter.line_segment([p(0.68, 0.58), p(0.92, 0.58)], stroke);
        }
        Icon::Barcode => {
            // Barcode vertical lines
            let xs = [0.15, 0.26, 0.35, 0.46, 0.58, 0.68, 0.76, 0.85];
            for (i, x) in xs.iter().enumerate() {
                let thickness = if i % 2 == 0 { 1.8 } else { 1.0 };
                painter.line_segment([p(*x, 0.20), p(*x, 0.80)], Stroke::new(thickness, color));
            }
        }
        Icon::Trash => {
            // Trash can
            let can = Rect::from_min_max(p(0.26, 0.32), p(0.74, 0.88));
            painter.rect_stroke(can, 2.0, stroke, egui::StrokeKind::Inside);
            // Lid
            painter.line_segment([p(0.18, 0.32), p(0.82, 0.32)], stroke);
            painter.line_segment([p(0.40, 0.22), p(0.60, 0.22)], stroke);
            // Ribs
            painter.line_segment([p(0.42, 0.44), p(0.42, 0.76)], stroke);
            painter.line_segment([p(0.58, 0.44), p(0.58, 0.76)], stroke);
        }
        Icon::Plus => {
            painter.line_segment([p(0.18, 0.50), p(0.82, 0.50)], Stroke::new(1.8, color));
            painter.line_segment([p(0.50, 0.18), p(0.50, 0.82)], Stroke::new(1.8, color));
        }
        Icon::Minus => {
            painter.line_segment([p(0.18, 0.50), p(0.82, 0.50)], Stroke::new(1.8, color));
        }
        Icon::Check => {
            painter.line_segment([p(0.20, 0.52), p(0.42, 0.74)], Stroke::new(1.8, color));
            painter.line_segment([p(0.42, 0.74), p(0.82, 0.28)], Stroke::new(1.8, color));
        }
        Icon::Alert => {
            // Triangle
            painter.line_segment([p(0.50, 0.15), p(0.15, 0.85)], stroke);
            painter.line_segment([p(0.15, 0.85), p(0.85, 0.85)], stroke);
            painter.line_segment([p(0.85, 0.85), p(0.50, 0.15)], stroke);
            // Exclamation mark
            painter.line_segment([p(0.50, 0.40), p(0.50, 0.62)], Stroke::new(1.5, color));
            painter.circle_filled(p(0.50, 0.73), 0.04 * w, color);
        }
    }
}
