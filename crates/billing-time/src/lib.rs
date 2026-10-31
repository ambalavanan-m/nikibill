//! billing-time: Immutable dates, Indian fiscal calendar (Apr 1 - Mar 31), and audit timestamps.
#![forbid(unsafe_code)]

use chrono::{Datelike, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use thiserror::Error;

#[derive(Error, Debug, Clone, PartialEq, Eq)]
pub enum TimeError {
    #[error("Invalid date string: {0}")]
    InvalidDate(String),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Hash, Serialize, Deserialize)]
pub struct FiscalYear {
    pub start_year: i32,
    pub end_year: i32,
}

impl FiscalYear {
    /// Indian Fiscal Year (e.g., April 2026 to March 2027 is FY 2026-27)
    pub fn for_date(date: NaiveDate) -> Self {
        let year = date.year();
        let month = date.month();
        if month >= 4 {
            Self {
                start_year: year,
                end_year: year + 1,
            }
        } else {
            Self {
                start_year: year - 1,
                end_year: year,
            }
        }
    }

    pub fn code(&self) -> String {
        format!("{}-{}", self.start_year, self.end_year % 100)
    }
}

pub fn now_utc_rfc3339() -> String {
    Utc::now().to_rfc3339()
}

pub fn today_local() -> NaiveDate {
    Utc::now().date_naive()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_indian_fiscal_year() {
        let apr_date = NaiveDate::from_ymd_opt(2026, 4, 15).expect("valid");
        assert_eq!(FiscalYear::for_date(apr_date).code(), "2026-27");

        let mar_date = NaiveDate::from_ymd_opt(2027, 2, 10).expect("valid");
        assert_eq!(FiscalYear::for_date(mar_date).code(), "2026-27");
    }
}
