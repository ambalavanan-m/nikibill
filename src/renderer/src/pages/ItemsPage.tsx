import React, { useEffect, useRef, useState } from 'react';
import JsBarcode from 'jsbarcode';
import { Barcode, Plus, Trash2 } from 'lucide-react';
import type { Company, Item, ItemType } from '../../../shared/types';
import { formatINR } from '../../../shared/gst';
import { ModalDialog } from '../components/ModalDialog';

interface ItemsPageProps {
  company: Company;
}

export const ItemsPage: React.FC<ItemsPageProps> = ({ company }) => {
  const [items, setItems] = useState<Item[]>([]);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [barcodeItem, setBarcodeItem] = useState<Item | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  const [editId, setEditId] = useState<number | undefined>();
  const [name, setName] = useState('');
  const [type, setType] = useState<ItemType>('PRODUCT');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [hsnSac, setHsnSac] = useState('');
  const [category, setCategory] = useState('General');
  const [baseUnit, setBaseUnit] = useState('PCS');
  const [secondaryUnit, setSecondaryUnit] = useState('');
  const [conversionRate, setConversionRate] = useState(1);
  const [salePrice, setSalePrice] = useState(0);
  const [wholesalePrice, setWholesalePrice] = useState(0);
  const [purchasePrice, setPurchasePrice] = useState(0);
  const [mrp, setMrp] = useState(0);
  const [taxRate, setTaxRate] = useState(18);
  const [taxInclusive, setTaxInclusive] = useState(false);
  const [stockQty, setStockQty] = useState(0);
  const [minStockAlert, setMinStockAlert] = useState(5);
  const [batchNo, setBatchNo] = useState('');
  const [expiryDate, setExpiryDate] = useState('');

  const load = async () => {
    setItems(await window.nikibill.item.list(company.id));
  };

  useEffect(() => {
    load();
  }, [company.id]);

  useEffect(() => {
    if (barcodeItem && svgRef.current) {
      const code = barcodeItem.barcode || barcodeItem.sku || `NB${barcodeItem.id}`;
      JsBarcode(svgRef.current, code, {
        format: 'CODE128',
        width: 2,
        height: 60,
        displayValue: true
      });
    }
  }, [barcodeItem]);

  const openNew = () => {
    setEditId(undefined);
    setName('');
    setType('PRODUCT');
    setSku('');
    setBarcode('');
    setHsnSac('');
    setCategory('General');
    setBaseUnit('PCS');
    setSecondaryUnit('');
    setConversionRate(1);
    setSalePrice(0);
    setWholesalePrice(0);
    setPurchasePrice(0);
    setMrp(0);
    setTaxRate(18);
    setTaxInclusive(false);
    setStockQty(0);
    setMinStockAlert(5);
    setBatchNo('');
    setExpiryDate('');
    setModalOpen(true);
  };

  const openEdit = (it: Item) => {
    setEditId(it.id);
    setName(it.name);
    setType(it.type);
    setSku(it.sku);
    setBarcode(it.barcode);
    setHsnSac(it.hsnSac);
    setCategory(it.category);
    setBaseUnit(it.baseUnit);
    setSecondaryUnit(it.secondaryUnit);
    setConversionRate(it.conversionRate);
    setSalePrice(it.salePrice);
    setWholesalePrice(it.wholesalePrice);
    setPurchasePrice(it.purchasePrice);
    setMrp(it.mrp);
    setTaxRate(it.taxRate);
    setTaxInclusive(it.taxInclusive);
    setStockQty(it.stockQty);
    setMinStockAlert(it.minStockAlert);
    setBatchNo(it.batchNo);
    setExpiryDate(it.expiryDate);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await window.nikibill.item.upsert({
      id: editId,
      companyId: company.id,
      name,
      type,
      sku,
      barcode,
      hsnSac,
      category,
      baseUnit,
      secondaryUnit,
      conversionRate,
      salePrice,
      wholesalePrice,
      purchasePrice,
      mrp,
      taxRate,
      taxInclusive,
      stockQty,
      minStockAlert,
      batchNo,
      expiryDate
    });
    setModalOpen(false);
    await load();
  };

  const filtered = items.filter(
    (i) =>
      i.name.toLowerCase().includes(search.toLowerCase()) ||
      i.barcode.includes(search) ||
      i.sku.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <div className="card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <h3 style={{ margin: 0 }}>Inventory &amp; Services Master ({items.length})</h3>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            className="input"
            style={{ width: 240 }}
            placeholder="Search item, SKU, barcode..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <button type="button" className="btn btn-primary" onClick={openNew}>
            <Plus size={16} /> Add Item
          </button>
        </div>
      </div>

      <div className="card">
        <div className="table-wrapper" tabIndex={0} role="region" aria-label="Items catalog">
          <table className="data-table">
            <thead>
              <tr>
                <th>Item Name</th>
                <th>HSN/SAC</th>
                <th className="num">Sale Price</th>
                <th className="num">Purchase</th>
                <th className="num">GST %</th>
                <th className="num">Stock</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((it) => {
                const low = it.type === 'PRODUCT' && it.stockQty <= it.minStockAlert;
                return (
                  <tr key={it.id}>
                    <td>
                      <strong>{it.name}</strong>
                      <div style={{ fontSize: 12, color: 'var(--ax-text-muted)' }}>
                        {it.sku ? `SKU: ${it.sku}` : ''} {it.barcode ? `| ${it.barcode}` : ''}
                      </div>
                    </td>
                    <td>{it.hsnSac || '-'}</td>
                    <td className="num">{formatINR(it.salePrice)}</td>
                    <td className="num">{formatINR(it.purchasePrice)}</td>
                    <td className="num">
                      {it.taxRate}% {it.taxInclusive ? '(Incl)' : ''}
                    </td>
                    <td className="num">
                      {it.type === 'SERVICE' ? (
                        <span className="badge badge-info">Service</span>
                      ) : (
                        <span className={`badge ${low ? 'badge-danger' : 'badge-success'}`}>
                          {it.stockQty} {it.baseUnit}
                        </span>
                      )}
                    </td>
                    <td style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="btn btn-sm" onClick={() => openEdit(it)}>
                        Edit
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => setBarcodeItem(it)}
                      >
                        <Barcode size={14} /> Label
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={async () => {
                          await window.nikibill.item.delete(it.id);
                          await load();
                        }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editId ? 'Edit Item' : 'Add Product / Service'}
        wide
      >
        <form onSubmit={handleSave} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="form-grid">
            <div>
              <label className="field-label">Item Name *</label>
              <input className="input" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Type</label>
              <select className="select" value={type} onChange={(e) => setType(e.target.value as ItemType)}>
                <option value="PRODUCT">Product</option>
                <option value="SERVICE">Service</option>
              </select>
            </div>
            <div>
              <label className="field-label">SKU</label>
              <input className="input" value={sku} onChange={(e) => setSku(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Barcode</label>
              <input className="input" value={barcode} onChange={(e) => setBarcode(e.target.value)} />
            </div>
            <div>
              <label className="field-label">HSN / SAC</label>
              <input className="input" value={hsnSac} onChange={(e) => setHsnSac(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Base Unit</label>
              <input className="input" value={baseUnit} onChange={(e) => setBaseUnit(e.target.value)} />
            </div>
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
              <label className="field-label">MRP (₹)</label>
              <input
                type="number"
                step="0.01"
                className="input"
                value={mrp}
                onChange={(e) => setMrp(parseFloat(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="field-label">GST Rate %</label>
              <select
                className="select"
                value={taxRate}
                onChange={(e) => setTaxRate(parseFloat(e.target.value))}
              >
                {[0, 5, 12, 18, 28].map((r) => (
                  <option key={r} value={r}>
                    {r}% GST
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Current Stock Qty</label>
              <input
                type="number"
                step="0.01"
                className="input"
                value={stockQty}
                onChange={(e) => setStockQty(parseFloat(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="field-label">Min Stock Alert</label>
              <input
                type="number"
                className="input"
                value={minStockAlert}
                onChange={(e) => setMinStockAlert(parseFloat(e.target.value) || 0)}
              />
            </div>
            <div>
              <label className="field-label">Batch No</label>
              <input className="input" value={batchNo} onChange={(e) => setBatchNo(e.target.value)} />
            </div>
            <div>
              <label className="field-label">Expiry Date</label>
              <input
                type="date"
                className="input"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
              />
            </div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <input
              type="checkbox"
              checked={taxInclusive}
              onChange={(e) => setTaxInclusive(e.target.checked)}
            />
            Sale Price is GST Inclusive
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="btn" onClick={() => setModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Item
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(barcodeItem)}
        onClose={() => setBarcodeItem(null)}
        title={`Barcode Label — ${barcodeItem?.name ?? ''}`}
      >
        <div style={{ textAlign: 'center', background: '#fff', color: '#111', padding: 20, borderRadius: 8 }}>
          <div style={{ fontWeight: 700 }}>{barcodeItem?.name}</div>
          <div>MRP: {formatINR(barcodeItem?.mrp ?? 0)} | Price: {formatINR(barcodeItem?.salePrice ?? 0)}</div>
          <svg ref={svgRef} />
        </div>
      </ModalDialog>
    </>
  );
};
