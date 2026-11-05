use std::path::Path;
use image::{DynamicImage, GrayImage, Luma};

use crate::error::OcrError;

pub struct ImageProcessor;

impl ImageProcessor {
    pub fn load_image(path: impl AsRef<Path>) -> Result<DynamicImage, OcrError> {
        image::open(path).map_err(OcrError::Image)
    }

    /// Converts image to grayscale
    pub fn to_grayscale(img: &DynamicImage) -> GrayImage {
        img.to_luma8()
    }

    /// Computes Otsu's optimal threshold value for image binarization
    pub fn otsu_threshold(gray: &GrayImage) -> u8 {
        let mut histogram = [0u32; 256];
        for pixel in gray.pixels() {
            histogram[pixel[0] as usize] += 1;
        }

        let total_pixels = (gray.width() * gray.height()) as f32;
        if total_pixels == 0.0 {
            return 128;
        }

        let mut sum_all = 0.0f32;
        for (i, &count) in histogram.iter().enumerate() {
            sum_all += (i as f32) * (count as f32);
        }

        let mut weight_background = 0.0f32;
        let mut sum_background = 0.0f32;
        let mut max_variance = 0.0f32;
        let mut optimal_threshold = 128u8;

        for (t, &count) in histogram.iter().enumerate() {
            weight_background += count as f32;
            if weight_background == 0.0 {
                continue;
            }

            let weight_foreground = total_pixels - weight_background;
            if weight_foreground == 0.0 {
                break;
            }

            sum_background += (t as f32) * (count as f32);
            let mean_background = sum_background / weight_background;
            let mean_foreground = (sum_all - sum_background) / weight_foreground;

            let between_variance = weight_background
                * weight_foreground
                * (mean_background - mean_foreground)
                * (mean_background - mean_foreground);

            if between_variance > max_variance {
                max_variance = between_variance;
                optimal_threshold = t as u8;
            }
        }

        optimal_threshold
    }

    /// Binarizes an image using Otsu thresholding
    pub fn binarize(gray: &GrayImage) -> GrayImage {
        let threshold = Self::otsu_threshold(gray);
        let mut binary = GrayImage::new(gray.width(), gray.height());
        for (x, y, pixel) in gray.enumerate_pixels() {
            let val = if pixel[0] > threshold { 255 } else { 0 };
            binary.put_pixel(x, y, Luma([val]));
        }
        binary
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_otsu_thresholding() {
        let mut img = GrayImage::new(10, 10);
        for y in 0..10 {
            for x in 0..10 {
                img.put_pixel(x, y, Luma([if x < 5 { 40 } else { 220 }]));
            }
        }
        let threshold = ImageProcessor::otsu_threshold(&img);
        assert!(threshold >= 40 && threshold <= 220);
        let bin = ImageProcessor::binarize(&img);
        assert_eq!(bin.get_pixel(0, 0)[0], 0);
        assert_eq!(bin.get_pixel(9, 9)[0], 255);
    }
}
