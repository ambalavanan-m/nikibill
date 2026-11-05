use chrono::{NaiveDate, NaiveDateTime, Utc};
use rust_decimal::Decimal;
use rust_decimal_macros::dec;
use serde::{Deserialize, Serialize};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum PartyType {
    Customer,
    Supplier,
    Both,
}

impl std::fmt::Display for PartyType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            PartyType::Customer => write!(f, "Customer"),
            PartyType::Supplier => write!(f, "Supplier"),
            PartyType::Both => write!(f, "Both"),
        }
    }
}

impl std::str::FromStr for PartyType {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim().to_lowercase().as_str() {
            "customer" => Ok(PartyType::Customer),
            "supplier" => Ok(PartyType::Supplier),
            "both" => Ok(PartyType::Both),
            _ => Err(format!("Unknown party type: {}", s)),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Party {
    pub id: String,
    pub name: String,
    pub party_type: PartyType,
    pub phone: String,
    pub email: String,
    pub gstin: String,
    pub pan: String,
    pub billing_address: String,
    pub shipping_address: String,
    pub state_code: String,
    pub credit_limit: Decimal,
    pub opening_balance: Decimal,
    pub current_balance: Decimal,
    pub created_at: NaiveDateTime,
}

impl Default for Party {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            party_type: PartyType::Customer,
            phone: String::new(),
            email: String::new(),
            gstin: String::new(),
            pan: String::new(),
            billing_address: String::new(),
            shipping_address: String::new(),
            state_code: "27".to_string(), // Default Maharashtra or seller state
            credit_limit: dec!(0),
            opening_balance: dec!(0),
            current_balance: dec!(0),
            created_at: Utc::now().naive_utc(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Item {
    pub id: String,
    pub sku: String,
    pub barcode: String,
    pub name: String,
    pub hsn_sac: String,
    pub category: String,
    pub primary_uom: String,
    pub purchase_price: Decimal,
    pub retail_price: Decimal,
    pub wholesale_price: Decimal,
    pub mrp: Decimal,
    pub tax_rate_pct: Decimal,
    pub cess_pct: Decimal,
    pub min_stock_alert: Decimal,
    pub current_stock: Decimal,
    pub track_batches: bool,
    pub track_serials: bool,
    pub is_active: bool,
    pub created_at: NaiveDateTime,
}

impl Default for Item {
    fn default() -> Self {
        Self {
            id: String::new(),
            sku: String::new(),
            barcode: String::new(),
            name: String::new(),
            hsn_sac: "9983".to_string(),
            category: "General".to_string(),
            primary_uom: "PCS".to_string(),
            purchase_price: dec!(0),
            retail_price: dec!(0),
            wholesale_price: dec!(0),
            mrp: dec!(0),
            tax_rate_pct: dec!(18),
            cess_pct: dec!(0),
            min_stock_alert: dec!(5),
            current_stock: dec!(0),
            track_batches: false,
            track_serials: false,
            is_active: true,
            created_at: Utc::now().naive_utc(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ItemBatch {
    pub id: String,
    pub item_id: String,
    pub batch_number: String,
    pub mfg_date: Option<NaiveDate>,
    pub expiry_date: NaiveDate,
    pub stock_qty: Decimal,
    pub purchase_rate: Decimal,
    pub mrp: Decimal,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct ItemVariant {
    pub id: String,
    pub item_id: String,
    pub size: String,
    pub color: String,
    pub material: String,
    pub sku: String,
    pub barcode: String,
    pub price_adjustment: Decimal,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum VoucherType {
    SalesTaxInvoice,
    BillOfSupply,
    Estimate,
    Proforma,
    DeliveryChallan,
    CreditNote,
    DebitNote,
    PurchaseBill,
    SaleOrder,
    PurchaseOrder,
}

impl VoucherType {
    pub fn is_sales_type(&self) -> bool {
        matches!(
            self,
            VoucherType::SalesTaxInvoice
                | VoucherType::BillOfSupply
                | VoucherType::Estimate
                | VoucherType::Proforma
                | VoucherType::DeliveryChallan
                | VoucherType::CreditNote
                | VoucherType::SaleOrder
        )
    }

    pub fn code_prefix(&self) -> &'static str {
        match self {
            VoucherType::SalesTaxInvoice => "INV",
            VoucherType::BillOfSupply => "BOS",
            VoucherType::Estimate => "EST",
            VoucherType::Proforma => "PRO",
            VoucherType::DeliveryChallan => "DC",
            VoucherType::CreditNote => "CN",
            VoucherType::DebitNote => "DN",
            VoucherType::PurchaseBill => "PUR",
            VoucherType::SaleOrder => "SO",
            VoucherType::PurchaseOrder => "PO",
        }
    }
}

impl std::fmt::Display for VoucherType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            VoucherType::SalesTaxInvoice => write!(f, "SalesTaxInvoice"),
            VoucherType::BillOfSupply => write!(f, "BillOfSupply"),
            VoucherType::Estimate => write!(f, "Estimate"),
            VoucherType::Proforma => write!(f, "Proforma"),
            VoucherType::DeliveryChallan => write!(f, "DeliveryChallan"),
            VoucherType::CreditNote => write!(f, "CreditNote"),
            VoucherType::DebitNote => write!(f, "DebitNote"),
            VoucherType::PurchaseBill => write!(f, "PurchaseBill"),
            VoucherType::SaleOrder => write!(f, "SaleOrder"),
            VoucherType::PurchaseOrder => write!(f, "PurchaseOrder"),
        }
    }
}

impl std::str::FromStr for VoucherType {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim() {
            "SalesTaxInvoice" | "Tax Invoice" => Ok(VoucherType::SalesTaxInvoice),
            "BillOfSupply" | "Bill of Supply" => Ok(VoucherType::BillOfSupply),
            "Estimate" | "Quotation" => Ok(VoucherType::Estimate),
            "Proforma" => Ok(VoucherType::Proforma),
            "DeliveryChallan" | "Delivery Challan" => Ok(VoucherType::DeliveryChallan),
            "CreditNote" | "Credit Note" => Ok(VoucherType::CreditNote),
            "DebitNote" | "Debit Note" => Ok(VoucherType::DebitNote),
            "PurchaseBill" | "Purchase Bill" => Ok(VoucherType::PurchaseBill),
            "SaleOrder" | "Sale Order" => Ok(VoucherType::SaleOrder),
            "PurchaseOrder" | "Purchase Order" => Ok(VoucherType::PurchaseOrder),
            _ => Err(format!("Unknown voucher type: {}", s)),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum VoucherStatus {
    Draft,
    Finalized,
    Cancelled,
    PartiallyPaid,
    Paid,
    Converted,
}

impl std::fmt::Display for VoucherStatus {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            VoucherStatus::Draft => write!(f, "Draft"),
            VoucherStatus::Finalized => write!(f, "Finalized"),
            VoucherStatus::Cancelled => write!(f, "Cancelled"),
            VoucherStatus::PartiallyPaid => write!(f, "PartiallyPaid"),
            VoucherStatus::Paid => write!(f, "Paid"),
            VoucherStatus::Converted => write!(f, "Converted"),
        }
    }
}

impl std::str::FromStr for VoucherStatus {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim() {
            "Draft" => Ok(VoucherStatus::Draft),
            "Finalized" => Ok(VoucherStatus::Finalized),
            "Cancelled" => Ok(VoucherStatus::Cancelled),
            "PartiallyPaid" => Ok(VoucherStatus::PartiallyPaid),
            "Paid" => Ok(VoucherStatus::Paid),
            "Converted" => Ok(VoucherStatus::Converted),
            _ => Err(format!("Unknown voucher status: {}", s)),
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum PaymentMode {
    Cash,
    UPI,
    Card,
    NetBanking,
    Cheque,
    Credit,
    Split,
}

impl std::fmt::Display for PaymentMode {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            PaymentMode::Cash => write!(f, "Cash"),
            PaymentMode::UPI => write!(f, "UPI"),
            PaymentMode::Card => write!(f, "Card"),
            PaymentMode::NetBanking => write!(f, "NetBanking"),
            PaymentMode::Cheque => write!(f, "Cheque"),
            PaymentMode::Credit => write!(f, "Credit"),
            PaymentMode::Split => write!(f, "Split"),
        }
    }
}

impl std::str::FromStr for PaymentMode {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim() {
            "Cash" => Ok(PaymentMode::Cash),
            "UPI" => Ok(PaymentMode::UPI),
            "Card" => Ok(PaymentMode::Card),
            "NetBanking" => Ok(PaymentMode::NetBanking),
            "Cheque" => Ok(PaymentMode::Cheque),
            "Credit" => Ok(PaymentMode::Credit),
            "Split" => Ok(PaymentMode::Split),
            _ => Err(format!("Unknown payment mode: {}", s)),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct SplitPayment {
    pub cash_amount: Decimal,
    pub card_amount: Decimal,
    pub upi_amount: Decimal,
    pub cheque_amount: Decimal,
    pub reference_number: String,
}

impl Default for SplitPayment {
    fn default() -> Self {
        Self {
            cash_amount: dec!(0),
            card_amount: dec!(0),
            upi_amount: dec!(0),
            cheque_amount: dec!(0),
            reference_number: String::new(),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct VoucherItem {
    pub id: String,
    pub voucher_id: String,
    pub item_id: String,
    pub item_name: String,
    pub hsn_sac: String,
    pub batch_id: Option<String>,
    pub serial_numbers: Vec<String>,
    pub quantity: Decimal,
    pub uom: String,
    pub unit_price: Decimal,
    pub discount_pct: Decimal,
    pub taxable_value: Decimal,
    pub tax_rate_pct: Decimal,
    pub cgst_amount: Decimal,
    pub sgst_amount: Decimal,
    pub igst_amount: Decimal,
    pub cess_amount: Decimal,
    pub total: Decimal,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Voucher {
    pub id: String,
    pub voucher_type: VoucherType,
    pub voucher_number: String,
    pub reference_number: Option<String>,
    pub party_id: Option<String>,
    pub voucher_date: NaiveDate,
    pub due_date: Option<NaiveDate>,
    pub subtotal: Decimal,
    pub discount_amount: Decimal,
    pub cgst_amount: Decimal,
    pub sgst_amount: Decimal,
    pub igst_amount: Decimal,
    pub cess_amount: Decimal,
    pub round_off: Decimal,
    pub grand_total: Decimal,
    pub paid_amount: Decimal,
    pub payment_mode: PaymentMode,
    pub status: VoucherStatus,
    pub notes: String,
    pub items: Vec<VoucherItem>,
    pub split_payment: Option<SplitPayment>,
    pub created_at: NaiveDateTime,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct Expense {
    pub id: String,
    pub voucher_number: String,
    pub category: String, // Rent, Utilities, Wages, Printing, Freight, Maintenance
    pub amount: Decimal,
    pub tax_rate_pct: Decimal,
    pub tax_amount: Decimal,
    pub payment_mode: PaymentMode,
    pub notes: String,
    pub expense_date: NaiveDate,
    pub created_at: NaiveDateTime,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct OtherIncome {
    pub id: String,
    pub voucher_number: String,
    pub category: String, // Scrap Sales, Interest, Commission, Discount Earned
    pub amount: Decimal,
    pub payment_mode: PaymentMode,
    pub notes: String,
    pub income_date: NaiveDate,
    pub created_at: NaiveDateTime,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub enum AdjustmentType {
    Damaged,
    Theft,
    AuditCorrection,
    ProductionLoss,
}

impl std::fmt::Display for AdjustmentType {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            AdjustmentType::Damaged => write!(f, "Damaged"),
            AdjustmentType::Theft => write!(f, "Theft"),
            AdjustmentType::AuditCorrection => write!(f, "AuditCorrection"),
            AdjustmentType::ProductionLoss => write!(f, "ProductionLoss"),
        }
    }
}

impl std::str::FromStr for AdjustmentType {
    type Err = String;
    fn from_str(s: &str) -> Result<Self, Self::Err> {
        match s.trim() {
            "Damaged" => Ok(AdjustmentType::Damaged),
            "Theft" => Ok(AdjustmentType::Theft),
            "AuditCorrection" => Ok(AdjustmentType::AuditCorrection),
            "ProductionLoss" => Ok(AdjustmentType::ProductionLoss),
            _ => Err(format!("Unknown adjustment type: {}", s)),
        }
    }
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct StockAdjustment {
    pub id: String,
    pub item_id: String,
    pub batch_id: Option<String>,
    pub adjustment_type: AdjustmentType,
    pub quantity_delta: Decimal, // negative for loss, positive for found
    pub reason: String,
    pub adjustment_date: NaiveDate,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct BomComponent {
    pub item_id: String,
    pub quantity: Decimal,
    pub waste_pct: Decimal,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct BillOfMaterials {
    pub id: String,
    pub finished_item_id: String,
    pub name: String,
    pub output_quantity: Decimal,
    pub components: Vec<BomComponent>,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
pub struct CompanyProfile {
    pub business_name: String,
    pub trade_name: String,
    pub gstin: String,
    pub pan: String,
    pub state_code: String,
    pub address: String,
    pub phone: String,
    pub email: String,
    pub upi_id: String,
    pub bank_name: String,
    pub bank_account_no: String,
    pub bank_ifsc: String,
    pub invoice_terms: String,
    pub thermal_footer: String,
}

impl Default for CompanyProfile {
    fn default() -> Self {
        Self {
            business_name: "CraftPOS Enterprise Store".to_string(),
            trade_name: "CraftPOS Retail & Wholesale".to_string(),
            gstin: "27AABCU9603R1ZM".to_string(),
            pan: "AABCU9603R".to_string(),
            state_code: "27".to_string(),
            address: "Shop 101, Commercial Hub, Mumbai, MH - 400001".to_string(),
            phone: "+91 9876543210".to_string(),
            email: "billing@craftpos.local".to_string(),
            upi_id: "craftpos@okaxis".to_string(),
            bank_name: "State Bank of India".to_string(),
            bank_account_no: "30012345678".to_string(),
            bank_ifsc: "SBIN0001234".to_string(),
            invoice_terms: "1. Goods once sold will not be taken back without receipt.\n2. Warranty as per manufacturer terms.\n3. Subject to local jurisdiction.".to_string(),
            thermal_footer: "Thank you for shopping with us!\nVisit again soon.".to_string(),
        }
    }
}
