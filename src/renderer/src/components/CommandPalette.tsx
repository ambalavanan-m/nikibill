import React, { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { ModalDialog } from './ModalDialog';

export interface PaletteAction {
  id: string;
  label: string;
  category?: string;
  hint?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  actions: PaletteAction[];
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({ open, onClose, actions }) => {
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  const q = query.trim().toLowerCase();
  const filtered = actions
    .filter(
      (a) =>
        !q ||
        a.label.toLowerCase().includes(q) ||
        (a.hint ?? '').toLowerCase().includes(q) ||
        (a.category ?? '').toLowerCase().includes(q)
    )
    .slice(0, 40);

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      title="Search Transactions or Open Anything (Ctrl+F / Ctrl+K)"
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
        <Search size={16} />
        <input
          className="input"
          autoFocus
          placeholder="Search parties, invoices, items, reports, or settings..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 360, overflowY: 'auto' }}>
        {filtered.map((a) => (
          <button
            key={a.id}
            type="button"
            className="nav-btn"
            style={{ justifyContent: 'space-between', border: '1px solid var(--ax-border)' }}
            onClick={() => {
              a.run();
              onClose();
            }}
          >
            <span>
              {a.category ? (
                <span className="badge badge-info" style={{ marginInlineEnd: 8 }}>
                  {a.category}
                </span>
              ) : null}
              {a.label}
            </span>
            {a.hint ? (
              <span style={{ fontSize: 12, color: 'var(--ax-text-muted)' }}>{a.hint}</span>
            ) : null}
          </button>
        ))}
        {filtered.length === 0 ? (
          <div style={{ padding: 16, textAlign: 'center', color: 'var(--ax-text-muted)' }}>
            No matching results
          </div>
        ) : null}
      </div>
    </ModalDialog>
  );
};
