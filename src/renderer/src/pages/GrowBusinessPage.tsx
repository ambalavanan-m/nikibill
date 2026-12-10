import React, { useEffect, useState } from 'react';
import { Download, Megaphone, QrCode, ShoppingBag, Store } from 'lucide-react';
import type { Company, Item, Party } from '../../../shared/types';
import { formatINR } from '../../../shared/gst';
import { appAlert } from '../components/DialogProvider';

interface GrowBusinessPageProps {
  company: Company;
  initialTab?: 'STORE' | 'LISTING' | 'MARKETING';
}

export const GrowBusinessPage: React.FC<GrowBusinessPageProps> = ({
  company,
  initialTab = 'STORE'
}) => {
  const [tab, setTab] = useState<'STORE' | 'LISTING' | 'MARKETING'>(initialTab);
  const [items, setItems] = useState<Item[]>([]);
  const [parties, setParties] = useState<Party[]>([]);
  const [upiQr, setUpiQr] = useState('');
  const [campaignText, setCampaignText] = useState(
    `Special festive offers at ${company.name}! Visit us today or call ${company.phone || 'our store'}.`
  );

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    window.nikibill.item.list(company.id).then(setItems);
    window.nikibill.party.list(company.id).then(setParties);
    if (company.upiId) {
      window.nikibill.hw.upiQr(company.upiId, company.name, 0, company.name).then(setUpiQr);
    }
  }, [company.id, company.upiId, company.name]);

  const storeItems = items.filter((i) => i.onlineStoreEnabled || i.type === 'PRODUCT').slice(0, 60);

  const exportCatalogHtml = async () => {
    const cards = storeItems
      .map(
        (it) => `<div style="border:1px solid #e5e7eb;border-radius:10px;padding:12px;">
          <h3 style="margin:0 0 4px;">${it.name}</h3>
          <div style="color:#6b7280;font-size:12px;">${it.category} • ${it.baseUnit}</div>
          <div style="font-size:18px;font-weight:700;color:#059669;margin-top:6px;">${formatINR(it.salePrice)}</div>
          ${it.mrp > it.salePrice ? `<div style="font-size:12px;text-decoration:line-through;color:#9ca3af;">MRP ${formatINR(it.mrp)}</div>` : ''}
        </div>`
      )
      .join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${company.name} Catalog</title></head><body style="font-family:Arial,sans-serif;max-width:960px;margin:24px auto;padding:0 16px;"><h1>${company.name}</h1><p>${company.address} | Ph: ${company.phone}</p><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px;">${cards}</div></body></html>`;
    const p = await window.nikibill.file.saveText(`${company.name.replace(/\s+/g, '-')}-catalog.html`, html);
    if (p) void appAlert(`Exported local Online Store HTML catalog to ${p}`, { variant: 'success' });
  };

  return (
    <>
      <div className="card" style={{ padding: '10px 16px' }}>
        <div className="tabs-row" style={{ borderBlockEnd: 'none', paddingBlockEnd: 0 }}>
          <button type="button" className={`tab-btn ${tab === 'STORE' ? 'active' : ''}`} onClick={() => setTab('STORE')}>
            <ShoppingBag size={14} /> Online Store Catalog
          </button>
          <button type="button" className={`tab-btn ${tab === 'LISTING' ? 'active' : ''}`} onClick={() => setTab('LISTING')}>
            <Store size={14} /> Business Listing &amp; QR
          </button>
          <button type="button" className={`tab-btn ${tab === 'MARKETING' ? 'active' : ''}`} onClick={() => setTab('MARKETING')}>
            <Megaphone size={14} /> Customer Marketing
          </button>
        </div>
      </div>

      {tab === 'STORE' ? (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <h3 style={{ margin: 0 }}>Local Online Store Catalog ({storeItems.length} Products)</h3>
              <small style={{ color: 'var(--ax-text-muted)' }}>
                Export a standalone HTML storefront catalog to share with customers locally or via WhatsApp.
              </small>
            </div>
            <button type="button" className="btn btn-primary" onClick={exportCatalogHtml}>
              <Download size={15} /> Export HTML Catalog
            </button>
          </div>
          <div className="kpi-grid">
            {storeItems.slice(0, 12).map((it) => (
              <div key={it.id} className="kpi-card">
                <div style={{ fontWeight: 700 }}>{it.name}</div>
                <small style={{ color: 'var(--ax-text-muted)' }}>{it.category}</small>
                <div style={{ fontSize: 18, fontWeight: 700, color: 'var(--ax-success)' }}>
                  {formatINR(it.salePrice)}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : tab === 'LISTING' ? (
        <div className="card" style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'center' }}>
          <div>
            <h3 style={{ marginTop: 0 }}>{company.name}</h3>
            <div><strong>Address:</strong> {company.address || '—'}</div>
            <div><strong>Phone:</strong> {company.phone || '—'}</div>
            <div><strong>GSTIN:</strong> {company.gstin || '—'}</div>
            <div><strong>UPI ID:</strong> {company.upiId || '—'}</div>
          </div>
          {upiQr ? (
            <div style={{ textAlign: 'center', padding: 14, border: '1px solid var(--ax-border)', borderRadius: 12 }}>
              <img src={upiQr} width={140} alt="Store UPI QR" />
              <div style={{ fontSize: 12, marginTop: 6 }}>
                <QrCode size={13} /> Scan to Pay {company.name}
              </div>
            </div>
          ) : null}
        </div>
      ) : (
        <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h3 style={{ margin: 0 }}>Customer Marketing Broadcast (WhatsApp / SMS)</h3>
          <textarea
            className="textarea"
            rows={3}
            value={campaignText}
            onChange={(e) => setCampaignText(e.target.value)}
          />
          <div className="table-wrapper">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Customer</th>
                  <th>Phone</th>
                  <th>Send</th>
                </tr>
              </thead>
              <tbody>
                {parties.filter((p) => p.phone).map((p) => (
                  <tr key={p.id}>
                    <td><strong>{p.name}</strong></td>
                    <td>{p.phone}</td>
                    <td>
                      <button
                        type="button"
                        className="btn btn-sm"
                        onClick={() => {
                          const d = p.phone.replace(/\D/g, '');
                          window.open(
                            `https://wa.me/${d.length === 10 ? '91' + d : d}?text=${encodeURIComponent(campaignText)}`,
                            '_blank'
                          );
                        }}
                      >
                        Send via WhatsApp
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
};
