import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import {
  AlertTriangle,
  Barcode,
  ImagePlus,
  Pencil,
  Plus,
  Share2,
  SlidersHorizontal,
  Trash2,
  Warehouse
} from 'lucide-react';
import {
  DEFAULT_FIRM_SETTINGS,
  type Company,
  type Godown,
  type Item,
  type ItemCategory,
  type ItemTransactionRow,
  type ItemType,
  type ItemUnit,
  type Voucher
} from '../../../shared/types';
import { formatINR } from '../../../shared/gst';
import { ModalDialog } from '../components/ModalDialog';
import { appAlert, appConfirm, appPrompt } from '../components/DialogProvider';
import { RowActionMenu } from '../components/RowActionMenu';

interface ItemsPageProps {
  company: Company;
  initialSubTab?: 'PRODUCTS' | 'SERVICES' | 'CATEGORY' | 'UNITS' | 'GODOWNS';
  openNewTrigger?: number;
  onOpenVoucher?: (v: Voucher) => void;
}

export const ItemsPage: React.FC<ItemsPageProps> = ({
  company,
  initialSubTab = 'PRODUCTS',
  openNewTrigger = 0,
  onOpenVoucher
}) => {
  const settings = company.settings ?? DEFAULT_FIRM_SETTINGS;
  const [subTab, setSubTab] = useState<'PRODUCTS' | 'SERVICES' | 'CATEGORY' | 'UNITS' | 'GODOWNS'>(
    initialSubTab
  );
  const [items, setItems] = useState<Item[]>([]);
  const [godowns, setGodowns] = useState<Godown[]>([]);
  const [categories, setCategories] = useState<ItemCategory[]>([]);
  const [units, setUnits] = useState<ItemUnit[]>([]);

  const [godownFilter, setGodownFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [selectedItemId, setSelectedItemId] = useState<number | null>(null);
  const [itemTxns, setItemTxns] = useState<ItemTransactionRow[]>([]);
  const [addDropdownOpen, setAddDropdownOpen] = useState(false);

  // Add/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSubTab, setModalSubTab] = useState<'PRICING' | 'STOCK' | 'ONLINE'>('PRICING');
  const [editId, setEditId] = useState<number | undefined>();
  const [type, setType] = useState<ItemType>('PRODUCT');
  const [name, setName] = useState('');
  const [category, setCategory] = useState('General');
  const [baseUnit, setBaseUnit] = useState('PCS');
  const [secondaryUnit, setSecondaryUnit] = useState('');
  const [conversionRate, setConversionRate] = useState(1);
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [hsnSac, setHsnSac] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [mrp, setMrp] = useState(0);
  const [mrpDiscSale, setMrpDiscSale] = useState(0);
  const [mrpDiscWholesale, setMrpDiscWholesale] = useState(0);
  const [salePrice, setSalePrice] = useState(0);
  const [saleDiscVal, setSaleDiscVal] = useState(0);
  const [saleDiscType, setSaleDiscType] = useState<'PERCENT' | 'AMOUNT'>('PERCENT');
  const [wholesalePrice, setWholesalePrice] = useState(0);
  const [minWholesaleQty, setMinWholesaleQty] = useState(1);
  const [purchasePrice, setPurchasePrice] = useState(0);
  const [taxRate, setTaxRate] = useState(5);
  const [taxInclusive, setTaxInclusive] = useState(false);
  const [stockQty, setStockQty] = useState(0);
  const [openingStockDate, setOpeningStockDate] = useState(new Date().toISOString().slice(0, 10));
  const [minStockAlert, setMinStockAlert] = useState(5);
  const [locationShelf, setLocationShelf] = useState('');
  const [itemGodownId, setItemGodownId] = useState<number | undefined>();
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [mfgDate, setMfgDate] = useState('');
  const [size, setSize] = useState('');
  const [modelNo, setModelNo] = useState('');
  const [serialNo, setSerialNo] = useState('');
  const [onlineEnabled, setOnlineEnabled] = useState(false);
  const [onlineDesc, setOnlineDesc] = useState('');

  // Adjust Item Modal
  const [adjustOpen, setAdjustOpen] = useState(false);
  const [adjType, setAdjType] = useState<'ADD' | 'REDUCE' | 'TRANSFER'>('ADD');
  const [adjQty, setAdjQty] = useState(1);
  const [adjPrice, setAdjPrice] = useState(0);
  const [adjDate, setAdjDate] = useState(new Date().toISOString().slice(0, 10));
  const [adjGodownId, setAdjGodownId] = useState<number | undefined>();
  const [adjTargetGodownId, setAdjTargetGodownId] = useState<number | undefined>();
  const [adjNotes, setAdjNotes] = useState('');

  // Barcode Modal
  const [barcodeItem, setBarcodeItem] = useState<Item | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  // Category / Unit / Godown quick inputs
  const [newCatName, setNewCatName] = useState('');
  const [newUnitName, setNewUnitName] = useState('');
  const [newUnitCode, setNewUnitCode] = useState('');
  const [newGodownName, setNewGodownName] = useState('');
  const [newGodownAddr, setNewGodownAddr] = useState('');

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (openNewTrigger > 0) openNew('PRODUCT');
  }, [openNewTrigger]);

  const load = async () => {
    const gId = godownFilter === 'ALL' ? null : Number(godownFilter);
    const [it, gd, cat, un] = await Promise.all([
      window.nikibill.item.list(company.id, gId),
      window.nikibill.godown.list(company.id),
      window.nikibill.category.list(company.id),
      window.nikibill.unit.list(company.id)
    ]);
    setItems(it);
    setGodowns(gd);
    setCategories(cat);
    setUnits(un);
    if (gd.length > 0) {
      const def = gd.find((x: Godown) => x.isDefault) ?? gd[0];
      if (!itemGodownId) setItemGodownId(def.id);
      if (!adjGodownId) setAdjGodownId(def.id);
    }
    if (it.length > 0 && (!selectedItemId || !it.some((x: Item) => x.id === selectedItemId))) {
      setSelectedItemId(it[0].id);
    }
  };

  useEffect(() => {
    load();
  }, [company.id, godownFilter]);

  useEffect(() => {
    if (selectedItemId) {
      window.nikibill.item.transactions(company.id, selectedItemId).then(setItemTxns);
    } else {
      setItemTxns([]);
    }
  }, [company.id, selectedItemId, items]);

  useEffect(() => {
    if (barcodeItem && svgRef.current) {
      const code = (barcodeItem.barcode || barcodeItem.sku || `NB${barcodeItem.id}`).trim();
      try {
        JsBarcode(svgRef.current, code, {
          format: 'CODE128',
          width: 2,
          height: 60,
          displayValue: true
        });
      } catch {
        // Fallback if barcode contains unsupported characters
        JsBarcode(svgRef.current, `NB${barcodeItem.id}`, {
          format: 'CODE128',
          width: 2,
          height: 60,
          displayValue: true
        });
      }
    }
  }, [barcodeItem]);

  const resetForm = (itemType: ItemType = 'PRODUCT') => {
    setEditId(undefined);
    setModalSubTab('PRICING');
    setType(itemType);
    setName('');
    setCategory('General');
    setBaseUnit('PCS');
    setSecondaryUnit('');
    setConversionRate(1);
    setSku('');
    setBarcode('');
    setHsnSac('');
    setImageDataUrl('');
    setMrp(0);
    setMrpDiscSale(0);
    setMrpDiscWholesale(0);
    setSalePrice(0);
    setSaleDiscVal(0);
    setSaleDiscType('PERCENT');
    setWholesalePrice(0);
    setMinWholesaleQty(1);
    setPurchasePrice(0);
    setTaxRate(5);
    setTaxInclusive(false);
    setStockQty(0);
    setOpeningStockDate(new Date().toISOString().slice(0, 10));
    setMinStockAlert(5);
    setLocationShelf('');
    setBatchNo('');
    setExpiryDate('');
    setMfgDate('');
    setSize('');
    setModelNo('');
    setSerialNo('');
    setOnlineEnabled(false);
    setOnlineDesc('');
  };

  const openNew = (itemType: ItemType = 'PRODUCT') => {
    resetForm(itemType);
    setModalOpen(true);
  };

  const openEdit = (it: Item) => {
    setEditId(it.id);
    setModalSubTab('PRICING');
    setType(it.type);
    setName(it.name);
    setCategory(it.category);
    setBaseUnit(it.baseUnit);
    setSecondaryUnit(it.secondaryUnit);
    setConversionRate(it.conversionRate);
    setSku(it.sku);
    setBarcode(it.barcode);
    setHsnSac(it.hsnSac);
    setImageDataUrl(it.imageDataUrl ?? '');
    setMrp(it.mrp);
    setMrpDiscSale(it.mrpDiscountSalePct ?? 0);
    setMrpDiscWholesale(it.mrpDiscountWholesalePct ?? 0);
    setSalePrice(it.salePrice);
    setSaleDiscVal(it.saleDiscountValue ?? 0);
    setSaleDiscType(it.saleDiscountType ?? 'PERCENT');
    setWholesalePrice(it.wholesalePrice);
    setMinWholesaleQty(it.minWholesaleQty ?? 1);
    setPurchasePrice(it.purchasePrice);
    setTaxRate(it.taxRate);
    setTaxInclusive(it.taxInclusive);
    setStockQty(it.stockQty);
    setOpeningStockDate(it.openingStockDate || new Date().toISOString().slice(0, 10));
    setMinStockAlert(it.minStockAlert);
    setLocationShelf(it.locationShelf ?? '');
    setItemGodownId(it.godownId ?? godowns[0]?.id);
    setBatchNo(it.batchNo);
    setExpiryDate(it.expiryDate);
    setMfgDate(it.mfgDate ?? '');
    setSize(it.size ?? '');
    setModelNo(it.modelNo ?? '');
    setSerialNo(it.serialNo ?? '');
    setOnlineEnabled(Boolean(it.onlineStoreEnabled));
    setOnlineDesc(it.onlineStoreDescription ?? '');
    setModalOpen(true);
  };

  const assignAutoCode = () => {
    const code = String(Math.floor(10000000 + Math.random() * 89999999));
    setBarcode(code);
    if (!sku) setSku(code);
  };

  const handleSave = async (keepOpenForNew = false) => {
    if (!name.trim()) {
      void appAlert('Item Name is mandatory', { variant: 'warning' });
      return;
    }
    const saved = await window.nikibill.item.upsert({
      id: editId,
      companyId: company.id,
      name: name.trim(),
      type,
      category,
      baseUnit,
      secondaryUnit,
      conversionRate,
      sku,
      barcode,
      hsnSac,
      imageDataUrl,
      mrp,
      mrpDiscountSalePct: mrpDiscSale,
      mrpDiscountWholesalePct: mrpDiscWholesale,
      salePrice,
      saleDiscountValue: saleDiscVal,
      saleDiscountType: saleDiscType,
      wholesalePrice,
      minWholesaleQty,
      purchasePrice,
      taxRate,
      taxInclusive,
      stockQty,
      openingStockDate,
      minStockAlert,
      locationShelf,
      godownId: itemGodownId,
      batchNo,
      expiryDate,
      mfgDate,
      size,
      modelNo,
      serialNo,
      onlineStoreEnabled: onlineEnabled,
      onlineStoreDescription: onlineDesc
    });
    await load();
    setSelectedItemId(saved.id);
    if (keepOpenForNew) {
      resetForm(type);
    } else {
      setModalOpen(false);
    }
  };

  const targetType: ItemType | null =
    subTab === 'PRODUCTS' ? 'PRODUCT' : subTab === 'SERVICES' ? 'SERVICE' : null;

  const filteredItems = items.filter((it) => {
    if (targetType && it.type !== targetType) return false;
    const q = search.toLowerCase();
    return (
      it.name.toLowerCase().includes(q) ||
      it.barcode.toLowerCase().includes(q) ||
      it.sku.toLowerCase().includes(q) ||
      it.category.toLowerCase().includes(q)
    );
  });

  const activeItem = items.find((i) => i.id === selectedItemId) ?? filteredItems[0] ?? null;

  const getDisplayStock = (it: Item) =>
    godownFilter !== 'ALL' && it.godownStockQty !== undefined ? it.godownStockQty : it.stockQty;

  return (
    <>
      {/* 4.1 Sub-Navigation Tabs */}
      <div className="card" style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          {[
            { id: 'PRODUCTS', label: `PRODUCTS (${items.filter((i) => i.type === 'PRODUCT').length})` },
            { id: 'SERVICES', label: `SERVICES (${items.filter((i) => i.type === 'SERVICE').length})` },
            { id: 'CATEGORY', label: `CATEGORY (${categories.length})` },
            { id: 'UNITS', label: `UNITS (${units.length})` },
            { id: 'GODOWNS', label: `GODOWNS (${godowns.length})` }
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              className={`tab-btn ${subTab === t.id ? 'active' : ''}`}
              onClick={() => setSubTab(t.id as typeof subTab)}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div style={{ position: 'relative', display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn btn-amber btn-sm"
            onClick={() => openNew(subTab === 'SERVICES' ? 'SERVICE' : 'PRODUCT')}
          >
            <Plus size={15} /> Add Item
          </button>
          <button
            type="button"
            className="btn btn-amber btn-sm"
            onClick={() => setAddDropdownOpen((o) => !o)}
            aria-label="More Add Item Options"
          >
            &#9662;
          </button>
          {addDropdownOpen ? (
            <div
              style={{
                position: 'absolute',
                right: 0,
                top: '100%',
                marginTop: 4,
                zIndex: 20,
                background: 'var(--ax-surface)',
                border: '1px solid var(--ax-border)',
                borderRadius: 8,
                padding: 6,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
                minWidth: 190,
                boxShadow: 'var(--ax-shadow)'
              }}
            >
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setAddDropdownOpen(false);
                  openNew('PRODUCT');
                }}
              >
                + New Product
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => {
                  setAddDropdownOpen(false);
                  openNew('SERVICE');
                }}
              >
                + New Service
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={async () => {
                  setAddDropdownOpen(false);
                  const res = await window.nikibill.excel.importItems(company.id);
                  if (res) {
                    await load();
                    void appAlert(`Imported ${res.imported}, updated ${res.updated} items.`, { variant: 'success' });
                  }
                }}
              >
                Import From Excel (.xlsx)
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {/* 4.2 2-Pane Catalog View */}
      {subTab === 'PRODUCTS' || subTab === 'SERVICES' ? (
        <div className="split-pane-layout">
          {/* Left Catalog Pane */}
          <div className="master-pane">
            <div className="master-pane-header">
              <input
                className="input"
                placeholder="Search item name, barcode, category..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                className="select"
                value={godownFilter}
                onChange={(e) => setGodownFilter(e.target.value)}
              >
                <option value="ALL">Godown: All Godowns</option>
                {godowns.map((g) => (
                  <option key={g.id} value={String(g.id)}>
                    Godown: {g.name}
                  </option>
                ))}
              </select>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 11,
                  fontWeight: 700,
                  color: 'var(--ax-text-muted)',
                  paddingTop: 4
                }}
              >
                <span>ITEM</span>
                <span>QUANTITY</span>
              </div>
            </div>

            <div className="master-pane-list">
              {filteredItems.map((it) => {
                const qty = getDisplayStock(it);
                const isNegOrLow = it.type === 'PRODUCT' && qty <= it.minStockAlert;
                return (
                  <div
                    key={it.id}
                    role="button"
                    tabIndex={0}
                    className={`master-row ${activeItem?.id === it.id ? 'active' : ''}`}
                    onClick={() => setSelectedItemId(it.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedItemId(it.id);
                      }
                    }}
                    style={{ cursor: 'pointer' }}
                  >
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {it.name}
                      </div>
                      <small style={{ color: 'var(--ax-text-muted)' }}>
                        {it.category} • {it.barcode || it.sku || 'No Code'}
                      </small>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <strong
                        style={{
                          color: qty < 0 ? 'var(--ax-danger)' : isNegOrLow ? 'var(--ax-warn)' : 'var(--ax-success)',
                          fontVariantNumeric: 'tabular-nums',
                          whiteSpace: 'nowrap'
                        }}
                      >
                        {it.type === 'SERVICE' ? 'Service' : `${qty} ${it.baseUnit}`}
                      </strong>
                      <RowActionMenu
                        ariaLabel={`Actions for ${it.name}`}
                        actions={[
                          {
                            label: 'Edit',
                            icon: <Pencil size={14} />,
                            onClick: () => openEdit(it)
                          },
                          {
                            label: 'Adjust Stock',
                            icon: <SlidersHorizontal size={14} />,
                            onClick: () => {
                              setSelectedItemId(it.id);
                              setAdjType('ADD');
                              setAdjQty(1);
                              setAdjPrice(it.purchasePrice);
                              setAdjNotes('');
                              setAdjustOpen(true);
                            }
                          },
                          {
                            label: 'Show Barcode',
                            icon: <Barcode size={14} />,
                            onClick: () => setBarcodeItem(it)
                          },
                          {
                            label: 'Delete',
                            icon: <Trash2 size={14} />,
                            danger: true,
                            onClick: async () => {
                              const ok = await appConfirm(`Delete item "${it.name}"?`, {
                                title: 'Confirm Delete',
                                variant: 'danger',
                                confirmText: 'Delete'
                              });
                              if (!ok) return;
                              try {
                                await window.nikibill.item.delete(it.id, 'Owner');
                                await load();
                              } catch (err) {
                                await appAlert(err instanceof Error ? err.message : String(err), {
                                  variant: 'danger'
                                });
                              }
                            }
                          }
                        ]}
                      />
                    </div>
                  </div>
                );
              })}
              {filteredItems.length === 0 ? (
                <div style={{ padding: 20, textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                  No items found.
                </div>
              ) : null}
            </div>
          </div>

          {/* Right Item Overview */}
          <div className="detail-pane">
            {activeItem ? (
              <>
                <div className="card">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                      {activeItem.imageDataUrl ? (
                        <img
                          src={activeItem.imageDataUrl}
                          alt={activeItem.name}
                          style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--ax-border)' }}
                        />
                      ) : null}
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                          <h2 style={{ margin: 0 }}>{activeItem.name}</h2>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openEdit(activeItem)}
                            title="Edit Item"
                          >
                            <Pencil size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => setBarcodeItem(activeItem)}
                            title="Show Barcode"
                          >
                            <Barcode size={14} />
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            title="Copy Item Summary"
                            onClick={() => {
                              navigator.clipboard?.writeText(
                                `${activeItem.name} | Rate: ₹${activeItem.salePrice} | Stock: ${activeItem.stockQty} ${activeItem.baseUnit}`
                              );
                              void appAlert('Item details copied to clipboard!', { variant: 'success' });
                            }}
                          >
                            <Share2 size={14} />
                          </button>
                        </div>
                        <small style={{ color: 'var(--ax-text-muted)' }}>
                          Category: {activeItem.category} | HSN: {activeItem.hsnSac || '—'} | GST:{' '}
                          {activeItem.taxRate}% | Code: {activeItem.barcode || activeItem.sku || '—'}
                        </small>
                      </div>
                    </div>

                    <div style={{ display: 'flex', gap: 8 }}>
                      <button
                        type="button"
                        className="btn btn-purchase-blue btn-sm"
                        onClick={() => {
                          setAdjType('ADD');
                          setAdjQty(1);
                          setAdjPrice(activeItem.purchasePrice);
                          setAdjNotes('');
                          setAdjustOpen(true);
                        }}
                      >
                        <SlidersHorizontal size={14} /> ADJUST ITEM
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        title="Delete to Recycle Bin"
                        onClick={async () => {
                          const ok = await appConfirm(`Delete item "${activeItem.name}"?`, {
                            title: 'Confirm Delete',
                            variant: 'danger',
                            confirmText: 'Delete'
                          });
                          if (!ok) return;
                          try {
                            await window.nikibill.item.delete(activeItem.id, 'Owner');
                            await load();
                          } catch (err) {
                            await appAlert(err instanceof Error ? err.message : String(err), {
                              variant: 'danger'
                            });
                          }
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>

                  {/* Rate Cards & Stock Banners */}
                  <div className="kpi-grid" style={{ marginTop: 14 }}>
                    <div className="kpi-card" style={{ padding: 12 }}>
                      <div className="kpi-label">SALE PRICE</div>
                      <div className="kpi-value" style={{ fontSize: 18, color: 'var(--ax-success)' }}>
                        {formatINR(activeItem.salePrice)}
                      </div>
                      <small style={{ color: 'var(--ax-text-muted)' }}>
                        MRP: {formatINR(activeItem.mrp)} | Wholesale: {formatINR(activeItem.wholesalePrice)}
                      </small>
                    </div>
                    <div className="kpi-card" style={{ padding: 12 }}>
                      <div className="kpi-label">PURCHASE PRICE</div>
                      <div className="kpi-value" style={{ fontSize: 18 }}>
                        {formatINR(activeItem.purchasePrice)}
                      </div>
                      <small style={{ color: 'var(--ax-text-muted)' }}>
                        Unit: {activeItem.baseUnit}
                      </small>
                    </div>
                    <div className="kpi-card" style={{ padding: 12 }}>
                      <div className="kpi-label">
                        <span>STOCK QUANTITY</span>
                        {getDisplayStock(activeItem) <= activeItem.minStockAlert ? (
                          <AlertTriangle size={15} color="var(--ax-danger)" />
                        ) : null}
                      </div>
                      <div
                        className="kpi-value"
                        style={{
                          fontSize: 18,
                          color:
                            getDisplayStock(activeItem) < 0
                              ? 'var(--ax-danger)'
                              : getDisplayStock(activeItem) <= activeItem.minStockAlert
                                ? 'var(--ax-warn)'
                                : 'var(--ax-text)'
                        }}
                      >
                        {getDisplayStock(activeItem)} {activeItem.baseUnit}
                      </div>
                      <small style={{ color: 'var(--ax-text-muted)' }}>
                        Min Alert: {activeItem.minStockAlert} {activeItem.locationShelf ? `• Shelf: ${activeItem.locationShelf}` : ''}
                      </small>
                    </div>
                    <div className="kpi-card" style={{ padding: 12 }}>
                      <div className="kpi-label">STOCK VALUE</div>
                      <div className="kpi-value" style={{ fontSize: 18 }}>
                        {formatINR(
                          Math.max(0, getDisplayStock(activeItem)) * (activeItem.purchasePrice || 0)
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Transaction Audit Table */}
                <div className="card" style={{ flex: 1 }}>
                  <h3 style={{ marginTop: 0 }}>Transactions ({itemTxns.length})</h3>
                  <div className="table-wrapper">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>TYPE</th>
                          <th>INVOICE #</th>
                          <th>NAME</th>
                          <th>DATE</th>
                          <th className="num">QUANTITY</th>
                          <th className="num">PRICE/UNIT</th>
                          <th>STATUS</th>
                          <th></th>
                        </tr>
                      </thead>
                      <tbody>
                        {itemTxns.map((row) => (
                          <tr key={row.id}>
                            <td>{row.type}</td>
                            <td>
                              <strong>{row.invoiceNo}</strong>
                            </td>
                            <td>{row.name}</td>
                            <td>{row.date}</td>
                            <td className="num">
                              {row.qty} {activeItem.baseUnit}
                            </td>
                            <td className="num">{formatINR(row.pricePerUnit)}</td>
                            <td>
                              <span className="badge badge-info">{row.status}</span>
                            </td>
                            <td>
                              {row.voucherId && onOpenVoucher ? (
                                <button
                                  type="button"
                                  className="btn btn-sm"
                                  onClick={async () => {
                                    const v = await window.nikibill.voucher.get(row.voucherId!);
                                    if (v) onOpenVoucher(v);
                                  }}
                                >
                                  View
                                </button>
                              ) : null}
                            </td>
                          </tr>
                        ))}
                        {itemTxns.length === 0 ? (
                          <tr>
                            <td colSpan={8} style={{ textAlign: 'center', color: 'var(--ax-text-muted)' }}>
                              No item movement recorded yet.
                            </td>
                          </tr>
                        ) : null}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : (
              <div className="card">Select an item or click + Add Item.</div>
            )}
          </div>
        </div>
      ) : subTab === 'CATEGORY' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <h3 style={{ margin: 0 }}>Item Categories ({categories.length})</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                style={{ width: 220 }}
                placeholder="New Category (e.g. TOPS, lining)"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  if (!newCatName.trim()) return;
                  await window.nikibill.category.create(company.id, newCatName.trim());
                  setNewCatName('');
                  await load();
                }}
              >
                <Plus size={15} /> Add Category
              </button>
            </div>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Category Name</th>
                  <th className="num">Items Count</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {categories.map((c) => (
                  <tr key={c.name}>
                    <td><strong>{c.name}</strong></td>
                    <td className="num">{c.itemCount ?? 0}</td>
                    <td>
                      {c.id > 0 ? (
                        <RowActionMenu
                          ariaLabel={`Actions for ${c.name}`}
                          actions={[
                            {
                              label: 'Rename',
                              icon: <Pencil size={14} />,
                              onClick: async () => {
                                const next = await appPrompt('Rename category:', {
                                  title: 'Rename Category',
                                  defaultValue: c.name
                                });
                                if (!next || !next.trim()) return;
                                await window.nikibill.category.update(c.id, next.trim());
                                await load();
                              }
                            },
                            {
                              label: 'Delete',
                              icon: <Trash2 size={14} />,
                              danger: true,
                              onClick: async () => {
                                const ok = await appConfirm(`Delete category "${c.name}"?`, {
                                  title: 'Confirm Delete',
                                  variant: 'danger',
                                  confirmText: 'Delete'
                                });
                                if (!ok) return;
                                await window.nikibill.category.delete(c.id);
                                await load();
                              }
                            }
                          ]}
                        />
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : subTab === 'UNITS' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <h3 style={{ margin: 0 }}>Measurement Units ({units.length})</h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                style={{ width: 160 }}
                placeholder="Full Name (e.g. METERS)"
                value={newUnitName}
                onChange={(e) => setNewUnitName(e.target.value)}
              />
              <input
                className="input"
                style={{ width: 110 }}
                placeholder="Code (MTR)"
                value={newUnitCode}
                onChange={(e) => setNewUnitCode(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  if (!newUnitName.trim()) return;
                  await window.nikibill.unit.create(
                    company.id,
                    newUnitName.trim(),
                    newUnitCode.trim() || newUnitName.trim()
                  );
                  setNewUnitName('');
                  setNewUnitCode('');
                  await load();
                }}
              >
                <Plus size={15} /> Add Unit
              </button>
            </div>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Unit Name</th>
                  <th>Short Code</th>
                  <th style={{ width: 64 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong></td>
                    <td><span className="badge badge-info">{u.shortCode}</span></td>
                    <td>
                      <RowActionMenu
                        ariaLabel={`Actions for ${u.name}`}
                        actions={[
                          {
                            label: 'Edit',
                            icon: <Pencil size={14} />,
                            onClick: async () => {
                              const nextName = await appPrompt('Edit unit name:', {
                                title: 'Edit Unit',
                                defaultValue: u.name
                              });
                              if (!nextName || !nextName.trim()) return;
                              const nextCode = await appPrompt('Edit short code:', {
                                title: 'Edit Unit Code',
                                defaultValue: u.shortCode
                              });
                              if (!nextCode || !nextCode.trim()) return;
                              await window.nikibill.unit.update(u.id, nextName.trim(), nextCode.trim());
                              await load();
                            }
                          },
                          {
                            label: 'Delete',
                            icon: <Trash2 size={14} />,
                            danger: true,
                            onClick: async () => {
                              const ok = await appConfirm(`Delete unit "${u.name}"?`, {
                                title: 'Confirm Delete',
                                variant: 'danger',
                                confirmText: 'Delete'
                              });
                              if (!ok) return;
                              await window.nikibill.unit.delete(u.id);
                              await load();
                            }
                          }
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* GODOWNS MANAGEMENT */
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <h3 style={{ margin: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Warehouse size={18} /> Godown Management ({godowns.length})
            </h3>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="input"
                style={{ width: 180 }}
                placeholder="Godown Name..."
                value={newGodownName}
                onChange={(e) => setNewGodownName(e.target.value)}
              />
              <input
                className="input"
                style={{ width: 200 }}
                placeholder="Address / Location..."
                value={newGodownAddr}
                onChange={(e) => setNewGodownAddr(e.target.value)}
              />
              <button
                type="button"
                className="btn btn-primary"
                onClick={async () => {
                  if (!newGodownName.trim()) return;
                  await window.nikibill.godown.upsert({
                    companyId: company.id,
                    name: newGodownName.trim(),
                    address: newGodownAddr.trim()
                  });
                  setNewGodownName('');
                  setNewGodownAddr('');
                  await load();
                }}
              >
                <Plus size={15} /> Add Godown
              </button>
            </div>
          </div>
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Godown Name</th>
                  <th>Code</th>
                  <th>Address</th>
                  <th>Default</th>
                  <th style={{ width: 64 }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {godowns.map((g) => (
                  <tr key={g.id}>
                    <td><strong>{g.name}</strong></td>
                    <td>{g.code}</td>
                    <td>{g.address || '—'}</td>
                    <td>{g.isDefault ? <span className="badge badge-success">DEFAULT</span> : '—'}</td>
                    <td>
                      <RowActionMenu
                        ariaLabel={`Actions for ${g.name}`}
                        actions={[
                          {
                            label: 'Rename',
                            icon: <Pencil size={14} />,
                            onClick: async () => {
                              const nextName = await appPrompt('Godown name:', {
                                title: 'Edit Godown',
                                defaultValue: g.name
                              });
                              if (!nextName || !nextName.trim()) return;
                              await window.nikibill.godown.upsert({
                                id: g.id,
                                companyId: company.id,
                                name: nextName.trim(),
                                code: g.code,
                                address: g.address,
                                isDefault: g.isDefault
                              });
                              await load();
                            }
                          },
                          ...(!g.isDefault
                            ? [
                                {
                                  label: 'Delete',
                                  icon: <Trash2 size={14} />,
                                  danger: true,
                                  onClick: async () => {
                                    const ok = await appConfirm(`Delete godown "${g.name}"?`, {
                                      title: 'Confirm Delete',
                                      variant: 'danger',
                                      confirmText: 'Delete'
                                    });
                                    if (!ok) return;
                                    try {
                                      await window.nikibill.godown.delete(g.id);
                                      await load();
                                    } catch (err) {
                                      await appAlert(
                                        err instanceof Error ? err.message : String(err),
                                        { variant: 'danger' }
                                      );
                                    }
                                  }
                                }
                              ]
                            : [])
                        ]}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 4.3 Add / Edit Item Comprehensive Modal */}
      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editId ? 'Edit Item' : 'Add Item'}
        wide
        footer={
          <>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            {!editId ? (
              <button type="button" className="btn" onClick={() => handleSave(true)}>
                Save &amp; New
              </button>
            ) : null}
            <button type="button" className="btn btn-primary" onClick={() => handleSave(false)}>
              Save
            </button>
          </>
        }
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Top Identification Bar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`btn btn-sm ${type === 'PRODUCT' ? 'btn-primary' : ''}`}
                onClick={() => setType('PRODUCT')}
              >
                Product
              </button>
              <button
                type="button"
                className={`btn btn-sm ${type === 'SERVICE' ? 'btn-primary' : ''}`}
                onClick={() => setType('SERVICE')}
              >
                Service
              </button>
            </div>

            <label className="btn btn-sm" style={{ cursor: 'pointer' }}>
              <ImagePlus size={14} /> {imageDataUrl ? 'Change Image' : '+ Add Item Image'}
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => setImageDataUrl(String(reader.result || ''));
                  reader.readAsDataURL(file);
                }}
              />
            </label>
          </div>

          <div className="form-grid">
            <div>
              <label className="field-label">Item Name *</label>
              <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Category</label>
              <input
                className="input"
                list="nikibill-categories-list"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
              <datalist id="nikibill-categories-list">
                {categories.map((c) => (
                  <option key={c.name} value={c.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="field-label">Base Unit</label>
              <select
                className="select"
                value={baseUnit}
                onChange={(e) => setBaseUnit(e.target.value)}
              >
                {units.map((u) => (
                  <option key={u.id} value={u.shortCode}>
                    {u.name} ({u.shortCode})
                  </option>
                ))}
                {!units.some((u) => u.shortCode === baseUnit) ? (
                  <option value={baseUnit}>{baseUnit}</option>
                ) : null}
              </select>
            </div>
            <div>
              <label className="field-label">Secondary Unit &amp; Conv. Rate</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="input"
                  placeholder="e.g. BOX"
                  value={secondaryUnit}
                  onChange={(e) => setSecondaryUnit(e.target.value.toUpperCase())}
                />
                <input
                  type="number"
                  className="input"
                  style={{ width: 80 }}
                  value={conversionRate}
                  onChange={(e) => setConversionRate(parseFloat(e.target.value) || 1)}
                />
              </div>
            </div>
            <div>
              <label className="field-label">Item Code / Barcode</label>
              <div style={{ display: 'flex', gap: 6 }}>
                <input
                  className="input"
                  value={barcode}
                  onChange={(e) => {
                    setBarcode(e.target.value);
                    setSku(e.target.value);
                  }}
                />
                <button type="button" className="btn btn-sm" onClick={assignAutoCode}>
                  Assign Code
                </button>
              </div>
            </div>
            <div>
              <label className="field-label">HSN / SAC</label>
              <input className="input" value={hsnSac} onChange={(e) => setHsnSac(e.target.value)} />
            </div>
          </div>

          <div className="tabs-row">
            {[
              { id: 'PRICING', label: 'Pricing' },
              { id: 'STOCK', label: 'Stock' },
              { id: 'ONLINE', label: 'Online Store' }
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                className={`tab-btn ${modalSubTab === t.id ? 'active' : ''}`}
                onClick={() => setModalSubTab(t.id as typeof modalSubTab)}
              >
                {t.label}
              </button>
            ))}
          </div>

          {modalSubTab === 'PRICING' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-grid">
                <div>
                  <label className="field-label">MRP (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    value={mrp}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value) || 0;
                      setMrp(val);
                      if (settings.calcSaleFromMrpDiscount && val > 0 && mrpDiscSale > 0) {
                        setSalePrice(Number((val * (1 - mrpDiscSale / 100)).toFixed(2)));
                      }
                    }}
                  />
                </div>
                <div>
                  <label className="field-label">Disc. On MRP For Sale (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    value={mrpDiscSale}
                    onChange={(e) => {
                      const pct = parseFloat(e.target.value) || 0;
                      setMrpDiscSale(pct);
                      if (settings.calcSaleFromMrpDiscount && mrp > 0) {
                        setSalePrice(Number((mrp * (1 - pct / 100)).toFixed(2)));
                      }
                    }}
                  />
                </div>
                <div>
                  <label className="field-label">Disc. On MRP For Wholesale (%)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    value={mrpDiscWholesale}
                    onChange={(e) => {
                      const pct = parseFloat(e.target.value) || 0;
                      setMrpDiscWholesale(pct);
                      if (settings.calcSaleFromMrpDiscount && mrp > 0) {
                        setWholesalePrice(Number((mrp * (1 - pct / 100)).toFixed(2)));
                      }
                    }}
                  />
                </div>
              </div>

              <div className="form-grid">
                <div>
                  <label className="field-label">Sale Price (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    value={salePrice}
                    onChange={(e) => setSalePrice(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label className="field-label">Disc. On Sale Price</label>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      type="number"
                      step="0.01"
                      className="input"
                      value={saleDiscVal}
                      onChange={(e) => setSaleDiscVal(parseFloat(e.target.value) || 0)}
                    />
                    <select
                      className="select"
                      style={{ width: 130 }}
                      value={saleDiscType}
                      onChange={(e) => setSaleDiscType(e.target.value as 'PERCENT' | 'AMOUNT')}
                    >
                      <option value="PERCENT">Percentage</option>
                      <option value="AMOUNT">Amount (₹)</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="field-label">Wholesale Price (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    value={wholesalePrice}
                    onChange={(e) => setWholesalePrice(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label className="field-label">Minimum Wholesale Qty</label>
                  <input
                    type="number"
                    className="input"
                    value={minWholesaleQty}
                    onChange={(e) => setMinWholesaleQty(parseFloat(e.target.value) || 1)}
                  />
                </div>
                <div>
                  <label className="field-label">Purchase Price (₹)</label>
                  <input
                    type="number"
                    step="0.01"
                    className="input"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div>
                  <label className="field-label">GST Tax Rate (%)</label>
                  <select
                    className="select"
                    value={taxRate}
                    onChange={(e) => setTaxRate(parseFloat(e.target.value))}
                  >
                    {[0, 5, 12, 18, 28].map((r) => (
                      <option key={r} value={r}>
                        GST {r}%
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="checkbox"
                  checked={taxInclusive}
                  onChange={(e) => setTaxInclusive(e.target.checked)}
                />
                Sale / Purchase Price includes GST
              </label>
            </div>
          ) : modalSubTab === 'STOCK' ? (
            <div className="form-grid">
              <div>
                <label className="field-label">Opening / Current Stock Qty</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={stockQty}
                  onChange={(e) => setStockQty(parseFloat(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="field-label">As of Date</label>
                <input
                  type="date"
                  className="input"
                  value={openingStockDate}
                  onChange={(e) => setOpeningStockDate(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Minimum Stock Alert Qty</label>
                <input
                  type="number"
                  step="0.01"
                  className="input"
                  value={minStockAlert}
                  onChange={(e) => setMinStockAlert(parseFloat(e.target.value) || 0)}
                />
              </div>
              <div>
                <label className="field-label">Item Location / Shelf</label>
                <input
                  className="input"
                  placeholder="Rack A-2"
                  value={locationShelf}
                  onChange={(e) => setLocationShelf(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Godown</label>
                <select
                  className="select"
                  value={itemGodownId ?? ''}
                  onChange={(e) => setItemGodownId(Number(e.target.value))}
                >
                  {godowns.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="field-label">Batch No</label>
                <input className="input" value={batchNo} onChange={(e) => setBatchNo(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Exp Date</label>
                <input type="date" className="input" value={expiryDate} onChange={(e) => setExpiryDate(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Mfg Date</label>
                <input type="date" className="input" value={mfgDate} onChange={(e) => setMfgDate(e.target.value)} />
              </div>
              <div>
                <label className="field-label">Size / Model / Serial</label>
                <input
                  className="input"
                  placeholder="Size or Model"
                  value={size || modelNo}
                  onChange={(e) => setSize(e.target.value)}
                />
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label className="toggle-row">
                <span>Publish Item to Local Online Store Catalog</span>
                <input
                  type="checkbox"
                  checked={onlineEnabled}
                  onChange={(e) => setOnlineEnabled(e.target.checked)}
                />
              </label>
              <div>
                <label className="field-label">Storefront Description</label>
                <textarea
                  className="textarea"
                  rows={4}
                  value={onlineDesc}
                  onChange={(e) => setOnlineDesc(e.target.value)}
                  placeholder="Describe fabric, sizes, colors, or warranty for your catalog..."
                />
              </div>
            </div>
          )}
        </div>
      </ModalDialog>

      {/* Adjust Item Modal */}
      <ModalDialog
        open={adjustOpen}
        onClose={() => setAdjustOpen(false)}
        title={activeItem ? `Adjust Stock — ${activeItem.name}` : 'Adjust Stock'}
        footer={
          <>
            <button type="button" className="btn" onClick={() => setAdjustOpen(false)}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                if (!activeItem) return;
                await window.nikibill.item.adjustStock(activeItem.id, adjQty, {
                  adjustmentType: adjType,
                  godownId: adjGodownId,
                  targetGodownId: adjType === 'TRANSFER' ? adjTargetGodownId : undefined,
                  pricePerUnit: adjPrice,
                  date: adjDate,
                  notes: adjNotes
                });
                setAdjustOpen(false);
                await load();
              }}
            >
              Save Adjustment
            </button>
          </>
        }
      >
        <div className="form-grid">
          <div>
            <label className="field-label">Adjustment Type</label>
            <select
              className="select"
              value={adjType}
              onChange={(e) => setAdjType(e.target.value as typeof adjType)}
            >
              <option value="ADD">Add Stock (+)</option>
              <option value="REDUCE">Reduce Stock (-)</option>
              <option value="TRANSFER">Godown Transfer</option>
            </select>
          </div>
          <div>
            <label className="field-label">Quantity</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={adjQty}
              onChange={(e) => setAdjQty(parseFloat(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="field-label">At Price (₹)</label>
            <input
              type="number"
              step="0.01"
              className="input"
              value={adjPrice}
              onChange={(e) => setAdjPrice(parseFloat(e.target.value) || 0)}
            />
          </div>
          <div>
            <label className="field-label">Date</label>
            <input
              type="date"
              className="input"
              value={adjDate}
              onChange={(e) => setAdjDate(e.target.value)}
            />
          </div>
          <div>
            <label className="field-label">{adjType === 'TRANSFER' ? 'From Godown' : 'Godown'}</label>
            <select
              className="select"
              value={adjGodownId ?? ''}
              onChange={(e) => setAdjGodownId(Number(e.target.value))}
            >
              {godowns.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </div>
          {adjType === 'TRANSFER' ? (
            <div>
              <label className="field-label">To Godown</label>
              <select
                className="select"
                value={adjTargetGodownId ?? ''}
                onChange={(e) => setAdjTargetGodownId(Number(e.target.value))}
              >
                <option value="">Select destination...</option>
                {godowns
                  .filter((g) => g.id !== adjGodownId)
                  .map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
              </select>
            </div>
          ) : null}
        </div>
        <div style={{ marginTop: 12 }}>
          <label className="field-label">Notes / Reason</label>
          <input
            className="input"
            value={adjNotes}
            onChange={(e) => setAdjNotes(e.target.value)}
            placeholder="Physical stock count / Damage / Opening"
          />
        </div>
      </ModalDialog>

      {/* Barcode Preview Modal */}
      <ModalDialog
        open={Boolean(barcodeItem)}
        onClose={() => setBarcodeItem(null)}
        title={barcodeItem ? `Barcode Label — ${barcodeItem.name}` : 'Barcode'}
      >
        <div style={{ textAlign: 'center', padding: 16 }}>
          <svg ref={svgRef} />
          <div style={{ marginTop: 8, fontWeight: 600 }}>
            {barcodeItem?.name} — MRP {formatINR(barcodeItem?.mrp ?? 0)} | Sale{' '}
            {formatINR(barcodeItem?.salePrice ?? 0)}
          </div>
        </div>
      </ModalDialog>
    </>
  );
};
